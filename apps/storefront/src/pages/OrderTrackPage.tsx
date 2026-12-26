import React, { useState } from 'react';
import { Search, Package } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface TrackedOrder {
  order_number: string;
  status: string;
  delivery_method: string;
  total_amount: string;
  created_at: string;
  items: Array<{
    id: string;
    product_name: string;
    sku: string;
    variant_label: string;
    quantity: number;
    line_total: string;
    warranty_months: number;
  }>;
  shipments: Array<{ carrier: string | null; tracking_number: string | null; status: string }>;
}

export function OrderTrackPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<TrackedOrder>('/orders/track', {
        method: 'POST',
        body: JSON.stringify({ orderNumber, email }),
      });
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Track Your Order</h1>
        <p className="text-sm text-muted-foreground">
          Enter your Order Number and checkout email to view status, warranty, and delivery tracking.
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleTrack} className="grid sm:grid-cols-3 gap-3">
            <Input
              required
              placeholder="Order # (e.g. ORD-...)"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
            />
            <Input
              required
              type="email"
              placeholder="Checkout Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" disabled={loading}>
              <Search className="h-4 w-4" />
              {loading ? 'Checking...' : 'Track Order'}
            </Button>
          </form>
          {error && <p className="text-sm text-destructive mt-3">{error}</p>}
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardContent className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
              <div className="flex items-center gap-3">
                <Package className="h-6 w-6 text-primary" />
                <div>
                  <p className="text-xs text-muted-foreground">Order {result.order_number}</p>
                  <p className="font-bold text-lg tabular-nums">{formatCurrency(result.total_amount)}</p>
                </div>
              </div>
              <Badge>{result.status.replace(/_/g, ' ')}</Badge>
            </div>

            {result.shipments[0]?.tracking_number && (
              <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-950">
                <strong>Shipment Tracking:</strong> {result.shipments[0].carrier || 'Courier'} —{' '}
                <span className="font-mono">{result.shipments[0].tracking_number}</span>
              </div>
            )}

            <div className="divide-y text-sm">
              {result.items.map((i) => (
                <div key={i.id} className="py-2.5 flex justify-between gap-2">
                  <div>
                    <p className="font-medium">{i.quantity}× {i.product_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {i.variant_label} · SKU: {i.sku} · {i.warranty_months}-mo warranty
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatCurrency(i.line_total)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
