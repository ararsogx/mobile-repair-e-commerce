import crypto from 'crypto';
import { env } from '../config/env.js';

export interface PaymentInitiationRequest {
  orderId: string;
  orderNumber: string;
  amount: number;
  currency: string;
  customerEmail: string;
  idempotencyKey: string;
  returnUrl: string;
  notifyUrl?: string;
}

export interface PaymentInitiationResult {
  provider: string;
  status: 'initiated' | 'pending_configuration';
  providerReference?: string;
  checkoutUrl?: string;
  manualInstructions?: {
    channelLabel: string;
    accountName: string;
    phone?: string;
    accountNumber?: string;
    amount: number;
    currency: string;
    reference: string;
  };
  message: string;
}

export interface PaymentVerificationResult {
  verified: boolean;
  providerReference: string;
  amount: number;
  currency: string;
  raw: Record<string, unknown>;
}

export interface PaymentGatewayAdapter {
  readonly providerName: string;
  initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResult>;
  verifyPayment(reference: string): Promise<PaymentVerificationResult>;
  verifyWebhookSignature(payload: Record<string, unknown>, signature: string): boolean;
}

export class PendingPaymentGateway implements PaymentGatewayAdapter {
  readonly providerName = 'pending';

  async initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResult> {
    return {
      provider: this.providerName,
      status: 'pending_configuration',
      providerReference: `PENDING-${req.orderNumber}`,
      message:
        'Payment gateway integration is pending credentials. Order saved as awaiting_payment.',
    };
  }

  async verifyPayment(reference: string): Promise<PaymentVerificationResult> {
    return {
      verified: false,
      providerReference: reference,
      amount: 0,
      currency: env.BUSINESS_CURRENCY,
      raw: { reason: 'Payment gateway not yet configured' },
    };
  }

  verifyWebhookSignature(_payload: Record<string, unknown>, _signature: string): boolean {
    return false;
  }
}

export class TelebirrPaymentGateway implements PaymentGatewayAdapter {
  readonly providerName = 'telebirr';

  private isConfigured(): boolean {
    return Boolean(
      env.TELEBIRR_FABRIC_APP_ID &&
        env.TELEBIRR_APP_SECRET &&
        env.TELEBIRR_MERCHANT_APP_ID &&
        env.TELEBIRR_SHORT_CODE &&
        env.TELEBIRR_PRIVATE_KEY
    );
  }

  private buildSignString(fields: Record<string, unknown>): string {
    return Object.keys(fields)
      .filter((k) => k !== 'sign' && k !== 'sign_type' && fields[k] !== undefined && fields[k] !== '')
      .sort()
      .map((k) => `${k}=${typeof fields[k] === 'object' ? JSON.stringify(fields[k]) : String(fields[k])}`)
      .join('&');
  }

