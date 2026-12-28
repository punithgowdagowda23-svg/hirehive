import React, { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Save, Shield } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ApiErrorPayload, api } from '../lib/api';
import { SubscriptionPlan } from '../types/hirehive';

export const AdminCmsView: React.FC = () => {
  const {
    profile,
    courses,
    certifications,
    jobs,
    reports: localReports,
    auditLogs: localLogs,
    adminUpdateCertificationStatus,
    adminUpdateJobStatus,
    adminResolveReport,
    refreshBillingAndAuth,
    navigate,
    pushToast,
  } = useAppState();

  const [tab, setTab] = useState<'plans' | 'users' | 'employers' | 'announcements' | 'payments' | 'webhooks' | 'referrals' | 'reports' | 'certs' | 'jobs' | 'courses' | 'audit'>('plans');
  const [serverUsers, setServerUsers] = useState<any[]>([]);
  const [serverEmployers, setServerEmployers] = useState<any[]>([]);
  const [serverAnnouncements, setServerAnnouncements] = useState<any[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<'all' | 'students' | 'employers'>('all');
  const [loading, setLoading] = useState<boolean>(false);
  const [serverPlans, setServerPlans] = useState<SubscriptionPlan[]>([]);
  const [serverReports, setServerReports] = useState<any[]>([]);
  const [serverTransactions, setServerTransactions] = useState<any[]>([]);
  const [serverWebhooks, setServerWebhooks] = useState<any[]>([]);
  const [serverLogs, setServerLogs] = useState<any[]>([]);
  const [serverReferrals, setServerReferrals] = useState<any[]>([]);
  const [referralError, setReferralError] = useState('');
  const [stats, setStats] = useState<{ totalUsers: number; activePaidSubs: number; totalCapturedPaise: number } | null>(null);
  const [savingPlanId, setSavingPlanId] = useState<number | null>(null);

  const isAdmin = profile.role === 'admin';

  const loadAdminOverview = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [res, ue] = await Promise.all([api.admin.getOverview(), api.admin.getUsersAndEmployers()]);
      setServerPlans(res.plans);
      setServerUsers(ue.users || []);
      setServerEmployers(ue.employers || []);
      setServerAnnouncements(ue.announcements || []);
      setServerReports(res.reports);
      setServerTransactions(res.transactions);
      setServerWebhooks(res.webhookEvents);
      setServerLogs(res.auditLogs);
      setStats(res.stats);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  const loadReferralAdmin = useCallback(async () => {
    if (!isAdmin || tab !== 'referrals') return;
    setReferralError('');
    try {
      const result = await api.admin.getReferrals();
      setServerReferrals(result.referrals);
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      setReferralError(payload?.error || 'Could not load referral records.');
    }
  }, [isAdmin, tab]);

  useEffect(() => {
    loadReferralAdmin();
  }, [loadReferralAdmin]);

  const handleReverseReferral = async (attributionId: number) => {
    const reason = window.prompt('Provide an audit reason for reversing this referral reward:');
    if (!reason) return;
    try {
      await api.admin.reverseReferral(attributionId, reason);
      pushToast('Referral reward reversed and recorded in the audit log.', 'success');
      await loadReferralAdmin();
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'Could not reverse this referral reward.', 'error');
    }
  };

  const handlePlanFieldChange = (
    planId: number,
    updater: (plan: SubscriptionPlan) => SubscriptionPlan
  ) => {
    setServerPlans((prev) => prev.map((p) => (p.id === planId ? updater(p) : p)));
  };

  const handleSavePlan = async (plan: SubscriptionPlan) => {
    setSavingPlanId(plan.id);
    try {
      await api.admin.updatePlan(plan.id, {
        name: plan.name,
        tagline: plan.tagline,
        pricePaise: plan.pricePaise,
        billingIntervalDays: plan.billingIntervalDays,
        isActive: plan.isActive,
        quotas: plan.quotas,
      });
      await Promise.all([loadAdminOverview(), refreshBillingAndAuth()]);
      pushToast(`Updated ${plan.name} (₹${Math.round(plan.pricePaise / 100)}).`, 'success');
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'Could not save plan update.', 'error');
    } finally {
      setSavingPlanId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center space-y-3">
        <Shield className="w-8 h-8 text-[#C2410C] mx-auto" />
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">Admin Console Restricted</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in with an admin account or enter your server Admin Passcode in Profile & Privacy to unlock Admin CMS & Billing controls.
        </p>
        <button
          type="button"
          onClick={() => navigate('profile')}
          className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
        >
          Go to Profile & Privacy
        </button>
      </div>
    );
  }

  const combinedReports = serverReports.length > 0 ? serverReports : localReports;
  const combinedLogs = serverLogs.length > 0 ? serverLogs : localLogs;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
              Admin Console — Plans, Billing, Moderation & Audit Log
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Dynamically configure subscription pricing and quotas, inspect verified Razorpay transactions & webhooks, and moderate listings.
            </p>
          </div>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-[#C2410C]" />}
        </div>

        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318]">
              <div className="text-slate-500 dark:text-slate-400">Registered Users</div>
              <div className="text-lg font-display font-bold font-mono-nums text-slate-900 dark:text-white mt-0.5">
                {stats.totalUsers}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318]">
              <div className="text-slate-500 dark:text-slate-400">Active Paid Subscriptions</div>
              <div className="text-lg font-display font-bold font-mono-nums text-slate-900 dark:text-white mt-0.5">
                {stats.activePaidSubs}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318]">
              <div className="text-slate-500 dark:text-slate-400">Verified Captured Revenue</div>
              <div className="text-lg font-display font-bold font-mono-nums text-slate-900 dark:text-white mt-0.5">
                ₹{Math.round(stats.totalCapturedPaise / 100)}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F3EFE8] dark:bg-slate-900 rounded-xl w-fit">
          {(
            [
              { id: 'plans', label: `Plans & Quotas (${serverPlans.length})` },
              { id: 'users', label: `Users (${serverUsers.length})` },
              { id: 'employers', label: `Employers (${serverEmployers.length})` },
              { id: 'announcements', label: `Announcements (${serverAnnouncements.length})` },
              { id: 'payments', label: `Transactions (${serverTransactions.length})` },
              { id: 'webhooks', label: `Webhooks (${serverWebhooks.length})` },
              { id: 'referrals', label: `Referrals (${serverReferrals.length})` },
              { id: 'reports', label: `Reports (${combinedReports.filter((r) => r.status === 'open').length} open)` },
              { id: 'certs', label: `Certs (${certifications.length})` },
              { id: 'jobs', label: `Jobs (${jobs.length})` },
              { id: 'courses', label: `Courses (${courses.length})` },
              { id: 'audit', label: `Audit Logs (${combinedLogs.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {tab === 'referrals' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">Referral rewards & audit</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Inspect attributed registrations and reverse a fraudulent reward. Reversals are retained in the credit ledger and audit log.
            </p>
          </div>
          {referralError && <p role="alert" className="text-xs text-red-600">{referralError}</p>}
          {serverReferrals.length === 0 && !referralError && (
            <p className="text-xs text-slate-500 dark:text-slate-400">No referral records are available.</p>
          )}
          {serverReferrals.map((item) => (
            <div key={item.id} className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
              <div className="text-xs space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {item.referrer_name} ({item.referrer_email}) → {item.referred_name} ({item.referred_email})
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  Status: {item.status} · Plan: {item.reward_plan_code || 'pending'} · Reward: ₹{(Number(item.reward_amount_paise || 0) / 100).toFixed(2)}
                </p>
                <p className="text-slate-500 dark:text-slate-500">
                  Registered: {String(item.created_at).slice(0, 10)} · Verified: {item.verified_at ? String(item.verified_at).slice(0, 10) : 'not verified'}
                </p>
                {item.reversed_at && (
                  <p className="text-red-700 dark:text-red-300">
                    Reversed {String(item.reversed_at).slice(0, 10)} by {item.reversal_actor_email || 'admin'}: {item.reversal_reason}
                  </p>
                )}
              </div>
              {item.status === 'rewarded' && (
                <button
                  type="button"
                  onClick={() => handleReverseReferral(Number(item.id))}
                  className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 dark:text-red-300 text-xs font-semibold"
                >
                  Reverse reward
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === 'plans' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Dynamic Subscription Plan Configuration
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {serverPlans.map((plan) => (
              <div
                key={plan.id}
                className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono-nums text-[11px] text-slate-500 uppercase">{plan.code}</span>
                    <input
                      type="text"
                      value={plan.name}
                      onChange={(e) =>
                        handlePlanFieldChange(plan.id, (p) => ({ ...p, name: e.target.value }))
                      }
                      className="block mt-0.5 font-display font-bold text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 rounded-lg px-2.5 py-1"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={plan.isActive}
                      onChange={(e) =>
                        handlePlanFieldChange(plan.id, (p) => ({ ...p, isActive: e.target.checked }))
                      }
                      className="accent-[#C2410C]"
                    />
                    <span>Active</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Price (INR ₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={Math.round(plan.pricePaise / 100)}
                      onChange={(e) =>
                        handlePlanFieldChange(plan.id, (p) => ({
                          ...p,
                          pricePaise: Math.max(0, Math.round(Number(e.target.value) * 100)),
                        }))
                      }
                      className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Interval (days, 0=forever)</label>
                    <input
                      type="number"
                      min={0}
                      value={plan.billingIntervalDays}
                      onChange={(e) =>
                        handlePlanFieldChange(plan.id, (p) => ({
                          ...p,
                          billingIntervalDays: Math.max(0, Math.round(Number(e.target.value))),
                        }))
                      }
                      className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Interviews / month</label>
                    <input
                      type="number"
                      min={0}
                      value={plan.quotas.interviewSessionsPerMonth}
                      onChange={(e) =>
                        handlePlanFieldChange(plan.id, (p) => ({
                          ...p,
                          quotas: { ...p.quotas, interviewSessionsPerMonth: Math.max(0, Number(e.target.value)) },
                        }))
                      }
                      className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Portfolio AI / month</label>
                    <input
                      type="number"
                      min={0}
                      value={plan.quotas.portfolioAiEnhancementsPerMonth}
                      onChange={(e) =>
                        handlePlanFieldChange(plan.id, (p) => ({
                          ...p,
                          quotas: {
                            ...p.quotas,
                            portfolioAiEnhancementsPerMonth: Math.max(0, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-nums"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingPlanId === plan.id}
                  onClick={() => handleSavePlan(plan)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#C2410C] text-white font-semibold"
                >
                  {savingPlanId === plan.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Save Plan</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'payments' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Verified Payment Transactions
          </h3>
          {serverTransactions.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No Razorpay payment transactions captured yet.</p>
          ) : (
            <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800 text-xs">
              {serverTransactions.map((tx) => (
                <div key={tx.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {tx.user_email} · {tx.plan_name}
                    </div>
                    <div className="font-mono-nums text-slate-500">
                      {tx.provider_payment_id} · {tx.created_at}
                    </div>
                  </div>
                  <div className="text-right font-mono-nums">
                    <div className="font-bold text-slate-900 dark:text-white">₹{Math.round(tx.amount_paise / 100)}</div>
                    <div className="text-emerald-700 dark:text-emerald-400 font-semibold">{tx.status}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'webhooks' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Idempotent Webhook Event Log
          </h3>
          {serverWebhooks.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No Razorpay webhook deliveries recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800 text-xs">
              {serverWebhooks.map((ev) => (
                <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{ev.event_type}</span>{' '}
                    <span className="font-mono-nums text-slate-500">({ev.event_id})</span>
                  </div>
                  <span className="font-mono-nums text-slate-500">
                    {ev.status} · {ev.processed_at}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'reports' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Moderation & Feedback Reports
          </h3>
          {combinedReports.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              No moderation reports submitted yet.
            </p>
          ) : (
            <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800">
              {combinedReports.map((r) => (
                <div key={r.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {r.target_type || r.targetType} · {(r.created_at || r.createdAt || '').slice(0, 10)} · {r.status}
                    </div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">{r.target_title || r.targetTitle}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{r.reason}</p>
                  </div>
                  {r.status === 'open' && (
                    <button
                      type="button"
                      onClick={async () => {
                        adminResolveReport(r.id);
                        await loadAdminOverview();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold self-start sm:self-center"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark resolved</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'certs' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Certification Directory Verification
          </h3>
          <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800">
            {certifications.map((c) => (
              <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {c.provider} — {c.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                    Checked: {c.checkedOn} · Next review: {c.nextReviewDue}
                  </div>
                </div>
                <select
                  aria-label={`Verification status for ${c.provider}`}
                  value={c.verificationStatus}
                  onChange={(e) =>
                    adminUpdateCertificationStatus(
                      c.id,
                      e.target.value as typeof c.verificationStatus
                    )
                  }
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold self-start sm:self-center"
                >
                  <option value="Verified">Verified</option>
                  <option value="Needs Review">Needs Review</option>
                  <option value="Expired">Expired (Hidden)</option>
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'jobs' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Job Listings Review & Expiry
          </h3>
          <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800">
            {jobs.map((j) => (
              <div key={j.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{j.role}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                    {j.company} · Checked: {j.checkedOn} · Review due: {j.reviewDue}
                  </div>
                </div>
                <select
                  aria-label={`Status for ${j.role}`}
                  value={j.status}
                  onChange={(e) => adminUpdateJobStatus(j.id, e.target.value as typeof j.status)}
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold self-start sm:self-center"
                >
                  <option value="Verified">Verified</option>
                  <option value="Unverified">Unverified</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'courses' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Reviewed Micro-Courses Catalogue
          </h3>
          <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800">
            {courses.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{c.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {c.track} · {c.version} · {c.lessons.length} lessons
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{c.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}


      {tab === 'users' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">Registered Users</h3>
          <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800 text-xs">
            {serverUsers.map((u) => (
              <div key={u.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{u.display_name}</span>{' '}
                  <span className="text-slate-500">({u.email})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#F3EFE8] dark:bg-slate-800 font-semibold uppercase">{u.role}</span>
                  <span className="text-slate-500">{u.discipline}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'employers' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">Employer Verification Queue</h3>
          {serverEmployers.length === 0 ? (
            <p className="text-xs text-slate-500">No employer applications submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {serverEmployers.map((emp) => (
                <div key={emp.user_id} className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-display font-bold text-sm text-slate-900 dark:text-white">{emp.organization_name}</div>
                    <div className="text-slate-500">{emp.business_email} · {emp.industry || 'General'} · {emp.official_website}</div>
                    {emp.verification_notes && <div className="text-slate-600 dark:text-slate-400">Notes: {emp.verification_notes}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-[#E5DFD5] dark:border-slate-700 font-semibold uppercase">
                      {emp.verification_status}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.admin.verifyEmployer(emp.user_id, 'verified', 'Verified by HireHive Admin');
                        await loadAdminOverview();
                        pushToast(`Verified ${emp.organization_name}`, 'success');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.admin.verifyEmployer(emp.user_id, 'rejected', 'Insufficient verification details');
                        await loadAdminOverview();
                        pushToast(`Rejected ${emp.organization_name}`, 'neutral');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'announcements' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">Platform Announcements</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.admin.createAnnouncement({ title: annTitle, body: annBody, audience: annAudience });
              setAnnTitle('');
              setAnnBody('');
              await loadAdminOverview();
              pushToast('Announcement published.', 'success');
            }}
            className="space-y-3 text-xs max-w-xl"
          >
            <input
              type="text"
              required
              placeholder="Announcement title"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
            <textarea
              required
              rows={2}
              placeholder="Announcement message..."
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
            <div className="flex items-center gap-2">
              <select
                value={annAudience}
                onChange={(e) => setAnnAudience(e.target.value as any)}
                className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
              >
                <option value="all">All Users</option>
                <option value="students">Students</option>
                <option value="employers">Employers</option>
              </select>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#C2410C] text-white font-semibold">
                Publish
              </button>
            </div>
          </form>
          <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800 text-xs">
            {serverAnnouncements.map((a) => (
              <div key={a.id} className="py-2.5">
                <div className="font-semibold text-slate-900 dark:text-white">{a.title} ({a.audience})</div>
                <div className="text-slate-600 dark:text-slate-400">{a.body}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'audit' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Admin Audit Log (No Secrets Stored)
          </h3>
          <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800 text-xs">
            {combinedLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{log.actor}: </span>
                  <span className="text-slate-700 dark:text-slate-300">{log.action}</span>{' '}
                  <span className="text-slate-500">({log.target})</span>
                </div>
                <span className="font-mono-nums text-slate-500">{log.timestamp}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
