import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Compass,
  CreditCard,
  FileSearch,
  Gift,
  MessageSquare,
  Share2,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ROLE_FAMILIES, ROLE_PROFILES } from '../data/roleProfiles';
import { api } from '../lib/api';
import { useEffect, useState } from 'react';

export const DashboardView: React.FC = () => {
  const {
    t,
    profile,
    updateProfile,
    navigate,
    lastRoastSummary,
    skillGapProgress,
    courseProgress,
    savedCerts,
    savedInterviews,
    portfolio,
    jobs,
    entitlements,
  } = useAppState();
  const [referral, setReferral] = useState<{
    code: string;
    link: string;
    totalReferrals: number;
    successfulRegistrations: number;
    pendingVerifications: number;
    earnedPaise: number;
    availablePaise: number;
    reservedPaise: number;
  } | null>(null);
  const [referralMessage, setReferralMessage] = useState('');

  useEffect(() => {
    if (!profile.signedIn || profile.role !== 'student') {
      setReferral(null);
      return;
    }
    api.referrals.summary()
      .then((response) => setReferral(response.referral))
      .catch(() => setReferralMessage('Referral information is temporarily unavailable.'));
  }, [profile.signedIn, profile.role]);

  const shareReferral = async () => {
    if (!referral) return;
    const text = `Join me on HireHive AI for career preparation: ${referral.link}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'HireHive AI referral', text });
        setReferralMessage('');
        return;
      } catch {
        // Continue to clipboard fallback when sharing is dismissed or unavailable.
      }
    }
    try {
      await navigator.clipboard.writeText(referral.link);
      setReferralMessage('Referral link copied.');
    } catch {
      setReferralMessage('Could not access the clipboard. Copy the link directly.');
    }
  };

  const formatCredit = (paise: number) => new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(paise / 100);

  const currentRole = ROLE_PROFILES.find((r) => r.id === profile.targetRoleId) || ROLE_PROFILES[0];
  const familyRoles = ROLE_PROFILES.filter((r) => r.familyId === profile.discipline);

  const completedSkillsCount = currentRole.skills.filter(
    (s) => skillGapProgress[s.id]?.status === 'completed'
  ).length;
  const startedOrCompletedCount = currentRole.skills.filter((s) => {
    const st = skillGapProgress[s.id]?.status;
    return st === 'started' || st === 'completed';
  }).length;

  const totalLessonsCompleted = Object.values(courseProgress).reduce(
    (sum, c) => sum + c.completedLessonIds.length,
    0
  );
  const certificatesEarned = Object.values(courseProgress).filter((c) => Boolean(c.certificateId)).length;

  const recommendedJobs = jobs
    .filter((j) => j.status === 'Verified')
    .sort((a, b) => {
      const aMatch = a.familyId === profile.discipline ? 0 : 1;
      const bMatch = b.familyId === profile.discipline ? 0 : 1;
      return aMatch - bMatch;
    })
    .slice(0, 3);

  const handleDisciplineChange = (familyId: typeof profile.discipline) => {
    const firstRoleInFamily = ROLE_PROFILES.find((r) => r.familyId === familyId);
    updateProfile({
      discipline: familyId,
      targetRoleId: firstRoleInFamily ? firstRoleInFamily.id : profile.targetRoleId,
    });
  };

  return (
    <div className="space-y-6">
      {/* Guided Role & Discipline Bar */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.dashboard.welcomePrefix} {profile.signedIn ? profile.displayName : 'Guest Student'}
            </p>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white mt-0.5">
              {currentRole.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{currentRole.description}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:w-[420px] shrink-0">
            <div>
              <label htmlFor="dash-discipline" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Discipline Family
              </label>
              <select
                id="dash-discipline"
                value={profile.discipline}
                onChange={(e) => handleDisciplineChange(e.target.value as typeof profile.discipline)}
                className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {ROLE_FAMILIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dash-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Target Role Track
              </label>
              <select
                id="dash-role"
                value={profile.targetRoleId}
                onChange={(e) => updateProfile({ targetRoleId: e.target.value })}
                className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {(familyRoles.length > 0 ? familyRoles : ROLE_PROFILES).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Subscription & Monthly AI Quotas Strip */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#C2410C]/10 text-[#C2410C] dark:text-orange-400 shrink-0">
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
              <span>
                {profile.signedIn && entitlements
                  ? `${entitlements.plan.name} (${entitlements.subscriptionStatus})`
                  : 'Guest Local Workspace'}
              </span>
              {entitlements?.expiresAt && (
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  · Valid until {entitlements.expiresAt.slice(0, 10)}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {profile.signedIn && entitlements
                ? `Monthly AI Credits remaining: ${entitlements.remaining.interviewSessions} Interviews · ${entitlements.remaining.aiHints} Hints · ${entitlements.remaining.portfolioAiEnhancements} Portfolio Enhancements`
                : 'Sign in or register for free to unlock AI Interview Studio sessions, AI Portfolio drafting, cloud workspace sync, and public portfolio links.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!profile.signedIn && (
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="px-3.5 py-2 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#FAF8F5] dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Sign In / Register
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('billing')}
            className="px-3.5 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold whitespace-nowrap"
          >
            {profile.signedIn ? 'Plans & Billing' : 'View Plans'}
          </button>
        </div>
      </section>

      {profile.signedIn && profile.role === 'student' && (
        <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#C2410C]/10 text-[#C2410C]"><Gift className="w-4 h-4" /></div>
            <div>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">Student referral credits</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Earn 25% of your active Premium plan’s full price for each referred student after account verification.
              </p>
            </div>
          </div>
          {referral && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Referrals', value: referral.totalReferrals, icon: Users },
                  { label: 'Verified registrations', value: referral.successfulRegistrations, icon: Users },
                  { label: 'Credits earned', value: formatCredit(referral.earnedPaise), icon: Gift },
                  { label: 'Available to use', value: formatCredit(referral.availablePaise), icon: CreditCard },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] p-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <item.icon className="w-3.5 h-3.5 text-[#C2410C]" />{item.label}
                    </div>
                    <div className="mt-1 text-lg font-bold font-mono-nums text-slate-900 dark:text-white">{item.value}</div>
                  </div>
                ))}
              </div>
              {referral.pendingVerifications > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {referral.pendingVerifications} registration(s) still need email verification.
                </p>
              )}
              {referral.reservedPaise > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatCredit(referral.reservedPaise)} is reserved for pending checkouts.
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  aria-label="Your referral link"
                  readOnly
                  value={referral.link}
                  className="min-w-0 flex-1 rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <button type="button" onClick={shareReferral} className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold">
                  <Share2 className="w-3.5 h-3.5" />Share link
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Join me on HireHive AI for career preparation: ${referral.link}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
                >
                  WhatsApp
                </a>
              </div>
            </>
          )}
          {referralMessage && <p role="status" className="text-xs text-slate-500 dark:text-slate-400">{referralMessage}</p>}
        </section>
      )}

      {/* Progress Overview Grid (Tabular Numerals) */}
      <section aria-labelledby="progress-heading">
        <h3 id="progress-heading" className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">
          {t.dashboard.readinessOverview}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => navigate('resume-roast')}
            className="text-left p-5 rounded-xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] hover:border-[#C2410C]/50 hover:-translate-y-0.5 transition-all"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Local Resume Roast</span>
              <FileSearch className="w-4 h-4 text-[#C2410C]" />
            </div>
            <div className="mt-2 text-2xl font-display font-bold font-mono-nums text-slate-900 dark:text-white">
              {lastRoastSummary ? `${lastRoastSummary.totalScore}/100` : 'Not scanned'}
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lastRoastSummary ? lastRoastSummary.roleTitle : 'Runs 100% locally in your browser'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('job-gap')}
            className="text-left p-5 rounded-xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] hover:border-[#C2410C]/50 hover:-translate-y-0.5 transition-all"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Job Gap Skills</span>
              <Compass className="w-4 h-4 text-[#C2410C]" />
            </div>
            <div className="mt-2 text-2xl font-display font-bold font-mono-nums text-slate-900 dark:text-white">
              {completedSkillsCount}/{currentRole.skills.length}
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {startedOrCompletedCount} started or evidenced for {currentRole.familyLabel}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('learn')}
            className="text-left p-5 rounded-xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] hover:border-[#C2410C]/50 hover:-translate-y-0.5 transition-all"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Learning & Certs</span>
              <BookOpen className="w-4 h-4 text-[#C2410C]" />
            </div>
            <div className="mt-2 text-2xl font-display font-bold font-mono-nums text-slate-900 dark:text-white">
              {totalLessonsCompleted} lessons
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {certificatesEarned} HireHive cert(s) · {Object.keys(savedCerts).length} saved external cert(s)
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('interview-studio')}
            className="text-left p-5 rounded-xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] hover:border-[#C2410C]/50 hover:-translate-y-0.5 transition-all"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Interviews & Portfolio</span>
              <MessageSquare className="w-4 h-4 text-[#C2410C]" />
            </div>
            <div className="mt-2 text-2xl font-display font-bold font-mono-nums text-slate-900 dark:text-white">
              {savedInterviews.length} saved
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Portfolio: {portfolio.published ? 'Published' : 'Private draft'}
            </p>
          </button>
        </div>
      </section>

      {/* Two-Column Action & Curated Roles Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Shortcuts */}
        <section className="lg:col-span-5 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mb-3">
              {t.dashboard.quickActions}
            </h3>
            <div className="space-y-2.5">
              {[
                {
                  label: 'Run Local Resume Roast (No Upload)',
                  detail: 'Test your PDF/DOCX or load a sample fresher resume.',
                  route: 'resume-roast' as const,
                  icon: FileSearch,
                },
                {
                  label: 'Inspect Must-Have Skill Gaps',
                  detail: `View ${currentRole.skills.filter((s) => s.importance === 'must-have').length} must-have skills for ${currentRole.title}.`,
                  route: 'job-gap' as const,
                  icon: Compass,
                },
                {
                  label: 'Practise One-on-One AI Interview',
                  detail: 'Text-first mock interview with rubric scorecard & 7-day plan.',
                  route: 'interview-studio' as const,
                  icon: MessageSquare,
                },
                {
                  label: 'Build & Preview Your Portfolio',
                  detail: 'Turn your verified projects into a clean, consent-controlled page.',
                  route: 'portfolio-builder' as const,
                  icon: SlidersHorizontal,
                },
                {
                  label: 'Browse Free Certification Directory',
                  detail: '10 verified providers with transparent free vs paid exam labels.',
                  route: 'certifications' as const,
                  icon: Award,
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.route}
                    type="button"
                    onClick={() => navigate(action.route)}
                    className="w-full p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800 hover:border-[#C2410C]/60 transition-colors flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{action.label}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">{action.detail}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Explainable Recommended Roles */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {t.dashboard.recommendedRoles}
              </h3>
              <button
                type="button"
                onClick={() => navigate('jobs')}
                className="text-xs font-semibold text-[#C2410C] dark:text-orange-400 hover:underline whitespace-nowrap"
              >
                View all jobs
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {t.jobs.directoryDisclaimer}
            </p>
            <div className="space-y-3">
              {recommendedJobs.map((job) => {
                const isSameDiscipline = job.familyId === profile.discipline;
                return (
                  <div
                    key={job.id}
                    className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318]"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-sm text-slate-900 dark:text-white">{job.role}</h4>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {job.company} <span aria-hidden="true">·</span> {job.location} <span aria-hidden="true">·</span> Checked {job.checkedOn}
                        </div>
                      </div>
                      <a
                        href={job.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#C2410C] whitespace-nowrap self-start sm:self-center"
                      >
                        <Briefcase className="w-3.5 h-3.5 text-[#C2410C]" />
                        <span>Official portal</span>
                      </a>
                    </div>
                    <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Why suggested:</span>{' '}
                      {isSameDiscipline
                        ? `Matches your selected discipline (${currentRole.familyLabel}) and overlaps with ${job.skills.slice(0, 2).join(', ')}.`
                        : `Cross-discipline entry-level option highlighting ${job.skills[0]}.`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
          {!lastRoastSummary && (
            <p className="mt-4 pt-3 border-t border-[#EFEAE2] dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              {t.dashboard.emptyHint}
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
