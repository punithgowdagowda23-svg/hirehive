import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, Lock, RotateCcw, Upload } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ROLE_FAMILIES, ROLE_PROFILES, SAMPLE_RESUMES } from '../data/roleProfiles';
import { api } from '../lib/api';
import { extractResumeTextLocally, scoreResumeLocally } from '../lib/resumeScorer';
import { ResumeRoastResult, RoleFamilyId } from '../types/hirehive';

export const ResumeRoastView: React.FC = () => {
  const { t, profile, updateProfile, saveRoastSummary, lastRoastSummary, navigate, pushToast } = useAppState();
  const [selectedFamily, setSelectedFamily] = useState<RoleFamilyId>(profile.discipline);
  const [selectedRoleId, setSelectedRoleId] = useState<string>(profile.targetRoleId);
  const [resumeText, setResumeText] = useState<string>('');
  const [manualMode, setManualMode] = useState<boolean>(false);
  const [manualSkills, setManualSkills] = useState<string>('');
  const [manualProjects, setManualProjects] = useState<string>('');
  const [manualEducation, setManualEducation] = useState<string>('');
  const [parsingFile, setParsingFile] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string>('');
  const [parsedFileInfo, setParsedFileInfo] = useState<string>('');
  const [result, setResult] = useState<ResumeRoastResult | null>(lastRoastSummary);

  const familyRoles = ROLE_PROFILES.filter((r) => r.familyId === selectedFamily);
  const activeRole = ROLE_PROFILES.find((r) => r.id === selectedRoleId) || familyRoles[0] || ROLE_PROFILES[0];

  const handleFamilyChange = (fam: RoleFamilyId) => {
    setSelectedFamily(fam);
    const first = ROLE_PROFILES.find((r) => r.familyId === fam);
    if (first) {
      setSelectedRoleId(first.id);
      updateProfile({ discipline: fam, targetRoleId: first.id });
    }
  };

  const handleRoleChange = (roleId: string) => {
    setSelectedRoleId(roleId);
    const role = ROLE_PROFILES.find((r) => r.id === roleId);
    if (role) {
      updateProfile({ discipline: role.familyId, targetRoleId: role.id });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError('');
    setParsingFile(true);
    try {
      const extracted = await extractResumeTextLocally(file);
      if (!extracted.text.trim()) {
        setFileError('No readable text found in that file (e.g., scanned image PDF). Try pasting text or entering skills manually.');
      } else {
        setResumeText(extracted.text);
        setManualMode(false);
        setParsedFileInfo(`Extracted locally from ${file.name} (${extracted.fileType}) — zero bytes uploaded.`);
        pushToast('Resume parsed locally in your browser.', 'success');
      }
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : 'Unable to parse file locally.');
    } finally {
      setParsingFile(false);
      e.target.value = '';
    }
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_RESUMES.find((s) => s.id === sampleId);
    if (!sample) return;
    const role = ROLE_PROFILES.find((r) => r.id === sample.roleId);
    if (role) {
      setSelectedFamily(role.familyId);
      setSelectedRoleId(role.id);
      updateProfile({ discipline: role.familyId, targetRoleId: role.id });
    }
    setManualMode(false);
    setFileError('');
    setParsedFileInfo(`Loaded demo sample (${sample.label}).`);
    setResumeText(sample.text);
  };

  const handleScore = () => {
    const textToScore = manualMode
      ? [manualEducation, manualSkills, manualProjects].filter(Boolean).join('\n\n')
      : resumeText;

    if (textToScore.trim().length < 20) {
      setFileError('Please paste resume text, upload a PDF/DOCX/TXT locally, load a sample, or enter skills/projects manually.');
      return;
    }
    setFileError('');
    const scored = scoreResumeLocally(textToScore, activeRole);
    setResult(scored);
    // Stores ONLY summary metrics & matched skill IDs — never stores raw resume text
    saveRoastSummary(scored);
    if (profile.signedIn) {
      void api.resumes.recordAnalysis(scored).catch(() => {
        pushToast('Resume scored locally; cloud analytics sync will retry on next workspace save.', 'neutral');
      });
    }
    pushToast(`Local Resume Roast complete: ${scored.totalScore}/100 for ${activeRole.title}.`, 'success');
  };

  const handleClearMemory = () => {
    setResumeText('');
    setManualSkills('');
    setManualProjects('');
    setManualEducation('');
    setParsedFileInfo('');
    setFileError('');
    pushToast('Cleared local resume text from browser memory.', 'neutral');
  };

  return (
    <div className="space-y-6">
      {/* Privacy & Scope Banner */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
              {t.resumeRoast.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.resumeRoast.subtitle}</p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FAF8F5] dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
            <Lock className="w-4 h-4 text-[#C2410C]" />
            <span>100% Client-Side · No Upload</span>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 bg-[#FAF8F5] dark:bg-[#0E1318] p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
          {t.resumeRoast.privacyBanner}
        </p>
      </section>

      {/* Step 1: Role Family & Track Selection */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            1. {t.resumeRoast.selectRoleLabel}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Heuristic tool only — never a real ATS, recruiter judgement, or hiring prediction.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ROLE_FAMILIES.map((fam) => {
            const active = fam.id === selectedFamily;
            return (
              <button
                key={fam.id}
                type="button"
                onClick={() => handleFamilyChange(fam.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'border-[#C2410C] bg-[#C2410C]/10 text-slate-900 dark:text-white'
                    : 'border-[#E5DFD5] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] text-slate-700 dark:text-slate-300 hover:border-slate-400'
                }`}
              >
                <div className="font-semibold text-sm">{fam.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{fam.tracksSummary}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label htmlFor="roast-role-track" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Specific Role Track
            </label>
            <select
              id="roast-role-track"
              value={activeRole.id}
              onChange={(e) => handleRoleChange(e.target.value)}
              className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            >
              {familyRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col justify-end">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">Must-have focus:</span>{' '}
              {activeRole.skills
                .filter((s) => s.importance === 'must-have')
                .map((s) => s.name)
                .join(' · ')}
            </div>
          </div>
        </div>
      </section>

      {/* Step 2: Resume Input (Local File / Paste / Sample / Manual Skip) */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            2. Provide Resume Locally or Enter Skills Manually
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setManualMode(!manualMode)}
              className="px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3EFE8] dark:hover:bg-slate-800"
            >
              {manualMode ? 'Use Resume File / Text' : t.resumeRoast.skipUpload}
            </button>
            <button
              type="button"
              onClick={handleClearMemory}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3EFE8] dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear text</span>
            </button>
          </div>
        </div>

        {/* Sample loader */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Load sample demo resume:</span>
          {SAMPLE_RESUMES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => handleLoadSample(sample.id)}
              className="px-2.5 py-1.5 rounded-md bg-[#FAF8F5] dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 hover:border-[#C2410C] text-slate-700 dark:text-slate-300"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {!manualMode ? (
          <div className="space-y-3">
            <label
              htmlFor="local-resume-file"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-[#D8D0C5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-[#0E1318] cursor-pointer hover:border-[#C2410C]"
            >
              <div className="flex items-center gap-3">
                <Upload className="w-5 h-5 text-[#C2410C] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {parsingFile ? 'Parsing locally in browser…' : 'Select PDF, DOCX, or TXT file (stays on device)'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Max 5 MB · Extracted locally via PDF.js / Mammoth — zero server upload
                  </div>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 self-start sm:self-center">
                Choose file
              </span>
              <input
                id="local-resume-file"
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {parsedFileInfo && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{parsedFileInfo}</span>
              </p>
            )}

            <div>
              <label htmlFor="resume-paste" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Or paste resume text locally
              </label>
              <textarea
                id="resume-paste"
                rows={8}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste your resume sections (Education, Skills, Projects, Practical Experience) here. Processed strictly in your browser."
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3.5 text-sm text-slate-900 dark:text-slate-100 leading-relaxed"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="manual-edu" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Education & Degree
              </label>
              <textarea
                id="manual-edu"
                rows={4}
                value={manualEducation}
                onChange={(e) => setManualEducation(e.target.value)}
                placeholder="e.g., B.Com Final Year, Bengaluru University, 2026"
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="manual-skills" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Skills & Tools
              </label>
              <textarea
                id="manual-skills"
                rows={4}
                value={manualSkills}
                onChange={(e) => setManualSkills(e.target.value)}
                placeholder="e.g., Excel Pivot Tables, TallyPrime, GST Invoice Reconciliation"
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="manual-projects" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Projects / Practical Work
              </label>
              <textarea
                id="manual-projects"
                rows={4}
                value={manualProjects}
                onChange={(e) => setManualProjects(e.target.value)}
                placeholder="e.g., Reconciled 40 sample invoices and built a Bank Reconciliation sheet in Excel."
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
              />
            </div>
          </div>
        )}

        {fileError && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-3 rounded-lg border border-red-200 dark:border-red-900">
            {fileError}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleScore}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors min-h-[44px]"
          >
            <FileText className="w-4 h-4" />
            <span>{t.resumeRoast.runScan}</span>
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Zero network request is sent during scoring.
          </span>
        </div>
      </section>

      {/* Step 3: Explainable Rubric Results */}
      {result && (
        <section className="space-y-5">
          <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#EFEAE2] dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {result.familyLabel} <span aria-hidden="true">·</span> {result.roleTitle} <span aria-hidden="true">·</span> {result.wordCount} words
                </div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-4xl font-display font-bold font-mono-nums text-slate-900 dark:text-white">
                    {result.totalScore}/100
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Illustrative post-fix estimate: <strong className="font-mono-nums">{result.illustrativePostFixScore}/100</strong>
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.resumeRoast.illustrativeNote}</p>
              </div>

              <button
                type="button"
                onClick={() => navigate('job-gap')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F3EFE8] dark:bg-slate-800 hover:bg-[#EAE3D7] dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold whitespace-nowrap self-start md:self-center"
              >
                <span>Open Matched Skills in Job Gap</span>
                <ArrowRight className="w-4 h-4 text-[#C2410C]" />
              </button>
            </div>

            <p className="mt-4 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {result.plainExplanation}
            </p>

            {/* Three Highest-Impact Fixes */}
            <div className="mt-5">
              <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-2.5">
                Three Highest-Impact Improvements
              </h4>
              <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {result.topFixes.map((fix, idx) => (
                  <li
                    key={fix}
                    className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 flex items-start gap-3"
                  >
                    <span className="font-mono-nums text-xs font-bold text-[#C2410C] dark:text-orange-400 pt-0.5">
                      0{idx + 1}
                    </span>
                    <span>{fix}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* 8-Criterion Breakdown Table */}
          <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6">
            <h4 className="text-base font-display font-bold text-slate-900 dark:text-white mb-4">
              100-Point Heuristic Breakdown
            </h4>
            <div className="divide-y divide-[#EFEAE2] dark:divide-slate-800">
              {result.criteria.map((c) => {
                const pct = Math.round((c.score / c.maxPoints) * 100);
                return (
                  <div key={c.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{c.label}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{c.note}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 sm:w-48">
                      <div className="flex-1 h-2 rounded-full bg-[#EFEAE2] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-[#C2410C] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-nums text-xs font-semibold text-slate-800 dark:text-slate-200 w-12 text-right">
                        {c.score}/{c.maxPoints}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stronger Bullet Examples for Selected Role */}
          <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6">
            <h4 className="text-base font-display font-bold text-slate-900 dark:text-white mb-1">
              Stronger Bullet Examples — {activeRole.title}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Use honest scope and concrete tools; never invent metrics you did not measure.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeRole.sampleBullets.map((ex, i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-2.5 text-xs sm:text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-500 dark:text-slate-400">Vague: </span>
                    <span className="text-slate-700 dark:text-slate-300">{ex.weak}</span>
                  </div>
                  <div className="pt-2 border-t border-[#EFEAE2] dark:border-slate-800">
                    <span className="font-semibold text-[#C2410C] dark:text-orange-400">Evidence-first: </span>
                    <span className="text-slate-900 dark:text-white">{ex.strong}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
