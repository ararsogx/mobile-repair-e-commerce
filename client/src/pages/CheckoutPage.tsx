import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, Copy, Check } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useCart } from '@/hooks/useCart';
import { useAuth } from '@/hooks/useAuth';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';

interface CheckoutResult {
  orderNumber: string;
  status: string;
  totalAmount: number;
  payment: {
    provider: string;
    status: string;
    message: string;
    manualInstructions?: {
      channelLabel: string;
      accountName: string;
      phone?: string;
      accountNumber?: string;
      amount: number;
      currency: string;
      reference: string;
    };
  };
}

export function CheckoutPage() {
  const { cart } = useCart();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [customerName, setCustomerName] = useState(
    user ? `${user.firstName} ${user.lastName}` : ''
  );
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<'standard_shipping' | 'express_shipping' | 'in_store_pickup'>('standard_shipping');
  const [paymentMethod, setPaymentMethod] = useState<'telebirr_manual' | 'cbe_manual'>('telebirr_manual');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckoutResult | null>(null);
  const [telebirrRef, setTelebirrRef] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [refSubmitted, setRefSubmitted] = useState(false);
  const [copiedText, setCopiedText] = useState('');

  function copyValue(val: string) {
    navigator.clipboard?.writeText(val);
    setCopiedText(val);
    setTimeout(() => setCopiedText(''), 2000);
  }

  async function uploadReceiptFile(orderNumber: string, file: File): Promise<string> {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error('Receipt must be a PNG, JPEG, or WEBP image.');
    }
    if (file.size > 1_500_000) {
      throw new Error('Receipt image must be smaller than 1.5 MB.');
    }

    const sigRes = await apiRequest<{
      configured: boolean;
      cloudName?: string;
      apiKey?: string;
      timestamp?: number;
      folder?: string;
      signature?: string;
    }>('/uploads/receipt-signature', {
      method: 'POST',
      body: JSON.stringify({ orderNumber, customerEmail }),
    });

    if (sigRes.data.configured && sigRes.data.cloudName && sigRes.data.apiKey && sigRes.data.signature) {
      const form = new FormData();
      form.append('file', file);
      form.append('api_key', sigRes.data.apiKey);
      form.append('timestamp', String(sigRes.data.timestamp));
      form.append('folder', sigRes.data.folder || 'mobile-commerce/receipts');
      form.append('signature', sigRes.data.signature);

      const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${sigRes.data.cloudName}/image/upload`,
        { method: 'POST', body: form }
      );
      const uploaded = await uploadRes.json();
      if (!uploadRes.ok || !uploaded.secure_url) {
        throw new Error('Cloudinary receipt upload failed.');
      }
      return uploaded.secure_url as string;
    }

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read receipt file.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleSubmitTelebirrRef(e: React.FormEvent) {
    e.preventDefault();
    if (!result) return;
    setError('');
    setUploadingReceipt(true);
    try {
      let receiptUrl: string | undefined;
      if (receiptFile) {
        receiptUrl = await uploadReceiptFile(result.orderNumber, receiptFile);
      }
      await apiRequest('/payments/manual-telebirr/submit', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber: result.orderNumber,
          customerEmail,
          transactionReference: telebirrRef,
          receiptUrl,
        }),
      });
      setRefSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit Telebirr reference');
    } finally {
      setUploadingReceipt(false);
    }
  }

  if (result) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <Card>
          <CardContent className="p-8 text-center space-y-5">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <h1 className="text-2xl font-bold">Order Created: {result.orderNumber}</h1>
            <p className="text-sm text-muted-foreground">
              Status: <strong className="text-foreground">{result.status}</strong> · Total:{' '}
              <strong className="text-foreground">{formatCurrency(result.totalAmount)}</strong>
            </p>
            {result.payment.manualInstructions ? (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-5 text-left space-y-3 text-sm">
                <p className="font-semibold text-blue-950">
                  {result.payment.manualInstructions.channelLabel} Transfer Instructions
                </p>
                <div className="space-y-1 text-blue-900 text-xs sm:text-sm">
                  <p>
                    1. Send <strong>{formatCurrency(result.payment.manualInstructions.amount)}</strong> via{' '}
                    <strong>{result.payment.manualInstructions.channelLabel}</strong>
                  </p>
                  {result.payment.manualInstructions.phone && (
                    <p className="flex flex-wrap items-center gap-2">
                      <span>2. Receiver Phone:</span>
                      <strong className="font-mono">{result.payment.manualInstructions.phone}</strong>
                      <button
                        type="button"
                        onClick={() => copyValue(result.payment.manualInstructions!.phone!)}
                        className="inline-flex items-center gap-1 rounded-md bg-white border border-blue-200 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                      >
                        {copiedText === result.payment.manualInstructions.phone ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedText === result.payment.manualInstructions.phone ? 'Copied' : 'Copy'}
                      </button>
                    </p>
                  )}
                  {result.payment.manualInstructions.accountNumber && (
                    <p className="flex flex-wrap items-center gap-2">
                      <span>2. CBE Account:</span>
                      <strong className="font-mono">{result.payment.manualInstructions.accountNumber}</strong>
                      <button
                        type="button"
                        onClick={() => copyValue(result.payment.manualInstructions!.accountNumber!)}
                        className="inline-flex items-center gap-1 rounded-md bg-white border border-blue-200 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                      >
                        {copiedText === result.payment.manualInstructions.accountNumber ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedText === result.payment.manualInstructions.accountNumber ? 'Copied' : 'Copy'}
                      </button>
                    </p>
                  )}
                  <p>
                    3. Reference / Note:{' '}
                    <strong className="font-mono">{result.payment.manualInstructions.reference}</strong>
                  </p>
                </div>
                {refSubmitted ? (
                  <p className="text-xs font-semibold text-emerald-700">
                    Transaction reference ({telebirrRef}) submitted! Our team will verify and confirm your order shortly.
                  </p>
                ) : (
                  <form onSubmit={handleSubmitTelebirrRef} className="space-y-2.5 pt-2">
                    <Input
                      required
                      placeholder="Enter Transaction Reference / FT Number"
                      value={telebirrRef}
                      onChange={(e) => setTelebirrRef(e.target.value)}
                      className="bg-white"
                    />
                    <div>
                      <label className="block text-xs font-medium text-blue-950 mb-1">
                        Upload Transfer Receipt Screenshot (PNG/JPEG/WEBP, max 1.5 MB)
                      </label>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                        className="block w-full text-xs text-blue-900 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-700"
                      />
                    </div>
                    <Button type="submit" disabled={uploadingReceipt}>
                      {uploadingReceipt ? 'Uploading...' : 'Submit Reference & Receipt'}
                    </Button>
                  </form>
                )}
                {error && <p className="text-xs text-destructive">{error}</p>}
              </div>
            ) : (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 text-left">
                <strong>Payment Gateway Notice:</strong> {result.payment.message}
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/orders/track"><Button variant="outline">Track This Order</Button></Link>
              <Link to="/catalog"><Button variant="outline">Continue Shopping</Button></Link>
              {user && <Link to="/account"><Button>View My Orders</Button></Link>}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<CheckoutResult>('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress: { line1, city, country },
          deliveryMethod,
          paymentMethod,
        }),
      });
      setResult(res.data);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-2xl sm:text-3xl font-bold mb-8">Secure Checkout</h1>
      <form onSubmit={handleSubmit} className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardContent className="p-6 space-y-4">
              <h2 className="font-semibold text-base">1. Contact Information</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <Input required placeholder="Full Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                <Input required type="email" placeholder="Email Address" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                <Input required placeholder="Phone Number" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="sm:col-span-2" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-4">
              <h2 className="font-semibold text-base">2. Delivery Address &amp; Method</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <Input required placeholder="Street Address" value={line1} onChange={(e) => setLine1(e.target.value)} className="sm:col-span-2" />
                <Input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
                <Input required placeholder="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
              </div>
              <div className="grid sm:grid-cols-3 gap-3 pt-2">
                {[
                  { id: 'standard_shipping', label: 'Standard Shipping', sub: 'Free over $250' },
                  { id: 'express_shipping', label: 'Express Courier', sub: '$25.00' },
                  { id: 'in_store_pickup', label: 'In-Store Pickup', sub: 'Free' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDeliveryMethod(m.id as typeof deliveryMethod)}
                    className={`p-3 rounded-lg border text-left text-sm ${
                      deliveryMethod === m.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''
                    }`}
                  >
                    <div className="font-medium">{m.label}</div>
                    <div className="text-xs text-muted-foreground">{m.sub}</div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-4">
              <h2 className="font-semibold text-base">3. Payment Method</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'telebirr_manual',
                    label: 'Telebirr Transfer',
                    sub: 'Send via Telebirr & upload receipt',
                  },
                  {
                    id: 'cbe_manual',
                    label: 'CBE (Commercial Bank of Ethiopia)',
                    sub: 'Bank transfer via CBE & upload receipt',
                  },
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id as typeof paymentMethod)}
                    className={`p-3.5 rounded-xl border text-left text-sm transition-all ${
                      paymentMethod === pm.id
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'hover:border-foreground/30'
                    }`}
                  >
                    <div className="font-semibold">{pm.label}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{pm.sub}</div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardContent className="p-6 space-y-4">
            <h2 className="font-semibold text-base">Order Summary</h2>
            <div className="space-y-2 text-sm">
              {(cart?.items || []).map((i) => (
                <div key={i.id} className="flex justify-between text-xs">
                  <span className="truncate pr-2">{i.quantity}× {i.productName}</span>
                  <span>{formatCurrency(i.lineTotal)}</span>
                </div>
              ))}
              <div className="border-t pt-3 flex justify-between font-bold text-base">
                <span>Estimated Total</span>
                <span>{formatCurrency(cart?.total ?? 0)}</span>
              </div>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={submitting || !cart?.items.length}>
              <Lock className="h-4 w-4" />
              {submitting ? 'Processing...' : 'Place Order'}
            </Button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
