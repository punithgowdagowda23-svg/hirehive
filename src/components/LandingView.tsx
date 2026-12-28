import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Check,
  Compass,
  FileSearch,
  Globe,
  MessageSquare,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ROLE_FAMILIES, ROLE_PROFILES } from '../data/roleProfiles';
import { Locale, RoleFamilyId } from '../types/hirehive';

export const LandingView: React.FC = () => {
  const { navigate, t, theme, toggleTheme, locale, setLocale, updateProfile, plans, entitlements } = useAppState();

  const handleSelectDiscipline = (familyId: RoleFamilyId) => {
    const firstRole = ROLE_PROFILES.find((r) => r.familyId === familyId);
    updateProfile({
      discipline: familyId,
      ...(firstRole ? { targetRoleId: firstRole.id } : {}),
    });
  };

  const modules = [
    {
      route: 'resume-roast' as const,
      icon: FileSearch,
      title: t.nav.resumeRoast,
      summary:
        'Free browser-side ATS-readiness heuristic check across 8 rubric criteria. PDF, DOCX, or text stays on your device.',
    },
    {
      route: 'job-gap' as const,
      icon: Compass,
      title: t.nav.jobGap,
      summary:
        'Map must-have vs preferred skills for technical and non-technical tracks with concrete learning and project actions.',
    },
    {
      route: 'learn' as const,
      icon: BookOpen,
      title: t.nav.learn,
      summary:
        'Focused micro-courses with practical tasks, quizzes, and a clearly labelled non-accredited HireHive completion record.',
    },
    {
      route: 'certifications' as const,
      icon: Award,
      title: t.nav.certifications,
      summary:
        'Verified official provider directory separating free registration, free learning, free badges, and paid exams.',
    },
    {
      route: 'interview-studio' as const,
      icon: MessageSquare,
      title: t.nav.interviewStudio,
      summary:
        'One-on-one text mock interviews with adaptive follow-ups, structured rubric feedback, and a 7-day practice plan.',
    },
    {
      route: 'portfolio-builder' as const,
      icon: SlidersHorizontal,
      title: t.nav.portfolioBuilder,
      summary:
        'Guided portfolio editor built strictly from facts you supply. Private drafts with field-by-field publish control.',
    },
  ];

  const fallbackPlans = [
    {
      code: 'free',
      name: 'Free Forever',
      tagline: 'Core career readiness & local tools',
      pricePaise: 0,
      billingIntervalDays: 0,
      features: [
        'Unlimited local browser Resume Roast scans',
        'Full Job Gap Meter, Learning Hub & Free Certs directory',
        '2 live AI interview sessions + 5 AI hints / month',
        'Minimal Professional portfolio template & publish link',
      ],
    },
    {
      code: 'monthly',
      name: 'Starter Monthly',
      tagline: 'Focused monthly practice & templates',
      pricePaise: 5900,
      billingIntervalDays: 30,
      features: [
        '15 live AI interview sessions + 40 AI hints / month',
        '15 AI portfolio enhancements / month',
        'Unlock all 5 modern portfolio templates',
        'HTML & print-ready PDF portfolio export',
      ],
    },
    {
      code: 'half_yearly',
      name: 'Growth Semester',
      tagline: '6-month placement prep bundle',
      pricePaise: 12900,
      billingIntervalDays: 180,
      features: [
        '35 live AI interview sessions + 100 AI hints / month',
        '30 AI portfolio enhancements / month',
        'All 5 templates + custom section ordering',
        'Full interview evaluation archives & study plans',
      ],
    },
    {
      code: 'yearly',
      name: 'Career Annual',
      tagline: 'Full-year interview & portfolio suite',
      pricePaise: 19900,
      billingIntervalDays: 365,
      features: [
        '80 live AI interview sessions + 250 AI hints / month',
        '60 AI portfolio enhancements / month',
        'All 5 portfolio templates & exports',
        'Priority quota across all 12+ role tracks',
      ],
    },
  ];

  const displayedPlans = plans.length > 0 ? plans : fallbackPlans;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 bg-[#FAF8F5]/95 dark:bg-[#0E1318]/95 backdrop-blur-md border-b border-[#E5DFD5] dark:border-slate-800 px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-8">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate('landing');
          }}
          className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          {t.brandName}
        </a>

        <nav aria-label="Landing sections" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <a href="#disciplines" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Disciplines
          </a>
          <a href="#modules" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Modules
          </a>
          <a href="#plans" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Plans
          </a>
          <button
            type="button"
            onClick={() => navigate('privacy')}
            className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            {t.common.privacyNotice}
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {t.common.openDashboard}
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-8 pb-12 lg:pt-14 lg:pb-16">
          {/* Compact utility row below header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-8 border-b border-[#E5DFD5] dark:border-slate-800 mb-10 text-xs text-slate-600 dark:text-slate-400">
            <span>
              {t.landing.eyebrow} <span aria-hidden="true">·</span> {t.tagline}
            </span>
            <div className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5" />
              <select
                aria-label="Choose language"
                value={locale}
                onChange={(e) => setLocale(e.target.value as Locale)}
                className="bg-white dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="en">English</option>
                <option value="kn">ಕನ್ನಡ</option>
                <option value="hi">हिन्दी</option>
              </select>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle light or dark mode"
                className="p-1.5 rounded-md border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                  {t.landing.heroTitle}
                </h1>
                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                  {t.landing.heroSubtitle}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm transition-colors whitespace-nowrap min-h-[44px]"
                >
                  <span>{t.landing.primaryCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('resume-roast')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-[#D8D0C5] dark:border-slate-700 bg-white dark:bg-[#151C24] hover:bg-[#F3EFE8] dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm transition-colors whitespace-nowrap min-h-[44px]"
                >
                  <span>{t.landing.secondaryCta}</span>
                </button>
              </div>

              <div className="p-4 rounded-xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                <ShieldCheck className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
                <p>{t.landing.noHumanReviewBanner}</p>
              </div>
            </div>

            {/* Clean interactive workflow preview card */}
            <div className="lg:col-span-5 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 flex flex-col justify-between space-y-5">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Guided Career Readiness Path
                </p>
                <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                  From Resume Check to Verified Proof
                </h2>
              </div>

              <ol className="space-y-3 text-sm">
                {[
                  {
                    step: '01',
                    title: 'Select your role family',
                    desc: 'Software, Data, Core Engineering, Commerce/GST, Marketing, or Research.',
                    route: 'job-gap' as const,
                  },
                  {
                    step: '02',
                    title: 'Score resume locally in browser',
                    desc: 'Zero file upload for free ATS-readiness rubric & 3 priority fixes.',
                    route: 'resume-roast' as const,
                  },
                  {
                    step: '03',
                    title: 'Close gaps & build evidence',
                    desc: 'Take micro-courses, find genuine free certs, or practise 1-on-1 AI interviews.',
                    route: 'interview-studio' as const,
                  },
                  {
                    step: '04',
                    title: 'Publish your consent-first portfolio',
                    desc: 'Only user-verified facts and explicitly selected contact fields go live.',
                    route: 'portfolio-builder' as const,
                  },
                ].map((item) => (
                  <li key={item.step}>
                    <button
                      type="button"
                      onClick={() => navigate(item.route)}
                      className="w-full text-left p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800 hover:border-[#C2410C]/50 dark:hover:border-orange-500/50 transition-colors flex items-start gap-3"
                    >
                      <span className="font-mono-nums text-xs font-semibold text-[#C2410C] dark:text-orange-400 pt-0.5">
                        {item.step}
                      </span>
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{item.title}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{item.desc}</div>
                      </div>
                    </button>
                  </li>
                ))}
              </ol>

              <button
                type="button"
                onClick={() => navigate('jobs')}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F3EFE8] dark:bg-slate-800 hover:bg-[#EAE3D7] dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#C2410C]" />
                  <span>Explore Curated Jobs & Internships</span>
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Role Families Section */}
        <section id="disciplines" className="border-t border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] py-12 lg:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10">
            <div className="max-w-2xl mb-8">
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white [text-wrap:balance]">
                {t.landing.disciplinesHeading}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2">
                A B.Com graduate targeting GST/accounting roles is never evaluated against a software-engineering template.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ROLE_FAMILIES.map((fam) => (
                <button
                  key={fam.id}
                  type="button"
                  onClick={() => {
                    handleSelectDiscipline(fam.id);
                    navigate('resume-roast');
                  }}
                  className="text-left p-5 rounded-xl border border-[#E5DFD5] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] hover:border-[#C2410C]/60 hover:-translate-y-0.5 hover:shadow-md transition-all"
                >
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">{fam.label}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">{fam.tracksSummary}</p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Core Modules Section */}
        <section id="modules" className="py-12 lg:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10">
            <div className="max-w-2xl mb-8">
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white [text-wrap:balance]">
                {t.landing.modulesHeading}
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {modules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.route}
                    type="button"
                    onClick={() => navigate(mod.route)}
                    className="text-left p-5 rounded-xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] hover:border-[#C2410C]/60 hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="inline-flex p-2.5 rounded-lg bg-[#C2410C]/10 text-[#C2410C] dark:text-orange-400 mb-3">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">{mod.title}</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">{mod.summary}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#C2410C] dark:text-orange-400 inline-flex items-center gap-1">
                      Open tool <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Subscription Plans & Quotas Section */}
        <section id="plans" className="border-t border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] py-12 lg:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div className="max-w-3xl">
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white [text-wrap:balance]">
                  {t.landing.plansHeading}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-2">
                  {t.landing.plansSubheading}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('billing')}
                className="px-4 py-2 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:border-[#C2410C] whitespace-nowrap self-start sm:self-end"
              >
                Compare & Manage Billing
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {displayedPlans.map((plan) => {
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
                    key={plan.code}
                    className={`p-5 rounded-xl border bg-[#FAF8F5] dark:bg-[#0E1318] flex flex-col justify-between ${
                      isCurrent
                        ? 'border-[#C2410C] ring-1 ring-[#C2410C]/40'
                        : 'border-[#E5DFD5] dark:border-slate-800'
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
                      <ul className="mt-4 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                        {plan.features.map((f) => (
                          <li key={f} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="mt-5 pt-3 border-t border-[#E5DFD5] dark:border-slate-800 space-y-2">
                      <button
                        type="button"
                        onClick={() => navigate(isFree ? 'dashboard' : 'billing')}
                        className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                          isFree
                            ? 'border border-[#D8D0C5] dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900'
                            : 'bg-[#C2410C] hover:bg-[#9A3412] text-white'
                        }`}
                      >
                        {isCurrent ? 'Current Plan' : isFree ? 'Start Free Workspace' : 'Upgrade via Razorpay'}
                      </button>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Fair monthly quotas apply; zero job guarantee or human review.
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[#E5DFD5] dark:border-slate-800 py-8 px-4 sm:px-6 lg:px-10">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div>
            <span className="font-semibold text-slate-900 dark:text-white">{t.brandName}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{t.tagline}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Sample evaluation build</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigate('privacy')} className="hover:underline">
              {t.common.privacyNotice}
            </button>
            <button type="button" onClick={() => navigate('terms')} className="hover:underline">
              {t.common.termsNotice}
            </button>
            <button type="button" onClick={() => navigate('dashboard')} className="hover:underline font-semibold text-[#C2410C] dark:text-orange-400">
              {t.common.openDashboard}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
