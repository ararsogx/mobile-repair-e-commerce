import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Wrench, ShieldCheck, Clock, Truck, Search } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function RepairLandingPage() {
  const { data: brands } = useQuery({
    queryKey: ['brands', 'repairs'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; slug: string }>>('/brands?purpose=repairs')).data,
  });

  const { data: issues } = useQuery({
    queryKey: ['repair-issues'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; description: string }>>('/repairs/issues')).data,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      <section className="rounded-2xl bg-slate-950 text-white p-8 sm:p-12 grid lg:grid-cols-2 gap-8 items-center">
        <div className="space-y-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">
            Certified Repair Lab
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Professional Smartphone &amp; Tablet Repairs with Upfront Pricing
          </h1>
          <p className="text-slate-300 text-sm sm:text-base">
            From cracked OLED screens and degraded batteries to charging ports and liquid diagnostics—get
            an instant estimate, book a guaranteed slot, and track every repair stage live.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/repairs/book">
              <Button size="lg">
                <Wrench className="h-4 w-4" /> Start Repair Booking
              </Button>
            </Link>
            <Link to="/repairs/track">
              <Button size="lg" variant="outline" className="bg-transparent border-slate-700 text-white hover:bg-slate-900">
                <Search className="h-4 w-4" /> Track Existing Ticket
              </Button>
            </Link>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-2">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <h3 className="font-semibold text-sm">90-Day Repair Warranty</h3>
            <p className="text-xs text-slate-400">Covers replacement parts and technician labor.</p>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-2">
            <Clock className="h-6 w-6 text-sky-400" />
            <h3 className="font-semibold text-sm">Same-Day Service</h3>
            <p className="text-xs text-slate-400">Most screen &amp; battery repairs completed in 2–4 hours.</p>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-2 sm:col-span-2">
            <Truck className="h-6 w-6 text-indigo-400" />
            <h3 className="font-semibold text-sm">Flexible Service Methods</h3>
            <p className="text-xs text-slate-400">In-store drop-off, courier pickup, or mail-in repair.</p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Supported Brands</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {(brands || []).map((b) => (
            <Link
              key={b.id}
              to={`/repairs/book?brand=${b.slug}`}
              className="rounded-xl border bg-card p-4 text-center font-semibold text-sm hover:border-primary hover:text-primary"
            >
              {b.name}
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Repair Categories</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(issues || []).map((issue) => (
            <Card key={issue.id}>
              <CardContent className="p-5 space-y-1.5">
                <h3 className="font-semibold text-base">{issue.name}</h3>
                <p className="text-sm text-muted-foreground">{issue.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
