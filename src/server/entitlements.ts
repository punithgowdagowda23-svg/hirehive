import { getDb, withTransaction } from './db.ts';

export interface PlanQuotas {
  interviewSessionsPerMonth: number;
  aiHintsPerMonth: number;
  portfolioAiEnhancementsPerMonth: number;
  projectAiPerMonth: number;
  careerRecommendationsPerMonth: number;
  allowedTemplates: string[];
  canExportPdf: boolean;
  canPublishPortfolio: boolean;
}

export interface SubscriptionPlanDTO {
  id: number;
  code: string;
  name: string;
  tagline: string;
  pricePaise: number;
  currency: string;
  billingIntervalDays: number;
  quotas: PlanQuotas;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

export interface EntitlementSnapshot {
  plan: SubscriptionPlanDTO;
  subscriptionStatus: 'free' | 'active' | 'cancelled' | 'expired';
  startsAt: string | null;
  expiresAt: string | null;
  periodKey: string;
  usage: {
    interviewSessions: number;
    aiHints: number;
    portfolioAiEnhancements: number;
    projectAi: number;
    careerRecommendations: number;
  };
  remaining: {
    interviewSessions: number;
    aiHints: number;
    portfolioAiEnhancements: number;
    projectAi: number;
    careerRecommendations: number;
  };
}

export function getCurrentPeriodKey(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

function mapPlanRow(row: Record<string, unknown>): SubscriptionPlanDTO {
  let quotas: PlanQuotas = {
    interviewSessionsPerMonth: 2,
    aiHintsPerMonth: 6,
    portfolioAiEnhancementsPerMonth: 2,
    projectAiPerMonth: 5,
    careerRecommendationsPerMonth: 4,
    allowedTemplates: ['minimal-professional', 'creative-portfolio'],
    canExportPdf: true,
    canPublishPortfolio: true,
  };
  let features: string[] = [];

  try {
    quotas = { ...quotas, ...JSON.parse(String(row.quotas_json || '{}')) };
  } catch {
    // defaults
  }
  try {
    features = JSON.parse(String(row.features_json || '[]'));
  } catch {
    features = [];
  }

  return {
    id: Number(row.id),
    code: String(row.code),
    name: String(row.name),
    tagline: String(row.tagline || ''),
    pricePaise: Number(row.price_paise || 0),
    currency: String(row.currency || 'INR'),
    billingIntervalDays: Number(row.billing_interval_days || 0),
    quotas,
    features,
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order || 0),
  };
}

export function listAllPlans(includeInactive = false): SubscriptionPlanDTO[] {
  const db = getDb();
  const sql = includeInactive
    ? `SELECT * FROM subscription_plans ORDER BY sort_order ASC, id ASC`
    : `SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`;
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
  return rows.map(mapPlanRow);
}

export function getPlanByCodeOrId(codeOrId: string | number): SubscriptionPlanDTO | null {
  const db = getDb();
  const row =
    typeof codeOrId === 'number'
      ? (db.prepare(`SELECT * FROM subscription_plans WHERE id = ?`).get(codeOrId) as Record<string, unknown> | undefined)
      : (db.prepare(`SELECT * FROM subscription_plans WHERE code = ?`).get(codeOrId) as Record<string, unknown> | undefined);
  return row ? mapPlanRow(row) : null;
}

export function reconcileAndGetUserEntitlements(userId: number): EntitlementSnapshot {
  const db = getDb();
  const nowIso = new Date().toISOString();

  // Transition expired active subscriptions cleanly on read
  db.prepare(
    `UPDATE user_subscriptions
     SET status = 'expired', updated_at = ?
     WHERE user_id = ? AND status IN ('active', 'cancelled') AND expires_at IS NOT NULL AND expires_at <= ?`
  ).run(nowIso, userId, nowIso);

  const activeSub = db
    .prepare(
      `SELECT us.status, us.starts_at, us.expires_at, sp.*
       FROM user_subscriptions us
       INNER JOIN subscription_plans sp ON sp.id = us.plan_id
       WHERE us.user_id = ? AND us.status IN ('active', 'cancelled')
         AND (us.expires_at IS NULL OR us.expires_at > ?)
       ORDER BY us.id DESC
       LIMIT 1`
    )
    .get(userId, nowIso) as Record<string, unknown> | undefined;

  const freePlan = getPlanByCodeOrId('free') || listAllPlans(true)[0];
  const plan = activeSub ? mapPlanRow(activeSub) : freePlan;

  const periodKey = getCurrentPeriodKey();
  const usageRows = db
    .prepare(`SELECT feature_type, usage_count FROM ai_usage_records WHERE user_id = ? AND period_key = ?`)
    .all(userId, periodKey) as { feature_type: string; usage_count: number }[];

  const counts = {
    interviewSessions: 0,
    aiHints: 0,
    portfolioAiEnhancements: 0,
    projectAi: 0,
    careerRecommendations: 0,
  };
  for (const r of usageRows) {
    if (r.feature_type === 'interview_session') counts.interviewSessions = Number(r.usage_count);
    if (r.feature_type === 'interview_hint') counts.aiHints = Number(r.usage_count);
    if (r.feature_type === 'portfolio_ai') counts.portfolioAiEnhancements = Number(r.usage_count);
    if (r.feature_type === 'project_ai') counts.projectAi = Number(r.usage_count);
    if (r.feature_type === 'career_recommendations') counts.careerRecommendations = Number(r.usage_count);
  }

  return {
    plan,
    subscriptionStatus: activeSub ? (activeSub.status as 'active' | 'cancelled') : 'free',
    startsAt: activeSub ? String(activeSub.starts_at) : null,
    expiresAt: activeSub?.expires_at ? String(activeSub.expires_at) : null,
    periodKey,
    usage: counts,
    remaining: {
      interviewSessions: Math.max(0, plan.quotas.interviewSessionsPerMonth - counts.interviewSessions),
      aiHints: Math.max(0, plan.quotas.aiHintsPerMonth - counts.aiHints),
      portfolioAiEnhancements: Math.max(
        0,
        plan.quotas.portfolioAiEnhancementsPerMonth - counts.portfolioAiEnhancements
      ),
      projectAi: Math.max(0, plan.quotas.projectAiPerMonth - counts.projectAi),
      careerRecommendations: Math.max(
        0,
        plan.quotas.careerRecommendationsPerMonth - counts.careerRecommendations
      ),
    },
  };
}

export type QuotaFeatureKey =
  | 'interview_session'
  | 'interview_hint'
  | 'portfolio_ai'
  | 'project_ai'
  | 'career_recommendations';

export function consumeUserQuota(
  userId: number,
  feature: QuotaFeatureKey
): { allowed: boolean; snapshot: EntitlementSnapshot; limit: number } {
  return withTransaction((db) => {
    const snap = reconcileAndGetUserEntitlements(userId);
    const limitMap: Record<QuotaFeatureKey, number> = {
      interview_session: snap.plan.quotas.interviewSessionsPerMonth,
      interview_hint: snap.plan.quotas.aiHintsPerMonth,
      portfolio_ai: snap.plan.quotas.portfolioAiEnhancementsPerMonth,
      project_ai: snap.plan.quotas.projectAiPerMonth,
      career_recommendations: snap.plan.quotas.careerRecommendationsPerMonth,
    };
    const currentMap: Record<QuotaFeatureKey, number> = {
      interview_session: snap.usage.interviewSessions,
      interview_hint: snap.usage.aiHints,
      portfolio_ai: snap.usage.portfolioAiEnhancements,
      project_ai: snap.usage.projectAi,
      career_recommendations: snap.usage.careerRecommendations,
    };

    const limit = limitMap[feature];
    const current = currentMap[feature];
    if (current >= limit) {
      return { allowed: false, snapshot: snap, limit };
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO ai_usage_records (user_id, feature_type, period_key, usage_count, updated_at)
       VALUES (?, ?, ?, 1, ?)
       ON CONFLICT(user_id, feature_type, period_key)
       DO UPDATE SET usage_count = usage_count + 1, updated_at = excluded.updated_at`
    ).run(userId, feature, snap.periodKey, nowIso);

    const updated = reconcileAndGetUserEntitlements(userId);
    return { allowed: true, snapshot: updated, limit };
  });
}
