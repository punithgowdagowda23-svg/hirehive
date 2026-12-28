import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { INITIAL_CERTIFICATIONS } from '../data/certifications';
import { INITIAL_COURSES } from '../data/courses';
import { INITIAL_JOBS } from '../data/jobs';
import { ROLE_PROFILES } from '../data/roleProfiles';
import { TRANSLATIONS, TranslationDictionary } from '../i18n/translations';
import { api, AuthUserResponse, StudentRegistrationPayload } from '../lib/api';
import {
  AuditLogEntry,
  CertificationEntry,
  CourseProgress,
  EntitlementSnapshot,
  InterviewFeedbackData,
  InterviewSession,
  JobListing,
  LearningCourse,
  Locale,
  ModerationReport,
  PortfolioData,
  PortfolioSectionKey,
  PortfolioTemplate,
  ResumeRoastResult,
  RouteId,
  SavedCertification,
  SkillGapProgress,
  SubscriptionPlan,
  ThemeMode,
  UserProfile,
} from '../types/hirehive';

const STORAGE_KEY = 'hirehive_workspace_v2';
const LEGACY_STORAGE_KEY = 'hirehive_workspace_v1';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'success' | 'error';
}

interface PersistedState {
  theme: ThemeMode;
  profile: UserProfile;
  lastRoastSummary: ResumeRoastResult | null;
  skillGapProgress: Record<string, SkillGapProgress>;
  courseProgress: Record<string, CourseProgress>;
  savedCerts: Record<string, SavedCertification>;
  savedInterviews: InterviewSession[];
  portfolio: PortfolioData;
  courses: LearningCourse[];
  certifications: CertificationEntry[];
  jobs: JobListing[];
  reports: ModerationReport[];
  auditLogs: AuditLogEntry[];
}

export const DEFAULT_SECTION_ORDER: PortfolioSectionKey[] = [
  'about',
  'skills',
  'projects',
  'internships',
  'experience',
  'education',
  'certifications',
  'achievements',
];

const DEFAULT_PROFILE: UserProfile = {
  signedIn: false,
  role: 'student',
  displayName: 'Student Guest',
  email: '',
  education: 'Undergraduate / Final Year',
  discipline: 'software-it',
  targetRoleId: 'frontend-dev',
  locale: 'en',
  isAdminMode: false,
  consent: {
    aiInterviewContext: false,
    aiPortfolioDrafting: false,
    publicCertificateName: true,
  },
};

export const DEFAULT_PORTFOLIO: PortfolioData = {
  slug: 'student-draft',
  template: 'minimal-professional',
  published: false,
  updatedAt: new Date().toISOString(),
  aiDraftPendingReview: false,
  displayName: '',
  headline: '',
  about: '',
  skillsText: '',
  skillCategories: [],
  educationText: '',
  internships: [],
  experienceText: '',
  certificationsText: '',
  achievementsText: '',
  contactEmail: '',
  contactPhone: '',
  contactLocation: '',
  linkedInUrl: '',
  githubOrWorkUrl: '',
  websiteUrl: '',
  projects: [],
  sectionOrder: DEFAULT_SECTION_ORDER,
  visibility: {
    about: true,
    skills: true,
    projects: true,
    internships: true,
    experience: true,
    education: true,
    certifications: true,
    achievements: true,
    contactEmail: false,
    contactPhone: false,
    contactLocation: false,
    resumeDownload: false,
  },
  missingFieldPrompts: [],
};

const DEFAULT_PERSISTED: PersistedState = {
  theme: 'light',
  profile: DEFAULT_PROFILE,
  lastRoastSummary: null,
  skillGapProgress: {},
  courseProgress: {},
  savedCerts: {},
  savedInterviews: [],
  portfolio: DEFAULT_PORTFOLIO,
  courses: INITIAL_COURSES,
  certifications: INITIAL_CERTIFICATIONS,
  jobs: INITIAL_JOBS,
  reports: [],
  auditLogs: [
    {
      id: 'log-init-1',
      actor: 'System Seed',
      action: 'Verified initial 10 external certification provider links',
      target: 'certification_directory',
      timestamp: '2026-12-14T09:00:00Z',
    },
    {
      id: 'log-init-2',
      actor: 'System Seed',
      action: 'Reviewed 6 launch micro-courses and marked 1 expired sample job',
      target: 'learning_courses / jobs',
      timestamp: '2026-12-14T09:15:00Z',
    },
  ],
};

