import React, { useState } from 'react';
import { Bookmark, ExternalLink, Flag, Search } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { sanitizeExternalUrl } from '../lib/api';
import { CertificationEntry, SavedCertification } from '../types/hirehive';

export const CertificationsView: React.FC = () => {
  const {
    t,
    certifications,
    savedCerts,
    saveCertificationPlan,
    removeSavedCertification,
    submitModerationReport,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState<string>('All');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('All');
  const [onlyFreeCredential, setOnlyFreeCredential] = useState<boolean>(false);
  const [onlySaved, setOnlySaved] = useState<boolean>(false);
  const [reportingCert, setReportingCert] = useState<CertificationEntry | null>(null);
  const [reportReason, setReportReason] = useState<string>('');

  const disciplines = [
    'All',
    'CS/IT',
    'AI/data',
    'Commerce/finance',
    'Business/marketing',
    'General employability',
  ];

  const activeCerts = certifications.filter((c) => c.verificationStatus !== 'Expired');

  const filtered = activeCerts.filter((c) => {
    const matchesQuery =
      !query.trim() ||
      `${c.provider} ${c.title} ${c.discipline} ${c.costSummary}`.toLowerCase().includes(query.toLowerCase());
    const matchesDisc = disciplineFilter === 'All' || c.discipline === disciplineFilter;
    const matchesDiff = difficultyFilter === 'All' || c.difficulty === difficultyFilter;
    const matchesFreeCred = !onlyFreeCredential || c.freeCredential;
    const matchesSaved = !onlySaved || Boolean(savedCerts[c.id]);
    return matchesQuery && matchesDisc && matchesDiff && matchesFreeCred && matchesSaved;
  });

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingCert || !reportReason.trim()) return;
    submitModerationReport({
      targetType: 'certification',
      targetId: reportingCert.id,
      targetTitle: `${reportingCert.provider} — ${reportingCert.title}`,
      reason: reportReason.trim(),
    });
    setReportingCert(null);
    setReportReason('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{t.certifications.title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.certifications.subtitle}</p>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 bg-[#FAF8F5] dark:bg-[#0E1318] p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
          {t.certifications.externalDisclaimer}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <label htmlFor="cert-search" className="sr-only">
              Search providers or topics
            </label>
            <input
              id="cert-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search IBM, HP LIFE, freeCodeCamp, GST, Python…"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 text-sm"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="cert-discipline" className="sr-only">
              Filter by discipline
            </label>
            <select
              id="cert-discipline"
              value={disciplineFilter}
              onChange={(e) => setDisciplineFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 text-sm"
            >
              {disciplines.map((d) => (
                <option key={d} value={d}>
                  Pathway: {d}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="cert-difficulty" className="sr-only">
              Filter by difficulty
            </label>
            <select
              id="cert-difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 text-sm"
            >
              <option value="All">Level: All</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="All levels">All levels</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyFreeCredential}
              onChange={(e) => setOnlyFreeCredential(e.target.checked)}
              className="accent-[#C2410C]"
            />
            <span>Has free certificate / digital credential (C)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlySaved}
              onChange={(e) => setOnlySaved(e.target.checked)}
              className="accent-[#C2410C]"
            />
            <span>Saved to my learning plan ({Object.keys(savedCerts).length})</span>
          </label>
        </div>
      </section>

      {/* Directory Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">No certifications match those filters.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDisciplineFilter('All');
              setDifficultyFilter('All');
              setOnlyFreeCredential(false);
              setOnlySaved(false);
            }}
            className="mt-3 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((cert) => {
            const safeUrl = sanitizeExternalUrl(cert.officialUrl);
            const saved = savedCerts[cert.id];

            return (
              <article
                key={cert.id}
                className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <span>{cert.provider}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{cert.discipline}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{cert.difficulty}</span>
                      </div>
                      <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white mt-1">
                        {cert.title}
                      </h3>
                    </div>
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                      {cert.verificationStatus}
                    </span>
                  </div>

                  {/* Mandatory separated labels (A)-(F) in clean structured table */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">(A) Free registration</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cert.freeRegistration ? 'Yes' : 'No'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">(B) Free learning</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cert.freeLearning ? 'Yes' : 'Partial'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">(C) Free credential</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cert.freeCredential ? 'Selected paths' : 'No'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">(D) Free badge only</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cert.freeBadgeOnly ? 'Yes' : 'No'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">(E) Paid exam / cert</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cert.paidExamOrCertificate ? 'May be paid' : 'Not required'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">(F) Conditional access</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cert.conditionalStudentAccess ? 'Verify terms' : 'Open'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {cert.costSummary}
                  </p>

                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                    <div>
                      Assessment: {cert.assessmentMethod} · Duration: {cert.estimatedDuration}
                    </div>
                    <div>
                      Language: {cert.language} · Checked on: <span className="font-mono-nums">{cert.checkedOn}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-[#EFEAE2] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {saved ? (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`Plan status for ${cert.provider}`}
                          value={saved.status}
                          onChange={(e) =>
                            saveCertificationPlan(cert.id, e.target.value as SavedCertification['status'])
                          }
                          className="rounded-lg border border-[#C2410C] bg-[#C2410C]/10 px-2.5 py-1.5 text-xs font-semibold text-[#C2410C] dark:text-orange-400"
                        >
                          <option value="planned">Planned</option>
                          <option value="in-progress">In progress</option>
                          <option value="completed">Completed</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => removeSavedCertification(cert.id)}
                          className="text-xs text-slate-500 hover:underline px-1.5 py-1"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => saveCertificationPlan(cert.id, 'planned')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F3EFE8] dark:hover:bg-slate-800 min-h-[36px]"
                      >
                        <Bookmark className="w-3.5 h-3.5 text-[#C2410C]" />
                        <span>Save to my learning plan</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setReportingCert(cert)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Report outdated details</span>
                    </button>
                  </div>

                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold whitespace-nowrap min-h-[38px]"
                    >
                      <span>Official site</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Report Outdated Details Modal */}
      {reportingCert && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Report outdated certification details"
        >
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Report Outdated Details
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {reportingCert.provider} — {reportingCert.title}
              </p>
            </div>
            <div>
              <label htmlFor="cert-report-reason" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                What changed? (e.g., exam became paid, link changed, region restriction)
              </label>
              <textarea
                id="cert-report-reason"
                required
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingCert(null)}
                className="px-4 py-2 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-xs font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
              >
                Submit moderation report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
