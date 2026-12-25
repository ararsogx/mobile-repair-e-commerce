import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';

export function SettingsPage() {
  const [companyName, setCompanyName] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [saved, setSaved] = useState(false);

  const { data } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () =>
      (await apiRequest<Array<{ key: string; value: Record<string, string> }>>('/admin/settings')).data,
  });

  useEffect(() => {
    const branding = data?.find((s) => s.key === 'branding')?.value;
    if (branding) {
      setCompanyName(branding.companyName || '');
      setSupportEmail(branding.supportEmail || '');
      setCurrency(branding.currency || 'USD');
    }
  }, [data]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/admin/settings/branding', {
      method: 'PUT',
      body: JSON.stringify({ value: { companyName, supportEmail, currency } }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold">Business Settings</h1>
      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Company Name</label>
              <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Support Email</label>
              <Input value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Currency Code</label>
              <Input value={currency} onChange={(e) => setCurrency(e.target.value)} />
            </div>
            <Button type="submit">Save Configuration</Button>
            {saved && <p className="text-xs text-emerald-700">Settings saved to PostgreSQL.</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