  private signPayload(fields: Record<string, unknown>): string {
    const signStr = this.buildSignString(fields);
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signStr);
    signer.end();
    const formattedKey = env.TELEBIRR_PRIVATE_KEY.replace(/\\n/g, '\n');
    return signer.sign(formattedKey, 'base64');
  }

  private async applyFabricToken(): Promise<string> {
    const res = await fetch(`${env.TELEBIRR_BASE_URL}/payment/v1/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-APP-Key': env.TELEBIRR_FABRIC_APP_ID,
      },
      body: JSON.stringify({ appSecret: env.TELEBIRR_APP_SECRET }),
    });
    if (!res.ok) {
      throw new Error(`Telebirr fabric token request failed (${res.status})`);
    }
    const json = (await res.json()) as { token?: string };
    if (!json.token) {
      throw new Error('Telebirr fabric token missing in response');
    }
    return json.token;
  }

  async initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResult> {
    if (!this.isConfigured()) {
      return {
        provider: this.providerName,
        status: 'pending_configuration',
        providerReference: `TELEBIRR-PENDING-${req.orderNumber}`,
        message:
          'Telebirr selected (ETB). Add TELEBIRR_FABRIC_APP_ID, TELEBIRR_APP_SECRET, TELEBIRR_MERCHANT_APP_ID, TELEBIRR_SHORT_CODE, and TELEBIRR_PRIVATE_KEY in .env to enable live checkout.',
      };
    }

    const token = await this.applyFabricToken();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonceStr = crypto.randomBytes(16).toString('hex');

    const bizContent: Record<string, unknown> = {
      trans_currency: 'ETB',
      total_amount: req.amount.toFixed(2),
      merch_order_id: req.orderNumber,
      merch_code: env.TELEBIRR_SHORT_CODE,
      appid: env.TELEBIRR_MERCHANT_APP_ID,
      trade_type: 'Checkout',
      title: `Order ${req.orderNumber}`,
      timeout_express: '120m',
      notify_url: req.notifyUrl || `${env.STOREFRONT_URL}/api/v1/payments/webhook/telebirr`,
      redirect_url: req.returnUrl,
    };

    const requestBody: Record<string, unknown> = {
      timestamp,
      nonce_str: nonceStr,
      method: 'payment.preorder',
      version: '1.0',
      biz_content: bizContent,
    };
    requestBody.sign = this.signPayload({ ...requestBody, ...bizContent });
    requestBody.sign_type = 'SHA256WithRSA';

    const res = await fetch(`${env.TELEBIRR_BASE_URL}/payment/v1/merchant/preOrder`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-APP-Key': env.TELEBIRR_FABRIC_APP_ID,
        Authorization: token,
      },
      body: JSON.stringify(requestBody),
    });

    const data = (await res.json()) as {
      result?: string;
      biz_content?: { prepay_id?: string };
      checkoutUrl?: string;
    };

    if (!res.ok || data.result !== 'SUCCESS') {
      throw new Error(`Telebirr preOrder failed: ${JSON.stringify(data)}`);
    }

    return {
      provider: this.providerName,
      status: 'initiated',
      providerReference: data.biz_content?.prepay_id || req.orderNumber,
      checkoutUrl: data.checkoutUrl,
      message: 'Telebirr payment session initiated.',
    };
  }

  async verifyPayment(reference: string): Promise<PaymentVerificationResult> {
    if (!this.isConfigured()) {
      return {
        verified: false,
        providerReference: reference,
        amount: 0,
        currency: 'ETB',
        raw: { reason: 'Telebirr credentials not configured in .env' },
      };
    }

    const token = await this.applyFabricToken();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonceStr = crypto.randomBytes(16).toString('hex');
    const bizContent = {
      appid: env.TELEBIRR_MERCHANT_APP_ID,
      merch_code: env.TELEBIRR_SHORT_CODE,
      merch_order_id: reference,
    };
    const payload: Record<string, unknown> = {
      timestamp,
      nonce_str: nonceStr,
      method: 'payment.queryorder',
      version: '1.0',
      biz_content: bizContent,
    };
    payload.sign = this.signPayload({ ...payload, ...bizContent });
    payload.sign_type = 'SHA256WithRSA';

    const res = await fetch(`${env.TELEBIRR_BASE_URL}/payment/v1/merchant/queryOrder`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-APP-Key': env.TELEBIRR_FABRIC_APP_ID,
        Authorization: token,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      result?: string;
      biz_content?: { order_status?: string; total_amount?: string; trans_currency?: string };
    };
    const paid = data.result === 'SUCCESS' && data.biz_content?.order_status === 'PAY_SUCCESS';
    return {
      verified: paid,
      providerReference: reference,
      amount: Number(data.biz_content?.total_amount || 0),
      currency: data.biz_content?.trans_currency || 'ETB',
      raw: data as Record<string, unknown>,
    };
  }

  verifyWebhookSignature(payload: Record<string, unknown>, signature: string): boolean {
    if (!env.TELEBIRR_PUBLIC_KEY || !signature) return false;
    const signStr = this.buildSignString(payload);
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(signStr);
    verifier.end();
    const formattedPub = env.TELEBIRR_PUBLIC_KEY.replace(/\\n/g, '\n');
    return verifier.verify(formattedPub, signature, 'base64');
  }
}

export class ManualTelebirrGateway implements PaymentGatewayAdapter {
  readonly providerName = 'telebirr_manual';

  async initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResult> {
    return {
      provider: this.providerName,
      status: 'initiated',
      providerReference: `MANUAL-${req.orderNumber}`,
      manualInstructions: {
        channelLabel: 'Telebirr',
        accountName: env.TELEBIRR_MANUAL_ACCOUNT_NAME,
        phone: env.TELEBIRR_MANUAL_PHONE,
        amount: req.amount,
        currency: req.currency,
        reference: req.orderNumber,
      },
      message: `Transfer ${req.amount.toFixed(2)} ${req.currency} via Telebirr to ${env.TELEBIRR_MANUAL_PHONE} (${env.TELEBIRR_MANUAL_ACCOUNT_NAME}) using reference ${req.orderNumber}, then submit your Telebirr transaction ID for verification.`,
    };
  }

  async verifyPayment(reference: string): Promise<PaymentVerificationResult> {
    return {
      verified: false,
      providerReference: reference,
      amount: 0,
      currency: env.BUSINESS_CURRENCY,
      raw: { reason: 'Manual Telebirr transfers require staff verification in Admin Console.' },
    };
  }

  verifyWebhookSignature(_payload: Record<string, unknown>, _signature: string): boolean {
    return false;
  }
}

export class ManualCbeGateway implements PaymentGatewayAdapter {
  readonly providerName = 'cbe_manual';

  async initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResult> {
    return {
      provider: this.providerName,
      status: 'initiated',
      providerReference: `CBE-${req.orderNumber}`,
      manualInstructions: {
        channelLabel: 'Commercial Bank of Ethiopia (CBE)',
        accountName: env.CBE_ACCOUNT_NAME,
        accountNumber: env.CBE_ACCOUNT_NUMBER,
        amount: req.amount,
        currency: req.currency,
        reference: req.orderNumber,
      },
      message: `Transfer ${req.amount.toFixed(2)} ${req.currency} via CBE to account ${env.CBE_ACCOUNT_NUMBER} (${env.CBE_ACCOUNT_NAME}) using reference ${req.orderNumber}, then submit your transaction reference and receipt.`,
    };
  }

  async verifyPayment(reference: string): Promise<PaymentVerificationResult> {
    return {
      verified: false,
      providerReference: reference,
      amount: 0,
      currency: env.BUSINESS_CURRENCY,
      raw: { reason: 'Manual CBE transfers require staff verification in Admin Console.' },
    };
  }

  verifyWebhookSignature(_payload: Record<string, unknown>, _signature: string): boolean {
    return false;
  }
}

export function getPaymentGateway(preferredMethod?: string): PaymentGatewayAdapter {
  if (preferredMethod === 'cbe_manual') {
    return new ManualCbeGateway();
  }
  if (preferredMethod === 'telebirr_manual') {
    return new ManualTelebirrGateway();
  }
  if (env.PAYMENT_PROVIDER === 'cbe_manual') {
    return new ManualCbeGateway();
  }
  if (env.PAYMENT_PROVIDER === 'telebirr_manual') {
    return new ManualTelebirrGateway();
  }
  if (env.PAYMENT_PROVIDER === 'telebirr') {
    return new TelebirrPaymentGateway();
  }
  return new PendingPaymentGateway();
}
