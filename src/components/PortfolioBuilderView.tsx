import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Monitor,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ApiErrorPayload, api, sanitizeExternalUrl } from '../lib/api';
import {
  PortfolioAiSuggestions,
  PortfolioData,
  PortfolioInternshipItem,
  PortfolioProjectItem,
  PortfolioSectionKey,
  PortfolioTemplate,
} from '../types/hirehive';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const TEMPLATE_META: {
  id: PortfolioTemplate;
  label: string;
  desc: string;
  tier: 'free' | 'paid';
}[] = [
  {
    id: 'minimal-professional',
    label: 'Minimal Professional',
    desc: 'Clean editorial layout suited for all degrees & fresher roles.',
    tier: 'free',
  },
  {
    id: 'creative-portfolio',
    label: 'Creative Portfolio',
    desc: 'Warm studio accent & storytelling focus for marketing & design.',
    tier: 'paid',
  },
  {
    id: 'technical-developer',
    label: 'Technical Developer',
    desc: 'Structured two-column engineering showcase with repo highlights.',
    tier: 'paid',
  },
  {
    id: 'data-ai',
    label: 'Data & AI',
    desc: 'Metric-centric layout emphasising datasets, notebooks & outcomes.',
    tier: 'paid',
  },
  {
    id: 'business-management',
    label: 'Business & Management',
    desc: 'Executive summary framing for finance, HR, sales & operations.',
    tier: 'paid',
  },
];

const SECTION_LABELS: Record<PortfolioSectionKey, string> = {
  about: 'Introduction / About',
  skills: 'Skills & Categories',
  projects: 'Projects & Work',
  internships: 'Internships',
  experience: 'Work Experience',
  education: 'Education',
  certifications: 'Certifications',
  achievements: 'Achievements',
};