function normalizeTemplate(raw?: string): PortfolioTemplate {
  switch (raw) {
    case 'clean-classic':
    case 'minimal-professional':
      return 'minimal-professional';
    case 'warm-editorial':
    case 'creative-portfolio':
      return 'creative-portfolio';
    case 'technical-grid':
    case 'technical-developer':
      return 'technical-developer';
    case 'data-ai':
      return 'data-ai';
    case 'business-management':
      return 'business-management';
    default:
      return 'minimal-professional';
  }
}

export function normalizePortfolio(raw?: Partial<PortfolioData> | null): PortfolioData {
  const input = raw || {};
  const incomingOrder = Array.isArray(input.sectionOrder) ? input.sectionOrder : [];
  const mergedOrder: PortfolioSectionKey[] = [
    ...incomingOrder.filter((k): k is PortfolioSectionKey => DEFAULT_SECTION_ORDER.includes(k)),
    ...DEFAULT_SECTION_ORDER.filter((k) => !incomingOrder.includes(k)),
  ];

  return {
    ...DEFAULT_PORTFOLIO,
    ...input,
    template: normalizeTemplate(input.template),
    skillCategories: Array.isArray(input.skillCategories) ? input.skillCategories : [],
    internships: Array.isArray(input.internships) ? input.internships : [],
    projects: Array.isArray(input.projects) ? input.projects : [],
    sectionOrder: mergedOrder,
    visibility: {
      ...DEFAULT_PORTFOLIO.visibility,
      ...(input.visibility || {}),
    },
    missingFieldPrompts: Array.isArray(input.missingFieldPrompts) ? input.missingFieldPrompts : [],
  };
}

function normalizeLegacyFeedback(rawFeedback: any): InterviewFeedbackData | undefined {
  if (!rawFeedback || typeof rawFeedback !== 'object') return undefined;
  if (typeof rawFeedback.overallScore === 'number' && Array.isArray(rawFeedback.categoryScores)) {
    return rawFeedback as InterviewFeedbackData;
  }
  const legacyRubric = Array.isArray(rawFeedback.rubric) ? rawFeedback.rubric : [];
  const avg =
    legacyRubric.length > 0
      ? Math.round(
          (legacyRubric.reduce((sum: number, item: any) => sum + (Number(item.score) || 3), 0) / legacyRubric.length) *
            20
        )
      : 68;
  return {
    overallScore: avg,
    overallSummary: String(rawFeedback.overallSummary || ''),
    categoryScores: legacyRubric.map((r: any) => ({
      category: String(r.dimension || 'General'),
      score: Math.min(100, Math.max(0, (Number(r.score) || 3) * 20)),
      note: String(r.note || ''),
    })),
    strengths: Array.isArray(rawFeedback.strengths) ? rawFeedback.strengths : [],
    weaknesses: rawFeedback.clarityAndAccuracyNote ? [String(rawFeedback.clarityAndAccuracyNote)] : [],
    missingConcepts: Array.isArray(rawFeedback.missingDetails) ? rawFeedback.missingDetails : [],
    betterSampleAnswers: Array.isArray(rawFeedback.improvedFrameworks)
      ? rawFeedback.improvedFrameworks.map((f: any) => ({
          questionTopic: String(f.questionTopic || ''),
          sampleAnswer: String(f.suggestedFramework || ''),
        }))
      : [],
    recommendedTopics: [],
    sevenDayPlan: Array.isArray(rawFeedback.sevenDayPlan) ? rawFeedback.sevenDayPlan : [],
  };
}

function normalizeInterviewSession(s: any): InterviewSession {
  return {
    id: String(s.id || `int-${Date.now()}`),
    roleId: s.roleId === 'marketing-associate' ? 'digital-marketing' : String(s.roleId || 'frontend-dev'),
    roleTitle: String(s.roleTitle || 'Frontend Developer'),
    roleFamily: String(s.roleFamily || 'Software & IT'),
    industry: String(s.industry || 'Software & SaaS'),
    seniority: s.seniority || 'Fresher (0 yrs)',
    interviewType: s.interviewType || 'Mixed',
    difficulty: s.difficulty || 'Standard',
    durationMinutes: Number(s.durationMinutes) || 20,
    totalQuestions: Number(s.totalQuestions) || 5,
    locale: s.locale || 'en',
    mode: s.mode || 'offline-demo',
    status: s.status || 'completed',
    turns: Array.isArray(s.turns) ? s.turns : [],
    feedback: normalizeLegacyFeedback(s.feedback),
    saved: Boolean(s.saved ?? true),
    createdAt: String(s.createdAt || new Date().toISOString()),
  };
}

