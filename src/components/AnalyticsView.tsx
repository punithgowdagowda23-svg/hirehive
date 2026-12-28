import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Camera, Loader2, TrendingUp } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { api } from '../lib/api';
import { ReadinessMetrics, ReadinessSnapshot } from '../types/hirehive';

export const AnalyticsView: React.FC = () => {
  const { profile, navigate, pushToast } = useAppState();
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [readiness, setReadiness] = useState<ReadinessMetrics | null>(null);
  const [snapshots, setSnapshots] = useState<ReadinessSnapshot[]>([]);
  const [resumeHistory, setResumeHistory] = useState<any[]>([]);
  const [interviewHistory, setInterviewHistory] = useState<any[]>([]);
  const [applicationStats, setApplicationStats] = useState<any[]>([]);
  const [projectStats, setProjectStats] = useState<any[]>([]);

  const loadAnalytics = useCallback(async () => {
    if (!profile.signedIn) return;
    setLoading(true);
    try {
      const res = await api.analytics.overview();
      setReadiness(res.readiness);
      setSnapshots(res.snapshots || []);
      setResumeHistory(res.resumeHistory || []);
      setInterviewHistory(res.interviewHistory || []);
      setApplicationStats(res.applicationStats || []);
      setProjectStats(res.projectStats || []);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [profile.signedIn]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleRecordSnapshot = async () => {
    setRecording(true);
    try {
      await api.analytics.recordSnapshot();
      await loadAnalytics();
      pushToast('Recorded fresh readiness snapshot from your database records.', 'success');
    } catch {
      pushToast('Could not record readiness snapshot.', 'error');
    } finally {
      setRecording(false);
    }
  };

  if (!profile.signedIn) {
    return (
      <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-8 text-center space-y-3">
        <BarChart3 className="w-8 h-8 text-[#C2410C] mx-auto" />
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Sign in for Readiness Analytics
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Track real-time career readiness trends across your resume scans, skill gaps, mock interviews, courses, projects, and job applications.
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

  const chronologicalSnapshots = [...snapshots].reverse();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] dark:text-orange-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Real-Data Career Analytics</span>
          </div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-1">
            Readiness Score & Progress Trends
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {readiness?.disclaimer || 'All metrics are computed strictly from your recorded HireHive database activity.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRecordSnapshot}
          disabled={recording}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          {recording ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
          <span>Record Snapshot</span>
        </button>
      </section>

      {loading && !readiness ? (
        <div className="p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Computing analytics...
        </div>
      ) : readiness ? (
        <>
          {/* Overall + 6 Category Bars */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 flex flex-col justify-center items-center text-center">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Composite Readiness
              </div>
              <div className="mt-3 text-5xl font-display font-bold font-mono-nums text-[#C2410C] dark:text-orange-400">
                {readiness.overallScore}
                <span className="text-xl text-slate-400">/100</span>
              </div>
              <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
                Weighted across Resume (22%), Skills (20%), Interviews (20%), Portfolio (14%), Learning (12%), and Projects (12%).
              </p>
            </div>

            <div className="lg:col-span-8 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-3.5">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Category Breakdown
              </h3>
              <div className="space-y-3">
                {readiness.categories.map((cat) => (
                  <div key={cat.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{cat.label}</span>
                      <span className="font-mono-nums font-bold text-slate-900 dark:text-white">{cat.score}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EFEAE2] dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C2410C] transition-all duration-500"
                        style={{ width: `${cat.score}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{cat.evidenceSummary}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Snapshot Trend Chart */}
          <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Readiness Trend ({chronologicalSnapshots.length} recorded snapshots)
              </h3>
            </div>
            {chronologicalSnapshots.length < 2 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Record at least 2 snapshots (or complete resume scans, projects, and interviews) to visualize your readiness trendline over time.
              </p>
            ) : (
              <div className="w-full overflow-x-auto">
                <div className="flex items-end gap-2 h-36 min-w-[320px] pt-4 pb-2 border-b border-[#EFEAE2] dark:border-slate-800">
                  {chronologicalSnapshots.map((snap) => (
                    <div key={snap.id} className="flex-1 flex flex-col items-center gap-1 min-w-[36px]">
                      <span className="text-[10px] font-mono-nums text-slate-600 dark:text-slate-300">
                        {snap.overallScore}
                      </span>
                      <div
                        className="w-full max-w-[28px] rounded-t-md bg-[#C2410C]/85 dark:bg-orange-500/80 transition-all"
                        style={{ height: `${Math.max(8, snap.overallScore)}%` }}
                        title={`${snap.recordedAt.slice(0, 10)}: ${snap.overallScore}/100`}
                      />
                      <span className="text-[10px] text-slate-400 truncate max-w-full">
                        {snap.recordedAt.slice(5, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Activity History Tables */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Resume Score History ({resumeHistory.length})
              </h3>
              {resumeHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No resume analyses recorded yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {resumeHistory.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{r.role_title}</span>
                      <span className="font-mono-nums font-bold text-[#C2410C]">{r.total_score}/100</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Interview Performance History ({interviewHistory.length})
              </h3>
              {interviewHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No completed interviews recorded yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {interviewHistory.map((i) => (
                    <li
                      key={i.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {i.role_title} · {i.interview_type}
                      </span>
                      <span className="font-mono-nums font-bold text-[#C2410C]">{i.overall_score}/100</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-2">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">Job Application Funnel</h3>
              {applicationStats.length === 0 ? (
                <p className="text-xs text-slate-500">No tracked job applications yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {applicationStats.map((s) => (
                    <span
                      key={s.status}
                      className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 text-xs font-semibold"
                    >
                      {s.status}: <span className="font-mono-nums text-[#C2410C]">{s.count}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-2">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">Project Lab Activity</h3>
              {projectStats.length === 0 ? (
                <p className="text-xs text-slate-500">No Project Lab builds started yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {projectStats.map((s) => (
                    <span
                      key={s.status}
                      className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 text-xs font-semibold"
                    >
                      {s.status}: <span className="font-mono-nums text-[#C2410C]">{s.count}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
};
