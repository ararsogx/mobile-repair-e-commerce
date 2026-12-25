import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface TrackResult {
  ticket_number: string;
  status: string;
  brand_name: string;
  device_model: string;
  service_method: string;
  initial_estimate_total: string;
  approved_total: string | null;
  appointment_date: string | null;
  time_slot: string | null;
  issues: string[];
  timeline: Array<{
    new_status: string;
    customer_note: string | null;
    created_at: string;
  }>;
}

export function RepairTrackPage() {
  const [searchParams] = useSearchParams();
  const [ticketNumber, setTicketNumber] = useState(searchParams.get('ticket') || '');
  const [verification, setVerification] = useState('');
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<TrackResult>('/repairs/track', {
        method: 'POST',
        body: JSON.stringify({ ticketNumber, verification }),
      });
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Ticket not found');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Track Your Repair</h1>
        <p className="text-sm text-muted-foreground">
          Enter your Repair Ticket ID and registered email or phone number to view live progress.
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleTrack} className="grid sm:grid-cols-3 gap-3">
            <Input
              required
              placeholder="Ticket ID (e.g. RPR-...)"
              value={ticketNumber}
              onChange={(e) => setTicketNumber(e.target.value)}
            />
            <Input
              required
              placeholder="Email or Phone Number"
              value={verification}
              onChange={(e) => setVerification(e.target.value)}
            />
            <Button type="submit" disabled={loading}>
              <Search className="h-4 w-4" />
              {loading ? 'Checking...' : 'Track Status'}
            </Button>
          </form>
          {error && <p className="text-sm text-destructive mt-3">{error}</p>}
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardContent className="p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
              <div>
                <p className="text-xs text-muted-foreground">Ticket {result.ticket_number}</p>
                <h2 className="text-xl font-bold">
                  {result.brand_name} {result.device_model}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Issues: {result.issues.join(', ')}
                </p>
              </div>
              <Badge>{result.status.replace(/_/g, ' ')}</Badge>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-muted-foreground">Estimate / Approved Total:</span>{' '}
                <strong>{formatCurrency(result.approved_total ?? result.initial_estimate_total)}</strong>
              </div>
              {result.appointment_date && (
                <div>
                  <span className="text-muted-foreground">Appointment:</span>{' '}
                  <strong>{result.appointment_date.slice(0, 10)} · {result.time_slot}</strong>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-sm">Progress Timeline</h3>
              <div className="space-y-3">
                {result.timeline.map((t, idx) => (
                  <div key={idx} className="flex gap-3 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium capitalize">{t.new_status.replace(/_/g, ' ')}</p>
                      {t.customer_note && <p className="text-xs text-muted-foreground">{t.customer_note}</p>}
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(t.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
