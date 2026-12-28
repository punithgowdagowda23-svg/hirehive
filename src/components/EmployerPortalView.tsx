import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Building2, CheckCircle2, ExternalLink, Loader2, Plus, Search, ShieldCheck, Users } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ROLE_FAMILIES } from '../data/roleProfiles';
import { ApiErrorPayload, api, sanitizeExternalUrl } from '../lib/api';
import { EmployerProfile, PublicCandidateCard, RoleFamilyId } from '../types/hirehive';

export const EmployerPortalView: React.FC = () => {
  const { profile, navigate, pushToast, refreshBillingAndAuth } = useAppState();
  const [loading, setLoading] = useState(false);
  const [employer, setEmployer] = useState<EmployerProfile | null>(null);
  const [postedJobs, setPostedJobs] = useState<any[]>([]);
  const [savedSlugs, setSavedSlugs] = useState<Set<string>>(new Set());
  const [candidates, setCandidates] = useState<PublicCandidateCard[]>([]);
  const [accessLogs, setAccessLogs] = useState<any[]>([]);
  const [tab, setTab] = useState<'overview' | 'candidates' | 'post-job' | 'logs'>('overview');
  const [candidateSearch, setCandidateSearch] = useState('');

  // Registration form
  const [orgName, setOrgName] = useState('');
  const [website, setWebsite] = useState('');
  const [businessEmail, setBusinessEmail] = useState(profile.email || '');
  const [industry, setIndustry] = useState('');
  const [description, setDescription] = useState('');
  const [verificationNotes, setVerificationNotes] = useState('');

  // Job post form
  const [jobRole, setJobRole] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobWorkMode, setJobWorkMode] = useState<'Hybrid' | 'Remote' | 'On-site'>('Hybrid');
  const [jobType, setJobType] = useState<'Internship' | 'Graduate Role' | 'Entry-level' | 'Full-time'>('Internship');
  const [jobFamily, setJobFamily] = useState<RoleFamilyId>('software-it');
  const [jobSkills, setJobSkills] = useState('');
  const [jobCompensation, setJobCompensation] = useState('');
  const [jobDescription, setJobDescription] = useState('');

  const loadEmployerData = useCallback(async () => {
    if (!profile.signedIn) return;
    setLoading(true);
    try {
      const ov = await api.employer.overview();
      if (ov.employer) {
        setEmployer({
          userId: ov.employer.user_id,
          organizationName: ov.employer.organization_name,
          officialWebsite: ov.employer.official_website,
          businessEmail: ov.employer.business_email,
          industry: ov.employer.industry,
          description: ov.employer.description,
          verificationNotes: ov.employer.verification_notes,
          verificationStatus: ov.employer.verification_status,
          reviewedAt: ov.employer.reviewed_at,
          reviewReason: ov.employer.review_reason,
          createdAt: ov.employer.created_at,
          updatedAt: ov.employer.updated_at,
        });
      } else {
        setEmployer(null);
      }
      setPostedJobs(ov.postedJobs || []);
      setSavedSlugs(new Set((ov.savedCandidates || []).map((s: any) => String(s.candidate_slug))));
      setAccessLogs(ov.accessLogs || []);

      if (ov.employer?.verification_status === 'verified') {
        try {
          const candRes = await api.employer.listCandidates();
          setCandidates(candRes.candidates || []);
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [profile.signedIn]);

  useEffect(() => {
    loadEmployerData();
  }, [loadEmployerData]);

  const handleRegisterEmployer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.employer.register({
        organizationName: orgName,
        officialWebsite: website,
        businessEmail,
        industry,
        description,
        verificationNotes,
      });
      await Promise.all([loadEmployerData(), refreshBillingAndAuth()]);
      pushToast('Employer profile submitted for admin verification.', 'success');
    } catch (err) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'Could not submit employer profile.', 'error');
    }
  };

  const handlePostJob = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.employer.postJob({
        role: jobRole,
        location: jobLocation,
        workMode: jobWorkMode,
        opportunityType: jobType,
        familyId: jobFamily,
        skills: jobSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        compensation: jobCompensation,
        description: jobDescription,
      });
      setJobRole('');
      setJobLocation('');
      setJobSkills('');
      setJobCompensation('');
      setJobDescription('');
      await loadEmployerData();
      setTab('overview');
      pushToast('Job posting published to HireHive Jobs Discovery.', 'success');
    } catch (err) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'Could not post job.', 'error');
    }
  };

  const handleToggleSaveCandidate = async (slug: string) => {
    const isSaved = savedSlugs.has(slug);
    try {
      await api.employer.saveCandidate(slug, '', isSaved);
      setSavedSlugs((prev) => {
        const next = new Set(prev);
        if (isSaved) next.delete(slug);
        else next.add(slug);
        return next;
      });
    } catch {
      pushToast('Could not update saved candidate.', 'error');
    }
  };

  if (!profile.signedIn) {
    return (
      <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center space-y-3">
        <Building2 className="w-8 h-8 text-[#C2410C] mx-auto" />
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Sign in to Access Employer Portal
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Verified employers can post internships and entry-level roles and discover consented student portfolios.
        </p>
        <button
          type="button"
          onClick={() => navigate('profile')}
          className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const isVerified = employer?.verificationStatus === 'verified';
  const filteredCandidates = candidates.filter((c) => {
    const q = candidateSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.displayName.toLowerCase().includes(q) ||
      c.headline.toLowerCase().includes(q) ||
      c.skillsText.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] dark:text-orange-400">
            <Building2 className="w-3.5 h-3.5" />
            <span>Employer & Recruiter Platform</span>
          </div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-1">
            {employer ? employer.organizationName : 'Register Your Organization'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            All candidate discovery strictly respects student visibility preferences and logs sensitive access.
          </p>
        </div>

        {employer && (
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold uppercase ${
              isVerified
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : employer.verificationStatus === 'rejected' || employer.verificationStatus === 'suspended'
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            {employer.verificationStatus}
          </span>
        )}
      </section>

      {loading && !employer ? (
        <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading employer portal...
        </div>
      ) : !employer ? (
        <form
          onSubmit={handleRegisterEmployer}
          className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 space-y-4 max-w-2xl"
        >
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Employer Verification Application
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Organization / Company Name"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="email"
              required
              placeholder="Official Business Email"
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="url"
              placeholder="Official Website (https://...)"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="text"
              placeholder="Industry (e.g. FinTech, SaaS, EdTech)"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
          </div>
          <textarea
            rows={3}
            placeholder="Company description & hiring focus..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
          />
          <input
            type="text"
            placeholder="Verification details (LinkedIn company URL, CIN/GSTIN, or HR contact)"
            value={verificationNotes}
            onChange={(e) => setVerificationNotes(e.target.value)}
            className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
          />
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#C2410C] text-white text-xs font-semibold">
            Submit for Verification
          </button>
        </form>
      ) : (
        <>
          {!isVerified && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Verification {employer.verificationStatus}:</strong> Posting live jobs and browsing consented student portfolios are unlocked once an administrator verifies your organization.
                {employer.reviewReason && <div className="mt-1">Reviewer note: {employer.reviewReason}</div>}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 p-1 bg-[#F3EFE8] dark:bg-slate-900 rounded-xl w-fit">
            {(
              [
                { id: 'overview', label: `Posted Jobs (${postedJobs.length})` },
                { id: 'candidates', label: `Candidate Discovery (${candidates.length})` },
                { id: 'post-job', label: 'Post Opportunity' },
                { id: 'logs', label: `Access Logs (${accessLogs.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {postedJobs.length === 0 ? (
                <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 text-xs text-slate-500">
                  No jobs posted yet. Use the &ldquo;Post Opportunity&rdquo; tab once verified.
                </div>
              ) : (
                postedJobs.map((j) => (
                  <div
                    key={j.id}
                    className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-white">{j.role}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                        {j.opportunity_type}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {j.location} · {j.work_mode} {j.compensation ? `· ${j.compensation}` : ''}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{j.description}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'post-job' && (
            <form
              onSubmit={handlePostJob}
              className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 space-y-4 max-w-2xl"
            >
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Post Verified Job or Internship
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Role title (e.g. Frontend Intern)"
                  value={jobRole}
                  onChange={(e) => setJobRole(e.target.value)}
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                />
                <input
                  type="text"
                  required
                  placeholder="Location (e.g. Bengaluru / Remote)"
                  value={jobLocation}
                  onChange={(e) => setJobLocation(e.target.value)}
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                />
                <select
                  value={jobWorkMode}
                  onChange={(e) => setJobWorkMode(e.target.value as any)}
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                >
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                  <option value="On-site">On-site</option>
                </select>
                <select
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value as any)}
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                >
                  <option value="Internship">Internship</option>
                  <option value="Graduate Role">Graduate Role</option>
                  <option value="Entry-level">Entry-level</option>
                  <option value="Full-time">Full-time</option>
                </select>
                <select
                  value={jobFamily}
                  onChange={(e) => setJobFamily(e.target.value as RoleFamilyId)}
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                >
                  {ROLE_FAMILIES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Stipend / Salary (optional)"
                  value={jobCompensation}
                  onChange={(e) => setJobCompensation(e.target.value)}
                  className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                />
              </div>
              <input
                type="text"
                placeholder="Required skills (comma-separated)"
                value={jobSkills}
                onChange={(e) => setJobSkills(e.target.value)}
                className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <textarea
                rows={3}
                placeholder="Role responsibilities and eligibility..."
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={!isVerified}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] disabled:opacity-50 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>Publish Listing</span>
              </button>
            </form>
          )}

          {tab === 'candidates' && (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter candidates by name, headline, or skill..."
                  value={candidateSearch}
                  onChange={(e) => setCandidateSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-[#151C24] text-xs"
                />
              </div>

              {!isVerified ? (
                <div className="p-6 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] text-xs text-slate-500">
                  Candidate discovery requires verified employer status.
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="p-6 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] text-xs text-slate-500 flex items-center gap-2">
                  <Users className="w-4 h-4" /> No matching consented public portfolios found yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredCandidates.map((c) => (
                    <div
                      key={c.slug}
                      className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{c.displayName}</span>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300">{c.headline || 'HireHive Student'}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSaveCandidate(c.slug)}
                          className={`p-1.5 rounded-lg border text-xs ${
                            savedSlugs.has(c.slug)
                              ? 'border-[#C2410C] text-[#C2410C] bg-[#C2410C]/10'
                              : 'border-[#E5DFD5] dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {c.skillsText && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          <strong>Skills:</strong> {c.skillsText}
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-[#EFEAE2] dark:border-slate-800 text-xs">
                        <button
                          type="button"
                          onClick={() => navigate('public-portfolio', c.slug)}
                          className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline"
                        >
                          <span>View Public Portfolio</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                        {c.linkedInUrl && sanitizeExternalUrl(c.linkedInUrl) && (
                          <a
                            href={sanitizeExternalUrl(c.linkedInUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-500 hover:underline"
                          >
                            LinkedIn
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'logs' && (
            <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-2 text-xs">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">Sensitive Access Audit Log</h3>
              {accessLogs.length === 0 ? (
                <p className="text-slate-500">No candidate access events logged yet.</p>
              ) : (
                accessLogs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-1.5 border-b border-[#EFEAE2] dark:border-slate-800">
                    <span>{l.action} ({l.target_slug})</span>
                    <span className="text-slate-400 font-mono-nums">{String(l.created_at).slice(0, 19)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
