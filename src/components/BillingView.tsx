import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ApiErrorPayload, api } from '../lib/api';
import { PaymentOrderRecord, PaymentTransactionRecord, SubscriptionPlan } from '../types/hirehive';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: any) => void) => void;
    };
  }
}

async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.setAttribute('data-razorpay-checkout', 'true');
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const BillingView: React.FC = () => {
  const {
    profile,
    plans: publicPlans,
    entitlements,
    setEntitlements,
    paymentConfigured,
    refreshBillingAndAuth,
    navigate,
    pushToast,
  } = useAppState();

  const [orders, setOrders] = useState<PaymentOrderRecord[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransactionRecord[]>([]);
  const [overviewPlans, setOverviewPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [checkoutPlanCode, setCheckoutPlanCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [webhookConfigured, setWebhookConfigured] = useState<boolean>(false);
  const [availableCreditPaise, setAvailableCreditPaise] = useState(0);
  const [reservedCreditPaise, setReservedCreditPaise] = useState(0);
  const [applyReferralCredits, setApplyReferralCredits] = useState(true);

  const loadBillingOverview = useCallback(async () => {
    if (!profile.signedIn) return;
    setLoading(true);
    try {
      const [res, referralRes] = await Promise.all([
        api.billing.getOverview(),
        api.referrals.summary().catch(() => null),
      ]);
      setEntitlements(res.entitlements);
      setOverviewPlans(res.plans);
      setOrders(res.orders);
      setTransactions(res.transactions);
      setWebhookConfigured(res.webhookConfigured);
      setAvailableCreditPaise(referralRes?.referral.availablePaise || 0);
      setReservedCreditPaise(referralRes?.referral.reservedPaise || 0);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [profile.signedIn, setEntitlements]);

  useEffect(() => {
    loadBillingOverview();
  }, [loadBillingOverview]);

  const activePlans = overviewPlans.length > 0 ? overviewPlans : publicPlans;

  // Fallback Razorpay Payment Links (fixed-price). Used only when in-app checkout/discount flow is unavailable.
  // NOTE: Payment Links cannot auto-apply in-app referral-credit discounts; server-side checkout does.
  const PAYMENT_LINKS: Record<string, string> = {
    monthly: 'https://rzp.io/rzp/IFg0UpmU',      // INR 59
    half_yearly: 'https://rzp.io/rzp/cohRu12',   // INR 129
    yearly: 'https://rzp.io/rzp/MFelR7Fb',       // INR 199
  };

  const openPaymentLinkFallback = (plan: SubscriptionPlan, reason?: string) => {
    const link = PAYMENT_LINKS[plan.code];
    if (!link) {
      setErrorMsg(reason || 'Unable to start checkout for this plan.');
      return false;
    }
    const note = reason ? `${reason} ` : '';
    setErrorMsg(`${note}Use the secure Razorpay payment link for ${plan.name}. Referral-credit discounts apply only in the in-app checkout; this link charges the standard plan price.`);
    window.open(link, '_blank', 'noopener,noreferrer');
    return true;
  };

  const handleStartUpgrade = async (plan: SubscriptionPlan) => {
    setErrorMsg('');
    if (!profile.signedIn) {
      pushToast('Please sign in or register first before purchasing a subscription.', 'neutral');
      navigate('profile');
      return;
    }

    const paymentLink = PAYMENT_LINKS[plan.code];
    setCheckoutPlanCode(plan.code);
    try {
      const idempotencyKey = `${profile.uid || profile.email}:${plan.code}:${Math.floor(Date.now() / 15000)}`;
      const order = await api.billing.createOrder({ planCode: plan.code, idempotencyKey, applyCredits: applyReferralCredits });
      if (order.creditOnly && order.entitlements) {
        setEntitlements(order.entitlements);
        await Promise.all([loadBillingOverview(), refreshBillingAndAuth()]);
        pushToast(`${order.planName || plan.name} activated using referral credits.`, 'success');
        setCheckoutPlanCode(null);
        return;
      }
      if (!order.providerOrderId || !order.publicKeyId || !order.user) {
        throw new Error('The server did not return a valid Razorpay order.');
      }

      const scriptReady = await loadRazorpayCheckoutScript();
      if (!scriptReady || !window.Razorpay) {
        if (paymentLink) {
          openPaymentLinkFallback(plan, 'Could not load Razorpay Checkout script.');
          setCheckoutPlanCode(null);
          return;
        }
        setErrorMsg('Could not load Razorpay Checkout script. Please check connectivity and try again.');
        setCheckoutPlanCode(null);
        return;
      }

      const rzp = new window.Razorpay({
        key: order.publicKeyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'HireHive Career Workspace',
        description: `${order.planName || plan.name} Subscription`,
        order_id: order.providerOrderId,
        prefill: {
          name: order.user.name,
          email: order.user.email,
        },
        theme: {
          color: '#C2410C',
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await api.billing.verifyPayment(response);
            setEntitlements(verifyRes.entitlements);
            await Promise.all([loadBillingOverview(), refreshBillingAndAuth()]);
            pushToast(`${order.planName || plan.name} activated!`, 'success');
          } catch (verifyErr: unknown) {
            const p = verifyErr as ApiErrorPayload;
            setErrorMsg(p?.error || 'Payment signature verification failed.');
          } finally {
            setCheckoutPlanCode(null);
          }
        },
        modal: {
          ondismiss: () => {
            setCheckoutPlanCode(null);
            loadBillingOverview();
          },
        },
      });

      rzp.on('payment.failed', (failResp: any) => {
        setCheckoutPlanCode(null);
        const msg = failResp?.error?.description || 'Payment failed in Razorpay Checkout.';
        if (paymentLink) {
          openPaymentLinkFallback(plan, msg);
        } else {
          setErrorMsg(msg);
        }
        loadBillingOverview();
      });

      rzp.open();
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      const msg = payload?.error || (err instanceof Error ? err.message : 'Unable to start Razorpay checkout order.');
      // Fallback to fixed-price Razorpay payment link when in-app checkout/discount flow is unavailable.
      if (paymentLink) {
        openPaymentLinkFallback(plan, msg);
      } else {
        setErrorMsg(msg);
      }
      setCheckoutPlanCode(null);
    }
  };

  const handleCancelSubscription = async (immediate: boolean) => {
    setErrorMsg('');
    try {
      const res = await api.billing.cancelSubscription(immediate);
      setEntitlements(res.entitlements);
      await loadBillingOverview();
      pushToast(
        immediate
          ? 'Subscription cancelled immediately. Reverted to Free Forever.'
          : 'Auto-renewal cancelled. Paid quota remains active until your expiry date.',
        'neutral'
      );
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      setErrorMsg(payload?.error || 'Unable to update subscription status.');
    }
  };

  const isPaidActive =
    entitlements &&
    entitlements.plan.pricePaise > 0 &&
    (entitlements.subscriptionStatus === 'active' || entitlements.subscriptionStatus === 'cancelled');

  return (
    <div className="space-y-6">
      {/* Current Subscription & Usage Quotas */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
              Subscription Plans & Usage Billing
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Transparent INR pricing via Razorpay Checkout with server-verified monthly AI credits.
            </p>
          </div>
          {!profile.signedIn && (
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold self-start sm:self-center"
            >
              Sign In / Register to Subscribe
            </button>
          )}
        </div>

        <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
          <span>
            Free browser tools (Resume Roast, Job Gap Meter, Learning Hub, and Free Certs Directory) always remain accessible without payment. Subscriptions only expand monthly AI Interview sessions, hints, AI Portfolio enhancements, and template options.
          </span>
        </div>

        {!paymentConfigured && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Razorpay API keys (<span className="font-mono-nums">RAZORPAY_KEY_ID</span> /{' '}
              <span className="font-mono-nums">RAZORPAY_KEY_SECRET</span>) are not currently configured in environment secrets. Plan activation waits for real verified checkout or webhook events and never simulates payment success.
            </span>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {profile.signedIn && entitlements && (
          <div className="p-4 sm:p-5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Current Subscription</div>
                <div className="text-lg font-display font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                  <span>{entitlements.plan.name}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                    {entitlements.subscriptionStatus}
                  </span>
                </div>
                {entitlements.expiresAt && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-nums">
                    Valid until {entitlements.expiresAt.slice(0, 10)} · Billing cycle usage period {entitlements.periodKey}
                  </p>
                )}
              </div>

              {isPaidActive && (
                <div className="flex flex-wrap gap-2">
                  {entitlements.subscriptionStatus === 'active' && (
                    <button
                      type="button"
                      onClick={() => handleCancelSubscription(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Renewal</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCancelSubscription(true)}
                    className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold"
                  >
                    Downgrade Immediately
                  </button>
                </div>
              )}
            </div>

            {/* Quota Progress Meters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {[
                {
                  label: 'AI Interview Sessions',
                  used: entitlements.usage.interviewSessions,
                  limit: entitlements.plan.quotas.interviewSessionsPerMonth,
                },
                {
                  label: 'AI Interview Hints',
                  used: entitlements.usage.aiHints,
                  limit: entitlements.plan.quotas.aiHintsPerMonth,
                },
                {
                  label: 'Portfolio AI Enhancements',
                  used: entitlements.usage.portfolioAiEnhancements,
                  limit: entitlements.plan.quotas.portfolioAiEnhancementsPerMonth,
                },
              ].map((meter) => {
                const pct = meter.limit > 0 ? Math.min(100, Math.round((meter.used / meter.limit) * 100)) : 100;
                return (
                  <div
                    key={meter.label}
                    className="p-3 rounded-xl bg-white dark:bg-[#151C24] border border-[#E5DFD5] dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between font-medium text-slate-700 dark:text-slate-300">
                      <span>{meter.label}</span>
                      <span className="font-mono-nums font-bold text-slate-900 dark:text-white">
                        {meter.used}/{meter.limit}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EFEAE2] dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-[#C2410C]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {profile.signedIn && profile.role === 'student' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Referral credits</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Available: ₹{(availableCreditPaise / 100).toFixed(2)}. Credits are reserved for checkout and applied server-side.
              {reservedCreditPaise > 0 && ` ₹${(reservedCreditPaise / 100).toFixed(2)} is reserved for pending checkouts.`}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={applyReferralCredits}
              onChange={(event) => setApplyReferralCredits(event.target.checked)}
              disabled={availableCreditPaise <= 0 || checkoutPlanCode !== null}
            />
            Apply available credits to a Premium purchase
          </label>
        </section>
      )}

      {/* Plans Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {activePlans.map((plan) => {
          const isFree = plan.pricePaise === 0;
          const isCurrent = entitlements?.plan.code === plan.code;
          const cadence = isFree
            ? 'forever'
            : plan.billingIntervalDays === 30
              ? '/ month'
              : plan.billingIntervalDays === 180
                ? '/ 6 months'
                : `/ ${plan.billingIntervalDays} days`;

          return (
            <div
              key={plan.id}
              className={`rounded-2xl border bg-white dark:bg-[#151C24] p-5 flex flex-col justify-between ${
                isCurrent ? 'border-[#C2410C] ring-1 ring-[#C2410C]/40' : 'border-[#E5DFD5] dark:border-slate-800'
              }`}
            >
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{plan.tagline}</div>
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white mt-1">{plan.name}</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-display font-bold font-mono-nums text-slate-900 dark:text-white">
                    {isFree ? '₹0' : `₹${Math.round(plan.pricePaise / 100)}`}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{cadence}</span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 pt-4 border-t border-[#EFEAE2] dark:border-slate-800">
                {isFree ? (
                  <div className="text-center py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {isCurrent ? 'Active Default Tier' : 'Included Baseline'}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={checkoutPlanCode !== null || isCurrent}
                    onClick={() => handleStartUpgrade(plan)}
                    className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors ${
                      isCurrent
                        ? 'bg-emerald-700 text-white cursor-default'
                        : 'bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white'
                    }`}
                  >
                    {checkoutPlanCode === plan.code ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Opening Checkout…</span>
                      </>
                    ) : isCurrent ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Active Plan</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>
                          {applyReferralCredits && availableCreditPaise >= plan.pricePaise
                            ? 'Use credits for this plan'
                            : `Pay ₹${(Math.max(0, plan.pricePaise - (applyReferralCredits ? availableCreditPaise : 0)) / 100).toFixed(2)} via Razorpay`}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Billing & Transactions History */}
      {profile.signedIn && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Billing History & Verified Transactions
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server-verified Razorpay orders & captures ({webhookConfigured ? 'Webhooks active' : 'Checkout HMAC active'}).
              </p>
            </div>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-[#C2410C]" />}
          </div>

          {transactions.length === 0 && orders.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[#E5DFD5] dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
              No payment orders or transactions recorded for this account yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Verified Payments ({transactions.length})
                </h4>
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{tx.plan_name}</div>
                      <div className="font-mono-nums text-[11px] text-slate-500 dark:text-slate-400">
                        {tx.provider_payment_id} · {tx.created_at.slice(0, 10)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-nums font-bold text-slate-900 dark:text-white">
                        ₹{Math.round(tx.amount_paise / 100)}
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                        {tx.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Recent Orders ({orders.length})
                </h4>
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{ord.plan_name}</div>
                      <div className="font-mono-nums text-[11px] text-slate-500 dark:text-slate-400">
                        {ord.provider_order_id} · {ord.created_at.slice(0, 10)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-nums font-bold text-slate-900 dark:text-white">
                        ₹{Math.round(ord.amount_paise / 100)}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-semibold">
                        {ord.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
