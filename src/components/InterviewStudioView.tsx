import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Flag,
  Lightbulb,
  Loader2,
  MessageSquare,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  SquareCheckBig,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { INDUSTRY_OPTIONS, ROLE_PROFILES } from '../data/roleProfiles';
import {
  ApiErrorPayload,
  api,
  buildOfflineDemoFeedback,
  getOfflineDemoHint,
  getOfflineDemoQuestion,
} from '../lib/api';
import {
  InterviewDifficulty,
  InterviewSession,
  InterviewTurn,
  InterviewType,
  SeniorityLevel,
} from '../types/hirehive';

const DURATION_PRESETS = [
  { minutes: 10, questions: 3, label: '10 min · Quick Sprint (3 questions)' },
  { minutes: 20, questions: 5, label: '20 min · Standard Session (5 questions)' },
  { minutes: 30, questions: 7, label: '30 min · Deep Dive (7 questions)' },
];

export const InterviewStudioView: React.FC = () => {
  const {
    t,
    profile,
    locale,
    portfolio,
    savedInterviews,
    saveInterviewSession,
    deleteInterviewSession,
    submitModerationReport,
    entitlements,
    setEntitlements,
    aiConfigured,
    navigate,
    pushToast,
  } = useAppState();

  const [roleId, setRoleId] = useState<string>(profile.targetRoleId);
  const [industry, setIndustry] = useState<string>(INDUSTRY_OPTIONS[0]);
  const [seniority, setSeniority] = useState<SeniorityLevel>('Fresher (0 yrs)');
  const [interviewType, setInterviewType] = useState<InterviewType>('Mixed');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('Standard');
  const [durationMinutes, setDurationMinutes] = useState<number>(20);
  const [totalQuestions, setTotalQuestions] = useState<number>(5);
  const [includeApprovedProfile, setIncludeApprovedProfile] = useState<boolean>(false);
  const [manualContext, setManualContext] = useState<string>('');

  const [activeSession, setActiveSession] = useState<InterviewSession | null>(null);
  const [currentQuestionNumber, setCurrentQuestionNumber] = useState<number>(1);
  const [secondsElapsed, setSecondsElapsed] = useState<number>(0);
  const [answerDraft, setAnswerDraft] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [hintLoading, setHintLoading] = useState<boolean>(false);
  const [activeHint, setActiveHint] = useState<{ hint: string; concepts: string[] } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [viewingHistoryId, setViewingHistoryId] = useState<string | null>(null);

  const [flagModalOpen, setFlagModalOpen] = useState<boolean>(false);
  const [flagReason, setFlagReason] = useState<string>('');

  const selectedRole = ROLE_PROFILES.find((r) => r.id === roleId) || ROLE_PROFILES[0];

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'in-progress') return;
    const timer = window.setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession]);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleDurationChange = (minutes: number) => {
    const preset = DURATION_PRESETS.find((p) => p.minutes === minutes) || DURATION_PRESETS[1];
    setDurationMinutes(preset.minutes);
    setTotalQuestions(preset.questions);
  };

  const buildContextSummary = () => {
    const parts: string[] = [];
    if (includeApprovedProfile) {
      if (portfolio.skillsText) parts.push(`Skills: ${portfolio.skillsText}`);
      if (portfolio.projects.length > 0) {
        parts.push(
          `Projects: ${portfolio.projects.map((p) => `${p.title} (${p.tools}): ${p.summary}`).join('; ')}`
        );
      }
      if (profile.education) parts.push(`Education: ${profile.education}`);
    }
    if (manualContext.trim()) {
      parts.push(manualContext.trim());
    }
    return parts.join('\n').slice(0, 1100);
  };

  const startLiveAiSession = async () => {
    if (!profile.signedIn) {
      setErrorMsg('Please sign in or register on Profile & Privacy to start a live AI Interview session, or practise immediately in Offline Demo Mode.');
      return;
    }

    setErrorMsg('');
    setActiveHint(null);
    setLoading(true);
    try {
      const res = await api.interview.start({
        roleId: selectedRole.id,
        roleTitle: selectedRole.title,
        roleFamily: selectedRole.familyLabel,
        industry,
        experienceLevel: seniority,
        interviewType,
        difficulty,
        durationMinutes,
        totalQuestions,
        locale,
        contextSummary: buildContextSummary(),
      });
      setEntitlements(res.entitlements);
      const now = new Date().toISOString();
      const firstTurn: InterviewTurn = {
        id: `turn-1-${Date.now()}`,
        speaker: 'interviewer',
        modality: 'text',
        content: `${res.greeting}\n\n${res.question}`,
        questionCategory: res.questionCategory,
        focusArea: res.focusArea,
        timestamp: now,
      };
      setActiveSession({
        id: res.sessionId,
        roleId: selectedRole.id,
        roleTitle: selectedRole.title,
        roleFamily: selectedRole.familyLabel,
        industry,
        seniority,
        interviewType,
        difficulty,
        durationMinutes,
        totalQuestions,
        locale,
        mode: 'live-ai',
        status: 'in-progress',
        turns: [firstTurn],
        saved: false,
        createdAt: now,
      });
      setCurrentQuestionNumber(1);
      setSecondsElapsed(0);
      setAnswerDraft('');
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      if (payload?.entitlements) setEntitlements(payload.entitlements);
      setErrorMsg(
        payload?.error || 'Could not start live AI Interview. You can retry or practice in Offline Demo Mode.'
      );
    } finally {
      setLoading(false);
    }
  };

  const startOfflineDemoSession = () => {
    setErrorMsg('');
    setActiveHint(null);
    const now = new Date().toISOString();
    const q1 = getOfflineDemoQuestion(selectedRole.title, 1);
    setActiveSession({
      id: `demo-${Date.now()}`,
      roleId: selectedRole.id,
      roleTitle: selectedRole.title,
      roleFamily: selectedRole.familyLabel,
      industry,
      seniority,
      interviewType,
      difficulty,
      durationMinutes,
      totalQuestions,
      locale,
      mode: 'offline-demo',
      status: 'in-progress',
      turns: [
        {
          id: `turn-1-${Date.now()}`,
          speaker: 'interviewer',
          modality: 'text',
          content: `Offline Demo Mode active (deterministic practice questions, not live AI).\n\n${q1.question}`,
          questionCategory: q1.questionCategory,
          focusArea: q1.focusArea,
          timestamp: now,
        },
      ],
      saved: false,
      createdAt: now,
    });
    setCurrentQuestionNumber(1);
    setSecondsElapsed(0);
    setAnswerDraft('');
  };

  const handleRequestHint = async () => {
    if (!activeSession || activeSession.status !== 'in-progress' || hintLoading) return;
    const lastInterviewerTurn = [...activeSession.turns].reverse().find((turn) => turn.speaker === 'interviewer');
    if (!lastInterviewerTurn) return;

    if (activeSession.mode === 'offline-demo') {
      const demo = getOfflineDemoHint(lastInterviewerTurn.focusArea || 'Role fundamentals');
      setActiveHint({ hint: demo.hint, concepts: demo.keyConceptsToConsider });
      return;
    }

    setHintLoading(true);
    setErrorMsg('');
    try {
      const res = await api.interview.hint({
        roleTitle: activeSession.roleTitle,
        industry: activeSession.industry,
        question: lastInterviewerTurn.content,
        locale: activeSession.locale,
      });
      setEntitlements(res.entitlements);
      setActiveHint({ hint: res.hint, concepts: res.keyConceptsToConsider });
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      if (payload?.entitlements) setEntitlements(payload.entitlements);
      setErrorMsg(payload?.error || 'Could not fetch hint right now.');
    } finally {
      setHintLoading(false);
    }
  };

  const handleFinishAndEvaluate = async (sessionOverride?: InterviewSession) => {
    const target = sessionOverride || activeSession;
    if (!target || loading) return;

    const studentAnswersCount = target.turns.filter((turn) => turn.speaker === 'student').length;
    if (studentAnswersCount === 0) {
      setErrorMsg('Please submit at least one answer before ending for evaluation, or use Cancel to exit.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    if (target.mode === 'offline-demo') {
      const fb = buildOfflineDemoFeedback(target.roleTitle, studentAnswersCount);
      setActiveSession({
        ...target,
        status: 'completed',
        feedback: fb,
      });
      setLoading(false);
      return;
    }

    try {
      const fbRes = await api.interview.feedback({
        sessionId: target.id,
        roleTitle: target.roleTitle,
        industry: target.industry,
        experienceLevel: target.seniority,
        interviewType: target.interviewType,
        difficulty: target.difficulty,
        locale: target.locale,
        transcript: target.turns,
      });
      setEntitlements(fbRes.entitlements);
      const completedSession: InterviewSession = {
        ...target,
        status: 'completed',
        feedback: fbRes.feedback,
        saved: true,
      };
      setActiveSession(completedSession);
      await saveInterviewSession(completedSession);
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      setErrorMsg(payload?.error || 'Unable to generate final evaluation right now. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !answerDraft.trim() || loading) return;

    const studentTurn: InterviewTurn = {
      id: `turn-s-${Date.now()}`,
      speaker: 'student',
      modality: 'text',
      content: answerDraft.trim(),
      timestamp: new Date().toISOString(),
    };

    const updatedTurns = [...activeSession.turns, studentTurn];
    setActiveSession({ ...activeSession, turns: updatedTurns });
    setAnswerDraft('');
    setActiveHint(null);
    setErrorMsg('');
    setLoading(true);

    if (activeSession.mode === 'offline-demo') {
      const evaluatedStudentTurn: InterviewTurn = {
        ...studentTurn,
        turnEvaluation: {
          turnScore: 74,
          strengthNote: 'Clear structure recorded in offline demo mode.',
          improvementTip: 'Include exact tools, metrics, or verification steps when rehearsing aloud.',
        },
      };
      const turnsWithEval = [...activeSession.turns, evaluatedStudentTurn];
      const isDone = currentQuestionNumber >= activeSession.totalQuestions;
      if (isDone) {
        const fb = buildOfflineDemoFeedback(activeSession.roleTitle, currentQuestionNumber);
        setActiveSession({
          ...activeSession,
          turns: turnsWithEval,
          status: 'completed',
          feedback: fb,
        });
      } else {
        const nextNum = currentQuestionNumber + 1;
        const nextQ = getOfflineDemoQuestion(activeSession.roleTitle, nextNum);
        const nextTurn: InterviewTurn = {
          id: `turn-i-${Date.now()}`,
          speaker: 'interviewer',
          modality: 'text',
          content: `Thank you. Next question:\n\n${nextQ.question}`,
          questionCategory: nextQ.questionCategory,
          focusArea: nextQ.focusArea,
          timestamp: new Date().toISOString(),
        };
        setActiveSession({
          ...activeSession,
          turns: [...turnsWithEval, nextTurn],
        });
        setCurrentQuestionNumber(nextNum);
      }
      setLoading(false);
      return;
    }

    try {
      const answerRes = await api.interview.answer({
        sessionId: activeSession.id,
        roleTitle: activeSession.roleTitle,
        industry: activeSession.industry,
        experienceLevel: activeSession.seniority,
        interviewType: activeSession.interviewType,
        difficulty: activeSession.difficulty,
        locale: activeSession.locale,
        currentIndex: currentQuestionNumber,
        totalQuestions: activeSession.totalQuestions,
        latestAnswer: studentTurn.content,
        transcript: updatedTurns,
      });

      const evaluatedStudentTurn: InterviewTurn = {
        ...studentTurn,
        turnEvaluation: answerRes.turnEvaluation,
      };
      const turnsWithEval = [...activeSession.turns, evaluatedStudentTurn];

      if (answerRes.completed || currentQuestionNumber >= activeSession.totalQuestions) {
        const closingTurn: InterviewTurn = {
          id: `turn-end-${Date.now()}`,
          speaker: 'interviewer',
          modality: 'text',
          content: answerRes.acknowledgement,
          timestamp: new Date().toISOString(),
        };
        const finalTurns = [...turnsWithEval, closingTurn];
        const fbRes = await api.interview.feedback({
          sessionId: activeSession.id,
          roleTitle: activeSession.roleTitle,
          industry: activeSession.industry,
          experienceLevel: activeSession.seniority,
          interviewType: activeSession.interviewType,
          difficulty: activeSession.difficulty,
          locale: activeSession.locale,
          transcript: finalTurns,
        });
        setEntitlements(fbRes.entitlements);
        const completedSession: InterviewSession = {
          ...activeSession,
          turns: finalTurns,
          status: 'completed',
          feedback: fbRes.feedback,
          saved: true,
        };
        setActiveSession(completedSession);
        await saveInterviewSession(completedSession);
      } else {
        const nextTurn: InterviewTurn = {
          id: `turn-i-${Date.now()}`,
          speaker: 'interviewer',
          modality: 'text',
          content: `${answerRes.acknowledgement}\n\n${answerRes.nextQuestion}`,
          questionCategory: answerRes.questionCategory,
          focusArea: answerRes.focusArea,
          timestamp: new Date().toISOString(),
        };
        setActiveSession({
          ...activeSession,
          turns: [...turnsWithEval, nextTurn],
        });
        setCurrentQuestionNumber((n) => n + 1);
      }
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      if (payload?.entitlements) setEntitlements(payload.entitlements);
      setErrorMsg(payload?.error || 'Unable to reach AI Interview coach. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSession = () => {
    setActiveSession(null);
    setAnswerDraft('');
    setActiveHint(null);
    setErrorMsg('');
    pushToast('Mock interview cancelled without saving.', 'neutral');
  };

  const handleExportSession = (session: InterviewSession) => {
    const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hirehive-interview-${session.roleId}-${session.createdAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFlagSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagReason.trim()) return;
    const target = activeSession || savedInterviews.find((s) => s.id === viewingHistoryId);
    submitModerationReport({
      targetType: 'ai-feedback',
      targetId: target?.id || 'interview-studio',
      targetTitle: `AI Interview Feedback (${target?.roleTitle || 'General'})`,
      reason: flagReason.trim(),
    });
    setFlagModalOpen(false);
    setFlagReason('');
  };

  const displayedHistorySession = savedInterviews.find((s) => s.id === viewingHistoryId);
  const sessionToRender = activeSession || displayedHistorySession;

  return (
    <div className="space-y-6">
      {/* Header & Safety Notice */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{t.interview.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{t.interview.subtitle}</p>
          </div>
          {profile.signedIn && entitlements ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-xs font-mono-nums px-3 py-1.5 rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                {entitlements.plan.name}: {entitlements.remaining.interviewSessions} interviews · {entitlements.remaining.aiHints} hints left
              </div>
              {entitlements.remaining.interviewSessions <= 0 && (
                <button
                  type="button"
                  onClick={() => navigate('billing')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Upgrade Plan</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="text-xs font-semibold px-3.5 py-2 rounded-lg border border-[#D8D0C5] dark:border-slate-700 hover:border-[#C2410C] text-slate-800 dark:text-slate-200 self-start sm:self-center"
            >
              Sign in for Live AI Interviews
            </button>
          )}
        </div>

        <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
          <span>
            {t.interview.guardrailNotice} AI scores never guarantee employment or represent an actual employer&apos;s hiring assessment. {t.common.aiGeneratedLabel}
          </span>
        </div>
      </section>

      {/* Active Session or Setup */}
      {!sessionToRender ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Setup Form */}
          <section className="lg:col-span-7 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Configure One-on-One Mock Interview
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="int-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Target Role (Technical & Non-Technical)
                </label>
                <select
                  id="int-role"
                  value={roleId}
                  onChange={(e) => setRoleId(e.target.value)}
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {ROLE_PROFILES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.familyLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="int-industry" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Industry Context
                </label>
                <select
                  id="int-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {INDUSTRY_OPTIONS.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="int-seniority" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Experience Level
                </label>
                <select
                  id="int-seniority"
                  value={seniority}
                  onChange={(e) => setSeniority(e.target.value as SeniorityLevel)}
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="Student / Intern">Student / Intern</option>
                  <option value="Fresher (0 yrs)">Fresher (0 yrs)</option>
                  <option value="Junior (1-2 yrs)">Junior (1–2 yrs)</option>
                  <option value="Mid-level (2-4 yrs)">Mid-level (2–4 yrs)</option>
                </select>
              </div>

              <div>
                <label htmlFor="int-type" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Interview Type
                </label>
                <select
                  id="int-type"
                  value={interviewType}
                  onChange={(e) => setInterviewType(e.target.value as InterviewType)}
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="Mixed">Mixed (Technical + Behavioral + Situational)</option>
                  <option value="Technical">Technical / Practical</option>
                  <option value="Behavioral">Behavioral (STAR)</option>
                  <option value="Situational">Situational / Judgment</option>
                  <option value="Role-specific">Role-specific</option>
                  <option value="HR">HR & Readiness</option>
                  <option value="Case">Case / Scenario</option>
                </select>
              </div>

              <div>
                <label htmlFor="int-diff" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Difficulty Level
                </label>
                <select
                  id="int-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as InterviewDifficulty)}
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="Foundation">Foundation</option>
                  <option value="Standard">Standard</option>
                  <option value="Challenging">Challenging</option>
                </select>
              </div>

              <div>
                <label htmlFor="int-duration" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Interview Duration
                </label>
                <select
                  id="int-duration"
                  value={durationMinutes}
                  onChange={(e) => handleDurationChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {DURATION_PRESETS.map((preset) => (
                    <option key={preset.minutes} value={preset.minutes}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#EFEAE2] dark:border-slate-800">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeApprovedProfile}
                  onChange={(e) => setIncludeApprovedProfile(e.target.checked)}
                  className="mt-0.5 accent-[#C2410C]"
                />
                <span>
                  Just-in-time consent: include my portfolio skills/projects and education ({profile.education || 'not set'}) to tailor follow-up questions.
                </span>
              </label>

              <div>
                <label htmlFor="int-context" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Optional manual skills or project summary (avoid personal contact info)
                </label>
                <textarea
                  id="int-context"
                  rows={2}
                  value={manualContext}
                  onChange={(e) => setManualContext(e.target.value)}
                  placeholder="e.g., Built a customer churn notebook in Python; led college digital campaign."
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={startLiveAiSession}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-sm font-semibold min-h-[44px]"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquare className="w-4 h-4" />}
                <span>{loading ? t.common.loading : t.interview.startSession}</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={startOfflineDemoSession}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-[#F3EFE8] dark:hover:bg-slate-800 text-xs font-semibold min-h-[44px]"
              >
                <span>{t.interview.offlineDemoBtn}</span>
              </button>
            </div>

            {!aiConfigured && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Server Gemini API key is not active right now — use Offline Demo Mode immediately to test the full flow.
              </p>
            )}
          </section>

          {/* Saved History */}
          <section className="lg:col-span-5 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Saved Interview History ({savedInterviews.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Completed live interviews save automatically to your account; export or delete any record anytime.
            </p>

            {savedInterviews.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[#E5DFD5] dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                No saved mock interviews yet. Complete a session to review your scorecard and 7-day study plan.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {savedInterviews.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate flex items-center gap-2">
                        <span className="truncate">{item.roleTitle}</span>
                        {typeof item.feedback?.overallScore === 'number' && (
                          <span className="text-xs font-mono-nums font-bold text-[#C2410C] dark:text-orange-400 shrink-0">
                            {item.feedback.overallScore}/100
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.interviewType} · {item.industry} ·{' '}
                        <span className="font-mono-nums">{item.createdAt.slice(0, 10)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingHistoryId(item.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
                      >
                        Review
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteInterviewSession(item.id)}
                        aria-label={`Delete ${item.roleTitle} interview`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Live Conversation or Completed Scorecard */
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <strong className="text-slate-900 dark:text-white">{sessionToRender.roleTitle}</strong> ·{' '}
              {sessionToRender.industry} · {sessionToRender.seniority} · {sessionToRender.interviewType} ·{' '}
              {sessionToRender.mode === 'live-ai' ? 'Adaptive AI Interview' : 'Offline Demo Mode'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeSession && activeSession.status === 'in-progress' && (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleFinishAndEvaluate()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C2410C]/40 bg-[#C2410C]/10 text-[#C2410C] dark:text-orange-400 text-xs font-semibold"
                  >
                    <SquareCheckBig className="w-3.5 h-3.5" />
                    <span>End & Evaluate Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelSession}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                </>
              )}
              {!activeSession && viewingHistoryId && (
                <button
                  type="button"
                  onClick={() => setViewingHistoryId(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
                >
                  ← Back to Interview Studio
                </button>
              )}
            </div>
          </div>

          {/* Interactive Interview Room */}
          <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-4 sm:p-6 space-y-4">
            <div className="space-y-2 pb-3 border-b border-[#EFEAE2] dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {sessionToRender.status === 'in-progress'
                    ? `Question ${currentQuestionNumber} of ${sessionToRender.totalQuestions}`
                    : 'Completed Interview Transcript'}
                </span>
                <div className="flex items-center gap-3 font-mono-nums">
                  {sessionToRender.status === 'in-progress' && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTimer(secondsElapsed)} / {sessionToRender.durationMinutes}:00
                    </span>
                  )}
                  <span>Text channel (voice-ready)</span>
                </div>
              </div>
              {sessionToRender.status === 'in-progress' && (
                <div className="h-1.5 w-full rounded-full bg-[#EFEAE2] dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#C2410C] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((currentQuestionNumber / sessionToRender.totalQuestions) * 100))}%`,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
              {sessionToRender.turns.map((turn) => (
                <div key={turn.id} className="space-y-1.5">
                  <div
                    className={`p-4 rounded-xl text-sm whitespace-pre-wrap leading-relaxed ${
                      turn.speaker === 'interviewer'
                        ? 'bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 text-slate-900 dark:text-slate-100'
                        : 'bg-[#C2410C]/10 border border-[#C2410C]/20 text-slate-900 dark:text-white ml-4 sm:ml-12'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      <span>
                        {turn.speaker === 'interviewer'
                          ? `AI Interviewer${turn.questionCategory ? ` · ${turn.questionCategory}` : ''}${
                              turn.focusArea ? ` · ${turn.focusArea}` : ''
                            }`
                          : 'Your answer'}
                      </span>
                      {turn.turnEvaluation && (
                        <span className="font-mono-nums text-[#C2410C] dark:text-orange-400">
                          Turn score: {turn.turnEvaluation.turnScore}/100
                        </span>
                      )}
                    </div>
                    {turn.content}
                  </div>
                  {turn.turnEvaluation && (
                    <div className="ml-4 sm:ml-12 p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 text-xs text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-300">Quick eval: </span>
                      {turn.turnEvaluation.strengthNote}{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        · Tip: {turn.turnEvaluation.improvementTip}
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {activeHint && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs space-y-2">
                  <div className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4" />
                    <span>Coaching Hint (Does not replace your own example)</span>
                  </div>
                  <p className="text-amber-950 dark:text-amber-100 leading-relaxed">{activeHint.hint}</p>
                  {activeHint.concepts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activeHint.concepts.map((c) => (
                        <span
                          key={c}
                          className="px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {loading && (
                <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-[#C2410C]" />
                  <span>Evaluating response and adapting next question…</span>
                </div>
              )}
            </div>

            {errorMsg && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {activeSession && activeSession.status === 'in-progress' && (
              <form onSubmit={handleSubmitAnswer} className="pt-3 border-t border-[#EFEAE2] dark:border-slate-800 space-y-3">
                <label htmlFor="interview-answer-input" className="sr-only">
                  Your interview answer
                </label>
                <textarea
                  id="interview-answer-input"
                  rows={4}
                  required
                  value={answerDraft}
                  onChange={(e) => setAnswerDraft(e.target.value)}
                  placeholder="Write your response concisely using real examples from your coursework, projects, or internships…"
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3.5 text-sm"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={hintLoading || loading}
                    onClick={handleRequestHint}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#FAF8F5] dark:hover:bg-slate-800"
                  >
                    {hintLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lightbulb className="w-3.5 h-3.5 text-amber-600" />}
                    <span>Get Hint</span>
                  </button>

                  <button
                    type="submit"
                    disabled={loading || !answerDraft.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white text-xs font-semibold min-h-[42px]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t.interview.submitAnswer}</span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* 0–100 Structured Evaluation Scorecard & 7-Day Plan */}
          {sessionToRender.feedback && (
            <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EFEAE2] dark:border-slate-800">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-2xl bg-[#C2410C]/10 border border-[#C2410C]/30 flex flex-col items-center justify-center shrink-0">
                    <span className="text-xl font-display font-bold font-mono-nums text-[#C2410C] dark:text-orange-400">
                      {sessionToRender.feedback.overallScore}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">/ 100</span>
                  </div>
                  <div>
                    <div className="text-xs text-[#C2410C] dark:text-orange-400 font-semibold">
                      AI Coaching Scorecard · Never guarantees employment
                    </div>
                    <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white mt-0.5">
                      Interview Evaluation & Practice Plan
                    </h3>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeSession && !activeSession.saved && (
                    <button
                      type="button"
                      onClick={() => {
                        saveInterviewSession(activeSession);
                        setActiveSession({ ...activeSession, saved: true });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save session</span>
                    </button>
                  )}
                  {sessionToRender.saved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 px-2">
                      <CheckCircle2 className="w-4 h-4" />
                      Saved
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExportSession(sessionToRender)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlagModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{t.interview.flagFeedback}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSession(null);
                      setViewingHistoryId(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F3EFE8] dark:bg-slate-800 text-xs font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New Interview</span>
                  </button>
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {sessionToRender.feedback.overallSummary}
              </p>

              {/* 6-Dimension 0-100 Rubric */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sessionToRender.feedback.categoryScores.map((c) => (
                  <div
                    key={c.category}
                    className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{c.category}</span>
                      <span className="font-mono-nums text-xs font-bold text-[#C2410C] dark:text-orange-400">
                        {c.score}/100
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E5DFD5] dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-[#C2410C]" style={{ width: `${Math.min(100, Math.max(0, c.score))}%` }} />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{c.note}</p>
                  </div>
                ))}
              </div>

              {/* Strengths, Weaknesses, Missing Concepts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
                  <h4 className="font-display font-bold text-slate-900 dark:text-white mb-2">Strengths</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {sessionToRender.feedback.strengths.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
                  <h4 className="font-display font-bold text-slate-900 dark:text-white mb-2">Areas to Improve</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {(sessionToRender.feedback.weaknesses || []).map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-4 rounded-xl border border-[#EFEAE2] dark:border-slate-800">
                  <h4 className="font-display font-bold text-slate-900 dark:text-white mb-2">Missing Concepts</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {(sessionToRender.feedback.missingConcepts || []).map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Recommended Topics to Study */}
              {sessionToRender.feedback.recommendedTopics?.length > 0 && (
                <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#C2410C]" />
                    <span>Recommended Study Topics</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sessionToRender.feedback.recommendedTopics.map((topic) => (
                      <span
                        key={topic}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Better Sample Answers */}
              <div>
                <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-2.5">
                  Better Sample Answer Frameworks
                </h4>
                <div className="space-y-2.5">
                  {sessionToRender.feedback.betterSampleAnswers.map((ans) => (
                    <div
                      key={ans.questionTopic}
                      className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 text-xs sm:text-sm"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">{ans.questionTopic}</div>
                      <p className="text-slate-600 dark:text-slate-300 mt-1">{ans.sampleAnswer}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 7-Day Practice Plan */}
              <div>
                <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-2.5">
                  Personalised 7-Day Practice Plan
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {sessionToRender.feedback.sevenDayPlan.map((d) => (
                    <div
                      key={d.day}
                      className="p-3 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] text-xs"
                    >
                      <div className="font-mono-nums font-bold text-[#C2410C] dark:text-orange-400">Day {d.day}</div>
                      <p className="text-slate-700 dark:text-slate-300 mt-1">{d.task}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Flag Inaccurate Feedback Modal */}
      {flagModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Flag inaccurate AI feedback"
        >
          <form
            onSubmit={handleFlagSubmit}
            className="w-full max-w-md rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4"
          >
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Flag Inaccurate AI Coaching
            </h3>
            <div>
              <label htmlFor="flag-ai-reason" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Describe what seemed technically inaccurate or unfair
              </label>
              <textarea
                id="flag-ai-reason"
                required
                rows={3}
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFlagModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-xs font-semibold"
              >
                {t.common.cancel}
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold">
                Submit flag
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
