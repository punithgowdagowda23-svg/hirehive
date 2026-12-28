import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Bookmark, CheckCircle2, Loader2, Sparkles, Target, XCircle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ApiErrorPayload, api } from '../lib/api';
import { RouteId } from '../types/hirehive';

interface RecItem {
  id: string;
  category: string;
  title: string;
  rationale: string;
  careerGoal: string;
  nextStep: string;
  priorityRank: number;
  actionRoute: RouteId;
  actionLabel: string;
  status: 'active' | 'saved' | 'completed' | 'irrelevant';
  source: 'deterministic' | 'ai';
  createdAt: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  'missing-skill': 'Skill Gap',
  'learning-path': 'Course / Learning',
  certification: 'Certification',
  project: 'Project Lab',
  'interview-prep': 'Interview Prep',
  'job-role': 'Job / Role',
  'career-development': 'Career Strategy',
};

export const RecommendationsView: React.FC = () => {
  const { profile, navigate, pushToast, setEntitlements } = useAppState();
  const [items, setItems] = useState<RecItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [filter, setFilter] = useState<string>('all');

  const loadRecommendations = useCallback(async () => {
    if (!profile.signedIn) return;
    setLoading(true);
    try {
      const res = await api.recommendations.list();
      setItems(res.recommendations || []);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [profile.signedIn]);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.recommendations.generate();
      setItems(res.recommendations || []);
      if (res.entitlements) setEntitlements(res.entitlements);
      pushToast(
        res.source === 'ai'
          ? 'Generated fresh AI career recommendations from your workspace.'
          : 'Refreshed recommendations from your current profile & progress.',
        'success'
      );
    } catch (err) {
      const payload = err as ApiErrorPayload;
      pushToast(payload?.error || 'Could not generate recommendations.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleStatus = async (id: string, status: RecItem['status']) => {
    try {
      await api.recommendations.updateStatus(id, status);
      setItems((prev) =>
        status === 'irrelevant'
          ? prev.filter((item) => item.id !== id)
          : prev.map((item) => (item.id === id ? { ...item, status } : item))
      );
    } catch {
      pushToast('Could not update recommendation status.', 'error');
    }
  };

  if (!profile.signedIn) {
    return (
      <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center space-y-3">
        <Sparkles className="w-8 h-8 text-[#C2410C] mx-auto" />
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Sign in for Personalized Career Recommendations
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          AI Career Recommendations synthesize your Resume Roast, Job Gap skills, completed courses, interviews, and Project Lab builds into a prioritized action plan.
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

  const filtered = filter === 'all' ? items : items.filter((i) => i.category === filter);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] dark:text-orange-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Career Strategist</span>
          </div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-1">
            Prioritized Career Recommendations
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Grounded in your real resume analysis, skill gaps, courses, interviews, and projects.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{generating ? 'Synthesizing...' : 'Refresh AI Recommendations'}</span>
        </button>
      </section>

      <div className="flex flex-wrap gap-1.5">
        {['all', 'missing-skill', 'project', 'interview-prep', 'certification', 'career-development'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              filter === cat
                ? 'bg-[#C2410C] text-white border-[#C2410C]'
                : 'bg-white dark:bg-[#151C24] text-slate-700 dark:text-slate-300 border-[#E5DFD5] dark:border-slate-800'
            }`}
          >
            {cat === 'all' ? `All (${items.length})` : CATEGORY_LABELS[cat] || cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading recommendations...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center text-sm text-slate-500">
          No recommendations in this category yet. Click &ldquo;Refresh AI Recommendations&rdquo; to generate your next steps.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((rec) => (
            <article
              key={rec.id}
              className={`rounded-2xl border p-5 bg-white dark:bg-[#151C24] flex flex-col justify-between gap-4 ${
                rec.status === 'completed'
                  ? 'border-emerald-300 dark:border-emerald-800/70 opacity-85'
                  : 'border-[#E5DFD5] dark:border-slate-800'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F3EFE8] dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                    #{rec.priorityRank} · {CATEGORY_LABELS[rec.category] || rec.category}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {rec.source === 'ai' ? 'AI Synthesized' : 'Workspace Rule'}
                  </span>
                </div>

                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">{rec.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{rec.rationale}</p>

                <div className="rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 p-3 space-y-1 text-xs">
                  {rec.careerGoal && (
                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                      <Target className="w-3.5 h-3.5 text-[#C2410C] shrink-0" />
                      <span>
                        <strong>Goal:</strong> {rec.careerGoal}
                      </span>
                    </div>
                  )}
                  <div className="text-slate-600 dark:text-slate-400">
                    <strong>Next step:</strong> {rec.nextStep}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEAE2] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => navigate(rec.actionRoute)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
                >
                  <span>{rec.actionLabel || 'Open'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStatus(rec.id, rec.status === 'saved' ? 'active' : 'saved')}
                    title="Save for later"
                    className={`p-1.5 rounded-lg border text-xs ${
                      rec.status === 'saved'
                        ? 'border-amber-400 text-amber-600 bg-amber-50 dark:bg-amber-950/30'
                        : 'border-[#E5DFD5] dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatus(rec.id, rec.status === 'completed' ? 'active' : 'completed')}
                    title="Mark completed"
                    className={`p-1.5 rounded-lg border text-xs ${
                      rec.status === 'completed'
                        ? 'border-emerald-500 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30'
                        : 'border-[#E5DFD5] dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatus(rec.id, 'irrelevant')}
                    title="Dismiss"
                    className="p-1.5 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-slate-400 hover:text-rose-500 text-xs"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
