import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, Wrench } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';

interface QuoteResponse {
  breakdown: Array<{
    issueId: string;
    issueName: string;
    partsCost: number;
    laborCost: number;
    lineTotal: number;
  }>;
  partsTotal: number;
  laborTotal: number;
  serviceFee: number;
  estimatedTotal: number;
  estimatedTurnaroundHours: number;
  warrantyDays: number;
  disclaimer: string;
}

interface BookingResult {
  ticketNumber: string;
  initialEstimateTotal: number;
  appointmentDate: string;
  appointmentSlot: string;
}

export function RepairBookingWizardPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const [step, setStep] = useState(1);
  const [brandSlug, setBrandSlug] = useState(searchParams.get('brand') || '');
  const [deviceModelId, setDeviceModelId] = useState('');
  const [issueIds, setIssueIds] = useState<string[]>([]);
  const [serviceMethod, setServiceMethod] = useState<'in_store_drop_off' | 'courier_pickup' | 'mail_in'>('in_store_drop_off');
  const [appointmentDate, setAppointmentDate] = useState(() => {
    const d = new Date(Date.now() + 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [appointmentSlot, setAppointmentSlot] = useState('');
  const [customerName, setCustomerName] = useState(user ? `${user.firstName} ${user.lastName}` : '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [addressLine, setAddressLine] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bookingResult, setBookingResult] = useState<BookingResult | null>(null);

  const { data: brands } = useQuery({
    queryKey: ['brands', 'repairs'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; slug: string }>>('/brands?purpose=repairs')).data,
  });

  const { data: models } = useQuery({
    queryKey: ['repair-models', brandSlug],
    queryFn: async () =>
      (
        await apiRequest<Array<{ id: string; name: string; brand_name: string }>>(
          `/repairs/models${brandSlug ? `?brand=${brandSlug}` : ''}`
        )
      ).data,
    enabled: Boolean(brandSlug),
  });

  const { data: issues } = useQuery({
    queryKey: ['repair-issues'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; description: string }>>('/repairs/issues')).data,
  });

  const { data: quote, isFetching: quoteLoading } = useQuery({
    queryKey: ['repair-quote', deviceModelId, issueIds],
    queryFn: async () =>
      (
        await apiRequest<QuoteResponse>('/repairs/quote', {
          method: 'POST',
          body: JSON.stringify({ deviceModelId, issueIds }),
        })
      ).data,
    enabled: Boolean(deviceModelId && issueIds.length > 0 && step >= 4),
  });

  const { data: slotData } = useQuery({
    queryKey: ['repair-slots', appointmentDate],
    queryFn: async () =>
      (
        await apiRequest<{ slots: Array<{ slot: string; remaining: number; available: boolean }> }>(
          `/repairs/slots?date=${appointmentDate}`
        )
      ).data,
    enabled: Boolean(appointmentDate && step >= 6),
  });

  function toggleIssue(id: string) {
    setIssueIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<BookingResult>('/repairs/book', {
        method: 'POST',
        body: JSON.stringify({
          deviceModelId,
          issueIds,
          serviceMethod,
          appointmentDate,
          appointmentSlot,
          customerName,
          customerEmail,
          customerPhone,
          addressLine: addressLine || undefined,
          notes: notes || undefined,
        }),
      });
      setBookingResult(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit repair booking');
    } finally {
      setSubmitting(false);
    }
  }

  if (bookingResult) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <h1 className="text-2xl font-bold">Repair Ticket Created</h1>
            <p className="text-lg font-mono font-bold text-primary">{bookingResult.ticketNumber}</p>
            <p className="text-sm text-muted-foreground">
              Appointment: <strong>{bookingResult.appointmentDate}</strong> ({bookingResult.appointmentSlot})
              <br />
              Initial Estimate: <strong>{formatCurrency(bookingResult.initialEstimateTotal)}</strong>
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Link to={`/repairs/track?ticket=${bookingResult.ticketNumber}`}>
                <Button>Track This Repair</Button>
              </Link>
              <Link to="/">
                <Button variant="outline">Back to Home</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedModel = models?.find((m) => m.id === deviceModelId);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-primary text-sm font-medium">
          <Wrench className="h-4 w-4" /> Step {step} of 7
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Book a Device Repair</h1>
      </div>

      {/* Progress bar */}
      <div className="grid grid-cols-7 gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7].map((s) => (
          <div key={s} className={`h-1.5 rounded-full ${s <= step ? 'bg-primary' : 'bg-muted'}`} />
        ))}
      </div>

      <Card>
        <CardContent className="p-6 space-y-6">
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Step 1: Select Device Brand</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(brands || []).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBrandSlug(b.slug);
                      setDeviceModelId('');
                    }}
                    className={`p-4 rounded-xl border font-medium text-sm ${
                      brandSlug === b.slug ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Step 2: Select Device Model</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {(models || []).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDeviceModelId(m.id)}
                    className={`p-4 rounded-xl border text-left font-medium text-sm ${
                      deviceModelId === m.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Step 3: Select Repair Issue(s)</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {(issues || []).map((i) => {
                  const active = issueIds.includes(i.id);
                  return (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => toggleIssue(i.id)}
                      className={`p-4 rounded-xl border text-left ${
                        active ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''
                      }`}
                    >
                      <div className="font-medium text-sm">{i.name}</div>
                      <div className="text-xs text-muted-foreground mt-1">{i.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Step 4: Repair Quotation Breakdown</h2>
              {quoteLoading ? (
                <p className="text-sm text-muted-foreground">Calculating estimate...</p>
              ) : quote ? (
                <div className="space-y-4">
                  <div className="rounded-lg border divide-y">
                    {quote.breakdown.map((b) => (
                      <div key={b.issueId} className="p-3 flex justify-between text-sm">
                        <div>
                          <p className="font-medium">{b.issueName}</p>
                          <p className="text-xs text-muted-foreground">
                            Parts {formatCurrency(b.partsCost)} + Labor {formatCurrency(b.laborCost)}
                          </p>
                        </div>
                        <span className="font-semibold">{formatCurrency(b.lineTotal)}</span>
                      </div>
                    ))}
                    <div className="p-3 flex justify-between text-sm">
                      <span className="text-muted-foreground">Diagnostic &amp; Service Fee</span>
                      <span>{formatCurrency(quote.serviceFee)}</span>
                    </div>
                    <div className="p-3 flex justify-between font-bold text-base bg-muted/40">
                      <span>Estimated Total</span>
                      <span>{formatCurrency(quote.estimatedTotal)}</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Estimated turnaround: <strong>{quote.estimatedTurnaroundHours} hours</strong> · Warranty:{' '}
                    <strong>{quote.warrantyDays} days</strong>. {quote.disclaimer}
                  </p>
                </div>
              ) : null}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Step 5: Select Service Method</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                {[
                  { id: 'in_store_drop_off', title: 'In-Store Drop-Off', desc: 'Bring your device to our lab' },
                  { id: 'courier_pickup', title: 'Courier Pickup', desc: 'Doorstep pickup & return' },
                  { id: 'mail_in', title: 'Mail-In Repair', desc: 'Ship securely to our center' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setServiceMethod(m.id as typeof serviceMethod)}
                    className={`p-4 rounded-xl border text-left ${
                      serviceMethod === m.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''
                    }`}
                  >
                    <div className="font-medium text-sm">{m.title}</div>
                    <div className="text-xs text-muted-foreground mt-1">{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Step 6: Schedule Appointment &amp; Contact</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Preferred Date</label>
                  <Input
                    type="date"
                    value={appointmentDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => {
                      setAppointmentDate(e.target.value);
                      setAppointmentSlot('');
                    }}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Available Time Slot</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                    {(slotData?.slots || []).map((s) => (
                      <button
                        key={s.slot}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setAppointmentSlot(s.slot)}
                        className={`p-2 rounded-md border text-xs font-medium ${
                          appointmentSlot === s.slot ? 'border-primary bg-primary/5' : ''
                        } ${!s.available ? 'opacity-40 cursor-not-allowed' : ''}`}
                      >
                        {s.slot}
                      </button>
                    ))}
                  </div>
                </div>
                <Input placeholder="Full Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                <Input type="email" placeholder="Email Address" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                <Input placeholder="Phone Number" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
                {serviceMethod !== 'in_store_drop_off' && (
                  <Input placeholder="Pickup / Return Address" value={addressLine} onChange={(e) => setAddressLine(e.target.value)} />
                )}
                <Input placeholder="Additional notes (passcode, symptoms...)" value={notes} onChange={(e) => setNotes(e.target.value)} className="sm:col-span-2" />
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Step 7: Review &amp; Submit</h2>
              <div className="rounded-lg border p-4 space-y-2 text-sm">
                <div><strong>Device:</strong> {selectedModel?.name}</div>
                <div><strong>Service Method:</strong> {serviceMethod.replace(/_/g, ' ')}</div>
                <div><strong>Appointment:</strong> {appointmentDate} · {appointmentSlot}</div>
                <div><strong>Customer:</strong> {customerName} ({customerEmail} / {customerPhone})</div>
                <div><strong>Estimated Total:</strong> {formatCurrency(quote?.estimatedTotal ?? 0)}</div>
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t">
            <Button variant="outline" disabled={step === 1} onClick={() => setStep((s) => s - 1)}>
              <ChevronLeft className="h-4 w-4" /> Back
            </Button>

            {step < 7 ? (
              <Button
                disabled={
                  (step === 1 && !brandSlug) ||
                  (step === 2 && !deviceModelId) ||
                  (step === 3 && issueIds.length === 0) ||
                  (step === 6 && (!appointmentSlot || !customerName || !customerEmail || !customerPhone))
                }
                onClick={() => setStep((s) => s + 1)}
              >
                Continue <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button disabled={submitting} onClick={handleSubmit}>
                {submitting ? 'Submitting...' : 'Confirm Repair Booking'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
