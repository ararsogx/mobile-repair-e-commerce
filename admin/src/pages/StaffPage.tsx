import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function StaffPage() {
  const { user } = useAdminAuth();
  const isSuperAdmin = Boolean(user?.roles.includes('super_admin'));
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('technician');

  const { data: staff } = useQuery({
    queryKey: ['admin', 'staff'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            email: string;
            first_name: string;
            last_name: string;
            is_active: boolean;
            roles: string[];
          }>
        >('/admin/staff')
      ).data,
    enabled: isSuperAdmin,
  });

  const { data: technicians } = useQuery({
    queryKey: ['admin', 'technicians'],
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            first_name: string;
            last_name: string;
            email: string;
            specialization: string;
            is_available: boolean;
            active_tickets: number;
          }>
        >('/admin/technicians')
      ).data,
  });

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/admin/staff', {
      method: 'POST',
      body: JSON.stringify({ email, firstName, lastName, password, role }),
    });
    setEmail('');
    setFirstName('');
    setLastName('');
    setPassword('');
    queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'technicians'] });
  }

  async function toggleStaffStatus(id: string, currentActive: boolean) {
    await apiRequest(`/admin/staff/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !currentActive }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] });
  }

  async function toggleTechAvailability(id: string, currentAvailable: boolean) {
    await apiRequest(`/admin/technicians/${id}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: !currentAvailable }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin', 'technicians'] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Staff, Roles &amp; Technicians</h1>

      {isSuperAdmin && (
        <Card>
          <CardHeader><CardTitle>Create Staff / Technician Account</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreateStaff} className="grid sm:grid-cols-3 gap-3">
              <Input required placeholder="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              <Input required placeholder="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
              <Input required type="email" placeholder="Work Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input required type="password" minLength={8} placeholder="Temporary Password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <select value={role} onChange={(e) => setRole(e.target.value)} className="h-10 rounded-md border px-3 text-sm bg-card">
                <option value="technician">Technician</option>
                <option value="repair_manager">Repair Manager</option>
                <option value="store_manager">Store Manager</option>
                <option value="customer_support">Customer Support</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <Button type="submit">Create Staff Account</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {isSuperAdmin && (
        <Card>
          <CardHeader><CardTitle>All Staff Accounts</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 border-b text-left">
                <tr>
                  <th className="p-3 font-medium">Name</th>
                  <th className="p-3 font-medium">Email</th>
                  <th className="p-3 font-medium">Roles</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(staff || []).map((s) => (
                  <tr key={s.id}>
                    <td className="p-3 font-medium">{s.first_name} {s.last_name}</td>
                    <td className="p-3 text-muted-foreground">{s.email}</td>
                    <td className="p-3">{s.roles.join(', ')}</td>
                    <td className="p-3">
                      <Badge variant={s.is_active ? 'success' : 'destructive'}>
                        {s.is_active ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <Button size="sm" variant="outline" onClick={() => toggleStaffStatus(s.id, s.is_active)}>
                        {s.is_active ? 'Disable' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Technicians &amp; Workload</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/50 border-b text-left">
              <tr>
                <th className="p-3 font-medium">Technician</th>
                <th className="p-3 font-medium">Specialization</th>
                <th className="p-3 font-medium">Active Tickets</th>
                <th className="p-3 font-medium">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(technicians || []).map((t) => (
                <tr key={t.id}>
                  <td className="p-3 font-medium">{t.first_name} {t.last_name}</td>
                  <td className="p-3">{t.specialization}</td>
                  <td className="p-3"><Badge>{t.active_tickets}</Badge></td>
                  <td className="p-3">
                    <Button size="sm" variant="outline" onClick={() => toggleTechAvailability(t.id, t.is_available)}>
                      {t.is_available ? 'Available' : 'Unavailable'}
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
