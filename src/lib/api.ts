import {
  EntitlementSnapshot,
  InterviewDifficulty,
  InterviewFeedbackData,
  InterviewSession,
  InterviewTurn,
  InterviewType,
  Locale,
  PaymentOrderRecord,
  PaymentTransactionRecord,
  PortfolioAiSuggestions,
  PortfolioData,
  RoleFamilyId,
  SeniorityLevel,
  SubscriptionPlan,
  TurnEvaluation,
  UserProfile,
} from '../types/hirehive';

export interface ApiErrorPayload {
  code?: string;
  error: string;
  entitlements?: EntitlementSnapshot;
}

export interface AuthUserResponse {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: 'student' | 'employer' | 'admin';
  education: string;
  discipline: RoleFamilyId;
  targetRoleId: string;
  locale: Locale;
  emailVerified?: boolean;
  hasMobileLogin?: boolean;
  consent: {
    aiInterviewContext: boolean;
    aiPortfolioDrafting: boolean;
    publicCertificateName: boolean;
  };
}

export interface StudentRegistrationPayload {
  fullName: string;
  mobileNumber: string;
  email?: string;
  collegeName: string;
  degreeCourse: string;
  department: string;
  currentYear: number;
  graduationYear: number;
  city: string;
  password: string;
  passwordConfirmation: string;
  referralCode?: string;
}

export interface WorkspaceSnapshotResponse {
  user: AuthUserResponse;
  entitlements: EntitlementSnapshot;
  lastRoastSummary: any;
  skillGapProgress: Record<string, any>;
  courseProgress: Record<string, any>;
  savedCerts: Record<string, any>;
  savedInterviews: InterviewSession[];
  portfolio: PortfolioData | null;
}

export function sanitizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'HireHive',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  let data: any = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const txt = await res.text();
    data = { error: txt || 'Unexpected response from server' };
  }

  if (!res.ok) {
    throw (data || { error: `Request failed (${res.status})` }) as ApiErrorPayload;
  }

  return data as T;
}

