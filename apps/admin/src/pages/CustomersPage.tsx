import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function CustomersPage() {
  const queryClient = useQueryClient();
  const { data: customers } = useQuery({
    queryKey: ['admin', 'customers'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            email: string;
            first_name: string;
            last_name: string;
            phone: string | null;
            is_active: boolean;
            orders_count: number;
            repairs_count: number;
            created_at: string;
          }>
        >('/admin/customers')
      ).data,
  });

  async function toggleStatus(id: string, isActive: boolean) {
    await apiRequest(`/admin/customers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !isActive }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'customers'] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Customers</h1>
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">Customer</th>
                <th className="p-3 font-medium">Contact</th>
                <th className="p-3 font-medium">Orders</th>
                <th className="p-3 font-medium">Repairs</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(customers || []).map((c) => (
                <tr key={c.id}>
                  <td className="p-3 font-medium">{c.first_name} {c.last_name}</td>
                  <td className="p-3">
                    <div>{c.email}</div>
                    {c.phone && <div className="text-xs text-muted-foreground">{c.phone}</div>}
                  </td>
                  <td className="p-3">{c.orders_count}</td>
                  <td className="p-3">{c.repairs_count}</td>
                  <td className="p-3">
                    <Badge variant={c.is_active ? 'success' : 'destructive'}>
                      {c.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </td>
                  <td className="p-3">
                    <Button size="sm" variant="outline" onClick={() => toggleStatus(c.id, c.is_active)}>
                      {c.is_active ? 'Disable' : 'Activate'}
                    </Button>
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