function normalizeTargetRole(roleId?: string): string {
  if (!roleId) return 'frontend-dev';
  if (roleId === 'marketing-associate') return 'digital-marketing';
  return ROLE_PROFILES.find((r) => r.id === roleId) ? roleId : 'frontend-dev';
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const rawRole = parsed.profile?.targetRoleId;
    return {
      ...DEFAULT_PERSISTED,
      ...parsed,
      profile: {
        ...DEFAULT_PROFILE,
        ...(parsed.profile || {}),
        signedIn: false, // Always verified cleanly from server cookie on mount
        isAdminMode: false,
        role: 'student',
        targetRoleId: normalizeTargetRole(rawRole),
        consent: {
          ...DEFAULT_PROFILE.consent,
          ...(parsed.profile?.consent || {}),
        },
      },
      savedInterviews: Array.isArray(parsed.savedInterviews)
        ? parsed.savedInterviews.map(normalizeInterviewSession)
        : [],
      portfolio: normalizePortfolio(parsed.portfolio),
    };
  } catch {
    return DEFAULT_PERSISTED;
  }
}

function parseRouteFromHash(): { route: RouteId; publicSlug: string | null } {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  if (!hash) return { route: 'landing', publicSlug: null };
  if (hash.startsWith('p/')) {
    return { route: 'public-portfolio', publicSlug: hash.slice(2) || null };
  }
  const validRoutes: RouteId[] = [
    'landing',
    'dashboard',
    'analytics',
    'recommendations',
    'project-lab',
    'employer-portal',
    'resume-roast',
    'job-gap',
    'interview-studio',
    'portfolio-builder',
    'learn',
    'certifications',
    'jobs',
    'billing',
    'profile',
    'privacy',
    'terms',
    'admin',
  ];
  if (validRoutes.includes(hash as RouteId)) {
    return { route: hash as RouteId, publicSlug: null };
  }
  return { route: 'landing', publicSlug: null };
}

function authUserToProfile(user: AuthUserResponse, existingLocale?: Locale): UserProfile {
  return {
    signedIn: true,
    uid: user.uid,
    role: user.role,
    displayName: user.displayName,
    email: user.email,
    emailVerified: user.emailVerified ?? false,
    hasMobileLogin: user.hasMobileLogin ?? false,
    education: user.education || 'Undergraduate / Final Year',
    discipline: user.discipline || 'software-it',
    targetRoleId: normalizeTargetRole(user.targetRoleId),
    locale: user.locale || existingLocale || 'en',
    isAdminMode: user.role === 'admin',
    consent: {
      aiInterviewContext: Boolean(user.consent?.aiInterviewContext),
      aiPortfolioDrafting: Boolean(user.consent?.aiPortfolioDrafting),
      publicCertificateName: Boolean(user.consent?.publicCertificateName ?? true),
    },
  };
}

