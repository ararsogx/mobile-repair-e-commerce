import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingCart,
  Wrench,
  Calendar,
  Users,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Tag,
  UserCheck,
  ChevronDown,
} from 'lucide-react';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { Button } from '@/components/ui/button';

const NAV_ITEMS = [
  { label: 'Overview', to: '/', icon: LayoutDashboard, roles: ['super_admin', 'store_manager', 'repair_manager', 'technician', 'customer_support'] },
  { label: 'Products', to: '/products', icon: Package, roles: ['super_admin', 'store_manager'] },
  { label: 'Inventory', to: '/inventory', icon: Boxes, roles: ['super_admin', 'store_manager'] },
  { label: 'Orders', to: '/orders', icon: ShoppingCart, roles: ['super_admin', 'store_manager', 'customer_support'] },
  { label: 'Repair Tickets', to: '/repairs', icon: Wrench, roles: ['super_admin', 'repair_manager', 'technician', 'customer_support'] },
  { label: 'Repair Pricing', to: '/repair-pricing', icon: Tag, roles: ['super_admin', 'repair_manager'] },
  { label: 'Appointments', to: '/appointments', icon: Calendar, roles: ['super_admin', 'repair_manager', 'technician', 'customer_support'] },
  { label: 'Customers', to: '/customers', icon: UserCheck, roles: ['super_admin', 'store_manager', 'customer_support'] },
  { label: 'Technicians & Staff', to: '/staff', icon: Users, roles: ['super_admin', 'repair_manager'] },
  { label: 'Reports', to: '/reports', icon: BarChart3, roles: ['super_admin', 'store_manager'] },
  { label: 'Settings', to: '/settings', icon: Settings, roles: ['super_admin'] },
];

export function AdminLayout() {
  const { user, logout, hasRole } = useAdminAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const visibleNavItems = NAV_ITEMS.filter((item) => hasRole(...item.roles));
  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'AD';

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-200 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center p-1 shrink-0">
              <img src="/logo.png" alt="NilePixel Logo" className="h-full w-full object-contain" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white tracking-tight">NilePixel Console</p>
              <p className="text-[11px] text-slate-400">E-Commerce &amp; Repairs</p>
            </div>
          </div>
          <button
            type="button"
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="font-medium text-white truncate">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="text-slate-400 truncate">{user?.roles.join(', ')}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => logout()}
            className="w-full bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b bg-card px-4 sm:px-6 flex items-center justify-between">
          <button
            type="button"
            aria-label="Open navigation"
            className="lg:hidden p-2 rounded-md hover:bg-muted"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="text-sm text-muted-foreground hidden sm:block">
            Centralized Business Management
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((v) => !v)}
              className="flex items-center gap-2.5 rounded-full border bg-card hover:bg-muted/60 pl-1.5 pr-3 py-1 transition-colors"
            >
              <span className="h-7 w-7 rounded-full bg-primary text-primary-foreground text-xs font-semibold flex items-center justify-center">
                {initials}
              </span>
              <span className="text-xs font-medium text-foreground hidden sm:inline">
                {user?.firstName} {user?.lastName}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border bg-card shadow-lg p-2 z-50 space-y-1">
                <div className="px-3 py-2 border-b">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {user?.firstName} {user?.lastName}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                  <p className="text-[10px] font-medium text-primary uppercase mt-0.5">
                    {user?.roles.join(', ').replace(/_/g, ' ')}
                  </p>
                </div>
                {hasRole('super_admin') && (
                  <NavLink
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium hover:bg-muted text-foreground"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Business Settings
                  </NavLink>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile console navigation"
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden border-t bg-card/95 backdrop-blur-md shadow-[0_-4px_16px_rgba(15,23,42,0.08)]"
      >
        <div className="flex items-center justify-around h-16 px-2">
          {visibleNavItems.slice(0, 4).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium ${
                    isActive ? 'text-primary font-semibold' : 'text-muted-foreground'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-[68px]">{item.label.split(' ')[0]}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium text-muted-foreground"
          >
            <Menu className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
