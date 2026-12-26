import React, { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  Wrench,
  User,
  Menu,
  X,
  Smartphone,
  MapPin,
  Mail,
  Phone,
  Clock,
  Home,
  LayoutGrid,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { useBranding } from '@/hooks/useBranding';

const NAV_LINKS = [
  { label: 'Shop All', to: '/catalog' },
  { label: 'Smartphones', to: '/catalog?category=smartphones' },
  { label: 'Tablets', to: '/catalog?category=tablets' },
  { label: 'Repair Lab', to: '/repairs' },
  { label: 'Track Repair', to: '/repairs/track' },
];

export function StorefrontLayout() {
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { itemCount } = useCart();
  const branding = useBranding();

  function isNavActive(to: string) {
    const current = `${location.pathname}${location.search}`;
    if (to.includes('?')) return current === to;
    return location.pathname === to && !location.search;
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/catalog?q=${encodeURIComponent(q)}` : '/catalog');
    setSearchOpen(false);
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen flex flex-col bg-background overflow-x-hidden">
      {/* Standalone Fixed Pill Header */}
      <header className="fixed top-3 left-0 right-0 z-50 px-3 sm:px-6 lg:px-8 pointer-events-none transform-gpu">
        <div className="max-w-6xl mx-auto pointer-events-auto">
          <div className="rounded-full border border-blue-100 bg-white/95 backdrop-blur-md shadow-lg shadow-blue-950/5 px-3 sm:px-5 h-14 sm:h-16 flex items-center justify-between gap-3">
            {/* Brand Logo + Name */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              {branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt={branding.companyName}
                  className="h-9 w-9 sm:h-10 sm:w-10 rounded-full object-cover border border-blue-100"
                />
              ) : (
                <span className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-sm group-hover:bg-blue-700 transition-colors">
                  <Smartphone className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
              )}
              <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 truncate max-w-[140px] sm:max-w-none">
                {branding.companyName}
              </span>
            </Link>

            {/* Desktop Inline Nav */}
            <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-5 text-sm">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSearchOpen(false)}
                  className={`font-medium transition-colors hover:text-blue-600 ${
                    isNavActive(item.to) ? 'text-blue-600 font-semibold' : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                aria-label="Search products"
                onClick={() => setSearchOpen((v) => !v)}
                className="h-9 w-9 rounded-full border border-slate-200 bg-slate-50/80 hover:bg-blue-50 hover:border-blue-200 flex items-center justify-center text-slate-700 transition-colors"
              >
                <Search className="h-4 w-4" />
              </button>

              <Link
                to={user ? '/account' : '/login'}
                aria-label="Account"
                className="hidden md:flex h-9 px-3 rounded-full border border-slate-200 bg-slate-50/80 hover:bg-blue-50 hover:border-blue-200 items-center gap-1.5 text-xs font-medium text-slate-700 transition-colors"
              >
                <User className="h-4 w-4" />
                <span>{user ? user.firstName : 'Sign In'}</span>
              </Link>

              <Link
                to="/cart"
                aria-label="Shopping cart"
                className="hidden md:flex h-9 px-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white items-center gap-1.5 text-xs font-semibold shadow-sm transition-colors"
              >
                <ShoppingBag className="h-4 w-4" />
                {itemCount > 0 && <span>{itemCount}</span>}
              </Link>

              <button
                type="button"
                aria-label="Toggle navigation menu"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden h-9 w-9 rounded-full border border-slate-200 bg-slate-50/80 hover:bg-blue-50 flex items-center justify-center text-slate-700"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Expandable Search Bar */}
          {searchOpen && (
            <form
              onSubmit={handleSearch}
              className="mt-2 rounded-2xl border border-blue-100 bg-white/95 backdrop-blur-md shadow-lg p-2 flex gap-2"
            >
              <Input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search smartphones, tablets, chargers, cases..."
                className="rounded-xl border-slate-200"
              />
              <Button type="submit" className="rounded-xl">Search</Button>
            </form>
          )}

          {/* Mobile/Tablet Dropdown Menu */}
          {mobileMenuOpen && (
            <div className="lg:hidden mt-2 rounded-2xl border border-blue-100 bg-white/95 backdrop-blur-md shadow-xl p-4 space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              <Link
                to="/repairs/book"
                onClick={() => setMobileMenuOpen(false)}
                className="block"
              >
                <Button className="w-full rounded-xl">
                  <Wrench className="h-4 w-4" /> Book a Device Repair
                </Button>
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pt-20 sm:pt-24">
        <Outlet />
      </main>

      {/* Commercial Footer */}
      <footer className="border-t border-blue-900 bg-blue-950 text-blue-100 mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-white font-bold text-base">
              <span className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center">
                <Smartphone className="h-4 w-4 text-white" />
              </span>
              <span>{branding.companyName}</span>
            </div>
            <p className="text-sm text-blue-200/80 leading-relaxed">{branding.tagline}</p>
            <div className="space-y-2 text-xs text-blue-200/70 pt-1">
              <p className="flex items-start gap-2">
                <MapPin className="h-3.5 w-3.5 text-blue-400 shrink-0 mt-0.5" />
                <span>{branding.address}</span>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                <span>{branding.hours}</span>
              </p>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Shop</h4>
            <ul className="space-y-2.5 text-sm text-blue-200/80">
              <li><Link to="/catalog?category=smartphones" className="hover:text-white transition-colors">Smartphones</Link></li>
              <li><Link to="/catalog?category=tablets" className="hover:text-white transition-colors">Tablets</Link></li>
              <li><Link to="/catalog?category=chargers" className="hover:text-white transition-colors">Chargers &amp; Cables</Link></li>
              <li><Link to="/catalog?condition=refurbished" className="hover:text-white transition-colors">Certified Refurbished</Link></li>
              <li><Link to="/orders/track" className="hover:text-white transition-colors">Track Order</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Repair Lab</h4>
            <ul className="space-y-2.5 text-sm text-blue-200/80">
              <li><Link to="/repairs" className="hover:text-white transition-colors">Repair Services</Link></li>
              <li><Link to="/repairs/book" className="hover:text-white transition-colors">Get Instant Estimate</Link></li>
              <li><Link to="/repairs/track" className="hover:text-white transition-colors">Track Repair Ticket</Link></li>
              <li><Link to="/account" className="hover:text-white transition-colors">Customer Dashboard</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Customer Support</h4>
            <ul className="space-y-2.5 text-sm text-blue-200/80">
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-blue-400" />
                <span>{branding.supportEmail}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-blue-400" />
                <span>{branding.supportPhone}</span>
              </li>
              <li className="pt-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-900/70 border border-blue-800 px-3 py-1 text-xs text-blue-100">
                  Telebirr &amp; Verified Local Payments
                </span>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-blue-900 py-5 pb-24 md:pb-5 px-4 text-center text-xs text-blue-300/70">
          © {new Date().getFullYear()} {branding.companyName}. All rights reserved.
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed bottom-0 left-0 right-0 z-50 md:hidden border-t border-blue-100 bg-white/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(30,58,138,0.08)] transform-gpu"
      >
        <div className="grid grid-cols-5 h-16 max-w-md mx-auto">
          {[
            { label: 'Home', to: '/', icon: Home, active: location.pathname === '/' },
            { label: 'Shop', to: '/catalog', icon: LayoutGrid, active: location.pathname.startsWith('/catalog') || location.pathname.startsWith('/products') },
            { label: 'Repair', to: '/repairs/book', icon: Wrench, active: location.pathname.startsWith('/repairs') },
            { label: 'Cart', to: '/cart', icon: ShoppingBag, active: location.pathname === '/cart' || location.pathname === '/checkout', badge: itemCount },
            { label: user ? 'Account' : 'Sign In', to: user ? '/account' : '/login', icon: User, active: location.pathname === '/account' || location.pathname === '/login' || location.pathname === '/register' },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.to}
                to={tab.to}
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSearchOpen(false);
                }}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  tab.active ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 h-4 min-w-[16px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {tab.badge}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