interface AppStateContextValue {
  route: RouteId;
  publicSlug: string | null;
  navigate: (nextRoute: RouteId, slug?: string) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: TranslationDictionary;
  profile: UserProfile;
  authLoading: boolean;
  updateProfile: (patch: Partial<UserProfile>) => void;
  signInWithGoogle: (credential: string, referralCode?: string) => Promise<void>;
  registerStudent: (payload: StudentRegistrationPayload) => Promise<{ verificationEmailSent: boolean }>;
  loginWithMobile: (mobileNumber: string, password: string) => Promise<void>;
  logoutUser: () => Promise<void>;
  claimAdminAccess: (passcode: string) => Promise<{ ok: boolean; message: string }>;
  plans: SubscriptionPlan[];
  entitlements: EntitlementSnapshot | null;
  setEntitlements: React.Dispatch<React.SetStateAction<EntitlementSnapshot | null>>;
  aiConfigured: boolean;
  paymentConfigured: boolean;
  refreshBillingAndAuth: () => Promise<void>;
  lastRoastSummary: ResumeRoastResult | null;
  saveRoastSummary: (result: ResumeRoastResult) => void;
  skillGapProgress: Record<string, SkillGapProgress>;
  updateSkillGap: (skillId: string, patch: Partial<SkillGapProgress>) => void;
  courseProgress: Record<string, CourseProgress>;
  completeLesson: (courseId: string, lessonId: string, quizPassed: boolean, taskNote?: string) => void;
  issueHireHiveCertificate: (courseId: string) => string;
  savedCerts: Record<string, SavedCertification>;
  saveCertificationPlan: (certId: string, status: SavedCertification['status']) => void;
  removeSavedCertification: (certId: string) => void;
  savedInterviews: InterviewSession[];
  saveInterviewSession: (session: InterviewSession) => Promise<void>;
  deleteInterviewSession: (sessionId: string) => Promise<void>;
  portfolio: PortfolioData;
  updatePortfolio: (patch: Partial<PortfolioData>) => void;
  savePortfolioToServer: (override?: PortfolioData) => Promise<PortfolioData>;
  courses: LearningCourse[];
  certifications: CertificationEntry[];
  jobs: JobListing[];
  reports: ModerationReport[];
  auditLogs: AuditLogEntry[];
  submitModerationReport: (report: Omit<ModerationReport, 'id' | 'createdAt' | 'status'>) => void;
  adminUpdateCertificationStatus: (certId: string, status: CertificationEntry['verificationStatus']) => void;
  adminUpdateJobStatus: (jobId: string, status: JobListing['status']) => void;
  adminResolveReport: (reportId: string) => void;
  adminAddAuditLog: (action: string, target: string) => void;
  exportAllDataJson: () => void;
  deleteAllUserData: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  isOffline: boolean;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const initialRoute = parseRouteFromHash();
  const [route, setRoute] = useState<RouteId>(initialRoute.route);
  const [publicSlug, setPublicSlug] = useState<string | null>(initialRoute.publicSlug);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isOffline, setIsOffline] = useState<boolean>(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [entitlements, setEntitlements] = useState<EntitlementSnapshot | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);
  const [paymentConfigured, setPaymentConfigured] = useState<boolean>(false);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors gracefully
    }
  }, [state]);

  const hydrateWorkspaceFromServer = useCallback(async () => {
    try {
      const ws = await api.workspace.load();
      setEntitlements(ws.entitlements);
      setState((prev) => ({
        ...prev,
        profile: authUserToProfile(ws.user, prev.profile.locale),
        lastRoastSummary: ws.lastRoastSummary ?? prev.lastRoastSummary,
        skillGapProgress:
          ws.skillGapProgress && Object.keys(ws.skillGapProgress).length > 0
            ? ws.skillGapProgress
            : prev.skillGapProgress,
        courseProgress:
          ws.courseProgress && Object.keys(ws.courseProgress).length > 0
            ? ws.courseProgress
            : prev.courseProgress,
        savedCerts:
          ws.savedCerts && Object.keys(ws.savedCerts).length > 0 ? ws.savedCerts : prev.savedCerts,
        savedInterviews: Array.isArray(ws.savedInterviews)
          ? ws.savedInterviews.map(normalizeInterviewSession)
          : prev.savedInterviews,
        portfolio: ws.portfolio ? normalizePortfolio(ws.portfolio) : prev.portfolio,
      }));
      try {
        const empJobs = await api.jobsPhase3.listEmployerListings();
        if (Array.isArray(empJobs.jobs) && empJobs.jobs.length > 0) {
          setState((prev) => {
            const existingIds = new Set(INITIAL_JOBS.map((j) => j.id));
            const merged = [...empJobs.jobs.filter((j) => !existingIds.has(j.id)), ...INITIAL_JOBS];
            return { ...prev, jobs: merged };
          });
        }
      } catch {
        // non-fatal
      }
    } catch {
      // Guest or unavailable
    }
  }, []);

  const refreshBillingAndAuth = useCallback(async () => {
    try {
      const [plansResult, healthResult, courseResult, certResult, jobResult] = await Promise.allSettled([
        api.listPlans(),
        api.checkHealth(),
        api.catalog.courses(),
        api.catalog.certifications(),
        api.catalog.jobs(),
      ]);

      if (healthResult.status === 'fulfilled') {
        const health = healthResult.value;
        setAiConfigured(health.aiConfigured);
        setPaymentConfigured(health.paymentConfigured);
        if (health.authenticated) {
          setEntitlements(health.entitlements);
          await hydrateWorkspaceFromServer();
        } else {
          setEntitlements(null);
        }
      } else {
        console.error('Could not load server health status:', healthResult.reason);
        pushToast('Could not check server configuration. Some services may be unavailable.', 'error');
      }

      if (plansResult.status === 'fulfilled') {
        setPlans(plansResult.value.plans);
      } else {
        console.error('Could not load subscription plans:', plansResult.reason);
        pushToast('Could not load subscription plans. Please try again.', 'error');
      }

      const catalogResults = [courseResult, certResult, jobResult];
      if (catalogResults.some((result) => result.status === 'rejected')) {
        for (const result of catalogResults) {
          if (result.status === 'rejected') console.error('Could not load catalog data:', result.reason);
        }
        pushToast('Some catalog data could not be loaded. Please reload to try again.', 'error');
      }
      setState((prev) => ({
        ...prev,
        courses: courseResult.status === 'fulfilled' && Array.isArray(courseResult.value.courses) && courseResult.value.courses.length > 0
          ? courseResult.value.courses
          : prev.courses,
        certifications: certResult.status === 'fulfilled' && Array.isArray(certResult.value.certifications) && certResult.value.certifications.length > 0
          ? certResult.value.certifications
          : prev.certifications,
        jobs: jobResult.status === 'fulfilled' && Array.isArray(jobResult.value.jobs) && jobResult.value.jobs.length > 0
          ? jobResult.value.jobs
          : prev.jobs,
      }));
    } finally {
      setAuthLoading(false);
    }
  }, [hydrateWorkspaceFromServer, pushToast]);

  useEffect(() => {
    refreshBillingAndAuth();
  }, [refreshBillingAndAuth]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseRouteFromHash();
      setRoute(parsed.route);
      setPublicSlug(parsed.publicSlug);
    };
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const navigate = useCallback((nextRoute: RouteId, slug?: string) => {
    setRoute(nextRoute);
    if (nextRoute === 'public-portfolio' && slug) {
      setPublicSlug(slug);
      window.location.hash = `#/p/${slug}`;
    } else {
      setPublicSlug(null);
      window.location.hash = nextRoute === 'landing' ? '#/' : `#/${nextRoute}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, []);

  const syncProgressToServer = useCallback((nextState: PersistedState) => {
    if (!nextState.profile.signedIn) return;
    api.workspace
      .saveProgress({
        lastRoastSummary: nextState.lastRoastSummary,
        skillGapProgress: nextState.skillGapProgress,
        courseProgress: nextState.courseProgress,
        savedCerts: nextState.savedCerts,
      })
      .catch(() => {});
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => {
      const nextProfile: UserProfile = {
        ...prev.profile,
        ...patch,
        consent: {
          ...prev.profile.consent,
          ...(patch.consent || {}),
        },
      };
      if (nextProfile.signedIn) {
        api.workspace.saveProfile(nextProfile).catch(() => {});
      }
      return { ...prev, profile: nextProfile };
    });
  }, []);

  const setLocale = useCallback(
    (loc: Locale) => {
      updateProfile({ locale: loc });
    },
    [updateProfile]
  );

  const signInWithGoogle = useCallback(
    async (credential: string, referralCode?: string) => {
      const res = await api.auth.signInWithGoogle({
        credential,
        discipline: state.profile.discipline,
        targetRoleId: state.profile.targetRoleId,
        education: state.profile.education,
        locale: state.profile.locale,
        referralCode,
      });
      setEntitlements(res.entitlements);
      setState((prev) => ({
        ...prev,
        profile: authUserToProfile(res.user, prev.profile.locale),
      }));
      await hydrateWorkspaceFromServer();
      navigate('dashboard');
      pushToast(
        res.created
          ? `Google account created. Signed in as ${res.user.displayName}.`
          : `Signed in as ${res.user.displayName}.`,
        'success'
      );
    },
    [hydrateWorkspaceFromServer, navigate, pushToast, state.profile.discipline, state.profile.education, state.profile.locale, state.profile.targetRoleId]
  );

  const registerStudent = useCallback(
    async (payload: StudentRegistrationPayload) => {
      const res = await api.auth.registerStudent(payload);
      setEntitlements(res.entitlements);
      setState((prev) => ({
        ...prev,
        profile: authUserToProfile(res.user, prev.profile.locale),
      }));
      await hydrateWorkspaceFromServer();
      navigate('dashboard');
      pushToast(
        res.verificationEmailSent
          ? `Welcome to HireHive, ${res.user.displayName}. Check your email to verify it.`
          : payload.email
            ? `Welcome to HireHive, ${res.user.displayName}. Your account is ready, but email verification could not be sent.`
            : `Welcome to HireHive, ${res.user.displayName}. Your account is ready.`,
        payload.email && !res.verificationEmailSent ? 'error' : 'success'
      );
      return { verificationEmailSent: res.verificationEmailSent };
    },
    [hydrateWorkspaceFromServer, navigate, pushToast]
  );

  const loginWithMobile = useCallback(
    async (mobileNumber: string, password: string) => {
      const res = await api.auth.loginWithMobile({ mobileNumber, password });
      setEntitlements(res.entitlements);
      setState((prev) => ({
        ...prev,
        profile: authUserToProfile(res.user, prev.profile.locale),
      }));
      await hydrateWorkspaceFromServer();
      navigate('dashboard');
      pushToast(`Welcome back, ${res.user.displayName}.`, 'success');
    },
    [hydrateWorkspaceFromServer, navigate, pushToast]
  );

  const logoutUser = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // ignore network error on logout
    }
    setEntitlements(null);
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        signedIn: false,
        uid: undefined,
        role: 'student',
        isAdminMode: false,
      },
    }));
    pushToast('Signed out of your HireHive account.', 'neutral');
  }, [pushToast]);

  const claimAdminAccess = useCallback(
    async (passcode: string): Promise<{ ok: boolean; message: string }> => {
      const res = await api.admin.claim(passcode);
      setState((prev) => ({
        ...prev,
        profile: authUserToProfile(res.user, prev.profile.locale),
      }));
      pushToast(res.message, 'success');
      return { ok: true, message: res.message };
    },
    [pushToast]
  );

  const saveRoastSummary = useCallback(
    (result: ResumeRoastResult) => {
      setState((prev) => {
        const nextSkillGap = { ...prev.skillGapProgress };
        for (const skillId of result.matchedSkills) {
          const existing = nextSkillGap[skillId];
          nextSkillGap[skillId] = {
            status: existing?.status === 'completed' ? 'completed' : 'started',
            selfAssessed: existing?.selfAssessed ?? false,
            proofNote: existing?.proofNote || 'Matched in local Resume Roast scan (browser-only)',
            updatedAt: new Date().toISOString(),
          };
        }
        const nextState = {
          ...prev,
          lastRoastSummary: result,
          skillGapProgress: nextSkillGap,
        };
        syncProgressToServer(nextState);
        return nextState;
      });
    },
    [syncProgressToServer]
  );

  const updateSkillGap = useCallback(
    (skillId: string, patch: Partial<SkillGapProgress>) => {
      setState((prev) => {
        const existing = prev.skillGapProgress[skillId] || {
          status: 'not-started',
          selfAssessed: false,
          proofNote: '',
        };
        const nextState: PersistedState = {
          ...prev,
          skillGapProgress: {
            ...prev.skillGapProgress,
            [skillId]: {
              ...existing,
              ...patch,
              updatedAt: new Date().toISOString(),
            },
          },
        };
        syncProgressToServer(nextState);
        return nextState;
      });
    },
    [syncProgressToServer]
  );

  const completeLesson = useCallback(
    (courseId: string, lessonId: string, quizPassed: boolean, taskNote?: string) => {
      setState((prev) => {
        const current = prev.courseProgress[courseId] || {
          completedLessonIds: [],
          quizScores: {},
          taskNotes: {},
        };
        const completedLessonIds = current.completedLessonIds.includes(lessonId)
          ? current.completedLessonIds
          : [...current.completedLessonIds, lessonId];
        const nextState: PersistedState = {
          ...prev,
          courseProgress: {
            ...prev.courseProgress,
            [courseId]: {
              ...current,
              completedLessonIds,
              quizScores: { ...current.quizScores, [lessonId]: quizPassed },
              taskNotes:
                taskNote !== undefined ? { ...current.taskNotes, [lessonId]: taskNote } : current.taskNotes,
            },
          },
        };
        syncProgressToServer(nextState);
        return nextState;
      });
      pushToast('Lesson progress saved.', 'success');
    },
    [pushToast, syncProgressToServer]
  );

  const issueHireHiveCertificate = useCallback(
    (courseId: string): string => {
      const code = `HH-2026-${courseId.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      setState((prev) => {
        const current = prev.courseProgress[courseId] || {
          completedLessonIds: [],
          quizScores: {},
          taskNotes: {},
        };
        if (current.certificateId) return prev;
        const nextState: PersistedState = {
          ...prev,
          courseProgress: {
            ...prev.courseProgress,
            [courseId]: {
              ...current,
              certificateId: code,
              certificateIssuedAt: new Date().toISOString().slice(0, 10),
            },
          },
        };
        syncProgressToServer(nextState);
        return nextState;
      });
      pushToast('HireHive Certificate of Completion generated.', 'success');
      return code;
    },
    [pushToast, syncProgressToServer]
  );

  const saveCertificationPlan = useCallback(
    (certId: string, status: SavedCertification['status']) => {
      setState((prev) => {
        const nextState: PersistedState = {
          ...prev,
          savedCerts: {
            ...prev.savedCerts,
            [certId]: { certId, status, savedAt: new Date().toISOString() },
          },
        };
        syncProgressToServer(nextState);
        return nextState;
      });
      pushToast('Saved to your learning plan.', 'success');
    },
    [pushToast, syncProgressToServer]
  );

  const removeSavedCertification = useCallback(
    (certId: string) => {
      setState((prev) => {
        const next = { ...prev.savedCerts };
        delete next[certId];
        const nextState = { ...prev, savedCerts: next };
        syncProgressToServer(nextState);
        return nextState;
      });
    },
    [syncProgressToServer]
  );

  const saveInterviewSession = useCallback(
    async (session: InterviewSession) => {
      const normalized = normalizeInterviewSession(session);
      setState((prev) => {
        const filtered = prev.savedInterviews.filter((s) => s.id !== normalized.id);
        return {
          ...prev,
          savedInterviews: [{ ...normalized, saved: true }, ...filtered],
        };
      });
      if (state.profile.signedIn) {
        try {
          await api.interview.saveSession(normalized);
        } catch {
          // Local state remains saved
        }
      }
      pushToast('Interview session saved to your workspace.', 'success');
    },
    [pushToast, state.profile.signedIn]
  );

  const deleteInterviewSession = useCallback(
    async (sessionId: string) => {
      setState((prev) => ({
        ...prev,
        savedInterviews: prev.savedInterviews.filter((s) => s.id !== sessionId),
      }));
      if (state.profile.signedIn) {
        try {
          await api.interview.deleteSession(sessionId);
        } catch {
          // ignore
        }
      }
      pushToast('Interview session deleted.', 'neutral');
    },
    [pushToast, state.profile.signedIn]
  );

  const updatePortfolio = useCallback((patch: Partial<PortfolioData>) => {
    setState((prev) => ({
      ...prev,
      portfolio: normalizePortfolio({
        ...prev.portfolio,
        ...patch,
        visibility: {
          ...prev.portfolio.visibility,
          ...(patch.visibility || {}),
        },
        updatedAt: new Date().toISOString(),
      }),
    }));
  }, []);

  const savePortfolioToServer = useCallback(
    async (override?: PortfolioData): Promise<PortfolioData> => {
      const target = normalizePortfolio(override || state.portfolio);
      if (!state.profile.signedIn) {
        throw { code: 'UNAUTHORIZED', error: 'Sign in on Profile & Privacy to save and publish portfolios online.' };
      }
      const res = await api.portfolio.saveMyPortfolio(target);
      const saved = normalizePortfolio(res.portfolio);
      setState((prev) => ({
        ...prev,
        portfolio: saved,
      }));
      return saved;
    },
    [state.portfolio, state.profile.signedIn]
  );

  const submitModerationReport = useCallback(
    (report: Omit<ModerationReport, 'id' | 'createdAt' | 'status'>) => {
      const newReport: ModerationReport = {
        ...report,
        id: `rep-${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: 'open',
      };
      setState((prev) => ({
        ...prev,
        reports: [newReport, ...prev.reports],
        auditLogs: [
          {
            id: `log-${Date.now()}`,
            actor: prev.profile.displayName || 'Student',
            action: `Submitted report (${report.targetType})`,
            target: report.targetTitle,
            timestamp: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
      if (state.profile.signedIn) {
        api.workspace.submitReport(report).catch(() => {});
      }
      pushToast('Report sent to Admin Moderation queue.', 'success');
    },
    [pushToast, state.profile.signedIn]
  );

  const adminAddAuditLog = useCallback((action: string, target: string) => {
    setState((prev) => ({
      ...prev,
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          actor: 'Admin Reviewer',
          action,
          target,
          timestamp: new Date().toISOString(),
        },
        ...prev.auditLogs,
      ],
    }));
  }, []);

  const adminUpdateCertificationStatus = useCallback(
    (certId: string, status: CertificationEntry['verificationStatus']) => {
      const today = new Date().toISOString().slice(0, 10);
      setState((prev) => ({
        ...prev,
        certifications: prev.certifications.map((c) =>
          c.id === certId ? { ...c, verificationStatus: status, checkedOn: today } : c
        ),
        auditLogs: [
          {
            id: `log-${Date.now()}`,
            actor: 'Admin Reviewer',
            action: `Updated certification status to ${status}`,
            target: certId,
            timestamp: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
      pushToast(`Certification marked ${status}.`, 'success');
    },
    [pushToast]
  );

  const adminUpdateJobStatus = useCallback(
    (jobId: string, status: JobListing['status']) => {
      const today = new Date().toISOString().slice(0, 10);
      setState((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, status, checkedOn: today } : j)),
        auditLogs: [
          {
            id: `log-${Date.now()}`,
            actor: 'Admin Reviewer',
            action: `Updated job listing status to ${status}`,
            target: jobId,
            timestamp: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
      pushToast(`Job listing marked ${status}.`, 'success');
    },
    [pushToast]
  );

  const adminResolveReport = useCallback(
    (reportId: string) => {
      setState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? { ...r, status: 'resolved' } : r)),
        auditLogs: [
          {
            id: `log-${Date.now()}`,
            actor: 'Admin Reviewer',
            action: 'Resolved moderation report',
            target: reportId,
            timestamp: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
      if (state.profile.isAdminMode) {
        api.admin.resolveReport(reportId).catch(() => {});
      }
      pushToast('Moderation report resolved.', 'success');
    },
    [pushToast, state.profile.isAdminMode]
  );

  const exportAllDataJson = useCallback(() => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      note: 'HireHive user data export. Raw resume files are never stored.',
      profile: state.profile,
      entitlements,
      lastRoastSummary: state.lastRoastSummary,
      skillGapProgress: state.skillGapProgress,
      courseProgress: state.courseProgress,
      savedCerts: state.savedCerts,
      savedInterviews: state.savedInterviews,
      portfolio: state.portfolio,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hirehive-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported your HireHive data as JSON.', 'success');
  }, [entitlements, pushToast, state]);

  const deleteAllUserData = useCallback(async () => {
    if (state.profile.signedIn) {
      try {
        await api.workspace.deleteAccount();
      } catch {
        // continue local cleanup
      }
    }
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    setEntitlements(null);
    setState(DEFAULT_PERSISTED);
    pushToast('All profile, interview, progress, and portfolio data deleted.', 'neutral');
    navigate('landing');
  }, [navigate, pushToast, state.profile.signedIn]);

  const t = TRANSLATIONS[state.profile.locale] || TRANSLATIONS.en;

  return (
    <AppStateContext.Provider
      value={{
        route,
        publicSlug,
        navigate,
        theme: state.theme,
        toggleTheme,
        locale: state.profile.locale,
        setLocale,
        t,
        profile: state.profile,
        authLoading,
        updateProfile,
        signInWithGoogle,
        registerStudent,
        loginWithMobile,
        logoutUser,
        claimAdminAccess,
        plans,
        entitlements,
        setEntitlements,
        aiConfigured,
        paymentConfigured,
        refreshBillingAndAuth,
        lastRoastSummary: state.lastRoastSummary,
        saveRoastSummary,
        skillGapProgress: state.skillGapProgress,
        updateSkillGap,
        courseProgress: state.courseProgress,
        completeLesson,
        issueHireHiveCertificate,
        savedCerts: state.savedCerts,
        saveCertificationPlan,
        removeSavedCertification,
        savedInterviews: state.savedInterviews,
        saveInterviewSession,
        deleteInterviewSession,
        portfolio: state.portfolio,
        updatePortfolio,
        savePortfolioToServer,
        courses: state.courses,
        certifications: state.certifications,
        jobs: state.jobs,
        reports: state.reports,
        auditLogs: state.auditLogs,
        submitModerationReport,
        adminUpdateCertificationStatus,
        adminUpdateJobStatus,
        adminResolveReport,
        adminAddAuditLog,
        exportAllDataJson,
        deleteAllUserData,
        toasts,
        pushToast,
        dismissToast,
        isOffline,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