export const api = {
  async checkHealth(): Promise<{
    ok: boolean;
    aiConfigured: boolean;
    paymentConfigured: boolean;
    webhookConfigured: boolean;
    authenticated: boolean;
    entitlements: EntitlementSnapshot | null;
  }> {
    return apiFetch('/api/health');
  },

  async listPlans(): Promise<{ plans: SubscriptionPlan[] }> {
    return apiFetch('/api/plans');
  },

  auth: {
    async me(): Promise<{ user: AuthUserResponse | null; entitlements: EntitlementSnapshot | null }> {
      return apiFetch('/api/auth/me');
    },

    async googleConfig(): Promise<{ googleClientId: string }> {
      return apiFetch('/api/auth/config');
    },

    async signInWithGoogle(params: {
      credential: string;
      discipline: RoleFamilyId;
      targetRoleId: string;
      education?: string;
      locale: Locale;
      referralCode?: string;
    }): Promise<{ user: AuthUserResponse; entitlements: EntitlementSnapshot; created: boolean }> {
      return apiFetch('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async registerStudent(params: StudentRegistrationPayload): Promise<{
      user: AuthUserResponse;
      entitlements: EntitlementSnapshot;
      created: boolean;
      verificationEmailSent: boolean;
    }> {
      return apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async loginWithMobile(params: {
      mobileNumber: string;
      password: string;
    }): Promise<{ user: AuthUserResponse; entitlements: EntitlementSnapshot }> {
      return apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async linkMobileLogin(params: {
      mobileNumber: string;
      password: string;
      passwordConfirmation: string;
    }): Promise<{ ok: boolean }> {
      return apiFetch('/api/auth/mobile/link', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async forgotPassword(mobileNumber: string): Promise<{ sent: boolean }> {
      return apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ mobileNumber }),
      });
    },

    async resetPassword(params: {
      token: string;
      password: string;
      passwordConfirmation: string;
    }): Promise<{ ok: boolean }> {
      return apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async resendVerification(): Promise<{ sent: boolean }> {
      return apiFetch('/api/auth/verification/resend', { method: 'POST' });
    },

    async linkEmail(email: string): Promise<{ linked: boolean; verificationEmailSent: boolean }> {
      return apiFetch('/api/auth/email/link', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },

    async logout(): Promise<{ ok: boolean }> {
      return apiFetch('/api/auth/logout', { method: 'POST' });
    },
  },

  workspace: {
    async load(): Promise<WorkspaceSnapshotResponse> {
      return apiFetch('/api/workspace');
    },

    async saveProfile(profile: Partial<UserProfile>): Promise<{ user: AuthUserResponse }> {
      return apiFetch('/api/workspace/profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
    },

    async saveProgress(payload: {
      lastRoastSummary?: any;
      skillGapProgress: Record<string, any>;
      courseProgress: Record<string, any>;
      savedCerts: Record<string, any>;
    }): Promise<{ ok: boolean }> {
      return apiFetch('/api/workspace/progress', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    async deleteAccount(): Promise<{ ok: boolean }> {
      return apiFetch('/api/workspace/account', { method: 'DELETE' });
    },

    async submitReport(payload: {
      targetType: string;
      targetId: string;
      targetTitle: string;
      reason: string;
    }): Promise<{ id: string; createdAt: string; status: string }> {
      return apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },

  interview: {
    async start(params: {
      roleId: string;
      roleTitle: string;
      roleFamily: string;
      industry: string;
      experienceLevel: SeniorityLevel;
      interviewType: InterviewType;
      difficulty: InterviewDifficulty;
      durationMinutes: number;
      totalQuestions: number;
      locale: Locale;
      contextSummary?: string;
    }): Promise<{
      sessionId: string;
      greeting: string;
      question: string;
      questionCategory: string;
      focusArea: string;
      entitlements: EntitlementSnapshot;
    }> {
      return apiFetch('/api/ai/interview/start', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async hint(params: {
      roleTitle: string;
      industry: string;
      question: string;
      locale: Locale;
    }): Promise<{
      hint: string;
      keyConceptsToConsider: string[];
      entitlements: EntitlementSnapshot;
    }> {
      return apiFetch('/api/ai/interview/hint', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async answer(params: {
      sessionId: string;
      roleTitle: string;
      industry: string;
      experienceLevel: SeniorityLevel;
      interviewType: InterviewType;
      difficulty: InterviewDifficulty;
      locale: Locale;
      currentIndex: number;
      totalQuestions: number;
      latestAnswer: string;
      transcript: InterviewTurn[];
    }): Promise<{
      turnEvaluation: TurnEvaluation;
      acknowledgement: string;
      nextQuestion: string;
      questionCategory: string;
      focusArea: string;
      completed: boolean;
    }> {
      return apiFetch('/api/ai/interview/answer', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async feedback(params: {
      sessionId: string;
      roleTitle: string;
      industry: string;
      experienceLevel: SeniorityLevel;
      interviewType: InterviewType;
      difficulty: InterviewDifficulty;
      locale: Locale;
      transcript: InterviewTurn[];
    }): Promise<{ feedback: InterviewFeedbackData; entitlements: EntitlementSnapshot }> {
      return apiFetch('/api/ai/interview/feedback', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async saveSession(session: InterviewSession): Promise<{ ok: boolean }> {
      return apiFetch('/api/interviews', {
        method: 'POST',
        body: JSON.stringify({ session }),
      });
    },

    async deleteSession(sessionId: string): Promise<{ ok: boolean }> {
      return apiFetch(`/api/interviews/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
    },
  },

  portfolio: {
    async saveMyPortfolio(portfolio: PortfolioData): Promise<{ portfolio: PortfolioData }> {
      return apiFetch('/api/portfolios/me', {
        method: 'PUT',
        body: JSON.stringify({ portfolio }),
      });
    },

    async getPublicPortfolio(slug: string): Promise<{ portfolio: PortfolioData }> {
      return apiFetch(`/api/portfolios/public/${encodeURIComponent(slug)}`);
    },

    async enhance(params: {
      explicitConsent: boolean;
      locale: Locale;
      facts: Record<string, unknown>;
    }): Promise<{ suggestions: PortfolioAiSuggestions; entitlements: EntitlementSnapshot }> {
      return apiFetch('/api/ai/portfolio/draft', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },
  },

  billing: {
    async getOverview(): Promise<{
      entitlements: EntitlementSnapshot;
      plans: SubscriptionPlan[];
      orders: PaymentOrderRecord[];
      transactions: PaymentTransactionRecord[];
      paymentConfigured: boolean;
      webhookConfigured: boolean;
    }> {
      return apiFetch('/api/billing/overview');
    },

    async createOrder(params: { planCode: string; idempotencyKey: string; applyCredits?: boolean }): Promise<{
      orderId: number;
      providerOrderId?: string;
      amountPaise: number;
      grossAmountPaise?: number;
      creditAmountPaise?: number;
      creditOnly?: boolean;
      currency: string;
      publicKeyId?: string;
      planName?: string;
      user?: { name: string; email: string };
      entitlements?: EntitlementSnapshot;
    }> {
      return apiFetch('/api/payments/orders', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async verifyPayment(params: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }): Promise<{
      verified: boolean;
      alreadyProcessed: boolean;
      entitlements: EntitlementSnapshot;
    }> {
      return apiFetch('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    async cancelSubscription(immediate = false): Promise<{ entitlements: EntitlementSnapshot }> {
      return apiFetch('/api/billing/cancel', {
        method: 'POST',
        body: JSON.stringify({ immediate }),
      });
    },
  },

  admin: {
    async claim(passcode: string): Promise<{ ok: boolean; message: string; user: AuthUserResponse }> {
      return apiFetch('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
    },

    async getOverview(): Promise<{
      plans: SubscriptionPlan[];
      reports: any[];
      transactions: any[];
      webhookEvents: any[];
      auditLogs: any[];
      stats: { totalUsers: number; activePaidSubs: number; totalCapturedPaise: number };
    }> {
      return apiFetch('/api/admin/overview');
    },

    async updatePlan(
      planId: number,
      payload: Partial<SubscriptionPlan>
    ): Promise<{ plan: SubscriptionPlan }> {
      return apiFetch(`/api/admin/plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    async resolveReport(reportId: string): Promise<{ ok: boolean }> {
      return apiFetch(`/api/admin/reports/${encodeURIComponent(reportId)}/resolve`, {
        method: 'POST',
      });
    },
    async getUsersAndEmployers(): Promise<{ users: any[]; employers: any[]; announcements: any[] }> {
      return apiFetch('/api/admin/users-and-employers');
    },

    async getReferrals(): Promise<{ referrals: any[] }> {
      return apiFetch('/api/admin/referrals');
    },

    async reverseReferral(attributionId: number, reason: string): Promise<{ ok: boolean }> {
      return apiFetch(`/api/admin/referrals/${attributionId}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
    },

    async verifyEmployer(userId: number, status: string, reason?: string): Promise<{ ok: boolean }> {
      return apiFetch(`/api/admin/employers/${userId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ status, reason }),
      });
    },

    async createAnnouncement(payload: { title: string; body: string; audience: string }): Promise<any> {
      return apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },

  referrals: {
    async summary(): Promise<{
      referral: {
        code: string;
        link: string;
        totalReferrals: number;
        successfulRegistrations: number;
        pendingVerifications: number;
        earnedPaise: number;
        availablePaise: number;
        reservedPaise: number;
      };
    }> {
      return apiFetch('/api/referrals/summary');
    },
  },

  analytics: {
    async overview(): Promise<{
      readiness: any;
      snapshots: any[];
      resumeHistory: any[];
      interviewHistory: any[];
      applicationStats: any[];
      projectStats: any[];
    }> {
      return apiFetch('/api/analytics/overview');
    },
    async recordSnapshot(): Promise<{ snapshot: any }> {
      return apiFetch('/api/analytics/snapshot', { method: 'POST' });
    },
  },

  resumes: {
    async recordAnalysis(roast: any): Promise<{ id: string; snapshot: any }> {
      return apiFetch('/api/resumes/analyze', {
        method: 'POST',
        body: JSON.stringify({ roast }),
      });
    },
  },

  recommendations: {
    async list(): Promise<{ recommendations: any[] }> {
      return apiFetch('/api/recommendations');
    },
    async generate(): Promise<{ recommendations: any[]; source: string; entitlements: EntitlementSnapshot }> {
      return apiFetch('/api/recommendations/generate', { method: 'POST' });
    },
    async updateStatus(id: string, status: string): Promise<{ ok: boolean }> {
      return apiFetch(`/api/recommendations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    },
  },

  jobsPhase3: {
    async listEmployerListings(): Promise<{ jobs: any[] }> {
      return apiFetch('/api/jobs/employer-listings');
    },
    async listApplications(): Promise<{ applications: any[] }> {
      return apiFetch('/api/job-applications');
    },
    async upsertApplication(payload: { jobId: string; status: string; notes?: string }): Promise<{ application: any }> {
      return apiFetch('/api/job-applications', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async analyzeMatch(payload: {
      jobId?: string;
      role: string;
      company: string;
      skills: string[];
      description?: string;
      eligibility?: string;
    }): Promise<{ match: any }> {
      return apiFetch('/api/jobs/match', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },

  catalog: {
    async courses(): Promise<{ courses: any[] }> {
      return apiFetch('/api/catalog/courses');
    },
    async certifications(): Promise<{ certifications: any[] }> {
      return apiFetch('/api/catalog/certifications');
    },
    async jobs(): Promise<{ jobs: any[] }> {
      return apiFetch('/api/catalog/jobs');
    },
  },

  projects: {
    async list(): Promise<{ projects: any[] }> {
      return apiFetch('/api/projects');
    },
    async create(payload: any): Promise<{ project: any }> {
      return apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async update(id: string, payload: any): Promise<{ project: any }> {
      return apiFetch(`/api/projects/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    async remove(id: string): Promise<{ ok: boolean }> {
      return apiFetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async assistant(
      id: string,
      payload: { mode: 'explain' | 'architecture' | 'debug' | 'readme' | 'interview-pitch'; prompt: string }
    ): Promise<{ reply: string; project: any; entitlements: EntitlementSnapshot }> {
      return apiFetch(`/api/projects/${encodeURIComponent(id)}/assistant`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },

  employer: {
    async register(payload: {
      organizationName: string;
      officialWebsite?: string;
      businessEmail: string;
      industry?: string;
      description?: string;
      contactInfo?: string;
      verificationNotes?: string;
    }): Promise<{ employer: any }> {
      return apiFetch('/api/employer/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async overview(): Promise<{ employer: any; postedJobs: any[]; savedCandidates: any[]; accessLogs: any[] }> {
      return apiFetch('/api/employer/overview');
    },
    async postJob(payload: any): Promise<{ id: string }> {
      return apiFetch('/api/employer/jobs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async listCandidates(): Promise<{ candidates: any[] }> {
      return apiFetch('/api/employer/candidates');
    },
    async saveCandidate(slug: string, notes?: string, remove?: boolean): Promise<{ saved: boolean }> {
      return apiFetch('/api/employer/candidates/save', {
        method: 'POST',
        body: JSON.stringify({ slug, notes, remove }),
      });
    },
  },

  async listAnnouncements(): Promise<{ announcements: any[] }> {
    return apiFetch('/api/announcements');
  },
};

/**
 * Deterministic Offline Demo Transcript helper — ONLY invoked when the student
 * explicitly chooses "Practice in Offline Demo Mode".
 */
export function getOfflineDemoQuestion(
  roleTitle: string,
  index: number
): { question: string; questionCategory: string; focusArea: string } {
  const bank = [
    {
      questionCategory: 'technical',
      focusArea: 'Role knowledge & tooling',
      question: `Walk me through one academic project, practical lab, or task you did that relates most closely to ${roleTitle}. Which exact tools or concepts did you apply?`,
    },
    {
      questionCategory: 'situational',
      focusArea: 'Problem solving & edge cases',
      question: `Suppose you receive an incomplete requirement or messy input right before a deadline in ${roleTitle}. How would you verify assumptions and resolve it step by step?`,
    },
    {
      questionCategory: 'behavioral',
      focusArea: 'Behavioral response (STAR)',
      question:
        'Tell me about a time you caught a mistake or coordinated with a classmate or teammate under time pressure. What specific action did you take and what changed?',
    },
    {
      questionCategory: 'technical',
      focusArea: 'Evidence & self-reflection',
      question:
        'Which core skill in your target role are you actively strengthening over the next 30 days, and how are you measuring your progress?',
    },
    {
      questionCategory: 'situational',
      focusArea: 'Workplace communication',
      question:
        'If you join a new team as an intern or fresher, how would you clarify expectations on your first assigned deliverable without delaying the sprint or schedule?',
    },
    {
      questionCategory: 'behavioral',
      focusArea: 'Ownership & quality checks',
      question:
        'Describe how you double-check your own work before submitting a project, report, or code commit so bugs or errors do not slip through.',
    },
    {
      questionCategory: 'technical',
      focusArea: 'Applied decision-making',
      question: `What trade-offs or common beginner pitfalls do you watch out for when working as a ${roleTitle}?`,
    },
  ];
  return bank[(index - 1) % bank.length];
}

export function getOfflineDemoHint(focusArea: string): { hint: string; keyConceptsToConsider: string[] } {
  return {
    hint: `Structure your response around ${focusArea}: state the goal first, name the specific tool or method you used, explain one decision or verification check, and wrap up with the concrete result.`,
    keyConceptsToConsider: [
      'Concrete tool or concept name',
      'Step-by-step verification check',
      'Individual contribution vs team context',
    ],
  };
}

export function buildOfflineDemoFeedback(roleTitle: string, answerCount: number): InterviewFeedbackData {
  const base = answerCount >= 3 ? 72 : 64;
  return {
    overallScore: base,
    overallSummary: `Offline Demo Coaching Summary for ${roleTitle} (${answerCount} response(s) recorded). Connect or sign in to run live adaptive Gemini evaluation.`,
    categoryScores: [
      { category: 'Technical correctness', score: base - 2, note: 'Demo baseline: anchor concepts to tools you have personally used.' },
      { category: 'Communication', score: base + 4, note: 'Demo baseline: keep opening sentences direct and well-paced.' },
      { category: 'Problem-solving', score: base - 3, note: 'Demo baseline: explain step-by-step checks and edge cases.' },
      { category: 'Clarity', score: base + 2, note: 'Demo baseline: use Situation → Task → Action → Result signposting.' },
      { category: 'Relevance', score: base, note: 'Demo baseline: tailor examples directly to entry-level responsibilities.' },
      { category: 'Confidence (answer quality)', score: base + 1, note: 'Demo baseline: back claims with concrete project evidence rather than vague adjectives.' },
    ],
    strengths: [
      'Completed structured turn-by-turn mock responses without skipping.',
      'Practised framing role-specific answers in a timed format.',
    ],
    weaknesses: [
      'Offline mode does not inspect domain-specific technical accuracy dynamically.',
      'Consider adding specific verification steps and numbers where honest.',
    ],
    missingConcepts: [
      'Concrete tool/library version or workflow check used in your example.',
      'Trade-offs or constraints you considered before choosing your approach.',
    ],
    betterSampleAnswers: [
      {
        questionTopic: 'Project / Practical Work Explanation',
        sampleAnswer:
          'Goal in 1 sentence → Tools used → Your specific step-by-step action → Edge case or mistake you caught → Measurable or verified outcome.',
      },
      {
        questionTopic: 'Handling Ambiguity or Deadlines',
        sampleAnswer:
          'I would first list known constraints and missing inputs, validate with a quick 10-minute check on a small sample, confirm scope with the lead, and deliver a tested baseline before polishing.',
      },
    ],
    recommendedTopics: [
      `Core ${roleTitle} fundamentals & terminology`,
      'STAR behavioral storytelling (60–90 second pacing)',
      'Quality assurance & verification checklists',
    ],
    sevenDayPlan: [
      { day: 1, task: 'Write down 2 honest STAR stories from college labs, clubs, or internships.' },
      { day: 2, task: 'Review must-have skills in Job Gap Meter for your target role.' },
      { day: 3, task: 'Complete 1 practical lesson task in the Learning Hub.' },
      { day: 4, task: 'Refine 3 resume bullets using action verbs and truthful scope.' },
      { day: 5, task: 'Add your strongest project details to AI Portfolio Builder.' },
      { day: 6, task: 'Practice answering 3 questions within 90 seconds each.' },
      { day: 7, task: 'Run a live AI Interview Studio session and compare category scores.' },
    ],
  };
}
