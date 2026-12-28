import React, { useState } from 'react';
import { Award, BookOpen, CheckCircle2, ChevronRight, Printer, Search, ShieldAlert } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { LearningCourse } from '../types/hirehive';

export const LearnView: React.FC = () => {
  const {
    t,
    courses,
    courseProgress,
    completeLesson,
    issueHireHiveCertificate,
    profile,
    updateProfile,
    pushToast,
  } = useAppState();

  const [trackFilter, setTrackFilter] = useState<string>('All');
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeLessonIndex, setActiveLessonIndex] = useState<number>(0);
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);
  const [quizChecked, setQuizChecked] = useState<boolean>(false);
  const [taskNoteDraft, setTaskNoteDraft] = useState<string>('');
  const [verifyCodeInput, setVerifyCodeInput] = useState<string>('');
  const [verifyResult, setVerifyResult] = useState<{
    found: boolean;
    courseTitle?: string;
    version?: string;
    learnerName?: string;
    issuedAt?: string;
    status?: string;
  } | null>(null);

  const publishedCourses = courses.filter((c) => c.status === 'published');
  const filteredCourses =
    trackFilter === 'All' ? publishedCourses : publishedCourses.filter((c) => c.track === trackFilter);

  const activeCourse: LearningCourse | undefined = publishedCourses.find((c) => c.id === activeCourseId);
  const activeLesson = activeCourse?.lessons[activeLessonIndex];
  const activeProgress = activeCourse ? courseProgress[activeCourse.id] : undefined;

  const openCourse = (course: LearningCourse) => {
    setActiveCourseId(course.id);
    setActiveLessonIndex(0);
    setSelectedQuizOption(null);
    setQuizChecked(false);
    const savedNote = courseProgress[course.id]?.taskNotes[course.lessons[0]?.id] || '';
    setTaskNoteDraft(savedNote);
  };

  const selectLesson = (idx: number) => {
    if (!activeCourse) return;
    setActiveLessonIndex(idx);
    setSelectedQuizOption(null);
    setQuizChecked(false);
    const lessonId = activeCourse.lessons[idx]?.id;
    setTaskNoteDraft(courseProgress[activeCourse.id]?.taskNotes[lessonId] || '');
  };

  const handleCheckQuizAndSave = () => {
    if (!activeCourse || !activeLesson) return;
    if (selectedQuizOption === null) {
      pushToast('Please select a quiz answer before saving.', 'error');
      return;
    }
    setQuizChecked(true);
    const passed = selectedQuizOption === activeLesson.quiz.correctIndex;
    if (passed) {
      completeLesson(activeCourse.id, activeLesson.id, true, taskNoteDraft);
    } else {
      pushToast('Review the explanation and try the quiz option again to mark this lesson complete.', 'error');
    }
  };

  const handleVerifyLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const code = verifyCodeInput.trim().toUpperCase();
    if (!code) return;
    for (const c of publishedCourses) {
      const prog = courseProgress[c.id];
      if (prog?.certificateId && prog.certificateId.toUpperCase() === code) {
        setVerifyResult({
          found: true,
          courseTitle: c.title,
          version: c.version,
          learnerName: profile.consent.publicCertificateName ? profile.displayName : 'Name withheld by learner',
          issuedAt: prog.certificateIssuedAt,
          status: 'Active — Non-accredited HireHive Completion Record',
        });
        return;
      }
    }
    setVerifyResult({ found: false });
  };

  if (activeCourse && activeLesson) {
    const completedIds = activeProgress?.completedLessonIds || [];
    const allCompleted = activeCourse.lessons.every((l) => completedIds.includes(l.id));
    const certId = activeProgress?.certificateId;

    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveCourseId(null)}
            className="px-3.5 py-2 rounded-lg border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-[#151C24] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F3EFE8]"
          >
            ← Back to course catalogue
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
            {completedIds.length}/{activeCourse.lessons.length} lessons completed · {activeCourse.version}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Lesson List */}
          <aside className="no-print lg:col-span-4 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-4 space-y-2">
            <div className="pb-2 border-b border-[#EFEAE2] dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">{activeCourse.track}</div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white mt-0.5">
                {activeCourse.title}
              </h2>
            </div>

            {activeCourse.lessons.map((lesson, idx) => {
              const done = completedIds.includes(lesson.id);
              const isCurrent = idx === activeLessonIndex;
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => selectLesson(idx)}
                  className={`w-full text-left p-3 rounded-xl border text-xs sm:text-sm transition-colors flex items-start gap-2.5 ${
                    isCurrent
                      ? 'border-[#C2410C] bg-[#C2410C]/10 text-slate-900 dark:text-white font-semibold'
                      : 'border-[#EFEAE2] dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[#FAF8F5] dark:hover:bg-slate-800/60'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      done ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                  <div>
                    <div>{lesson.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {lesson.durationMinutes} min
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Active Lesson Workspace */}
          <div className="lg:col-span-8 space-y-5">
            <article className="no-print rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-5">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Lesson {activeLessonIndex + 1} of {activeCourse.lessons.length} · {activeLesson.durationMinutes} minutes
                </div>
                <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-1">
                  {activeLesson.title}
                </h3>
                <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-2 leading-relaxed">
                  {activeLesson.summary}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Key Takeaways</h4>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                  {activeLesson.keyTakeaways.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* Practical Task */}
              <div className="space-y-2">
                <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Practical Task (Evidence)
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300">{activeLesson.practicalTask}</p>
                <label htmlFor="lesson-task-note" className="sr-only">
                  Your practical task notes
                </label>
                <textarea
                  id="lesson-task-note"
                  rows={3}
                  value={taskNoteDraft}
                  onChange={(e) => setTaskNoteDraft(e.target.value)}
                  placeholder="Write your short task response or link to your practice note here…"
                  className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Quiz */}
              <div className="pt-4 border-t border-[#EFEAE2] dark:border-slate-800 space-y-3">
                <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Quick Check Quiz
                </h4>
                <p className="text-sm text-slate-800 dark:text-slate-200">{activeLesson.quiz.question}</p>
                <div className="space-y-2">
                  {activeLesson.quiz.options.map((opt, idx) => (
                    <label
                      key={opt}
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer text-sm ${
                        selectedQuizOption === idx
                          ? 'border-[#C2410C] bg-[#C2410C]/10 text-slate-900 dark:text-white'
                          : 'border-[#EFEAE2] dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`quiz-${activeLesson.id}`}
                        checked={selectedQuizOption === idx}
                        onChange={() => {
                          setSelectedQuizOption(idx);
                          setQuizChecked(false);
                        }}
                        className="mt-1 accent-[#C2410C]"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>

                {quizChecked && selectedQuizOption !== null && (
                  <div
                    className={`p-3 rounded-xl text-xs border ${
                      selectedQuizOption === activeLesson.quiz.correctIndex
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {activeLesson.quiz.explanation}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleCheckQuizAndSave}
                    className="px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold min-h-[42px]"
                  >
                    Verify Answer & Mark Complete
                  </button>
                  {activeLessonIndex < activeCourse.lessons.length - 1 && (
                    <button
                      type="button"
                      onClick={() => selectLesson(activeLessonIndex + 1)}
                      className="px-4 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Next lesson →
                    </button>
                  )}
                </div>
              </div>
            </article>

            {/* HireHive Certificate of Completion Section */}
            <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-base font-display font-bold text-slate-900 dark:text-white">
                    Certificate of Completion — HireHive
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.learn.certificateDisclaimer}
                  </p>
                </div>
                {certId && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print / PDF</span>
                  </button>
                )}
              </div>

              <label className="no-print flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.consent.publicCertificateName}
                  onChange={(e) =>
                    updateProfile({
                      consent: { ...profile.consent, publicCertificateName: e.target.checked },
                    })
                  }
                  className="accent-[#C2410C]"
                />
                <span>Consent to display my name ({profile.displayName}) on certificate verification records</span>
              </label>

              {certId ? (
                <div className="p-6 rounded-xl border-2 border-[#C2410C]/40 bg-[#FAF8F5] dark:bg-[#0E1318] space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#C2410C] dark:text-orange-400">
                      Certificate of Completion — HireHive
                    </span>
                    <span className="font-mono-nums">ID: {certId}</span>
                  </div>
                  <div className="text-xl font-display font-bold text-slate-900 dark:text-white">
                    {profile.consent.publicCertificateName ? profile.displayName : 'Verified Learner (Name Withheld)'}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    has completed all lessons and checks for <strong>{activeCourse.title}</strong> ({activeCourse.version}).
                  </p>
                  <div className="pt-3 border-t border-[#E5DFD5] dark:border-slate-800 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span>Issued: {activeProgress?.certificateIssuedAt}</span>
                    <span>Status: Publicly Verifiable</span>
                    <span>Non-accredited completion record</span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {allCompleted
                      ? 'All lessons completed. Generate your verifiable HireHive completion record.'
                      : `Complete all ${activeCourse.lessons.length} lessons and quizzes to unlock your completion record.`}
                  </span>
                  <button
                    type="button"
                    disabled={!allCompleted}
                    onClick={() => issueHireHiveCertificate(activeCourse.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                      allCompleted
                        ? 'bg-[#C2410C] hover:bg-[#9A3412] text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Generate Certificate
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{t.learn.title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.learn.subtitle}</p>
        </div>

        <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#0E1318] border border-[#EFEAE2] dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <ShieldAlert className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
          <span>{t.learn.certificateDisclaimer}</span>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F3EFE8] dark:bg-slate-900 rounded-xl w-fit">
          {['All', 'Technical', 'Commerce / Finance', 'Business / Marketing', 'Professional Skills'].map((tr) => (
            <button
              key={tr}
              type="button"
              onClick={() => setTrackFilter(tr)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                trackFilter === tr
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {tr}
            </button>
          ))}
        </div>
      </section>

      {/* Course Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredCourses.map((course) => {
          const prog = courseProgress[course.id];
          const doneCount = prog?.completedLessonIds.length || 0;
          return (
            <article
              key={course.id}
              className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {course.track} <span aria-hidden="true">·</span> {course.level} <span aria-hidden="true">·</span>{' '}
                  {course.durationLabel}
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white mt-1.5">
                  {course.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">{course.description}</p>
                <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Prerequisites: {course.prerequisites} · {course.isFree ? 'Free access' : 'Paid'}
                </div>
              </div>

              <div className="pt-3 border-t border-[#EFEAE2] dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="text-xs font-mono-nums text-slate-600 dark:text-slate-400">
                  {doneCount}/{course.lessons.length} done {prog?.certificateId ? '· Certified' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => openCourse(course)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold min-h-[38px]"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{doneCount > 0 ? 'Continue' : 'Start course'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Public Certificate Verification Lookup */}
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-[#C2410C]" />
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Verify a HireHive Certificate of Completion
          </h3>
        </div>
        <form onSubmit={handleVerifyLookup} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
          <label htmlFor="verify-cert-id" className="sr-only">
            Certificate Verification ID
          </label>
          <input
            id="verify-cert-id"
            type="text"
            value={verifyCodeInput}
            onChange={(e) => setVerifyCodeInput(e.target.value)}
            placeholder="Enter Verification ID (e.g. HH-2026-DAT-1234)"
            className="flex-1 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3.5 py-2 text-sm font-mono-nums"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold min-h-[42px]"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Verify ID</span>
          </button>
        </form>

        {verifyResult && (
          <div className="p-3.5 rounded-xl border border-[#EFEAE2] dark:border-slate-800 bg-[#FAF8F5] dark:bg-[#0E1318] text-xs space-y-1">
            {verifyResult.found ? (
              <>
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Verified Record: {verifyResult.courseTitle} ({verifyResult.version})
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  Learner: {verifyResult.learnerName} · Issued: {verifyResult.issuedAt} · {verifyResult.status}
                </div>
              </>
            ) : (
              <div className="text-slate-600 dark:text-slate-400">
                No HireHive completion record matched that ID in your current workspace.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
