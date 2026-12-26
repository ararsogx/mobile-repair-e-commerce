import { Router } from 'express';
import { z } from 'zod';
import { repairBookingSchema } from '@mobile-commerce/shared';
import { pool, withTransaction } from '../../database/pool.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { generateTicketNumber } from '../../utils/crypto.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { dispatchNotification } from '../../integrations/notifications.js';

export const repairsRouter = Router();

const TIME_SLOTS = [
  '09:00 - 11:00',
  '11:00 - 13:00',
  '14:00 - 16:00',
  '16:00 - 18:00',
];
const MAX_BOOKINGS_PER_SLOT = 4;

repairsRouter.get('/models', async (req, res, next) => {
  try {
    const brandSlug = req.query.brand as string | undefined;
    const params: unknown[] = [];
    let where = 'dm.is_active = TRUE AND b.is_active = TRUE AND b.deleted_at IS NULL';
    if (brandSlug) {
      params.push(brandSlug);
      where += ` AND b.slug = $${params.length}`;
    }
    const { rows } = await pool.query(
      `SELECT dm.id, dm.name, dm.slug, dm.device_type,
              b.id AS brand_id, b.name AS brand_name, b.slug AS brand_slug
       FROM device_models dm
       JOIN brands b ON b.id = dm.brand_id
       WHERE ${where}
       ORDER BY b.name ASC, dm.name ASC`,
      params
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

repairsRouter.get('/issues', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT ri.id, ri.name, ri.slug, ri.description, rc.name AS category_name
       FROM repair_issues ri
       LEFT JOIN repair_categories rc ON rc.id = ri.category_id
       WHERE ri.is_active = TRUE
       ORDER BY ri.name ASC`
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

repairsRouter.post(
  '/quote',
  validateBody(
    z.object({
      deviceModelId: z.string().uuid(),
      issueIds: z.array(z.string().uuid()).min(1).max(10),
    })
  ),
  async (req, res, next) => {
    try {
      const { deviceModelId, issueIds } = req.body;
      const { rows } = await pool.query<{
        repair_issue_id: string;
        issue_name: string;
        parts_cost: string;
        labor_cost: string;
        service_fee: string;
        estimated_hours: number;
        warranty_days: number;
      }>(
        `SELECT rp.repair_issue_id, ri.name AS issue_name,
                rp.parts_cost, rp.labor_cost, rp.service_fee, rp.estimated_hours, rp.warranty_days
         FROM repair_prices rp
         JOIN repair_issues ri ON ri.id = rp.repair_issue_id
         WHERE rp.device_model_id = $1
           AND rp.repair_issue_id = ANY($2::uuid[])
           AND rp.is_available = TRUE`,
        [deviceModelId, issueIds]
      );

      let partsTotal = 0;
      let laborTotal = 0;
      let serviceFee = 0;
      let maxHours = 24;
      let minWarrantyDays = 90;

      const breakdown = rows.map((r) => {
        const parts = Number(r.parts_cost);
        const labor = Number(r.labor_cost);
        const fee = Number(r.service_fee);
        partsTotal += parts;
        laborTotal += labor;
        serviceFee = Math.max(serviceFee, fee);
        maxHours = Math.max(maxHours, r.estimated_hours);
        minWarrantyDays = Math.min(minWarrantyDays, r.warranty_days);
        return {
          issueId: r.repair_issue_id,
          issueName: r.issue_name,
          partsCost: parts,
          laborCost: labor,
          lineTotal: Number((parts + labor).toFixed(2)),
        };
      });

      const estimatedTotal = Number((partsTotal + laborTotal + serviceFee).toFixed(2));
      const hasUnpricedIssues = rows.length < issueIds.length;

      return sendSuccess(res, {
        breakdown,
        partsTotal: Number(partsTotal.toFixed(2)),
        laborTotal: Number(laborTotal.toFixed(2)),
        serviceFee: Number(serviceFee.toFixed(2)),
        estimatedTotal,
        estimatedTurnaroundHours: maxHours,
        warrantyDays: minWarrantyDays,
        requiresPhysicalDiagnosis: hasUnpricedIssues,
        disclaimer:
          'This is an initial estimate based on standard repair pricing. Final cost may be revised after physical technician diagnosis.',
      });
    } catch (err) {
      return next(err);
    }
  }
);

repairsRouter.get('/slots', async (req, res, next) => {
  try {
    const date = String(req.query.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new AppError(400, 'INVALID_DATE', 'Provide date in YYYY-MM-DD format');
    }

    const { rows } = await pool.query<{ time_slot: string; booked_count: string }>(
      `SELECT time_slot, COUNT(*)::text AS booked_count
       FROM repair_appointments
       WHERE appointment_date = $1 AND status IN ('scheduled', 'confirmed', 'rescheduled')
       GROUP BY time_slot`,
      [date]
    );
    const counts = new Map(rows.map((r) => [r.time_slot, Number(r.booked_count)]));

    const slots = TIME_SLOTS.map((slot) => {
      const booked = counts.get(slot) ?? 0;
      return {
        slot,
        remaining: Math.max(0, MAX_BOOKINGS_PER_SLOT - booked),
        available: booked < MAX_BOOKINGS_PER_SLOT,
      };
    });

    return sendSuccess(res, { date, slots });
  } catch (err) {
    return next(err);
  }
});

repairsRouter.post('/book', validateBody(repairBookingSchema), async (req, res, next) => {
  try {
    const b = req.body;
    if (!TIME_SLOTS.includes(b.appointmentSlot)) {
      throw new AppError(400, 'INVALID_SLOT', 'Selected time slot is invalid');
    }

    const created = await withTransaction(async (client) => {
      // Lock existing appointments on that date/slot to prevent double-booking races
      const slotRes = await client.query<{ id: string }>(
        `SELECT id FROM repair_appointments
         WHERE appointment_date = $1 AND time_slot = $2
           AND status IN ('scheduled', 'confirmed', 'rescheduled')
         FOR UPDATE`,
        [b.appointmentDate, b.appointmentSlot]
      );
      if (slotRes.rows.length >= MAX_BOOKINGS_PER_SLOT) {
        throw new AppError(409, 'SLOT_FULL', 'Selected appointment time slot is no longer available');
      }

      const priceRes = await client.query<{
        repair_issue_id: string;
        issue_name: string;
        parts_cost: string;
        labor_cost: string;
        service_fee: string;
        estimated_hours: number;
        warranty_days: number;
      }>(
        `SELECT rp.repair_issue_id, ri.name AS issue_name,
                rp.parts_cost, rp.labor_cost, rp.service_fee, rp.estimated_hours, rp.warranty_days
         FROM repair_prices rp
         JOIN repair_issues ri ON ri.id = rp.repair_issue_id
         WHERE rp.device_model_id = $1 AND rp.repair_issue_id = ANY($2::uuid[]) AND rp.is_available = TRUE`,
        [b.deviceModelId, b.issueIds]
      );

      let partsTotal = 0;
      let laborTotal = 0;
      let serviceFee = 0;
      let maxHours = 24;
      let warrantyDays = 90;

      for (const r of priceRes.rows) {
        partsTotal += Number(r.parts_cost);
        laborTotal += Number(r.labor_cost);
        serviceFee = Math.max(serviceFee, Number(r.service_fee));
        maxHours = Math.max(maxHours, r.estimated_hours);
        warrantyDays = Math.min(warrantyDays, r.warranty_days);
      }

      const initialTotal = Number((partsTotal + laborTotal + serviceFee).toFixed(2));
      const ticketNumber = generateTicketNumber();

      const ticketRes = await client.query<{ id: string; ticket_number: string }>(
        `INSERT INTO repair_tickets
         (ticket_number, user_id, device_model_id, customer_name, customer_email, customer_phone,
          service_method, address_line, status, initial_estimate_total, estimated_turnaround_hours,
          customer_notes, warranty_days)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'requested',$9,$10,$11,$12)
         RETURNING id, ticket_number`,
        [
          ticketNumber,
          req.user?.id ?? null,
          b.deviceModelId,
          b.customerName,
          b.customerEmail,
          b.customerPhone,
          b.serviceMethod,
          b.addressLine ?? null,
          initialTotal.toFixed(2),
          maxHours,
          b.notes ?? null,
          warrantyDays,
        ]
      );
      const ticket = ticketRes.rows[0];

      for (const issueId of b.issueIds) {
        await client.query(
          'INSERT INTO repair_ticket_issues (repair_ticket_id, repair_issue_id) VALUES ($1, $2)',
          [ticket.id, issueId]
        );
      }

      const estRes = await client.query<{ id: string }>(
        `INSERT INTO repair_estimates
         (repair_ticket_id, version, is_initial, parts_total, labor_total, service_fee, total_amount, status, notes)
         VALUES ($1, 1, TRUE, $2, $3, $4, $5, 'pending', 'Initial automated estimate')
         RETURNING id`,
        [
          ticket.id,
          partsTotal.toFixed(2),
          laborTotal.toFixed(2),
          serviceFee.toFixed(2),
          initialTotal.toFixed(2),
        ]
      );

      for (const r of priceRes.rows) {
        const line = Number(r.parts_cost) + Number(r.labor_cost);
        await client.query(
          `INSERT INTO repair_estimate_items (estimate_id, description, parts_cost, labor_cost, line_total)
           VALUES ($1, $2, $3, $4, $5)`,
          [estRes.rows[0].id, r.issue_name, r.parts_cost, r.labor_cost, line.toFixed(2)]
        );
      }

      await client.query(
        `INSERT INTO repair_appointments (repair_ticket_id, appointment_date, time_slot, status)
         VALUES ($1, $2, $3, 'scheduled')`,
        [ticket.id, b.appointmentDate, b.appointmentSlot]
      );

      await client.query(
        `INSERT INTO repair_status_history (repair_ticket_id, previous_status, new_status, changed_by, customer_note)
         VALUES ($1, NULL, 'requested', $2, 'Repair request submitted and appointment scheduled.')`,
        [ticket.id, req.user?.id ?? null]
      );

      if (b.photoUrls?.length) {
        for (const url of b.photoUrls) {
          await client.query(
            `INSERT INTO repair_photos (repair_ticket_id, url, photo_type, is_customer_visible, uploaded_by)
             VALUES ($1, $2, 'customer_upload', TRUE, $3)`,
            [ticket.id, url, req.user?.id ?? null]
          );
        }
      }

      return {
        ticketId: ticket.id,
        ticketNumber: ticket.ticket_number,
        initialEstimateTotal: initialTotal,
        estimatedTurnaroundHours: maxHours,
        appointmentDate: b.appointmentDate,
        appointmentSlot: b.appointmentSlot,
      };
    });

    await dispatchNotification({
      userId: req.user?.id ?? null,
      channel: 'email',
      recipient: b.customerEmail,
      subject: `Repair Ticket Confirmed — ${created.ticketNumber}`,
      body: `Your repair ticket ${created.ticketNumber} is scheduled for ${b.appointmentDate} (${b.appointmentSlot}).`,
      idempotencyKey: `repair_created:${created.ticketId}`,
    });

    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
});

repairsRouter.post(
  '/track',
  validateBody(
    z.object({
      ticketNumber: z.string().min(4).max(40).trim().transform((v) => v.toUpperCase()),
      verification: z.string().min(4).max(255).trim(),
    })
  ),
  async (req, res, next) => {
    try {
      const { ticketNumber, verification } = req.body;
      const { rows } = await pool.query(
        `SELECT rt.id, rt.ticket_number, rt.status, rt.service_method, rt.initial_estimate_total,
                rt.approved_total, rt.estimated_turnaround_hours, rt.warranty_days,
                rt.created_at, rt.completed_at,
                dm.name AS device_model, b.name AS brand_name,
                ra.appointment_date, ra.time_slot
         FROM repair_tickets rt
         JOIN device_models dm ON dm.id = rt.device_model_id
         JOIN brands b ON b.id = dm.brand_id
         LEFT JOIN repair_appointments ra ON ra.repair_ticket_id = rt.id
         WHERE rt.ticket_number = $1
           AND (LOWER(rt.customer_email) = LOWER($2) OR rt.customer_phone = $2)`,
        [ticketNumber, verification]
      );

      if (rows.length === 0) {
        throw new AppError(
          404,
          'TICKET_NOT_FOUND',
          'No repair ticket matched that ticket number and email/phone'
        );
      }

      const ticket = rows[0];
      const [historyRes, issuesRes, estimatesRes] = await Promise.all([
        pool.query(
          `SELECT previous_status, new_status, customer_note, created_at
           FROM repair_status_history
           WHERE repair_ticket_id = $1
           ORDER BY created_at ASC`,
          [ticket.id]
        ),
        pool.query(
          `SELECT ri.name FROM repair_ticket_issues rti
           JOIN repair_issues ri ON ri.id = rti.repair_issue_id
           WHERE rti.repair_ticket_id = $1`,
          [ticket.id]
        ),
        pool.query(
          `SELECT id, version, is_initial, parts_total, labor_total, service_fee, total_amount, status, notes, created_at
           FROM repair_estimates
           WHERE repair_ticket_id = $1
           ORDER BY version DESC`,
          [ticket.id]
        ),
      ]);

      return sendSuccess(res, {
        ...ticket,
        issues: issuesRes.rows.map((r) => r.name),
        timeline: historyRes.rows,
        estimates: estimatesRes.rows,
      });
    } catch (err) {
      return next(err);
    }
  }
);

repairsRouter.get('/my', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT rt.id, rt.ticket_number, rt.status, rt.service_method, rt.initial_estimate_total,
              rt.approved_total, rt.warranty_days, rt.created_at, rt.completed_at,
              dm.name AS device_model, b.name AS brand_name,
              ra.appointment_date, ra.time_slot,
              (SELECT json_build_object('id', re.id, 'total_amount', re.total_amount, 'notes', re.notes)
               FROM repair_estimates re
               WHERE re.repair_ticket_id = rt.id AND re.status = 'pending' AND re.is_initial = FALSE
               ORDER BY re.version DESC LIMIT 1) AS pending_estimate
       FROM repair_tickets rt
       JOIN device_models dm ON dm.id = rt.device_model_id
       JOIN brands b ON b.id = dm.brand_id
       LEFT JOIN repair_appointments ra ON ra.repair_ticket_id = rt.id
       WHERE rt.user_id = $1
       ORDER BY rt.created_at DESC`,
      [req.user!.id]
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

repairsRouter.post(
  '/my/:ticketId/estimates/:estimateId/decision',
  requireAuth,
  validateBody(z.object({ decision: z.enum(['approved', 'rejected']) })),
  async (req, res, next) => {
    try {
      const { ticketId, estimateId } = req.params;
      const { decision } = req.body;

      await withTransaction(async (client) => {
        const ticketRes = await client.query<{ id: string; status: string }>(
          'SELECT id, status FROM repair_tickets WHERE id = $1 AND user_id = $2 FOR UPDATE',
          [ticketId, req.user!.id]
        );
        if (ticketRes.rows.length === 0) {
          throw new AppError(404, 'TICKET_NOT_FOUND', 'Repair ticket not found');
        }

        const estRes = await client.query<{ id: string; total_amount: string; status: string }>(
          'SELECT id, total_amount, status FROM repair_estimates WHERE id = $1 AND repair_ticket_id = $2 FOR UPDATE',
          [estimateId, ticketId]
        );
        if (estRes.rows.length === 0 || estRes.rows[0].status !== 'pending') {
          throw new AppError(400, 'INVALID_ESTIMATE', 'Estimate is not pending approval');
        }

        await client.query(
          'UPDATE repair_estimates SET status = $1, decided_at = NOW() WHERE id = $2',
          [decision, estimateId]
        );

        const nextStatus = decision === 'approved' ? 'in_repair' : 'cancelled';
        await client.query(
          `UPDATE repair_tickets
           SET status = $1,
               approved_total = CASE WHEN $2 = 'approved' THEN $3::numeric ELSE approved_total END,
               updated_at = NOW()
           WHERE id = $4`,
          [nextStatus, decision, estRes.rows[0].total_amount, ticketId]
        );

        await client.query(
          `INSERT INTO repair_status_history (repair_ticket_id, previous_status, new_status, changed_by, customer_note)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            ticketId,
            ticketRes.rows[0].status,
            nextStatus,
            req.user!.id,
            decision === 'approved'
              ? 'Customer approved revised quotation.'
              : 'Customer declined revised quotation.',
          ]
        );
      });

      return sendSuccess(res, { decision });
    } catch (err) {
      return next(err);
    }
  }
);
