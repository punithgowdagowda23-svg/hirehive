import React, { useCallback, useEffect, useState } from 'react';
import { BookmarkCheck, ExternalLink, Flag, Loader2, Search, Sparkles } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ROLE_FAMILIES, ROLE_PROFILES } from '../data/roleProfiles';
import { api, sanitizeExternalUrl } from '../lib/api';
import { JobListing } from '../types/hirehive';

const APPLICATION_STATUSES = [
  { id: 'saved', label: 'Saved' },
  { id: 'planning', label: 'Planning to apply' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interview' },
  { id: 'assessment', label: 'Assessment' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'withdrawn', label: 'Withdrawn' },
];

export const JobsView: React.FC = () => {
  const { t, jobs, profile, skillGapProgress, submitModerationReport, pushToast } = useAppState();

  const [query, setQuery] = useState('');
  const [familyFilter, setFamilyFilter] = useState<string>('All');
  const [modeFilter, setModeFilter] = useState<string>('All');
  const [showExpired, setShowExpired] = useState<boolean>(false);
  const [trackerOnly, setTrackerOnly] = useState<boolean>(false);
  const [reportingJob, setReportingJob] = useState<JobListing | null>(null);
  const [reportReason, setReportReason] = useState('');

  // Phase 3: Application Tracker & AI Match
  const [applications, setApplications] = useState<Record<string, { status: string; notes: string; matchScore?: number | null; matchAnalysis?: any }>>({});
  const [matchingJobId, setMatchingJobId] = useState<string | null>(null);
  const [matchModal, setMatchModal] = useState<{ job: JobListing; match: any } | null>(null);

  const activeRole = ROLE_PROFILES.find((r) => r.id === profile.targetRoleId) || ROLE_PROFILES[0];

  const loadApplications = useCallback(async () => {
    if (!profile.signedIn) return;
    try {
      const res = await api.jobsPhase3.listApplications();
      const map: Record<string, any> = {};
      for (const app of res.applications || []) {
        map[app.jobId] = app;
      }
      setApplications(map);
    } catch {
      // non-fatal
    }
  }, [profile.signedIn]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const handleStatusChange = async (job: JobListing, status: string, notes?: string) => {
    if (!profile.signedIn) {
      pushToast('Sign in to save job applications to your tracker.', 'neutral');
      return;
    }
    const existingNotes = notes !== undefined ? notes : applications[job.id]?.notes || '';
    try {
      const res = await api.jobsPhase3.upsertApplication({ jobId: job.id, status, notes: existingNotes });
      setApplications((prev) => ({ ...prev, [job.id]: res.application }));
      pushToast(`Updated "${job.role}" status to ${status}.`, 'success');
    } catch {
      pushToast('Could not save application status.', 'error');
    }
  };

  const handleAnalyzeMatch = async (job: JobListing) => {
    if (!profile.signedIn) {
      pushToast('Sign in to run AI Job Match against your profile.', 'neutral');
      return;
    }
    setMatchingJobId(job.id);
    try {
      const res = await api.jobsPhase3.analyzeMatch({
        jobId: job.id,
        role: job.role,
        company: job.company,
        skills: job.skills,
        description: job.description || job.eligibility,
        eligibility: job.eligibility,
      });
      setMatchModal({ job, match: res.match });
      setApplications((prev) =>
        prev[job.id] ? { ...prev, [job.id]: { ...prev[job.id], matchScore: res.match.matchScore, matchAnalysis: res.match } } : prev
      );
    } catch {
      pushToast('Unable to run job match analysis right now.', 'error');
    } finally {
      setMatchingJobId(null);
    }
  };

  const filtered = jobs.filter((job) => {
    if (!showExpired && job.status !== 'Verified') return false;
    if (trackerOnly && !applications[job.id]) return false;
    const matchesQuery =
      !query.trim() ||
      `${job.role} ${job.company} ${job.location} ${job.skills.join(' ')}`.toLowerCase().includes(query.toLowerCase());
    const matchesFamily = familyFilter === 'All' || job.familyId === familyFilter;
    const matchesMode = modeFilter === 'All' || job.workMode === modeFilter;
    return matchesQuery && matchesFamily && matchesMode;
  });

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingJob || !reportReason.trim()) return;
    submitModerationReport({
      targetType: 'job',
      targetId: reportingJob.id,
      targetTitle: `${reportingJob.role} — ${reportingJob.company}`,
      reason: reportReason.trim(),
    });
    setReportingJob(null);
    setReportReason('');
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{t.jobs.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.jobs.subtitle}</p>
          </div>
          {profile.signedIn && (
            <button
              type="button"
              onClick={() => setTrackerOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap ${
                trackerOnly
                  ? 'bg-[#C2410C] text-white border-[#C2410C]'
                  : 'border-[#E5DFD5] dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>My Application Tracker ({Object.keys(applications).length})</span>
            </button>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 bg-[#FAF8F5] dark:bg-[#0E1318] p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
          {t.jobs.directoryDisclaimer}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <label htmlFor="jobs-search" className="sr-only">
              Search roles, companies, or cities
            </label>
            <input
              id="jobs-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search role, location, or skill…"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 text-sm"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="jobs-family" className="sr-only">
              Filter by discipline
            </label>
            <select
              id="jobs-family"
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 text-sm"
            >
              <option value="All">Discipline: All</option>
              {ROLE_FAMILIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="jobs-mode" className="sr-only">
              Filter by work mode
            </label>
            <select
              id="jobs-mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 text-sm"
            >
              <option value="All">Mode: All</option>
              <option value="On-site">On-site</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Remote">Remote</option>
            </select>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={showExpired}
            onChange={(e) => setShowExpired(e.target.checked)}
            className="accent-[#C2410C]"
          />
          <span>Show expired / unverified archive entries (hidden by default)</span>
        </label>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">No job listings match those filters.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setFamilyFilter('All');
              setModeFilter('All');
              setTrackerOnly(false);
            }}
            className="mt-3 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((job) => {
            const safeUrl = sanitizeExternalUrl(job.sourceUrl);
            const isExpired = job.status !== 'Verified';
            const sameFamily = job.familyId === profile.discipline;
            const startedSkills = activeRole.skills.filter((s) => {
              const st = skillGapProgress[s.id]?.status;
              return st === 'started' || st === 'completed';
            });
            const tracked = applications[job.id];

            return (
              <article
                key={job.id}
                className={`rounded-2xl border p-5 space-y-3 ${
                  isExpired
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                    : 'border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span>{job.opportunityType}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{job.workMode}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{job.location}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          isExpired ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white mt-1">
                      {job.role}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">{job.company}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAnalyzeMatch(job)}
                      disabled={matchingJobId === job.id}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C2410C]/40 text-[#C2410C] dark:text-orange-400 hover:bg-[#C2410C]/10 text-xs font-semibold"
                    >
                      {matchingJobId === job.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{tracked?.matchScore != null ? `Match: ${tracked.matchScore}%` : 'AI Match'}</span>
                    </button>

                    {safeUrl && !isExpired && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold whitespace-nowrap min-h-[38px]"
                      >
                        <span>{job.sourceName}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#FAF8F5] dark:bg-[#0E1318] p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Eligibility: </span>
                    <span className="text-slate-600 dark:text-slate-400">{job.eligibility}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Skills noted: </span>
                    <span className="text-slate-600 dark:text-slate-400">{job.skills.join(', ')}</span>
                  </div>
                </div>

                {/* Application Tracker Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[#EFEAE2] dark:border-slate-800 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Tracker:</span>
                    <select
                      value={tracked?.status || ''}
                      onChange={(e) => e.target.value && handleStatusChange(job, e.target.value)}
                      className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-2.5 py-1 text-xs"
                    >
                      <option value="">Not tracked</option>
                      {APPLICATION_STATUSES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {tracked && (
                    <input
                      type="text"
                      defaultValue={tracked.notes || ''}
                      onBlur={(e) => handleStatusChange(job, tracked.status, e.target.value)}
                      placeholder="Add application notes (referral, follow-up date)..."
                      className="flex-1 rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-2.5 py-1 text-xs"
                    />
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Why suggested: </span>
                    {sameFamily
                      ? `Matches your chosen discipline (${activeRole.familyLabel})${
                          startedSkills.length > 0 ? ` and connects to ${startedSkills.length} tracked skill(s)` : ''
                        }.`
                      : `General fresher listing in another track for breadth comparison.`}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-nums">Checked: {job.checkedOn}</span>
                    <button
                      type="button"
                      onClick={() => setReportingJob(job)}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Report expired</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* AI Job Match Modal */}
      {matchModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#C2410C]">AI Job Match Analysis</div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-0.5">
                  {matchModal.job.role} — {matchModal.job.company}
                </h3>
              </div>
              <div className="text-2xl font-display font-bold font-mono-nums text-[#C2410C]">
                {matchModal.match.matchScore}%
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">{matchModal.match.summary}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900">
                <div className="font-semibold text-emerald-800 dark:text-emerald-300 mb-1">Matching Skills</div>
                <div className="text-slate-700 dark:text-slate-300">
                  {matchModal.match.matchingSkills?.length > 0 ? matchModal.match.matchingSkills.join(', ') : 'None detected yet'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900">
                <div className="font-semibold text-amber-800 dark:text-amber-300 mb-1">Missing / To Strengthen</div>
                <div className="text-slate-700 dark:text-slate-300">
                  {matchModal.match.missingSkills?.length > 0 ? matchModal.match.missingSkills.join(', ') : 'Strong skill alignment!'}
                </div>
              </div>
            </div>

            {matchModal.match.resumeSuggestions?.length > 0 && (
              <div className="text-xs space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">Resume Suggestions</div>
                <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-1">
                  {matchModal.match.resumeSuggestions.map((s: string, idx: number) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            {matchModal.match.interviewPrepTips?.length > 0 && (
              <div className="text-xs space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">Interview Prep Tips</div>
                <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-1">
                  {matchModal.match.interviewPrepTips.map((s: string, idx: number) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setMatchModal(null)}
                className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {reportingJob && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Report expired or incorrect job link"
        >
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4"
          >
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Report Job Listing Issue
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">{reportingJob.role}</p>
            <div>
              <label htmlFor="job-report-reason" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Describe the issue (expired portal, changed eligibility, broken URL)
              </label>
              <textarea
                id="job-report-reason"
                required
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingJob(null)}
                className="px-3.5 py-2 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-xs font-semibold"
              >
                {t.common.cancel}
              </button>
              <button type="submit" className="px-3.5 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold">
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
