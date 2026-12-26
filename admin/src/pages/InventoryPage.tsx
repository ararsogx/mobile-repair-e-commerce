import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function InventoryPage() {
  const queryClient = useQueryClient();
  const [deltas, setDeltas] = useState<Record<string, string>>({});

  const { data: movements } = useQuery({
    queryKey: ['admin', 'inventory-movements'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            sku: string;
            product_name: string;
            movement_type: string;
            quantity_delta: number;
            note: string | null;
            actor_email: string | null;
            created_at: string;
          }>
        >('/admin/inventory/movements')
      ).data,
  });

  const { data: items } = useQuery({
    queryKey: ['admin', 'inventory'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            variant_id: string;
            sku: string;
            product_name: string;
            storage: string | null;
            color: string | null;
            quantity_on_hand: number;
            quantity_reserved: number;
            available: number;
            low_stock_threshold: number;
          }>
        >('/admin/inventory')
      ).data,
  });

  async function handleRestock(variantId: string) {
    const delta = Number(deltas[variantId] || '0');
    if (!delta) return;
    await apiRequest(`/admin/inventory/${variantId}/adjust`, {
      method: 'POST',
      body: JSON.stringify({ delta, type: delta > 0 ? 'restock' : 'adjustment', note: 'Admin stock adjustment' }),
    });
    setDeltas((prev) => ({ ...prev, [variantId]: '' }));
    queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'inventory-movements'] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Inventory &amp; Stock Control</h1>
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">SKU</th>
                <th className="p-3 font-medium">Product / Variant</th>
                <th className="p-3 font-medium">On Hand</th>
                <th className="p-3 font-medium">Reserved</th>
                <th className="p-3 font-medium">Available</th>
                <th className="p-3 font-medium">Adjust Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(items || []).map((i) => (
                <tr key={i.variant_id}>
                  <td className="p-3 font-mono text-xs">{i.sku}</td>
                  <td className="p-3">
                    <div className="font-medium">{i.product_name}</div>
                    <div className="text-xs text-muted-foreground">{[i.storage, i.color].filter(Boolean).join(' / ')}</div>
                  </td>
                  <td className="p-3">{i.quantity_on_hand}</td>
                  <td className="p-3">{i.quantity_reserved}</td>
                  <td className="p-3">
                    <Badge variant={i.available <= i.low_stock_threshold ? 'destructive' : 'success'}>
                      {i.available}
                    </Badge>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2 max-w-[180px]">
                      <Input
                        type="number"
                        placeholder="+/- qty"
                        value={deltas[i.variant_id] || ''}
                        onChange={(e) => setDeltas((p) => ({ ...p, [i.variant_id]: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Button size="sm" onClick={() => handleRestock(i.variant_id)}>Save</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recent Stock Movements</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">SKU</th>
                <th className="p-3 font-medium">Product</th>
                <th className="p-3 font-medium">Type</th>
                <th className="p-3 font-medium">Delta</th>
                <th className="p-3 font-medium">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(movements || []).map((m) => (
                <tr key={m.id}>
                  <td className="p-3 font-mono text-xs">{m.sku}</td>
                  <td className="p-3">{m.product_name}</td>
                  <td className="p-3 capitalize">{m.movement_type}</td>
                  <td className="p-3 font-semibold">{m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}</td>
                  <td className="p-3 text-xs text-muted-foreground">{m.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
