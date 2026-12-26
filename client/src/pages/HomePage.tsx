import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Wrench,
  ShoppingBag,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Smartphone,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Tablet,
  Zap,
  Headphones,
  Truck,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useBranding } from '@/hooks/useBranding';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { ProductCard, type ProductListItem } from '@/components/ProductCard';
import { RevealSection } from '@/components/RevealSection';

const FAQS = [
  {
    q: 'Are refurbished devices tested and covered by warranty?',
    a: 'Yes. Every certified refurbished smartphone and tablet passes a multi-point hardware diagnostic and includes a documented store warranty.',
  },
  {
    q: 'How accurate is the online repair estimate?',
    a: 'Our quotation tool calculates real parts and labor pricing for your exact model. If our technician discovers additional damage during intake, we send a revised quote for your approval before proceeding.',
  },
  {
    q: 'How do Telebirr manual payments work?',
    a: 'After placing your order, you receive our Telebirr account details and order reference. Transfer the exact ETB total and upload your Telebirr receipt screenshot for fast verification.',
  },
  {
    q: 'How can I track my repair progress?',
    a: 'Enter your repair ticket number and registered email or phone on our Track Repair page, or view live status updates inside your Customer Dashboard.',
  },
];

const QUICK_CATEGORIES = [
  { title: 'Smartphones', sub: 'New & Certified', icon: Smartphone, to: '/catalog?category=smartphones' },
  { title: 'Tablets', sub: 'Work & Creative', icon: Tablet, to: '/catalog?category=tablets' },
  { title: 'Fast Chargers', sub: 'GaN & Cables', icon: Zap, to: '/catalog?category=chargers' },
  { title: 'Audio', sub: 'Earbuds & Studio', icon: Headphones, to: '/catalog?category=earphones' },
  { title: 'Device Repairs', sub: 'Instant Quote', icon: Wrench, to: '/repairs/book' },
];

const TESTIMONIALS = [
  {
    name: 'Dawit M.',
    service: 'iPhone Screen Replacement',
    quote: 'Booked online, got my exact ETB estimate upfront, and picked up my phone the same afternoon.',
  },
  {
    name: 'Hanna T.',
    service: 'Certified Refurbished Purchase',
    quote: 'Paid via Telebirr, uploaded the receipt, and received my phone with warranty documentation.',
  },
  {
    name: 'Yonas K.',
    service: 'Battery & Charging Port',
    quote: 'The live ticket tracker showed every step from diagnosing to ready for pickup.',
  },
  {
    name: 'Sara B.',
    service: 'Samsung Galaxy S24 Ultra',
    quote: 'Fast delivery in Addis Ababa and genuine sealed box with verified IMEI warranty.',
  },
  {
    name: 'Bereket G.',
    service: 'Water Damage Diagnostics',
    quote: 'Technicians saved my data and sent a transparent repair quote before replacing any parts.',
  },
  {
    name: 'Meron A.',
    service: 'CBE Bank Transfer Checkout',
    quote: 'One-tap copy for the CBE account number made mobile checkout super smooth.',
  },
];

