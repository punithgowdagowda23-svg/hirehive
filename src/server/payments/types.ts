export interface CreateOrderInput {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes: Record<string, string>;
}

export interface ProviderOrderResult {
  provider: string;
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  publicKeyId: string;
}

export interface VerifyPaymentSignatureInput {
  orderId: string;
  paymentId: string;
  signature: string;
}

export interface VerifiedWebhookEvent {
  eventId: string;
  eventType: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  amountPaise?: number;
  method?: string;
  rawPayload: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: string;
  isConfigured(): boolean;
  isWebhookConfigured(): boolean;
  getPublicKeyId(): string;
  createOrder(input: CreateOrderInput): Promise<ProviderOrderResult>;
  verifyCheckoutSignature(input: VerifyPaymentSignatureInput): boolean;
  verifyAndParseWebhook(rawBody: Buffer, signatureHeader: string): VerifiedWebhookEvent | null;
}
