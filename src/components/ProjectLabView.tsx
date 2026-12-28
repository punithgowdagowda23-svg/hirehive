import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  Code2,
  ExternalLink,
  FolderGit2,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { PROJECT_TEMPLATES } from '../data/projectTemplates';
import { ApiErrorPayload, api, sanitizeExternalUrl } from '../lib/api';
import { ProjectTemplate, ProjectTrackId, StudentProject } from '../types/hirehive';

const TRACK_OPTIONS: ProjectTrackId[] = [
  'Web Development',
  'AI/ML',
  'Data Science',
  'App Development',
  'Cloud Computing',
  'Cybersecurity',
  'Electronics/IoT',
  'Business Analytics',
  'Finance',
  'Marketing',
  'Management',
];

export const ProjectLabView: React.FC = () => {
  const { profile, navigate, pushToast, setEntitlements, hydrateWorkspaceFromServer } = useAppState() as any;
  const [projects, setProjects] = useState<StudentProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [trackFilter, setTrackFilter] = useState<string>('all');
  const [showCustomForm, setShowCustomForm] = useState(false);

  // Custom project form
  const [customTitle, setCustomTitle] = useState('');
  const [customTrack, setCustomTrack] = useState<ProjectTrackId>('Web Development');
  const [customDifficulty, setCustomDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [customObjective, setCustomObjective] = useState('');
  const [customStack, setCustomStack] = useState('');

  // Active project workspace edits
  const [githubUrl, setGithubUrl] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [assistantMode, setAssistantMode] = useState<'explain' | 'architecture' | 'debug' | 'readme' | 'interview-pitch'>('explain');
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);

  const loadProjects = useCallback(async () => {
    if (!profile.signedIn) return;
    setLoading(true);
    try {
      const res = await api.projects.list();
      setProjects(res.projects || []);
      if (res.projects?.length > 0 && !selectedId) {
        setSelectedId(res.projects[0].id);
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [profile.signedIn, selectedId]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const activeProject = projects.find((p) => p.id === selectedId) || null;

  useEffect(() => {
    if (activeProject) {
      setGithubUrl(activeProject.githubOrEvidenceUrl || '');
      setDemoUrl(activeProject.demoUrl || '');
      setEvidenceNotes(activeProject.evidenceNotes || '');
    }
  }, [activeProject]);

  const handleStartTemplate = async (tpl: ProjectTemplate) => {
    try {
      const res = await api.projects.create({
        templateId: tpl.id,
        track: tpl.track,
        title: tpl.title,
        difficulty: tpl.difficulty,
        problemStatement: tpl.problemStatement,
        objective: tpl.objective,
        requiredSkills: tpl.requiredSkills,
        recommendedStack: tpl.recommendedStack,
        expectedOutput: tpl.expectedOutput,
        estimatedHours: tpl.estimatedHours,
        testingRequirements: tpl.testingRequirements,
        portfolioGuidance: tpl.portfolioGuidance,
        milestones: tpl.milestones,
      });
      setProjects((prev) => [res.project, ...prev]);
      setSelectedId(res.project.id);
      pushToast(`Started project: ${tpl.title}`, 'success');
    } catch (err) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'Could not start project.', 'error');
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    try {
      const res = await api.projects.create({
        title: customTitle.trim(),
        track: customTrack,
        difficulty: customDifficulty,
        objective: customObjective.trim() || 'Build and verify a complete portfolio-ready deliverable.',
        recommendedStack: customStack
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setProjects((prev) => [res.project, ...prev]);
      setSelectedId(res.project.id);
      setShowCustomForm(false);
      setCustomTitle('');
      setCustomObjective('');
      setCustomStack('');
      pushToast('Custom project created in Project Lab.', 'success');
    } catch (err) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'Could not create custom project.', 'error');
    }
  };

  const handleToggleMilestone = async (milestoneId: number) => {
    if (!activeProject) return;
    try {
      const res = await api.projects.update(activeProject.id, { toggleMilestoneId: milestoneId });
      setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? res.project : p)));
    } catch {
      pushToast('Could not update milestone.', 'error');
    }
  };

  const handleSaveLinks = async () => {
    if (!activeProject) return;
    try {
      const res = await api.projects.update(activeProject.id, {
        githubOrEvidenceUrl: githubUrl,
        demoUrl,
        evidenceNotes,
      });
      setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? res.project : p)));
      pushToast('Saved project links & notes.', 'success');
    } catch {
      pushToast('Could not save project updates.', 'error');
    }
  };

  const handleExportToPortfolio = async () => {
    if (!activeProject) return;
    try {
      const res = await api.projects.update(activeProject.id, {
        exportToPortfolio: true,
        githubOrEvidenceUrl: githubUrl,
        portfolioDescription: activeProject.objective,
      });
      setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? res.project : p)));
      if (typeof hydrateWorkspaceFromServer === 'function') {
        await hydrateWorkspaceFromServer();
      }
      pushToast('Project added to your Portfolio Builder draft!', 'success');
    } catch {
      pushToast('Could not export project to portfolio.', 'error');
    }
  };

  const handleDeleteProject = async (id: string) => {
    try {
      await api.projects.remove(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      if (selectedId === id) setSelectedId(null);
      pushToast('Deleted project.', 'neutral');
    } catch {
      pushToast('Could not delete project.', 'error');
    }
  };

  const handleAskAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !assistantPrompt.trim()) return;
    setAssistantBusy(true);
    try {
      const res = await api.projects.assistant(activeProject.id, {
        mode: assistantMode,
        prompt: assistantPrompt.trim(),
      });
      setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? res.project : p)));
      if (res.entitlements) setEntitlements(res.entitlements);
      setAssistantPrompt('');
    } catch (err) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'AI Project Assistant unavailable.', 'error');
    } finally {
      setAssistantBusy(false);
    }
  };

  if (!profile.signedIn) {
    return (
      <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center space-y-3">
        <Code2 className="w-8 h-8 text-[#C2410C] mx-auto" />
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Sign in to Enter AI Project Lab
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Build role-aligned projects with step-by-step milestones, AI architecture & debugging mentorship, README generation, and direct portfolio export.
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

  const filteredTemplates =
    trackFilter === 'all' ? PROJECT_TEMPLATES : PROJECT_TEMPLATES.filter((t) => t.track === trackFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] dark:text-orange-400">
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>AI Project Lab</span>
          </div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-1">
            Guided Project Workspace & AI Mentor
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Close skill gaps with real builds, track milestones, debug with AI, and export completed work to your portfolio.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Custom Project</span>
        </button>
      </section>

      {showCustomForm && (
        <form
          onSubmit={handleCreateCustom}
          className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4"
        >
          <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">Create Custom Project</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Project title"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
            <select
              value={customTrack}
              onChange={(e) => setCustomTrack(e.target.value as ProjectTrackId)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            >
              {TRACK_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={customDifficulty}
              onChange={(e) => setCustomDifficulty(e.target.value as any)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              type="text"
              placeholder="Objective / Problem statement"
              value={customObjective}
              onChange={(e) => setCustomObjective(e.target.value)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="text"
              placeholder="Tools / Stack (comma-separated, e.g. React, Python, SQL)"
              value={customStack}
              onChange={(e) => setCustomStack(e.target.value)}
              className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="px-3 py-1.5 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-xs font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold">
              Create Project
            </button>
          </div>
        </form>
      )}

      {/* Active Workspace */}
      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading your Project Lab...
        </div>
      ) : projects.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar list of student projects */}
          <div className="lg:col-span-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Your Projects ({projects.length})
            </h3>
            {projects.map((proj) => (
              <div
                key={proj.id}
                onClick={() => setSelectedId(proj.id)}
                className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                  selectedId === proj.id
                    ? 'border-[#C2410C] bg-white dark:bg-[#151C24] shadow-sm'
                    : 'border-[#E5DFD5] dark:border-slate-800 bg-white/70 dark:bg-[#151C24]/70 hover:bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-display font-bold text-slate-900 dark:text-white">{proj.title}</div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteProject(proj.id);
                    }}
                    className="text-slate-400 hover:text-rose-500"
                    title="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{proj.track}</span>
                  <span className="font-mono-nums font-semibold text-[#C2410C]">{proj.progressPercent}%</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-[#EFEAE2] dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-[#C2410C]" style={{ width: `${proj.progressPercent}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Active Project Detail + AI Mentor */}
          {activeProject && (
            <div className="lg:col-span-8 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C2410C]">
                    {activeProject.track} · {activeProject.difficulty}
                  </span>
                  <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeProject.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{activeProject.objective}</p>
                </div>
                <button
                  type="button"
                  onClick={handleExportToPortfolio}
                  disabled={activeProject.exportedToPortfolio}
                  className="px-3.5 py-2 rounded-xl border border-[#C2410C] text-[#C2410C] dark:text-orange-400 hover:bg-[#C2410C]/10 disabled:opacity-60 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {activeProject.exportedToPortfolio ? 'Added to Portfolio' : 'Add to Portfolio'}
                </button>
              </div>

              {/* Milestones */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Milestones</h4>
                <div className="space-y-2">
                  {activeProject.milestones.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleMilestone(m.id)}
                      className="w-full text-left flex items-start gap-2.5 p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] hover:border-[#C2410C]/40"
                    >
                      {m.completed ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className={`text-xs font-semibold ${m.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                          {m.title}
                        </div>
                        {m.deliverable && <div className="text-[11px] text-slate-500 mt-0.5">{m.deliverable}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Links & Evidence */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">GitHub / Evidence URL</label>
                  <input
                    type="url"
                    placeholder="https://github.com/..."
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Live Demo URL</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={demoUrl}
                    onChange={(e) => setDemoUrl(e.target.value)}
                    className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                  />
                </div>
              </div>
              <div className="space-y-2 text-xs">
                <label className="block font-medium text-slate-600 dark:text-slate-400">Implementation Notes / Problems & Solutions</label>
                <textarea
                  rows={2}
                  value={evidenceNotes}
                  onChange={(e) => setEvidenceNotes(e.target.value)}
                  placeholder="Log key architectural decisions, bugs solved, or test results..."
                  className="w-full rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2"
                />
                <div className="flex items-center justify-between">
                  <div className="flex gap-3">
                    {sanitizeExternalUrl(githubUrl) && (
                      <a
                        href={sanitizeExternalUrl(githubUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#C2410C] hover:underline"
                      >
                        Repo <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveLinks}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
                  >
                    Save Progress & Links
                  </button>
                </div>
              </div>

              {/* AI Project Assistant */}
              <div className="pt-4 border-t border-[#EFEAE2] dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI Project Assistant</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        { id: 'explain', label: 'Break Down' },
                        { id: 'architecture', label: 'Architecture' },
                        { id: 'debug', label: 'Debug / Review' },
                        { id: 'readme', label: 'Draft README' },
                        { id: 'interview-pitch', label: 'Interview Pitch' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setAssistantMode(m.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                          assistantMode === m.id
                            ? 'bg-[#C2410C] text-white'
                            : 'bg-[#F3EFE8] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleAskAssistant} className="flex gap-2">
                  <input
                    type="text"
                    value={assistantPrompt}
                    onChange={(e) => setAssistantPrompt(e.target.value)}
                    placeholder="Ask for architecture advice, paste an error/snippet to debug, or request a README..."
                    className="flex-1 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={assistantBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {assistantBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Ask</span>
                  </button>
                </form>

                {activeProject.updates && activeProject.updates.length > 0 && (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {activeProject.updates.map((u) => (
                      <div
                        key={u.id}
                        className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 text-xs space-y-1"
                      >
                        {u.promptText && (
                          <div className="font-semibold text-slate-700 dark:text-slate-300">{u.promptText}</div>
                        )}
                        <div className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed">
                          {u.content}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Recommended Project Templates */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Curated Project Templates ({filteredTemplates.length})
          </h3>
          <select
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value)}
            className="rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-[#151C24] px-3 py-1.5 text-xs"
          >
            <option value="all">All Tracks</option>
            {TRACK_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => (
            <article
              key={tpl.id}
              className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-[#F3EFE8] dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                    {tpl.track}
                  </span>
                  <span className="text-slate-500">
                    {tpl.difficulty} · ~{tpl.estimatedHours}h
                  </span>
                </div>
                <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white">{tpl.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">{tpl.problemStatement}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {tpl.requiredSkills.slice(0, 4).map((s) => (
                    <span
                      key={s}
                      className="px-2 py-0.5 rounded bg-[#FAF8F5] dark:bg-slate-900 border border-[#EFEAE2] dark:border-slate-800 text-[10px] text-slate-600 dark:text-slate-400"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleStartTemplate(tpl)}
                className="w-full py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
              >
                Start in Project Lab
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
