import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiRequest } from '@/services/api';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface OverviewResponse {
  sales: {
    total_orders: number;
    pending_orders: number;
    completed_orders: number;
    total_revenue: string;
  };
  catalog: {
    total_products: number;
    low_stock_count: number;
  };
  repairs: {
    active_repairs: number;
    completed_repairs: number;
    pending_repairs: number;
    repair_revenue: string;
  };
  salesTrend: Array<{ day: string; orders_count: number; revenue: string }>;
  recentOrders: Array<{ id: string; order_number: string; customer_name: string; status: string; total_amount: string }>;
  recentRepairs: Array<{ id: string; ticket_number: string; customer_name: string; status: string; device_model: string }>;
}

interface TechnicianSummaryResponse {
  specialization: string;
  stats: {
    active_assigned: number;
    completed_assigned: number;
    diagnosing_count: number;
  };
  assignedTickets: Array<{
    id: string;
    ticket_number: string;
    customer_name: string;
    status: string;
    device_model: string;
    brand_name: string;
    appointment_date: string | null;
    time_slot: string | null;
  }>;
}

export function OverviewPage() {
  const { hasRole } = useAdminAuth();
  const isManagerOrAdmin = hasRole('super_admin', 'store_manager', 'repair_manager');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: async () => (await apiRequest<OverviewResponse>('/admin/analytics/overview')).data,
    enabled: isManagerOrAdmin,
  });

  const { data: techData, isLoading: techLoading } = useQuery({
    queryKey: ['admin', 'technician-summary'],
    queryFn: async () => (await apiRequest<TechnicianSummaryResponse>('/admin/technician/my-summary')).data,
    enabled: !isManagerOrAdmin,
  });

  if (!isManagerOrAdmin) {
    if (techLoading) return <div className="text-sm text-muted-foreground">Loading Technician Workbench...</div>;
    if (!techData) return null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Technician Workbench</h1>
            <p className="text-sm text-muted-foreground">{techData.specialization}</p>
          </div>
          <Link to="/repairs"><Button>Open Repair Queue</Button></Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">My Active Repairs</p><p className="text-2xl font-bold mt-1">{techData.stats.active_assigned}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">In Diagnosis</p><p className="text-2xl font-bold mt-1">{techData.stats.diagnosing_count}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Completed by Me</p><p className="text-2xl font-bold mt-1">{techData.stats.completed_assigned}</p></CardContent></Card>
        </div>

        <Card>
          <CardHeader><CardTitle>My Assigned Repair Queue</CardTitle></CardHeader>
          <CardContent className="divide-y">
            {techData.assignedTickets.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">No active tickets assigned to you right now.</p>
            ) : (
              techData.assignedTickets.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium font-mono text-xs">{t.ticket_number} · {t.brand_name} {t.device_model}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.customer_name} {t.appointment_date ? `· ${t.appointment_date.slice(0, 10)} (${t.time_slot})` : ''}
                    </p>
                  </div>
                  <Badge>{t.status.replace(/_/g, ' ')}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading live metrics...</div>;
  if (!data) return null;

  const kpis = [
    { label: 'Total E-Commerce Revenue', value: formatCurrency(data.sales.total_revenue) },
    { label: 'Orders (Pending / Total)', value: `${data.sales.pending_orders} / ${data.sales.total_orders}` },
    { label: 'Active Repairs (Pending)', value: `${data.repairs.active_repairs} (${data.repairs.pending_repairs} new)` },
    { label: 'Low Stock Variants', value: String(data.catalog.low_stock_count) },
  ];

  const chartData = data.salesTrend.map((d) => ({
    day: d.day,
    revenue: Number(d.revenue),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Business Overview</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
              <p className="text-2xl font-bold mt-1">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>14-Day Sales Revenue Trend</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
              No completed sales data in the last 14 days yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="#2563eb" fill="#93c5fd" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Recent Orders</CardTitle></CardHeader>
          <CardContent className="divide-y">
            {data.recentOrders.map((o) => (
              <div key={o.id} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium">{o.order_number}</p>
                  <p className="text-xs text-muted-foreground">{o.customer_name}</p>
                </div>
                <div className="text-right space-y-1">
                  <p className="font-semibold">{formatCurrency(o.total_amount)}</p>
                  <Badge variant="outline">{o.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent Repair Tickets</CardTitle></CardHeader>
          <CardContent className="divide-y">
            {data.recentRepairs.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium">{r.ticket_number} · {r.device_model}</p>
                  <p className="text-xs text-muted-foreground">{r.customer_name}</p>
                </div>
                <Badge>{r.status.replace(/_/g, ' ')}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