export function HomePage() {
  const branding = useBranding();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const testimonialTrackRef = useRef<HTMLDivElement | null>(null);
  const [isTestimonialPaused, setIsTestimonialPaused] = useState(false);

  useEffect(() => {
    const el = testimonialTrackRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId = 0;
    const step = () => {
      if (!isTestimonialPaused && el) {
        el.scrollLeft += 0.65;
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0 && el.scrollLeft >= halfWidth) {
          el.scrollLeft -= halfWidth;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isTestimonialPaused]);

  const scrollTestimonials = (direction: 'left' | 'right') => {
    const el = testimonialTrackRef.current;
    if (!el) return;
    const halfWidth = el.scrollWidth / 2;
    if (direction === 'left' && el.scrollLeft < 340 && halfWidth > 0) {
      el.scrollLeft += halfWidth;
    }
    const amount = direction === 'left' ? -340 : 340;
    el.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const { data: featured } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: async () => (await apiRequest<ProductListItem[]>('/products?featured=true&limit=4')).data,
  });

  const { data: newest } = useQuery({
    queryKey: ['products', 'newest'],
    queryFn: async () => (await apiRequest<ProductListItem[]>('/products?sort=newest&limit=4')).data,
  });

  const { data: accessories } = useQuery({
    queryKey: ['products', 'accessories'],
    queryFn: async () => (await apiRequest<ProductListItem[]>('/products?category=chargers&limit=4')).data,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; slug: string }>>('/brands')).data,
  });

  async function handleNewsletter(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail }),
      });
      setNewsletterStatus('saved');
      setNewsletterEmail('');
    } catch {
      setNewsletterStatus('error');
    }
  }

  return (
    <div className="space-y-16 pb-8 -mt-20 sm:-mt-24">
      {/* Centered Light-Grid Hero (Matching Reference Style) */}
      <section
        className="relative overflow-hidden pt-28 sm:pt-36 pb-20 sm:pb-24 px-4 sm:px-6 lg:px-8 border-b border-blue-100"
        style={{
          backgroundColor: '#f4f7fc',
          backgroundImage:
            'linear-gradient(to right, rgba(37, 99, 235, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(37, 99, 235, 0.06) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.14)_0%,transparent_65%)] animate-pulse-glow" />

        <div className="relative max-w-3xl mx-auto text-center space-y-6">
          {/* Brand Emblem */}
          <div className="mx-auto h-24 w-24 sm:h-28 sm:w-28 rounded-3xl bg-gradient-to-br from-blue-600 to-blue-800 shadow-xl shadow-blue-600/25 flex items-center justify-center p-4 animate-float-slow">
            <img
              src={branding.logoUrl || '/logo.png'}
              alt={branding.companyName}
              className="h-full w-full object-contain"
            />
          </div>

          {/* Pill Badge */}
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50/90 border border-blue-200 px-4 py-1.5 text-xs sm:text-sm font-medium text-blue-800 shadow-sm animate-fade-up">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <span>{branding.tagline}</span>
          </div>

          {/* Spaced Brand Eyebrow */}
          <p className="text-xs sm:text-sm font-semibold tracking-[0.28em] uppercase text-blue-600 animate-fade-up-delay-1">
            {branding.companyName}
          </p>

          {/* Centered Hero Headline */}
          <h1 className="text-3xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-slate-900 leading-[1.12] animate-fade-up-delay-2">
            Flagship devices &amp; precision repairs, built for reliability
          </h1>

          <p className="text-slate-600 text-base sm:text-lg max-w-xl mx-auto leading-relaxed animate-fade-up-delay-2">
            Shop genuine smartphones, tablets, and accessories—or book a certified repair with
            instant ETB estimates and live ticket tracking.
          </p>

          {/* Dual Primary CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 animate-fade-up-delay-3">
            <Link to="/catalog">
              <Button size="lg" className="rounded-full px-7 shadow-lg shadow-blue-600/20 transition-transform hover:-translate-y-0.5 active:scale-95">
                <ShoppingBag className="h-4 w-4" />
                Shop Products
              </Button>
            </Link>
            <Link to="/repairs/book">
              <Button
                size="lg"
                variant="outline"
                className="rounded-full px-7 bg-white border-blue-200 text-blue-700 hover:bg-blue-50 transition-transform hover:-translate-y-0.5 active:scale-95"
              >
                <Wrench className="h-4 w-4" />
                Book a Repair
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Value Propositions Strip */}
      <RevealSection>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: ShieldCheck, title: 'Warranty Guaranteed', desc: '12-mo devices · 90-day repairs' },
            { icon: Clock, title: 'Same-Day Repairs', desc: 'Most screens & batteries in 2–4 hrs' },
            { icon: CheckCircle2, title: 'Upfront ETB Pricing', desc: 'Approve revised quotes online' },
            { icon: Truck, title: 'Pickup & Delivery', desc: 'In-store, courier, or mail-in' },
          ].map((v) => {
            const Icon = v.icon;
            return (
              <div
                key={v.title}
                className="rounded-xl border bg-card p-4 shadow-sm flex items-center gap-3.5"
              >
                <span className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-sm">{v.title}</p>
                  <p className="text-xs text-muted-foreground">{v.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      </RevealSection>

      {/* Shop by Category */}
      <RevealSection>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Shop by Category</h2>
          <Link to="/catalog" className="text-sm font-medium text-primary hover:underline flex items-center gap-1">
            All categories <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {QUICK_CATEGORIES.map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.title}
                to={c.to}
                className="rounded-2xl border bg-card p-5 hover:border-primary/50 hover:shadow-md transition-all flex flex-col gap-3 group"
              >
                <span className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center text-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-sm">{c.title}</p>
                  <p className="text-xs text-muted-foreground">{c.sub}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
      </RevealSection>

      {/* Featured Products */}
      <RevealSection>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Featured Devices</h2>
            <p className="text-sm text-muted-foreground">Ready for immediate dispatch or store pickup</p>
          </div>
          <Link to="/catalog" className="text-sm font-medium text-primary hover:underline flex items-center gap-1">
            View catalog <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {(featured || []).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
      </RevealSection>

      {/* Popular Brands */}
      {brands && brands.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-lg font-bold tracking-tight mb-4">Trusted Brands</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {brands.map((b) => (
              <Link
                key={b.id}
                to={`/catalog?brand=${b.slug}`}
                className="rounded-xl border bg-card py-4 px-5 text-center font-semibold text-sm hover:border-primary hover:text-primary hover:shadow-sm transition-all"
              >
                {b.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Repair Service Lab Banner */}
      <RevealSection>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 text-white p-8 sm:p-12 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                Precision Repair Lab
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Cracked Screen, Weak Battery, or Charging Issue?
              </h2>
              <p className="text-slate-300 text-sm sm:text-base">
                Get an instant estimate, reserve your appointment slot, and track every stage from
                intake to quality check.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/repairs/book">
                <Button size="lg" className="rounded-full">Book Repair Now</Button>
              </Link>
              <Link to="/repairs/track">
                <Button size="lg" variant="outline" className="rounded-full bg-transparent border-slate-700 text-white hover:bg-slate-900">
                  Track Ticket
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-5">
            {[
              {
                step: '01',
                title: 'Select Device & Issue',
                desc: 'Choose your brand, model, and repair type for an itemized parts & labor estimate.',
              },
              {
                step: '02',
                title: 'Pick Your Service Slot',
                desc: 'Book in-store drop-off, courier pickup, or mail-in with server-verified availability.',
              },
              {
                step: '03',
                title: 'Track & Approve Online',
                desc: 'Follow live technician updates and approve any revised diagnosis from your account.',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 space-y-2">
                <span className="text-xs font-bold text-blue-400">STEP {item.step}</span>
                <h3 className="font-semibold text-base text-white">{item.title}</h3>
                <p className="text-sm text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      </RevealSection>

      {/* New Arrivals */}
      <RevealSection>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">New Arrivals</h2>
          <Link to="/catalog?sort=newest" className="text-sm font-medium text-primary hover:underline flex items-center gap-1">
            Shop newest <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {(newest || []).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
      </RevealSection>

      {/* Special Offers & Popular Accessories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Special Offers</span>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Save on Certified Refurbished Flagships
            </h2>
            <p className="text-sm text-slate-600">
              40-point hardware inspected devices with full store warranty at lower prices.
            </p>
          </div>
          <Link to="/catalog?condition=refurbished">
            <Button className="rounded-full shrink-0">Shop Refurbished Deals</Button>
          </Link>
        </div>

        {accessories && accessories.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Popular Accessories</h2>
              <Link to="/catalog?category=chargers" className="text-sm font-medium text-primary hover:underline flex items-center gap-1">
                All accessories <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
              {accessories.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Customer Testimonials */}
      <RevealSection>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">What Customers Say</h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Swipe or use arrows to browse verified customer feedback
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-full"
              onClick={() => scrollTestimonials('left')}
              aria-label="Scroll testimonials left"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-full"
              onClick={() => scrollTestimonials('right')}
              aria-label="Scroll testimonials right"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div
          ref={testimonialTrackRef}
          onMouseEnter={() => setIsTestimonialPaused(true)}
          onMouseLeave={() => setIsTestimonialPaused(false)}
          onTouchStart={() => setIsTestimonialPaused(true)}
          onTouchEnd={() => setIsTestimonialPaused(false)}
          className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2 cursor-grab active:cursor-grabbing"
        >
          {[...TESTIMONIALS, ...TESTIMONIALS].map((t, idx) => (
            <Card
              key={`${t.name}-${idx}`}
              className="shrink-0 w-[280px] sm:w-[340px] hover:-translate-y-0.5 transition-transform duration-200"
            >
              <CardContent className="p-5 space-y-2.5">
                <p className="text-sm text-muted-foreground leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                <div className="pt-1">
                  <p className="text-sm font-semibold">{t.name}</p>
                  <p className="text-xs text-primary">{t.service}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      </RevealSection>

      {/* FAQ + Newsletter */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-10 items-start">
        <div className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Frequently Asked Questions</h2>
          <div className="space-y-2.5">
            {FAQS.map((faq, idx) => (
              <div key={faq.q} className="rounded-xl border bg-card">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between font-medium text-sm"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                  />
                </button>
                {openFaq === idx && (
                  <p className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed">{faq.a}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="p-6 sm:p-8 space-y-4">
            <h3 className="text-xl font-bold">Restock Alerts &amp; Repair Offers</h3>
            <p className="text-sm text-muted-foreground">
              Get notified when flagship devices restock or when seasonal battery &amp; screen discounts launch.
            </p>
            <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-2.5">
              <Input
                type="email"
                required
                placeholder="you@example.com"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                className="rounded-full"
              />
              <Button type="submit" className="rounded-full px-6">Subscribe</Button>
            </form>
            {newsletterStatus === 'saved' && (
              <p className="text-xs text-emerald-700 font-medium">Subscribed successfully.</p>
            )}
            {newsletterStatus === 'error' && (
              <p className="text-xs text-destructive">Please enter a valid email address.</p>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
