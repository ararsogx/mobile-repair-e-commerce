import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ORDER_STATUSES } from '@mobile-commerce/shared';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function OrdersPage() {
  const queryClient = useQueryClient();
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);
  const { data: orders } = useQuery({
    queryKey: ['admin', 'orders'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            order_number: string;
            customer_name: string;
            customer_email: string;
            status: string;
            payment_provider: string | null;
            payment_status: string | null;
            payment_reference: string | null;
            payment_receipt_url: string | null;
            total_amount: string;
            created_at: string;
          }>
        >('/admin/orders')
      ).data,
  });

  async function verifyManualPayment(orderId: string, existingRef: string | null) {
    const ref = existingRef || window.prompt('Enter Telebirr Transaction Reference to verify:') || '';
    if (!ref.trim()) return;
    await apiRequest(`/admin/orders/${orderId}/verify-manual-payment`, {
      method: 'POST',
      body: JSON.stringify({ transactionReference: ref.trim() }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
  }

  async function updateStatus(orderId: string, status: string) {
    let trackingNumber: string | undefined;
    let carrier: string | undefined;
    if (status === 'shipped') {
      carrier = window.prompt('Carrier name (optional):') || undefined;
      trackingNumber = window.prompt('Tracking number (optional):') || undefined;
    }
    await apiRequest(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, carrier, trackingNumber }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
  }

  async function refundOrder(orderId: string) {
    const reason = window.prompt('Enter refund reason:');
    if (!reason || reason.trim().length < 3) return;
    await apiRequest(`/admin/orders/${orderId}/refund`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason.trim() }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Orders Management</h1>
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">Order #</th>
                <th className="p-3 font-medium">Customer</th>
                <th className="p-3 font-medium">Total</th>
                <th className="p-3 font-medium">Payment</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(orders || []).map((o) => (
                <tr key={o.id}>
                  <td className="p-3 font-mono text-xs font-medium">{o.order_number}</td>
                  <td className="p-3">
                    <div>{o.customer_name}</div>
                    <div className="text-xs text-muted-foreground">{o.customer_email}</div>
                  </td>
                  <td className="p-3 font-semibold">{formatCurrency(o.total_amount)}</td>
                  <td className="p-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{o.payment_status || 'pending'}</Badge>
                        {o.payment_provider && (
                          <span className="text-[11px] font-medium uppercase text-muted-foreground">
                            {o.payment_provider.replace('_manual', '')}
                          </span>
                        )}
                      </div>
                      {o.payment_reference && (
                        <div className="text-[11px] font-mono text-muted-foreground">{o.payment_reference}</div>
                      )}
                      {o.payment_receipt_url && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setPreviewReceipt(o.payment_receipt_url)}
                          className="h-6 px-2 text-[11px] text-primary block"
                        >
                          View Receipt
                        </Button>
                      )}
                      {o.status === 'awaiting_payment' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => verifyManualPayment(o.id, o.payment_reference)}
                          className="h-7 text-[11px] block"
                        >
                          Verify Payment
                        </Button>
                      )}
                    </div>
                  </td>
                  <td className="p-3"><Badge>{o.status}</Badge></td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <select
                        value={o.status}
                        onChange={(e) => updateStatus(o.id, e.target.value)}
                        className="h-8 rounded-md border bg-card px-2 text-xs"
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      {o.payment_status === 'paid' && o.status !== 'refunded' && (
                        <Button size="sm" variant="destructive" onClick={() => refundOrder(o.id)} className="h-8 text-xs">
                          Refund
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setPreviewReceipt(null)}
        >
          <div
            className="bg-card rounded-xl max-w-lg w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">Customer Telebirr Receipt</h2>
              <Button size="sm" variant="outline" onClick={() => setPreviewReceipt(null)}>
                Close
              </Button>
            </div>
            <img
              src={previewReceipt}
              alt="Customer payment receipt"
              className="w-full max-h-[70vh] object-contain rounded-lg border"
            />
          </div>
        </div>
      )}
    </div>
  );
}
