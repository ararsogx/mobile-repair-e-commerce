import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [companyName, setCompanyName] = useState('NilePixel Mobile Repair');
  const [tagline, setTagline] = useState('Certified Devices & Precision Repairs');
  const [announcement, setAnnouncement] = useState(
    'Free diagnostic check with every booked repair · Same-day screen & battery service available'
  );
  const [supportEmail, setSupportEmail] = useState('support@nilepixel.et');
  const [supportPhone, setSupportPhone] = useState('+251 900 000 000');
  const [address, setAddress] = useState('Addis Ababa, Ethiopia');
  const [hours, setHours] = useState('Mon–Sat: 9:00 AM – 7:00 PM');
  const [currency, setCurrency] = useState('ETB');
  const [logoUrl, setLogoUrl] = useState('');
  const [saved, setSaved] = useState(false);

  const { data } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () =>
      (await apiRequest<Array<{ key: string; value: Record<string, string> }>>('/admin/settings')).data,
  });

  useEffect(() => {
    const b = data?.find((s) => s.key === 'branding')?.value;
    if (b) {
      if (b.companyName) setCompanyName(b.companyName);
      if (b.tagline) setTagline(b.tagline);
      if (b.announcement) setAnnouncement(b.announcement);
      if (b.supportEmail) setSupportEmail(b.supportEmail);
      if (b.supportPhone) setSupportPhone(b.supportPhone);
      if (b.address) setAddress(b.address);
      if (b.hours) setHours(b.hours);
      if (b.currency) setCurrency(b.currency);
      if (b.logoUrl !== undefined) setLogoUrl(b.logoUrl);
    }
  }, [data]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/admin/settings/branding', {
      method: 'PUT',
      body: JSON.stringify({
        value: {
          companyName,
          tagline,
          announcement,
          supportEmail,
          supportPhone,
          address,
          hours,
          currency,
          logoUrl,
        },
      }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-2xl font-bold">Business Branding &amp; Settings</h1>
      <Card>
        <CardHeader>
          <CardTitle>Storefront Identity (Live on Website)</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Company Name</label>
              <Input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Tagline</label>
              <Input required value={tagline} onChange={(e) => setTagline(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Logo Image URL (Optional)</label>
              <Input placeholder="https://..." value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Announcement Text</label>
              <Input value={announcement} onChange={(e) => setAnnouncement(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Support Email</label>
              <Input required type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Support Phone</label>
              <Input required value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Business Address</label>
              <Input required value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Opening Hours</label>
              <Input required value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Currency Code</label>
              <Input required value={currency} onChange={(e) => setCurrency(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex items-center gap-3 pt-2">
              <Button type="submit">Save Branding</Button>
              {saved && <p className="text-xs text-emerald-700 font-medium">Saved! Storefront updated.</p>}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