export const PortfolioBuilderView: React.FC = () => {
  const {
    t,
    profile,
    locale,
    portfolio,
    updatePortfolio,
    savePortfolioToServer,
    courses,
    courseProgress,
    entitlements,
    setEntitlements,
    navigate,
    pushToast,
  } = useAppState();

  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [consentModalOpen, setConsentModalOpen] = useState<boolean>(false);
  const [publishModalOpen, setPublishModalOpen] = useState<boolean>(false);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [savingServer, setSavingServer] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>('');
  const [pendingSuggestions, setPendingSuggestions] = useState<PortfolioAiSuggestions | null>(null);

  const allowedTemplates = entitlements?.plan.quotas.allowedTemplates || ['minimal-professional'];

  const handleImportProfile = () => {
    const completedCourseNames = courses
      .filter((c) => courseProgress[c.id]?.certificateId)
      .map((c) => `${c.title} (Certificate of Completion — HireHive, ID: ${courseProgress[c.id].certificateId})`);

    updatePortfolio({
      displayName: portfolio.displayName || (profile.signedIn ? profile.displayName : ''),
      educationText: portfolio.educationText || profile.education,
      certificationsText:
        portfolio.certificationsText ||
        (completedCourseNames.length > 0 ? completedCourseNames.join('\n') : ''),
      slug:
        portfolio.slug === 'student-draft'
          ? (profile.displayName || 'student').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ||
            'student-draft'
          : portfolio.slug,
    });
    pushToast('Imported user-approved profile and completed HireHive courses.', 'success');
  };

  const handleAddProject = () => {
    const newItem: PortfolioProjectItem = {
      id: `proj-${Date.now()}`,
      title: '',
      roleOrContext: '',
      tools: '',
      summary: '',
      outcome: '',
      url: '',
    };
    updatePortfolio({ projects: [...portfolio.projects, newItem] });
  };

  const handleUpdateProject = (id: string, patch: Partial<PortfolioProjectItem>) => {
    updatePortfolio({
      projects: portfolio.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const handleRemoveProject = (id: string) => {
    updatePortfolio({ projects: portfolio.projects.filter((p) => p.id !== id) });
  };

  const handleAddInternship = () => {
    const newIntern: PortfolioInternshipItem = {
      id: `intern-${Date.now()}`,
      role: '',
      organization: '',
      duration: '',
      summary: '',
    };
    updatePortfolio({ internships: [...portfolio.internships, newIntern] });
  };

  const handleUpdateInternship = (id: string, patch: Partial<PortfolioInternshipItem>) => {
    updatePortfolio({
      internships: portfolio.internships.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const handleRemoveInternship = (id: string) => {
    updatePortfolio({ internships: portfolio.internships.filter((item) => item.id !== id) });
  };

  const handleMoveSection = (key: PortfolioSectionKey, dir: -1 | 1) => {
    const idx = portfolio.sectionOrder.indexOf(key);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= portfolio.sectionOrder.length) return;
    const next = [...portfolio.sectionOrder];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    updatePortfolio({ sectionOrder: next });
  };

  const runAiEnhance = async () => {
    setConsentModalOpen(false);
    if (!profile.signedIn) {
      setAiError('Sign in on Profile & Privacy to generate AI portfolio enhancements.');
      return;
    }

    setAiError('');
    setAiLoading(true);
    try {
      const res = await api.portfolio.enhance({
        explicitConsent: true,
        locale,
        facts: {
          displayName: portfolio.displayName,
          headline: portfolio.headline,
          about: portfolio.about,
          education: portfolio.educationText,
          skills: portfolio.skillsText,
          internships: portfolio.internships,
          experience: portfolio.experienceText,
          certifications: portfolio.certificationsText,
          achievements: portfolio.achievementsText,
          projects: portfolio.projects.map((p) => ({
            id: p.id,
            title: p.title,
            roleOrContext: p.roleOrContext,
            tools: p.tools,
            summary: p.summary,
            outcome: p.outcome,
          })),
        },
      });
      setEntitlements(res.entitlements);
      setPendingSuggestions(res.suggestions);
      updatePortfolio({
        aiDraftPendingReview: true,
        missingFieldPrompts: res.suggestions.missingFieldQuestions || [],
      });
      pushToast('AI suggestions staged below. Approve only the changes you want to apply.', 'success');
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      if (payload?.entitlements) setEntitlements(payload.entitlements);
      setAiError(payload?.error || 'Could not reach AI Portfolio enhancement service right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAllSuggestions = () => {
    if (!pendingSuggestions) return;
    const updatedProjects = portfolio.projects.map((proj) => {
      const match = pendingSuggestions.improvedProjects.find(
        (imp) => imp.id === proj.id || imp.title.toLowerCase() === proj.title.toLowerCase()
      );
      return match && match.improvedSummary ? { ...proj, summary: match.improvedSummary } : proj;
    });

    updatePortfolio({
      headline: pendingSuggestions.suggestedHeadline || portfolio.headline,
      about: pendingSuggestions.suggestedIntroduction || portfolio.about,
      skillCategories:
        pendingSuggestions.categorizedSkills.length > 0
          ? pendingSuggestions.categorizedSkills
          : portfolio.skillCategories,
      projects: updatedProjects,
      experienceText: pendingSuggestions.improvedExperienceText || portfolio.experienceText,
      aiDraftPendingReview: false,
    });
    setPendingSuggestions(null);
    pushToast('Approved AI enhancements applied to your portfolio.', 'success');
  };

  const handleSaveDraft = async () => {
    setAiError('');
    if (!profile.signedIn) {
      pushToast('Saved locally in browser. Sign in to sync drafts online.', 'neutral');
      return;
    }
    setSavingServer(true);
    try {
      await savePortfolioToServer();
      pushToast('Portfolio draft saved to your account.', 'success');
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      setAiError(payload?.error || 'Unable to save portfolio to server.');
    } finally {
      setSavingServer(false);
    }
  };

  const handleConfirmPublish = async () => {
    const cleanSlug =
      portfolio.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') ||
      `student-${Date.now().toString(36)}`;

    const nextPortfolio: PortfolioData = {
      ...portfolio,
      slug: cleanSlug,
      published: true,
      publishedAt: new Date().toISOString(),
      aiDraftPendingReview: false,
    };

    if (!profile.signedIn) {
      updatePortfolio(nextPortfolio);
      setPublishModalOpen(false);
      pushToast('Published locally on this browser. Sign in to share a live cross-device link.', 'success');
      return;
    }

    setSavingServer(true);
    setAiError('');
    try {
      await savePortfolioToServer(nextPortfolio);
      setPublishModalOpen(false);
      pushToast('Portfolio published! Anyone with your public link can now view approved sections.', 'success');
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      setPublishModalOpen(false);
      setAiError(payload?.error || 'Unable to publish portfolio.');
    } finally {
      setSavingServer(false);
    }
  };

  const handleUnpublish = async () => {
    const nextPortfolio: PortfolioData = { ...portfolio, published: false };
    updatePortfolio({ published: false });
    if (profile.signedIn) {
      try {
        await savePortfolioToServer(nextPortfolio);
      } catch {
        // ignore
      }
    }
    pushToast('Portfolio unpublished — now strictly private.', 'neutral');
  };

  const handleCopyPublicLink = async () => {
    const url = `${window.location.origin}/#/p/${portfolio.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast('Public portfolio link copied to clipboard.', 'success');
    } catch {
      pushToast(`Share link: #/p/${portfolio.slug}`, 'neutral');
    }
  };

  const handleRotateSlug = () => {
    const nextSlug = `${portfolio.slug.split('-').slice(0, 2).join('-') || 'portfolio'}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    updatePortfolio({ slug: nextSlug });
    pushToast('Portfolio link rotated.', 'neutral');
  };

  const handleExportStaticHtml = () => {
    const safeName = escapeHtml(portfolio.displayName || 'Student Portfolio');
    const safeHeadline = escapeHtml(portfolio.headline);

    const sectionBlocks: Record<PortfolioSectionKey, string> = {
      about:
        portfolio.visibility.about && portfolio.about
          ? `<section><h2>About</h2><p style="line-height:1.6;">${escapeHtml(portfolio.about)}</p></section>`
          : '',
      skills:
        portfolio.visibility.skills && (portfolio.skillsText || portfolio.skillCategories.length > 0)
          ? `<section><h2>Skills</h2>${
              portfolio.skillCategories.length > 0
                ? portfolio.skillCategories
                    .map((cat) => `<p><strong>${escapeHtml(cat.category)}:</strong> ${escapeHtml(cat.skills.join(', '))}</p>`)
                    .join('')
                : `<p>${escapeHtml(portfolio.skillsText)}</p>`
            }</section>`
          : '',
      projects:
        portfolio.visibility.projects && portfolio.projects.length
          ? `<section><h2>Projects</h2>${portfolio.projects
              .map(
                (p) =>
                  `<div style="border:1px solid #e5dfd5;padding:16px;border-radius:10px;margin-bottom:12px;">
                    <h3 style="margin:0 0 6px;">${escapeHtml(p.title || 'Project')}</h3>
                    <p style="margin:0 0 6px;color:#475569;font-size:13px;">${escapeHtml(p.tools)}</p>
                    <p style="margin:0;line-height:1.5;">${escapeHtml(p.summary)}</p>
                  </div>`
              )
              .join('')}</section>`
          : '',
      internships:
        portfolio.visibility.internships && portfolio.internships.length
          ? `<section><h2>Internships</h2>${portfolio.internships
              .map(
                (item) =>
                  `<div style="margin-bottom:10px;"><strong>${escapeHtml(item.role)}</strong> — ${escapeHtml(
                    item.organization
                  )} (${escapeHtml(item.duration)})<br/><span>${escapeHtml(item.summary)}</span></div>`
              )
              .join('')}</section>`
          : '',
      experience:
        portfolio.visibility.experience && portfolio.experienceText
          ? `<section><h2>Work Experience</h2><p style="white-space:pre-line;">${escapeHtml(portfolio.experienceText)}</p></section>`
          : '',
      education:
        portfolio.visibility.education && portfolio.educationText
          ? `<section><h2>Education</h2><p style="white-space:pre-line;">${escapeHtml(portfolio.educationText)}</p></section>`
          : '',
      certifications:
        portfolio.visibility.certifications && portfolio.certificationsText
          ? `<section><h2>Certifications</h2><p style="white-space:pre-line;">${escapeHtml(portfolio.certificationsText)}</p></section>`
          : '',
      achievements:
        portfolio.visibility.achievements && portfolio.achievementsText
          ? `<section><h2>Achievements</h2><p style="white-space:pre-line;">${escapeHtml(portfolio.achievementsText)}</p></section>`
          : '',
    };

    const orderedBody = portfolio.sectionOrder.map((key) => sectionBlocks[key] || '').join('\n');

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeName} — Portfolio</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#0f172a;background:#faf8f5;">
  <header style="border-bottom:1px solid #e5dfd5;padding-bottom:20px;margin-bottom:24px;">
    <h1 style="margin:0 0 8px;">${safeName}</h1>
    <p style="margin:0;color:#c2410c;font-weight:600;">${safeHeadline}</p>
  </header>
  ${orderedBody}
  ${
    portfolio.visibility.contactEmail && portfolio.contactEmail
      ? `<p>Email: ${escapeHtml(portfolio.contactEmail)}</p>`
      : ''
  }
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${portfolio.slug || 'portfolio'}.html`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported sanitized static HTML portfolio.', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header & Integrity Notice */}
      <section className="no-print rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{t.portfolio.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{t.portfolio.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImportProfile}
              className="px-3 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold hover:bg-[#F3EFE8] dark:hover:bg-slate-800"
            >
              Import Profile & Certs
            </button>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => setConsentModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
            >
              {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Enhance with AI</span>
            </button>
            <button
              type="button"
              disabled={savingServer}
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold hover:bg-[#FAF8F5] dark:hover:bg-slate-800"
            >
              {savingServer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Draft</span>
            </button>
            {portfolio.published ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('public-portfolio', portfolio.slug)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Live</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPublicLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  onClick={handleUnpublish}
                  className="px-3.5 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold"
                >
                  {t.portfolio.unpublishBtn}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPublishModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t.portfolio.publishBtn}</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
          <span>
            {t.portfolio.integrityNotice}{' '}
            {profile.signedIn && entitlements
              ? `(${entitlements.remaining.portfolioAiEnhancements} AI enhancements left on ${entitlements.plan.name})`
              : ''}
          </span>
        </div>

        {aiError && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
            {aiError}
          </div>
        )}

        {/* Staged AI Enhancement Review Panel (Student Approval Required) */}
        {pendingSuggestions && (
          <div className="p-4 sm:p-5 rounded-2xl border-2 border-[#C2410C]/40 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#C2410C] dark:text-orange-400 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>AI Suggestions Staged — Approval Required Before Saving</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Review each generated refinement below and apply only what accurately reflects your real work.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPendingSuggestions(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={applyAllSuggestions}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve & Apply All</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {pendingSuggestions.suggestedHeadline && (
                <div className="p-3 rounded-xl bg-white dark:bg-[#151C24] border border-[#E5DFD5] dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">Headline Suggestion</span>
                    <button
                      type="button"
                      onClick={() => {
                        updatePortfolio({ headline: pendingSuggestions.suggestedHeadline });
                        pushToast('Headline applied.', 'success');
                      }}
                      className="text-[#C2410C] font-semibold hover:underline"
                    >
                      Apply
                    </button>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{pendingSuggestions.suggestedHeadline}</p>
                </div>
              )}

              {pendingSuggestions.suggestedIntroduction && (
                <div className="p-3 rounded-xl bg-white dark:bg-[#151C24] border border-[#E5DFD5] dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">Introduction Polish</span>
                    <button
                      type="button"
                      onClick={() => {
                        updatePortfolio({ about: pendingSuggestions.suggestedIntroduction });
                        pushToast('Introduction applied.', 'success');
                      }}
                      className="text-[#C2410C] font-semibold hover:underline"
                    >
                      Apply
                    </button>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{pendingSuggestions.suggestedIntroduction}</p>
                </div>
              )}

              {pendingSuggestions.categorizedSkills.length > 0 && (
                <div className="p-3 rounded-xl bg-white dark:bg-[#151C24] border border-[#E5DFD5] dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">Categorized Skills</span>
                    <button
                      type="button"
                      onClick={() => {
                        updatePortfolio({ skillCategories: pendingSuggestions.categorizedSkills });
                        pushToast('Skill categories applied.', 'success');
                      }}
                      className="text-[#C2410C] font-semibold hover:underline"
                    >
                      Apply
                    </button>
                  </div>
                  <div className="space-y-1 text-slate-700 dark:text-slate-300">
                    {pendingSuggestions.categorizedSkills.map((c) => (
                      <div key={c.category}>
                        <strong>{c.category}:</strong> {c.skills.join(', ')}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pendingSuggestions.presentationTips.length > 0 && (
                <div className="p-3 rounded-xl bg-white dark:bg-[#151C24] border border-[#E5DFD5] dark:border-slate-800 space-y-1.5">
                  <span className="font-semibold text-slate-900 dark:text-white">Presentation & Section Tips</span>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {pendingSuggestions.presentationTips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {pendingSuggestions.missingFieldQuestions.length > 0 && (
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <strong>Questions to fill gaps honestly:</strong> {pendingSuggestions.missingFieldQuestions.join(' · ')}
              </div>
            )}
          </div>
        )}

        {/* Editor / Preview Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 bg-[#F3EFE8] dark:bg-slate-900 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('edit')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                tab === 'edit' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Edit Content & Sections
            </button>
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                tab === 'preview' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.portfolio.previewBtn} (5 Templates)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('preview');
                window.setTimeout(() => window.print(), 150);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportStaticHtml}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export HTML</span>
            </button>
          </div>
        </div>
      </section>

      {tab === 'edit' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form */}
          <div className="lg:col-span-8 space-y-5">
            {/* Template Selector (5 templates) */}
            <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  Choose Portfolio Template
                </h3>
                {!allowedTemplates.includes(portfolio.template) && (
                  <button
                    type="button"
                    onClick={() => navigate('billing')}
                    className="text-xs font-semibold text-[#C2410C] hover:underline"
                  >
                    Upgrade to publish this template →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {TEMPLATE_META.map((tpl) => {
                  const selected = portfolio.template === tpl.id;
                  const unlocked = allowedTemplates.includes(tpl.id);
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => updatePortfolio({ template: tpl.id })}
                      className={`text-left p-3.5 rounded-xl border transition-all ${
                        selected
                          ? 'border-[#C2410C] bg-[#C2410C]/5 ring-1 ring-[#C2410C]/40'
                          : 'border-[#EFEAE2] dark:border-slate-800 hover:border-[#D8D0C5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{tpl.label}</span>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{tpl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Identity, Headline, Intro, Skills */}
            <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Identity, Introduction & Skills
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pf-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Full Display Name
                  </label>
                  <input
                    id="pf-name"
                    type="text"
                    value={portfolio.displayName}
                    onChange={(e) => updatePortfolio({ displayName: e.target.value })}
                    placeholder="e.g., Ananya Rao"
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-slug" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Public URL Slug (#/p/…)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="pf-slug"
                      type="text"
                      value={portfolio.slug}
                      onChange={(e) => updatePortfolio({ slug: e.target.value })}
                      className="flex-1 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm font-mono-nums"
                    />
                    <button
                      type="button"
                      onClick={handleRotateSlug}
                      title="Rotate link slug"
                      className="p-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="pf-headline" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Professional Headline
                </label>
                <input
                  id="pf-headline"
                  type="text"
                  value={portfolio.headline}
                  onChange={(e) => updatePortfolio({ headline: e.target.value })}
                  placeholder="e.g., Final-Year CS Undergraduate · React, TypeScript & Node.js"
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="pf-about" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Introduction / About
                </label>
                <textarea
                  id="pf-about"
                  rows={3}
                  value={portfolio.about}
                  onChange={(e) => updatePortfolio({ about: e.target.value })}
                  placeholder="Summarise your academic background and what roles you are preparing for."
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="pf-skills" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Skills & Tools
                </label>
                <input
                  id="pf-skills"
                  type="text"
                  value={portfolio.skillsText}
                  onChange={(e) => updatePortfolio({ skillsText: e.target.value })}
                  placeholder="Comma-separated skills (e.g., SQL, Excel Pivot Tables, React, Python)"
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
            </section>

            {/* Projects */}
            <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  Projects & Practical Work ({portfolio.projects.length})
                </h3>
                <button
                  type="button"
                  onClick={handleAddProject}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add project</span>
                </button>
              </div>

              {portfolio.projects.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 p-4 rounded-xl border border-dashed border-[#E5DFD5] dark:border-slate-800 text-center">
                  No projects added yet. Add academic, lab, commerce, or club projects with real tools used.
                </p>
              ) : (
                <div className="space-y-4">
                  {portfolio.projects.map((proj, idx) => (
                    <div
                      key={proj.id}
                      className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Project 0{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveProject(proj.id)}
                          aria-label="Remove project"
                          className="text-slate-500 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={proj.title}
                          onChange={(e) => handleUpdateProject(proj.id, { title: e.target.value })}
                          placeholder="Project title"
                          className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={proj.tools}
                          onChange={(e) => handleUpdateProject(proj.id, { tools: e.target.value })}
                          placeholder="Tools used (e.g., React, PostgreSQL)"
                          className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={proj.summary}
                        onChange={(e) => handleUpdateProject(proj.id, { summary: e.target.value })}
                        placeholder="Your individual contribution, technical decisions, and verified outcome"
                        className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm"
                      />
                      <input
                        type="url"
                        value={proj.url}
                        onChange={(e) => handleUpdateProject(proj.id, { url: e.target.value })}
                        placeholder="Optional HTTPS link (GitHub / Drive / Live demo)"
                        className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Separate Internships Section */}
            <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  Internships ({portfolio.internships.length})
                </h3>
                <button
                  type="button"
                  onClick={handleAddInternship}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add internship</span>
                </button>
              </div>

              {portfolio.internships.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 p-4 rounded-xl border border-dashed border-[#E5DFD5] dark:border-slate-800 text-center">
                  Add any summer, industrial, or remote internships cleanly with duration and duties.
                </p>
              ) : (
                <div className="space-y-3">
                  {portfolio.internships.map((intern) => (
                    <div
                      key={intern.id}
                      className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-3"
                    >
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveInternship(intern.id)}
                          aria-label="Remove internship"
                          className="text-slate-500 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={intern.role}
                          onChange={(e) => handleUpdateInternship(intern.id, { role: e.target.value })}
                          placeholder="Intern role"
                          className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={intern.organization}
                          onChange={(e) => handleUpdateInternship(intern.id, { organization: e.target.value })}
                          placeholder="Organisation"
                          className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={intern.duration}
                          onChange={(e) => handleUpdateInternship(intern.id, { duration: e.target.value })}
                          placeholder="Duration (e.g., May–Jul 2025)"
                          className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={intern.summary}
                        onChange={(e) => handleUpdateInternship(intern.id, { summary: e.target.value })}
                        placeholder="Key responsibilities and deliverables"
                        className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Education, Work Experience, Certs, Social & Contact */}
            <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Education, Work Experience, Certifications & Links
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pf-edu" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Education
                  </label>
                  <textarea
                    id="pf-edu"
                    rows={3}
                    value={portfolio.educationText}
                    onChange={(e) => updatePortfolio({ educationText: e.target.value })}
                    placeholder="Degree, College, Year"
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-exp" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Work Experience / Part-time / Club Roles
                  </label>
                  <textarea
                    id="pf-exp"
                    rows={3}
                    value={portfolio.experienceText}
                    onChange={(e) => updatePortfolio({ experienceText: e.target.value })}
                    placeholder="Role, Organisation, Dates"
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-certs" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Certifications & Completion Records
                  </label>
                  <textarea
                    id="pf-certs"
                    rows={3}
                    value={portfolio.certificationsText}
                    onChange={(e) => updatePortfolio({ certificationsText: e.target.value })}
                    placeholder="Verified credentials or HireHive completion records"
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-ach" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Achievements / Awards
                  </label>
                  <textarea
                    id="pf-ach"
                    rows={3}
                    value={portfolio.achievementsText}
                    onChange={(e) => updatePortfolio({ achievementsText: e.target.value })}
                    placeholder="Hackathons, academic prizes, scholarships"
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#EFEAE2] dark:border-slate-800">
                <div>
                  <label htmlFor="pf-linkedin" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    LinkedIn URL
                  </label>
                  <input
                    id="pf-linkedin"
                    type="url"
                    value={portfolio.linkedInUrl}
                    onChange={(e) => updatePortfolio({ linkedInUrl: e.target.value })}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-github" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    GitHub / Work Samples URL
                  </label>
                  <input
                    id="pf-github"
                    type="url"
                    value={portfolio.githubOrWorkUrl}
                    onChange={(e) => updatePortfolio({ githubOrWorkUrl: e.target.value })}
                    placeholder="https://github.com/..."
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-website" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Personal Blog / Site URL
                  </label>
                  <input
                    id="pf-website"
                    type="url"
                    value={portfolio.websiteUrl || ''}
                    onChange={(e) => updatePortfolio({ websiteUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="pf-email" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Contact Email (hidden by default)
                  </label>
                  <input
                    id="pf-email"
                    type="email"
                    value={portfolio.contactEmail}
                    onChange={(e) => updatePortfolio({ contactEmail: e.target.value })}
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-phone" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Phone (hidden by default)
                  </label>
                  <input
                    id="pf-phone"
                    type="tel"
                    value={portfolio.contactPhone}
                    onChange={(e) => updatePortfolio({ contactPhone: e.target.value })}
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pf-loc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    City / State (hidden by default)
                  </label>
                  <input
                    id="pf-loc"
                    type="text"
                    value={portfolio.contactLocation}
                    onChange={(e) => updatePortfolio({ contactLocation: e.target.value })}
                    className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right Visibility & Section Reordering Controls */}
          <aside className="lg:col-span-4 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
            <div>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Section Order & Visibility
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Reorder or hide sections anytime. Personal email, phone, and location remain hidden unless switched on below.
              </p>
            </div>

            <div className="space-y-2 text-xs">
              {portfolio.sectionOrder.map((key, index) => {
                const enabled = portfolio.visibility[key];
                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                      enabled
                        ? 'border-[#C2410C]/40 bg-[#C2410C]/5 text-slate-900 dark:text-white'
                        : 'border-[#EFEAE2] dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updatePortfolio({
                          visibility: { ...portfolio.visibility, [key]: !enabled },
                        })
                      }
                      className="flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      {enabled ? (
                        <Eye className="w-4 h-4 text-[#C2410C] shrink-0" />
                      ) : (
                        <EyeOff className="w-4 h-4 shrink-0" />
                      )}
                      <span className="truncate font-medium">{SECTION_LABELS[key]}</span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveSection(key, -1)}
                        aria-label={`Move ${SECTION_LABELS[key]} up`}
                        className="p-1 rounded hover:bg-black/5 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === portfolio.sectionOrder.length - 1}
                        onClick={() => handleMoveSection(key, 1)}
                        aria-label={`Move ${SECTION_LABELS[key]} down`}
                        className="p-1 rounded hover:bg-black/5 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="pt-2 border-t border-[#EFEAE2] dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Private Contact Toggles (Off by default)
                </div>
                {(
                  [
                    ['contactEmail', 'Show Public Email'],
                    ['contactPhone', 'Show Public Phone'],
                    ['contactLocation', 'Show City / Location'],
                  ] as const
                ).map(([key, label]) => {
                  const enabled = portfolio.visibility[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        updatePortfolio({
                          visibility: { ...portfolio.visibility, [key]: !enabled },
                        })
                      }
                      className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                        enabled
                          ? 'border-[#C2410C]/40 bg-[#C2410C]/5 text-slate-900 dark:text-white'
                          : 'border-[#EFEAE2] dark:border-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span>{label}</span>
                      {enabled ? (
                        <Eye className="w-4 h-4 text-[#C2410C] shrink-0" />
                      ) : (
                        <EyeOff className="w-4 h-4 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        /* Live Desktop / 360px Mobile Preview */
        <section className="space-y-4">
          <div className="no-print flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                previewDevice === 'desktop'
                  ? 'bg-[#C2410C] text-white'
                  : 'bg-white dark:bg-[#151C24] border border-[#E5DFD5] dark:border-slate-700'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop preview</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                previewDevice === 'mobile'
                  ? 'bg-[#C2410C] text-white'
                  : 'bg-white dark:bg-[#151C24] border border-[#E5DFD5] dark:border-slate-700'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>360px Mobile preview</span>
            </button>
          </div>

          <div
            className={`mx-auto transition-all ${
              previewDevice === 'mobile' ? 'max-w-[360px]' : 'max-w-4xl'
            }`}
          >
            <PortfolioRenderedCard portfolio={portfolio} />
          </div>
        </section>
      )}

      {/* Just-in-time Consent Modal for AI Enhancement */}
      {consentModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Consent for AI Portfolio Enhancement"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Consent for AI Portfolio Enhancements
            </h3>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
              <p>
                <strong>What is sent:</strong> Your education, skills, projects, internships, certifications, and achievements entered here. Personal email and phone are omitted.
              </p>
              <p>
                <strong>What AI returns:</strong> Staged copy suggestions, categorized skills, and section recommendations. Nothing is applied or saved until you explicitly approve it.
              </p>
              <p>
                <strong>Strict Integrity:</strong> AI never invents employers, certificates, dates, or fake numbers.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConsentModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-xs font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={runAiEnhance}
                className="px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
              >
                Agree & Generate Suggestions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Publish Confirmation Modal */}
      {publishModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm portfolio publish"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Confirm Publishing Portfolio
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Publishing makes only your visible sections accessible at{' '}
              <span className="font-mono-nums font-semibold">#/p/{portfolio.slug}</span>. You can unpublish anytime.
            </p>
            <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 text-xs space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Contact field privacy summary:</div>
              <div className="text-slate-600 dark:text-slate-400">
                Email: {portfolio.visibility.contactEmail ? 'Visible' : 'Hidden'} · Phone:{' '}
                {portfolio.visibility.contactPhone ? 'Visible' : 'Hidden'} · Location:{' '}
                {portfolio.visibility.contactLocation ? 'Visible' : 'Hidden'}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-xs font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={savingServer}
                onClick={handleConfirmPublish}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
              >
                {savingServer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Confirm & Publish</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const PortfolioRenderedCard: React.FC<{ portfolio: PortfolioData }> = ({ portfolio }) => {
  const tpl = portfolio.template;
  const isCreative = tpl === 'creative-portfolio';
  const isTech = tpl === 'technical-developer';
  const isData = tpl === 'data-ai';
  const isBiz = tpl === 'business-management';

  const safeLinkedIn = sanitizeExternalUrl(portfolio.linkedInUrl);
  const safeGithub = sanitizeExternalUrl(portfolio.githubOrWorkUrl);
  const safeSite = sanitizeExternalUrl(portfolio.websiteUrl || '');

  const cardSurface = isCreative
    ? 'bg-[#FAF5EE] dark:bg-[#17161B] border-[#E8D8C8] dark:border-slate-800'
    : isTech
      ? 'bg-slate-50 dark:bg-[#0D131A] border-slate-300 dark:border-slate-800'
      : isData
        ? 'bg-white dark:bg-[#121921] border-teal-200 dark:border-slate-800'
        : isBiz
          ? 'bg-[#FCFBF8] dark:bg-[#151C24] border-stone-300 dark:border-slate-800'
          : 'bg-white dark:bg-[#151C24] border-[#E5DFD5] dark:border-slate-800';

  const renderSection = (key: PortfolioSectionKey): React.ReactNode => {
    switch (key) {
      case 'about':
        if (!portfolio.visibility.about || !portfolio.about) return null;
        return (
          <section key="about">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Introduction</h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {portfolio.about}
            </p>
          </section>
        );
      case 'skills':
        if (!portfolio.visibility.skills || (!portfolio.skillsText && portfolio.skillCategories.length === 0)) return null;
        return (
          <section key="skills">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Skills & Tools</h3>
            {portfolio.skillCategories.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {portfolio.skillCategories.map((cat) => (
                  <div
                    key={cat.category}
                    className="p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-white/70 dark:bg-[#0E1318]"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{cat.category}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">{cat.skills.join(' · ')}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-800 dark:text-slate-200">{portfolio.skillsText}</p>
            )}
          </section>
        );
      case 'projects':
        if (!portfolio.visibility.projects || portfolio.projects.length === 0) return null;
        return (
          <section key="projects">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">Projects & Practical Work</h3>
            <div className={isTech || isData ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5' : 'space-y-3.5'}>
              {portfolio.projects.map((p) => {
                const safeProjectUrl = sanitizeExternalUrl(p.url);
                return (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-white/80 dark:bg-[#0E1318] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                        {p.title || 'Untitled Project'}
                      </h4>
                      {safeProjectUrl && (
                        <a
                          href={safeProjectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#C2410C] dark:text-orange-400 hover:underline shrink-0"
                        >
                          Link ↗
                        </a>
                      )}
                    </div>
                    {p.tools && <div className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">{p.tools}</div>}
                    {p.summary && (
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{p.summary}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      case 'internships':
        if (!portfolio.visibility.internships || portfolio.internships.length === 0) return null;
        return (
          <section key="internships">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">Internships</h3>
            <div className="space-y-3">
              {portfolio.internships.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-white/70 dark:bg-[#0E1318]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.role || 'Intern'} · {item.organization}
                    </span>
                    {item.duration && (
                      <span className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">{item.duration}</span>
                    )}
                  </div>
                  {item.summary && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">{item.summary}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      case 'experience':
        if (!portfolio.visibility.experience || !portfolio.experienceText) return null;
        return (
          <section key="experience">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Work Experience</h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">{portfolio.experienceText}</p>
          </section>
        );
      case 'education':
        if (!portfolio.visibility.education || !portfolio.educationText) return null;
        return (
          <section key="education">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Education</h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">{portfolio.educationText}</p>
          </section>
        );
      case 'certifications':
        if (!portfolio.visibility.certifications || !portfolio.certificationsText) return null;
        return (
          <section key="certifications">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Certifications</h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">{portfolio.certificationsText}</p>
          </section>
        );
      case 'achievements':
        if (!portfolio.visibility.achievements || !portfolio.achievementsText) return null;
        return (
          <section key="achievements">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Achievements</h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">{portfolio.achievementsText}</p>
          </section>
        );
      default:
        return null;
    }
  };

  return (
    <div className={`rounded-2xl border p-6 sm:p-8 space-y-6 ${cardSurface}`}>
      <header
        className={`pb-5 border-b border-[#E5DFD5] dark:border-slate-800 ${
          isCreative ? 'border-l-4 border-l-[#C2410C] pl-4' : isBiz ? 'text-left' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            {portfolio.displayName || 'Your Name'}
          </h2>
          {isData && (
            <span className="text-[11px] font-mono-nums px-2.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-900">
              Data & AI Portfolio
            </span>
          )}
        </div>
        <p className="text-sm sm:text-base font-medium text-[#C2410C] dark:text-orange-400 mt-1">
          {portfolio.headline || 'Target Role Headline'}
        </p>
        <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-400 mt-2.5">
          {portfolio.visibility.contactLocation && portfolio.contactLocation && <span>{portfolio.contactLocation}</span>}
          {portfolio.visibility.contactEmail && portfolio.contactEmail && <span>{portfolio.contactEmail}</span>}
          {portfolio.visibility.contactPhone && portfolio.contactPhone && <span>{portfolio.contactPhone}</span>}
          {safeLinkedIn && (
            <a href={safeLinkedIn} target="_blank" rel="noopener noreferrer" className="text-[#C2410C] hover:underline">
              LinkedIn ↗
            </a>
          )}
          {safeGithub && (
            <a href={safeGithub} target="_blank" rel="noopener noreferrer" className="text-[#C2410C] hover:underline">
              Work / GitHub ↗
            </a>
          )}
          {safeSite && (
            <a href={safeSite} target="_blank" rel="noopener noreferrer" className="text-[#C2410C] hover:underline">
              Website ↗
            </a>
          )}
        </div>
      </header>

      {portfolio.sectionOrder.map((secKey) => renderSection(secKey))}
    </div>
  );
};
