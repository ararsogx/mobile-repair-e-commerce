import React, { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Wrench, MapPin, User, Bell, Trash2, Printer } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type TabKey = 'overview' | 'addresses' | 'profile';

export function CustomerDashboardPage() {
  const { user, isLoading, logout, refetch } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  // Address form
  const [label, setLabel] = useState('Home');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('Addis Ababa');
  const [country, setCountry] = useState('Ethiopia');

  // Profile form
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);

  const { data: orderDetail } = useQuery({
    queryKey: ['customer', 'order-detail', selectedOrderNumber],
    queryFn: async () =>
      (
        await apiRequest<{
          order_number: string;
          status: string;
          subtotal: string;
          shipping_fee: string;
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
        }>(`/orders/my/${selectedOrderNumber}`)
      ).data,
    enabled: Boolean(user && selectedOrderNumber),
  });

  const { data: overview } = useQuery({
    queryKey: ['customer', 'overview'],
    queryFn: async () =>
      (
        await apiRequest<{
          recentOrders: Array<{ id: string; order_number: string; status: string; total_amount: string; created_at: string }>;
          activeRepairs: Array<{ id: string; ticket_number: string; status: string; device_model: string; brand_name: string; initial_estimate_total: string }>;
          notifications: Array<{ id: string; subject: string | null; body: string; created_at: string }>;
        }>('/customers/overview')
      ).data,
    enabled: Boolean(user),
  });

  const { data: addresses } = useQuery({
    queryKey: ['customer', 'addresses'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            label: string;
            recipient_name: string;
            phone: string;
            line1: string;
            city: string;
            country: string;
          }>
        >('/customers/addresses')
      ).data,
    enabled: Boolean(user && activeTab === 'addresses'),
  });

  if (isLoading) return <div className="max-w-6xl mx-auto px-4 py-12 text-sm">Loading account...</div>;
  if (!user) return <Navigate to="/login" replace />;

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/customers/addresses', {
      method: 'POST',
      body: JSON.stringify({ label, recipientName, phone, line1, city, country }),
    });
    setRecipientName('');
    setPhone('');
    setLine1('');
    queryClient.invalidateQueries({ queryKey: ['customer', 'addresses'] });
  }

  async function handleDeleteAddress(id: string) {
    await apiRequest(`/customers/addresses/${id}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['customer', 'addresses'] });
  }

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/customers/profile', {
      method: 'PATCH',
      body: JSON.stringify({ firstName, lastName, phone: profilePhone || null }),
    });
    setProfileMsg('Profile updated.');
    refetch();
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Welcome, {user.firstName}</h1>
          <p className="text-sm text-muted-foreground">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/repairs/book"><Button size="sm">Book Repair</Button></Link>
          <Button variant="outline" size="sm" onClick={() => logout()}>Sign Out</Button>
        </div>
      </div>

      {/* Responsive Tab Strip */}
      <div className="flex gap-2 overflow-x-auto pb-1 border-b">
        {[
          { key: 'overview', label: 'Overview', icon: Package },
          { key: 'addresses', label: 'Saved Addresses', icon: MapPin },
          { key: 'profile', label: 'Profile Settings', icon: User },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key as TabKey)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-base flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" /> Recent Orders
                  </h2>
                  <Link to="/catalog" className="text-xs text-primary hover:underline">Shop more</Link>
                </div>
                {!overview?.recentOrders.length ? (
                  <p className="text-sm text-muted-foreground">No orders placed yet.</p>
                ) : (
                  <div className="divide-y">
                    {overview.recentOrders.map((o) => (
                      <div key={o.id} className="py-3 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderNumber(o.order_number)}
                            className="font-medium font-mono text-xs sm:text-sm text-primary hover:underline truncate block"
                          >
                            {o.order_number}
                          </button>
                          <p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</p>
                        </div>
                        <div className="text-right space-y-1 shrink-0">
                          <p className="font-semibold tabular-nums">{formatCurrency(o.total_amount)}</p>
                          <Badge variant="outline">{o.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-base flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-primary" /> Repair Requests
                  </h2>
                  <Link to="/repairs/track" className="text-xs text-primary hover:underline">Track ticket</Link>
                </div>
                {!overview?.activeRepairs.length ? (
                  <p className="text-sm text-muted-foreground">No repair tickets found.</p>
                ) : (
                  <div className="divide-y">
                    {overview.activeRepairs.map((r) => (
                      <div key={r.id} className="py-3 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium font-mono text-xs sm:text-sm truncate">{r.ticket_number}</p>
                          <p className="text-xs text-muted-foreground truncate">{r.brand_name} {r.device_model}</p>
                        </div>
                        <div className="text-right space-y-1 shrink-0">
                          <p className="font-semibold tabular-nums">{formatCurrency(r.initial_estimate_total)}</p>
                          <Badge>{r.status.replace(/_/g, ' ')}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-5 sm:p-6 space-y-3">
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" /> Recent Notifications
              </h2>
              {!overview?.notifications.length ? (
                <p className="text-sm text-muted-foreground">No notifications yet.</p>
              ) : (
                <div className="divide-y">
                  {overview.notifications.map((n) => (
                    <div key={n.id} className="py-2.5 text-sm">
                      <p className="font-medium">{n.subject || 'Update'}</p>
                      <p className="text-xs text-muted-foreground">{n.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'addresses' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardContent className="p-6 space-y-4">
              <h2 className="font-semibold text-base">Add New Address</h2>
              <form onSubmit={handleAddAddress} className="space-y-3">
                <Input required placeholder="Label (Home, Office)" value={label} onChange={(e) => setLabel(e.target.value)} />
                <Input required placeholder="Recipient Name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} />
                <Input required placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <Input required placeholder="Street / Sub-city / Landmark" value={line1} onChange={(e) => setLine1(e.target.value)} />
                <div className="grid grid-cols-2 gap-3">
                  <Input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
                  <Input required placeholder="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
                </div>
                <Button type="submit">Save Address</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-3">
              <h2 className="font-semibold text-base">Saved Addresses</h2>
              {!addresses?.length ? (
                <p className="text-sm text-muted-foreground">No saved addresses yet.</p>
              ) : (
                <div className="space-y-3">
                  {addresses.map((a) => (
                    <div key={a.id} className="rounded-xl border p-4 flex items-start justify-between gap-3 text-sm">
                      <div>
                        <p className="font-semibold">{a.label} · {a.recipient_name}</p>
                        <p className="text-xs text-muted-foreground">{a.line1}, {a.city}, {a.country}</p>
                        <p className="text-xs text-muted-foreground">{a.phone}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Delete address"
                        onClick={() => handleDeleteAddress(a.id)}
                        className="text-muted-foreground hover:text-destructive p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'profile' && (
        <Card className="max-w-lg">
          <CardContent className="p-6 space-y-4">
            <h2 className="font-semibold text-base">Profile Settings</h2>
            <form onSubmit={handleUpdateProfile} className="space-y-3">
              <Input required placeholder="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              <Input required placeholder="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
              <Input placeholder="Phone Number" value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} />
              <Button type="submit">Update Profile</Button>
              {profileMsg && <p className="text-xs text-emerald-700 font-medium">{profileMsg}</p>}
            </form>
          </CardContent>
        </Card>
      )}

      {selectedOrderNumber && orderDetail && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setSelectedOrderNumber(null)}
        >
          <div
            className="bg-card rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-base">Order Receipt · {orderDetail.order_number}</h3>
                <p className="text-xs text-muted-foreground">
                  {new Date(orderDetail.created_at).toLocaleString()} · Status: {orderDetail.status}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setSelectedOrderNumber(null)}>
                Close
              </Button>
            </div>

            <div className="divide-y text-sm">
              {orderDetail.items.map((item) => (
                <div key={item.id} className="py-2.5 flex justify-between gap-2">
                  <div>
                    <p className="font-medium">{item.quantity}× {item.product_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.variant_label} · SKU: {item.sku} · {item.warranty_months}-mo warranty
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatCurrency(item.line_total)}</span>
                </div>
              ))}
            </div>

            {orderDetail.shipments[0]?.tracking_number && (
              <div className="rounded-lg bg-muted/50 p-3 text-xs">
                <strong>Tracking:</strong> {orderDetail.shipments[0].carrier || 'Courier'} —{' '}
                <span className="font-mono">{orderDetail.shipments[0].tracking_number}</span>
              </div>
            )}

            <div className="border-t pt-3 flex items-center justify-between">
              <span className="font-bold">Total: {formatCurrency(orderDetail.total_amount)}</span>
              <Button size="sm" variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Receipt
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
