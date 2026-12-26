import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function AppointmentsPage() {
  const queryClient = useQueryClient();
  const { data: appointments } = useQuery({
    queryKey: ['admin', 'appointments'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            ticket_number: string;
            customer_name: string;
            customer_phone: string;
            device_model: string;
            appointment_date: string;
            time_slot: string;
            status: string;
          }>
        >('/admin/appointments')
      ).data,
  });

  async function updateAppointment(id: string, status: string) {
    await apiRequest(`/admin/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'appointments'] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Repair Appointments</h1>
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">Date &amp; Slot</th>
                <th className="p-3 font-medium">Ticket #</th>
                <th className="p-3 font-medium">Customer</th>
                <th className="p-3 font-medium">Device</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(appointments || []).map((a) => (
                <tr key={a.id}>
                  <td className="p-3 font-medium">{a.appointment_date.slice(0, 10)} · {a.time_slot}</td>
                  <td className="p-3 font-mono text-xs">{a.ticket_number}</td>
                  <td className="p-3">{a.customer_name} ({a.customer_phone})</td>
                  <td className="p-3">{a.device_model}</td>
                  <td className="p-3"><Badge variant="outline">{a.status}</Badge></td>
                  <td className="p-3">
                    <select
                      value={a.status}
                      onChange={(e) => updateAppointment(a.id, e.target.value)}
                      className="h-8 rounded-md border bg-card px-2 text-xs"
                    >
                      {['scheduled', 'confirmed', 'rescheduled', 'completed', 'cancelled'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
