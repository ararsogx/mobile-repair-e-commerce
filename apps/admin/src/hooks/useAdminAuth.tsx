import React, { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, clearCsrfCache } from '@/services/api';

export interface StaffUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  permissions: string[];
}

interface AdminAuthContextValue {
  user: StaffUser | null;
  isLoading: boolean;
  refetch: () => void;
  logout: () => Promise<void>;
  hasRole: (...roles: string[]) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin', 'me'],
    queryFn: async () => {
      try {
        const res = await apiRequest<StaffUser>('/auth/me');
        const staffRoles = ['super_admin', 'store_manager', 'repair_manager', 'technician', 'customer_support'];
        if (!res.data.roles.some((r) => staffRoles.includes(r))) {
          return null;
        }
        return res.data;
      } catch {
        return null;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  async function logout() {
    await apiRequest('/auth/logout', { method: 'POST' });
    clearCsrfCache();
    queryClient.setQueryData(['admin', 'me'], null);
  }

  function hasRole(...roles: string[]) {
    if (!data) return false;
    return data.roles.includes('super_admin') || data.roles.some((r) => roles.includes(r));
  }

  return (
    <AdminAuthContext.Provider value={{ user: data ?? null, isLoading, refetch, logout, hasRole }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
