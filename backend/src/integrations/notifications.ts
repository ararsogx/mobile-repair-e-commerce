import { pool } from '../database/pool.js';
import { env } from '../config/env.js';

export interface NotificationInput {
  userId?: string | null;
  channel: 'in_app' | 'email' | 'sms';
  recipient: string;
  subject?: string;
  body: string;
  idempotencyKey?: string;
}

export async function dispatchNotification(input: NotificationInput): Promise<void> {
  const status = input.channel === 'in_app' ? 'sent' : env.SMTP_HOST ? 'queued' : 'queued';

  await pool.query(
    `INSERT INTO notifications (user_id, channel, recipient, subject, body, status, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      input.userId ?? null,
      input.channel,
      input.recipient,
      input.subject ?? null,
      input.body,
      status,
      input.idempotencyKey ?? null,
    ]
  );
}
