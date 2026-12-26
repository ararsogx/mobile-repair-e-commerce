import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface PriceRow {
  id: string;
  brand_name: string;
  device_model: string;
  issue_name: string;
  parts_cost: string;
  labor_cost: string;
  service_fee: string;
  estimated_hours: number;
  warranty_days: number;
  is_available: boolean;
}

export function RepairPricingPage() {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [parts, setParts] = useState('');
  const [labor, setLabor] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [brandId, setBrandId] = useState('');
  const [newModelName, setNewModelName] = useState('');
  const [newIssueName, setNewIssueName] = useState('');

  const [priceModelId, setPriceModelId] = useState('');
  const [priceIssueId, setPriceIssueId] = useState('');
  const [priceParts, setPriceParts] = useState('');
  const [priceLabor, setPriceLabor] = useState('');

  const { data: prices } = useQuery({
    queryKey: ['admin', 'repair-prices'],
    queryFn: async () => (await apiRequest<PriceRow[]>('/admin/repair-prices')).data,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await apiRequest<Array<{ id: string; name: string }>>('/brands?purpose=repairs')).data,
  });

  const { data: models } = useQuery({
    queryKey: ['repair-models'],
    queryFn: async () => (await apiRequest<Array<{ id: string; name: string; brand_name: string }>>('/repairs/models')).data,
  });

  const { data: issues } = useQuery({
    queryKey: ['repair-issues'],
    queryFn: async () => (await apiRequest<Array<{ id: string; name: string }>>('/repairs/issues')).data,
  });

  function startEdit(p: PriceRow) {
    setEditingId(p.id);
    setParts(p.parts_cost);
    setLabor(p.labor_cost);
  }

  async function saveEdit(p: PriceRow) {
    await apiRequest(`/admin/repair-prices/${p.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        partsCost: Number(parts),
        laborCost: Number(labor),
        serviceFee: Number(p.service_fee),
        estimatedHours: p.estimated_hours,
        warrantyDays: p.warranty_days,
        isAvailable: p.is_available,
      }),
    });
    setEditingId(null);
    queryClient.invalidateQueries({ queryKey: ['admin', 'repair-prices'] });
  }

  async function handleAddModel(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/admin/device-models', {
      method: 'POST',
      body: JSON.stringify({ brandId, name: newModelName }),
    });
    setNewModelName('');
    queryClient.invalidateQueries({ queryKey: ['repair-models'] });
  }

  async function handleAddIssue(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/admin/repair-issues', {
      method: 'POST',
      body: JSON.stringify({ name: newIssueName }),
    });
    setNewIssueName('');
    queryClient.invalidateQueries({ queryKey: ['repair-issues'] });
  }

  async function handleAddPrice(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/admin/repair-prices', {
      method: 'POST',
      body: JSON.stringify({
        deviceModelId: priceModelId,
        repairIssueId: priceIssueId,
        partsCost: Number(priceParts),
        laborCost: Number(priceLabor),
      }),
    });
    setPriceParts('');
    setPriceLabor('');
    queryClient.invalidateQueries({ queryKey: ['admin', 'repair-prices'] });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Repair Models, Issues &amp; Pricing</h1>
        <Button onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Close Setup' : '+ Add Model / Issue / Price'}
        </Button>
      </div>

      {showAdd && (
        <div className="grid lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader><CardTitle>Add Device Model</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleAddModel} className="space-y-2.5">
                <select required value={brandId} onChange={(e) => setBrandId(e.target.value)} className="w-full h-10 rounded-md border px-3 text-sm bg-card">
                  <option value="">Select Brand</option>
                  {(brands || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <Input required placeholder="Model Name (e.g. iPhone 16 Pro)" value={newModelName} onChange={(e) => setNewModelName(e.target.value)} />
                <Button type="submit" className="w-full">Add Model</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Add Repair Issue</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleAddIssue} className="space-y-2.5">
                <Input required placeholder="Issue Name (e.g. Speaker Repair)" value={newIssueName} onChange={(e) => setNewIssueName(e.target.value)} />
                <Button type="submit" className="w-full">Add Issue</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Set Repair Price</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleAddPrice} className="space-y-2.5">
                <select required value={priceModelId} onChange={(e) => setPriceModelId(e.target.value)} className="w-full h-10 rounded-md border px-3 text-sm bg-card">
                  <option value="">Select Model</option>
                  {(models || []).map((m) => <option key={m.id} value={m.id}>{m.brand_name} {m.name}</option>)}
                </select>
                <select required value={priceIssueId} onChange={(e) => setPriceIssueId(e.target.value)} className="w-full h-10 rounded-md border px-3 text-sm bg-card">
                  <option value="">Select Issue</option>
                  {(issues || []).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <Input required type="number" step="0.01" placeholder="Parts" value={priceParts} onChange={(e) => setPriceParts(e.target.value)} />
                  <Input required type="number" step="0.01" placeholder="Labor" value={priceLabor} onChange={(e) => setPriceLabor(e.target.value)} />
                </div>
                <Button type="submit" className="w-full">Save Price</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">Device Model</th>
                <th className="p-3 font-medium">Repair Issue</th>
                <th className="p-3 font-medium">Parts Cost</th>
                <th className="p-3 font-medium">Labor Cost</th>
                <th className="p-3 font-medium">Service Fee</th>
                <th className="p-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(prices || []).map((p) => (
                <tr key={p.id}>
                  <td className="p-3 font-medium">{p.brand_name} {p.device_model}</td>
                  <td className="p-3">{p.issue_name}</td>
                  <td className="p-3">
                    {editingId === p.id ? (
                      <Input type="number" value={parts} onChange={(e) => setParts(e.target.value)} className="h-8 w-24" />
                    ) : (
                      formatCurrency(p.parts_cost)
                    )}
                  </td>
                  <td className="p-3">
                    {editingId === p.id ? (
                      <Input type="number" value={labor} onChange={(e) => setLabor(e.target.value)} className="h-8 w-24" />
                    ) : (
                      formatCurrency(p.labor_cost)
                    )}
                  </td>
                  <td className="p-3">{formatCurrency(p.service_fee)}</td>
                  <td className="p-3">
                    {editingId === p.id ? (
                      <Button size="sm" onClick={() => saveEdit(p)}>Save</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => startEdit(p)}>Edit</Button>
                    )}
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
