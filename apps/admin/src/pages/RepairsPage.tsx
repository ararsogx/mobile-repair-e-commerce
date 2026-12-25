import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { REPAIR_TRANSITIONS, type RepairStatus } from '@mobile-commerce/shared';
import { apiRequest } from '@/services/api';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function RepairsPage() {
  const { hasRole } = useAdminAuth();
  const canAssign = hasRole('super_admin', 'repair_manager');
  const queryClient = useQueryClient();
  const [quoteTicketId, setQuoteTicketId] = useState<string | null>(null);
  const [partsTotal, setPartsTotal] = useState('');
  const [laborTotal, setLaborTotal] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');

  const { data: tickets } = useQuery({
    queryKey: ['admin', 'repairs'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            ticket_number: string;
            customer_name: string;
            device_model: string;
            brand_name: string;
            status: RepairStatus;
            initial_estimate_total: string;
            assigned_technician_id: string | null;
          }>
        >('/admin/repairs')
      ).data,
  });

  const { data: technicians } = useQuery({
    queryKey: ['admin', 'technicians'],
    queryFn: async () =>
      (
        await apiRequest<Array<{ id: string; first_name: string; last_name: string }>>(
          '/admin/technicians'
        )
      ).data,
    enabled: canAssign,
  });

  async function assignTech(ticketId: string, technicianId: string) {
    if (!technicianId) return;
    await apiRequest(`/admin/repairs/${ticketId}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ technicianId }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'repairs'] });
  }

  async function transitionStatus(ticketId: string, status: string) {
    if (!status) return;
    await apiRequest(`/admin/repairs/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'repairs'] });
  }

  async function sendRevisedQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!quoteTicketId) return;
    await apiRequest(`/admin/repairs/${quoteTicketId}/estimates`, {
      method: 'POST',
      body: JSON.stringify({
        partsTotal: Number(partsTotal),
        laborTotal: Number(laborTotal),
        serviceFee: 0,
        notes: quoteNotes,
      }),
    });
    setQuoteTicketId(null);
    setPartsTotal('');
    setLaborTotal('');
    setQuoteNotes('');
    queryClient.invalidateQueries({ queryKey: ['admin', 'repairs'] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Repair Tickets</h1>

      {quoteTicketId && (
        <Card>
          <CardHeader><CardTitle>Send Revised Quotation for Customer Approval</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={sendRevisedQuote} className="grid sm:grid-cols-3 gap-3">
              <Input required type="number" step="0.01" placeholder="Parts Cost (ETB)" value={partsTotal} onChange={(e) => setPartsTotal(e.target.value)} />
              <Input required type="number" step="0.01" placeholder="Labor Cost (ETB)" value={laborTotal} onChange={(e) => setLaborTotal(e.target.value)} />
              <Input required placeholder="Diagnosis & reason" value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} />
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit">Send Quote to Customer</Button>
                <Button type="button" variant="outline" onClick={() => setQuoteTicketId(null)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[740px] text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">Ticket #</th>
                <th className="p-3 font-medium">Device &amp; Customer</th>
                <th className="p-3 font-medium">Estimate</th>
                <th className="p-3 font-medium">Technician</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(tickets || []).map((t) => {
                const nextAllowed = REPAIR_TRANSITIONS[t.status] || [];
                return (
                  <tr key={t.id}>
                    <td className="p-3 font-mono text-xs font-medium">{t.ticket_number}</td>
                    <td className="p-3">
                      <div className="font-medium">{t.brand_name} {t.device_model}</div>
                      <div className="text-xs text-muted-foreground">{t.customer_name}</div>
                    </td>
                    <td className="p-3">{formatCurrency(t.initial_estimate_total)}</td>
                    <td className="p-3">
                      {canAssign ? (
                        <select
                          value={t.assigned_technician_id || ''}
                          onChange={(e) => assignTech(t.id, e.target.value)}
                          className="h-8 rounded-md border bg-card px-2 text-xs"
                        >
                          <option value="">Unassigned</option>
                          {(technicians || []).map((tech) => (
                            <option key={tech.id} value={tech.id}>
                              {tech.first_name} {tech.last_name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-muted-foreground">Assigned to you</span>
                      )}
                    </td>
                    <td className="p-3"><Badge>{t.status.replace(/_/g, ' ')}</Badge></td>
                    <td className="p-3 flex items-center gap-2">
                      {nextAllowed.length > 0 && (
                        <select
                          defaultValue=""
                          onChange={(e) => transitionStatus(t.id, e.target.value)}
                          className="h-8 rounded-md border bg-card px-2 text-xs"
                        >
                          <option value="">Move to...</option>
                          {nextAllowed.map((s) => (
                            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                          ))}
                        </select>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setQuoteTicketId(t.id)}>
                        Revise Quote
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
