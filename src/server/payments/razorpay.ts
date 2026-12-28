import crypto from 'node:crypto';
import type {
  CreateOrderInput,
  PaymentProvider,
  ProviderOrderResult,
  VerifiedWebhookEvent,
  VerifyPaymentSignatureInput,
} from './types.ts';

export class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay';

  private getKeyId(): string {
    return (process.env.RAZORPAY_KEY_ID || '').trim();
  }

  private getKeySecret(): string {
    return (process.env.RAZORPAY_KEY_SECRET || '').trim();
  }

  private getWebhookSecret(): string {
    return (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  }

  isConfigured(): boolean {
    const id = this.getKeyId();
    const secret = this.getKeySecret();
    return Boolean(id && secret && !id.startsWith('MY_') && !secret.startsWith('MY_'));
  }

  isWebhookConfigured(): boolean {
    const sec = this.getWebhookSecret();
    return Boolean(sec && !sec.startsWith('MY_'));
  }

  getPublicKeyId(): string {
    return this.getKeyId();
  }

  async createOrder(input: CreateOrderInput): Promise<ProviderOrderResult> {
    if (!this.isConfigured()) {
      throw new Error('RAZORPAY_NOT_CONFIGURED');
    }

    const auth = Buffer.from(`${this.getKeyId()}:${this.getKeySecret()}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.receipt.slice(0, 40),
        notes: input.notes,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('Razorpay order creation failed:', resp.status, errText);
      throw new Error('RAZORPAY_ORDER_FAILED');
    }

    const data = (await resp.json()) as {
      id: string;
      amount: number;
      currency: string;
    };

    return {
      provider: this.name,
      providerOrderId: data.id,
      amountPaise: Number(data.amount),
      currency: String(data.currency || input.currency),
      publicKeyId: this.getKeyId(),
    };
  }

  verifyCheckoutSignature(input: VerifyPaymentSignatureInput): boolean {
    const secret = this.getKeySecret();
    if (!secret || !input.orderId || !input.paymentId || !input.signature) {
      return false;
    }
    const payload = `${input.orderId}|${input.paymentId}`;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    try {
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(input.signature.trim(), 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }

  verifyAndParseWebhook(rawBody: Buffer, signatureHeader: string): VerifiedWebhookEvent | null {
    const webhookSecret = this.getWebhookSecret();
    if (!webhookSecret || !signatureHeader || !rawBody || rawBody.length === 0) {
      return null;
    }

    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    try {
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(signatureHeader.trim(), 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
      }
    } catch {
      return null;
    }

    const parsed = JSON.parse(rawBody.toString('utf8')) as {
      id?: string;
      event?: string;
      created_at?: number;
      payload?: {
        payment?: { entity?: Record<string, unknown> };
        order?: { entity?: Record<string, unknown> };
        refund?: { entity?: Record<string, unknown> };
      };
    };

    const paymentEntity = parsed.payload?.payment?.entity;
    const orderEntity = parsed.payload?.order?.entity;
    const refundEntity = parsed.payload?.refund?.entity;

    const providerOrderId =
      (typeof paymentEntity?.order_id === 'string' && paymentEntity.order_id) ||
      (typeof orderEntity?.id === 'string' && orderEntity.id) ||
      undefined;

    const providerPaymentId =
      (typeof paymentEntity?.id === 'string' && paymentEntity.id) ||
      (typeof refundEntity?.payment_id === 'string' && refundEntity.payment_id) ||
      undefined;

    const amountPaise =
      typeof paymentEntity?.amount === 'number'
        ? paymentEntity.amount
        : typeof refundEntity?.amount === 'number'
          ? refundEntity.amount
          : undefined;

    const eventType = String(parsed.event || 'unknown');
    const eventId =
      (typeof parsed.id === 'string' && parsed.id) ||
      crypto
        .createHash('sha256')
        .update(`${eventType}:${providerOrderId || ''}:${providerPaymentId || ''}:${rawBody.toString('utf8')}`)
        .digest('hex');

    return {
      eventId,
      eventType,
      providerOrderId,
      providerPaymentId,
      amountPaise,
      method: typeof paymentEntity?.method === 'string' ? paymentEntity.method : undefined,
      rawPayload: parsed as unknown as Record<string, unknown>,
    };
  }
}

export const activePaymentProvider: PaymentProvider = new RazorpayProvider();
