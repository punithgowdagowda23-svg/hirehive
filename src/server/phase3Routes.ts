import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import {
  clampString,
  generateCareerRecommendations,
  generateJobMatchAnalysis,
  generateProjectAssistantResponse,
  getGeminiClient,
} from './ai.ts';
import { computeUserReadiness, recordReadinessSnapshot } from './analytics.ts';
import {
  rateLimit,
  requireAdmin,
  requireAuth,
  requireEmployer,
  type AuthRequest,
} from './auth.ts';
import { getDb, withTransaction, writeAuditLog } from './db.ts';
import { consumeUserQuota, reconcileAndGetUserEntitlements } from './entitlements.ts';

function buildStudentContextSummary(userId: number): {
  summary: string;
  roleTitle: string;
  discipline: string;
  matchedSkills: string[];
  missingSkills: string[];
} {
  const db = getDb();
  const userRow = db
    .prepare(`SELECT display_name, education, discipline, target_role_id FROM users WHERE id = ?`)
    .get(userId) as Record<string, unknown> | undefined;

  const progRow = db
    .prepare(`SELECT last_roast_json, skill_gap_json, course_progress_json, saved_certs_json FROM workspace_progress WHERE user_id = ?`)
    .get(userId) as Record<string, string | null> | undefined;

  const latestRoast = progRow?.last_roast_json ? JSON.parse(progRow.last_roast_json) : null;
  const matchedSkills: string[] = Array.isArray(latestRoast?.matchedSkills) ? latestRoast.matchedSkills : [];
  const missingSkills: string[] = Array.isArray(latestRoast?.missingMustHaves) ? latestRoast.missingMustHaves : [];

  const skills = db
    .prepare(`SELECT skill_id, status FROM user_skills WHERE user_id = ?`)
    .all(userId) as { skill_id: string; status: string }[];

  const interviews = db
    .prepare(`SELECT role_title, overall_score, status FROM interview_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`)
    .all(userId) as { role_title: string; overall_score: number | null; status: string }[];

  const projects = db
    .prepare(`SELECT title, track, status, progress_percent FROM student_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 5`)
    .all(userId) as { title: string; track: string; status: string; progress_percent: number }[];

  const portfolio = db
    .prepare(`SELECT visibility, template FROM portfolios WHERE user_id = ?`)
    .get(userId) as { visibility: string; template: string } | undefined;

  const roleTitle = String(latestRoast?.roleTitle || userRow?.target_role_id || 'Target Role');
  const discipline = String(userRow?.discipline || 'software-it');

  const summary = JSON.stringify({
    education: userRow?.education || '',
    discipline,
    targetRoleId: userRow?.target_role_id || '',
    roleTitle,
    latestResumeScore: latestRoast?.totalScore ?? null,
    matchedSkills,
    missingMustHaves: missingSkills,
    trackedSkillsCount: skills.length,
    completedSkillsCount: skills.filter((s) => s.status === 'completed').length,
    recentInterviews: interviews,
    projects,
    portfolioPublished: portfolio?.visibility === 'public',
  });

  return { summary, roleTitle, discipline, matchedSkills, missingSkills };
}

function buildDeterministicRecommendations(userId: number) {
  const db = getDb();
  const ctx = buildStudentContextSummary(userId);
  const readiness = computeUserReadiness(userId);
  const recs: {
    category: string;
    title: string;
    rationale: string;
    careerGoal: string;
    nextStep: string;
    priorityRank: number;
    actionRoute: string;
    actionLabel: string;
  }[] = [];

  const resumeCat = readiness.categories.find((c) => c.key === 'resume');
  if (!resumeCat || resumeCat.score < 70) {
    recs.push({
      category: 'career-development',
      title: resumeCat?.score ? `Strengthen Resume Score (${resumeCat.score}/100)` : 'Run Your First Resume Roast',
      rationale: 'Your resume score is a primary driver of recruiter shortlisting and Job Gap accuracy.',
      careerGoal: ctx.roleTitle,
      nextStep: 'Upload your latest PDF/DOCX resume in Resume Roast and address the top 3 missing keywords.',
      priorityRank: 1,
      actionRoute: 'resume-roast',
      actionLabel: 'Open Resume Roast',
    });
  }

  if (ctx.missingSkills.length > 0) {
    recs.push({
      category: 'missing-skill',
      title: `Close Priority Skill Gap: ${ctx.missingSkills.slice(0, 2).join(', ')}`,
      rationale: `Resume analysis flagged ${ctx.missingSkills.slice(0, 3).join(', ')} as missing must-have skills for ${ctx.roleTitle}.`,
      careerGoal: ctx.roleTitle,
      nextStep: 'Mark your current proficiency and attach proof notes in Job Gap Meter.',
      priorityRank: 2,
      actionRoute: 'job-gap',
      actionLabel: 'Open Job Gap Meter',
    });
  }

  const projectCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM student_projects WHERE user_id = ?`).get(userId) as { cnt: number }
  ).cnt;
  if (projectCount === 0) {
    recs.push({
      category: 'project',
      title: 'Start a Guided Project Lab Build',
      rationale: 'Hands-on projects with measurable outcomes directly strengthen both your portfolio and technical interviews.',
      careerGoal: ctx.roleTitle,
      nextStep: 'Pick a beginner or intermediate template in AI Project Lab and complete Milestone 1.',
      priorityRank: 3,
      actionRoute: 'project-lab',
      actionLabel: 'Open Project Lab',
    });
  }

  const interviewCat = readiness.categories.find((c) => c.key === 'interview');
  if (!interviewCat || interviewCat.score < 75) {
    recs.push({
      category: 'interview-prep',
      title: `Practice ${ctx.roleTitle} Mock Interview`,
      rationale: 'Structured STAR and technical answers improve clarity and confidence under timed conditions.',
      careerGoal: ctx.roleTitle,
      nextStep: 'Complete a 5-question session in AI Interview Studio and review the 7-day practice plan.',
      priorityRank: 4,
      actionRoute: 'interview-studio',
      actionLabel: 'Open Interview Studio',
    });
  }

  const portfolioCat = readiness.categories.find((c) => c.key === 'portfolio');
  if (!portfolioCat || portfolioCat.score < 80) {
    recs.push({
      category: 'career-development',
      title: 'Publish Your Verified Portfolio',
      rationale: 'A clean public portfolio lets verified employers discover your projects and skills with your consent.',
      careerGoal: ctx.roleTitle,
      nextStep: 'Review your sections, set visibility preferences, and publish in Portfolio Builder.',
      priorityRank: 5,
      actionRoute: 'portfolio-builder',
      actionLabel: 'Open Portfolio Builder',
    });
  }

  recs.push({
    category: 'certification',
    title: 'Explore Verified Free Certifications',
    rationale: 'Official credentials from Microsoft Learn, Google Skillshop, AWS, and freeCodeCamp validate core skills.',
    careerGoal: ctx.roleTitle,
    nextStep: 'Bookmark 1-2 verified free certifications matching your track.',
    priorityRank: 6,
    actionRoute: 'certifications',
    actionLabel: 'Browse Certifications',
  });

  return recs;
}

export function createPhase3Router(): Router {
  const router = Router();

  // ---------------------------------------------------------------------------
  // Database-backed public catalogs
  // ---------------------------------------------------------------------------
  router.get('/api/catalog/courses', (_req, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM courses_catalog WHERE status = 'published' ORDER BY title ASC`)
      .all() as Record<string, unknown>[];
    res.json({
      courses: rows.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        track: String(r.track),
        level: String(r.level),
        durationLabel: String(r.duration_label),
        language: String(r.language),
        version: String(r.version),
        prerequisites: String(r.prerequisites),
        description: String(r.description),
        isFree: Boolean(r.is_free),
        status: String(r.status),
        lessons: JSON.parse(String(r.lessons_json || '[]')),
      })),
    });
  });

  router.get('/api/catalog/certifications', (_req, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM certifications_catalog WHERE is_active = 1 ORDER BY provider ASC, title ASC`)
      .all() as Record<string, unknown>[];
    res.json({
      certifications: rows.map((r) => ({
        id: String(r.id),
        provider: String(r.provider),
        title: String(r.title),
        discipline: String(r.discipline),
        difficulty: String(r.difficulty),
        estimatedDuration: String(r.estimated_duration),
        language: String(r.language),
        assessmentMethod: String(r.assessment_method),
        officialUrl: String(r.official_url),
        freeRegistration: Boolean(r.free_registration),
        freeLearning: Boolean(r.free_learning),
        freeCredential: Boolean(r.free_credential),
        freeBadgeOnly: Boolean(r.free_badge_only),
        paidExamOrCertificate: Boolean(r.paid_exam_or_certificate),
        conditionalStudentAccess: Boolean(r.conditional_student_access),
        costSummary: String(r.cost_summary),
        checkedOn: String(r.checked_on),
        nextReviewDue: String(r.next_review_due),
        verificationStatus: String(r.verification_status),
        adminNotes: String(r.admin_notes),
      })),
    });
  });

  router.get('/api/catalog/jobs', (_req, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT * FROM jobs_catalog
         WHERE status != 'Unverified'
           AND approval_status = 'approved'
         ORDER BY created_at DESC`
      )
      .all() as Record<string, unknown>[];
    res.json({
      jobs: rows.map((r) => ({
        id: String(r.id),
        role: String(r.role),
        company: String(r.company),
        familyId: String(r.family_id),
        industry: String(r.industry || ''),
        location: String(r.location),
        workMode: String(r.work_mode),
        opportunityType: String(r.opportunity_type),
        experienceLevel: String(r.experience_level),
        compensation: String(r.compensation),
        eligibility: String(r.eligibility),
        skills: JSON.parse(String(r.skills_json || '[]')),
        sourceUrl: String(r.source_url),
        sourceName: String(r.source_name),
        checkedOn: String(r.checked_on),
        reviewDue: String(r.review_due),
        deadline: String(r.deadline),
        status: String(r.status),
        sourceType: String(r.source_type),
        employerId: r.employer_id ? Number(r.employer_id) : undefined,
        approvalStatus: String(r.approval_status),
        description: String(r.description),
      })),
    });
  });

  // ---------------------------------------------------------------------------
  // 1. Subscription Status & Cancel Aliases (Part 4.3 Spec Compliance)
  // ---------------------------------------------------------------------------
  router.get('/api/subscriptions/status', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    res.json({ entitlements: reconcileAndGetUserEntitlements(user.id) });
  });

  router.post('/api/subscriptions/cancel', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const immediate = Boolean(req.body?.immediate);
    const db = getDb();
    const nowIso = new Date().toISOString();

    if (immediate) {
      db.prepare(
        `UPDATE user_subscriptions SET status = 'cancelled', cancelled_at = ?, expires_at = ?, updated_at = ?
         WHERE user_id = ? AND status = 'active'`
      ).run(nowIso, nowIso, nowIso, user.id);
      writeAuditLog(user.email, 'Cancelled paid subscription immediately', `user:${user.uid}`);
    } else {
      db.prepare(
        `UPDATE user_subscriptions SET status = 'cancelled', cancelled_at = ?, auto_renew = 0, updated_at = ?
         WHERE user_id = ? AND status = 'active'`
      ).run(nowIso, nowIso, user.id);
      writeAuditLog(user.email, 'Cancelled subscription auto-renewal', `user:${user.uid}`);
    }

    res.json({ entitlements: reconcileAndGetUserEntitlements(user.id) });
  });

  // ---------------------------------------------------------------------------
  // 2. Resume Analysis Persistence & Skill Sync
  // ---------------------------------------------------------------------------
  router.post('/api/resumes/analyze', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const roast = req.body?.roast;
    if (!roast || typeof roast !== 'object') {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Resume analysis payload required.' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const id = `roast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    db.prepare(
      `INSERT INTO resume_analyses
        (id, user_id, resume_id, role_id, role_title, total_score, criteria_json, matched_skills_json, missing_skills_json, top_fixes_json, analyzed_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      clampString(roast.roleId, 60) || user.targetRoleId,
      clampString(roast.roleTitle, 120) || 'Target Role',
      Math.min(100, Math.max(0, Number(roast.totalScore) || 0)),
      JSON.stringify(Array.isArray(roast.criteria) ? roast.criteria : []),
      JSON.stringify(Array.isArray(roast.matchedSkills) ? roast.matchedSkills : []),
      JSON.stringify(Array.isArray(roast.missingMustHaves) ? roast.missingMustHaves : []),
      JSON.stringify(Array.isArray(roast.topFixes) ? roast.topFixes : []),
      String(roast.analyzedAt || nowIso)
    );

    const snapshot = recordReadinessSnapshot(user.id);
    res.status(201).json({ id, snapshot });
  });

  // ---------------------------------------------------------------------------
  // 3. Advanced Student Analytics (Real DB Records Only)
  // ---------------------------------------------------------------------------
  router.get('/api/analytics/overview', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    const readiness = computeUserReadiness(user.id);

    const snapshots = db
      .prepare(
        `SELECT id, overall_score, resume_score, skill_score, interview_score, portfolio_score, learning_score, project_score, recorded_at
         FROM readiness_snapshots WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 30`
      )
      .all(user.id)
      .map((r: Record<string, unknown>) => ({
        id: Number(r.id),
        overallScore: Number(r.overall_score),
        resumeScore: Number(r.resume_score),
        skillScore: Number(r.skill_score),
        interviewScore: Number(r.interview_score),
        portfolioScore: Number(r.portfolio_score),
        learningScore: Number(r.learning_score),
        projectScore: Number(r.project_score),
        recordedAt: String(r.recorded_at),
      }));

    const resumeHistory = db
      .prepare(`SELECT id, role_title, total_score, analyzed_at FROM resume_analyses WHERE user_id = ? ORDER BY analyzed_at DESC LIMIT 12`)
      .all(user.id);

    const interviewHistory = db
      .prepare(`SELECT id, role_title, overall_score, interview_type, created_at FROM interview_sessions WHERE user_id = ? AND status = 'completed' ORDER BY created_at DESC LIMIT 12`)
      .all(user.id);

    const applicationStats = db
      .prepare(`SELECT status, COUNT(*) as count FROM job_applications WHERE user_id = ? GROUP BY status`)
      .all(user.id);

    const projectStats = db
      .prepare(`SELECT status, COUNT(*) as count FROM student_projects WHERE user_id = ? GROUP BY status`)
      .all(user.id);

    res.json({
      readiness,
      snapshots,
      resumeHistory,
      interviewHistory,
      applicationStats,
      projectStats,
    });
  });

  router.post('/api/analytics/snapshot', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const snapshot = recordReadinessSnapshot(user.id);
    res.status(201).json({ snapshot });
  });

  // ---------------------------------------------------------------------------
  // 4. Advanced AI Career Recommendations
  // ---------------------------------------------------------------------------
  router.get('/api/recommendations', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    let rows = db
      .prepare(`SELECT * FROM career_recommendations WHERE user_id = ? AND status != 'irrelevant' ORDER BY priority_rank ASC, created_at DESC`)
      .all(user.id) as Record<string, unknown>[];

    if (rows.length === 0) {
      const defaults = buildDeterministicRecommendations(user.id);
      const nowIso = new Date().toISOString();
      const stmt = db.prepare(`
        INSERT INTO career_recommendations
          (id, user_id, category, title, rationale, career_goal, next_step, priority_rank, action_route, action_label, status, source, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'deterministic', ?, ?)
      `);
      for (const rec of defaults) {
        stmt.run(
          `rec-${crypto.randomUUID().slice(0, 8)}`,
          user.id,
          rec.category,
          rec.title,
          rec.rationale,
          rec.careerGoal,
          rec.nextStep,
          rec.priorityRank,
          rec.actionRoute,
          rec.actionLabel,
          nowIso,
          nowIso
        );
      }
      rows = db
        .prepare(`SELECT * FROM career_recommendations WHERE user_id = ? AND status != 'irrelevant' ORDER BY priority_rank ASC`)
        .all(user.id) as Record<string, unknown>[];
    }

    res.json({
      recommendations: rows.map((r) => ({
        id: String(r.id),
        category: String(r.category),
        title: String(r.title),
        rationale: String(r.rationale),
        careerGoal: String(r.career_goal || ''),
        nextStep: String(r.next_step || ''),
        priorityRank: Number(r.priority_rank),
        actionRoute: String(r.action_route),
        actionLabel: String(r.action_label),
        status: String(r.status),
        source: String(r.source),
        createdAt: String(r.created_at),
      })),
    });
  });

  router.post('/api/recommendations/generate', requireAuth, rateLimit(15, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const ai = getGeminiClient();
    const db = getDb();
    const nowIso = new Date().toISOString();

    let items = buildDeterministicRecommendations(user.id);
    let source: 'ai' | 'deterministic' = 'deterministic';

    if (ai) {
      const quota = consumeUserQuota(user.id, 'career_recommendations');
      if (!quota.allowed) {
        res.status(402).json({
          code: 'QUOTA_EXCEEDED',
          error: `Monthly AI Career Recommendation limit reached (${quota.limit}).`,
          entitlements: quota.snapshot,
        });
        return;
      }
      try {
        const ctx = buildStudentContextSummary(user.id);
        const generated = await generateCareerRecommendations(ai, {
          locale: user.locale,
          contextSummary: ctx.summary,
        });
        if (Array.isArray(generated?.recommendations) && generated.recommendations.length > 0) {
          items = generated.recommendations.slice(0, 8);
          source = 'ai';
        }
      } catch (err) {
        console.error('AI recommendation generation fallback:', err);
      }
    }

    withTransaction((tx) => {
      tx.prepare(`DELETE FROM career_recommendations WHERE user_id = ? AND status = 'active'`).run(user.id);
      const stmt = tx.prepare(`
        INSERT INTO career_recommendations
          (id, user_id, category, title, rationale, career_goal, next_step, priority_rank, action_route, action_label, status, source, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
      `);
      items.forEach((rec, idx) => {
        stmt.run(
          `rec-${crypto.randomUUID().slice(0, 8)}`,
          user.id,
          clampString(rec.category, 40) || 'career-development',
          clampString(rec.title, 160),
          clampString(rec.rationale, 500),
          clampString(rec.careerGoal, 140),
          clampString(rec.nextStep, 300),
          Number(rec.priorityRank) || idx + 1,
          clampString(rec.actionRoute, 40) || 'dashboard',
          clampString(rec.actionLabel, 60) || 'Open',
          source,
          nowIso,
          nowIso
        );
      });
    });

    const rows = db
      .prepare(`SELECT * FROM career_recommendations WHERE user_id = ? AND status != 'irrelevant' ORDER BY priority_rank ASC`)
      .all(user.id) as Record<string, unknown>[];

    res.json({
      source,
      entitlements: reconcileAndGetUserEntitlements(user.id),
      recommendations: rows.map((r) => ({
        id: String(r.id),
        category: String(r.category),
        title: String(r.title),
        rationale: String(r.rationale),
        careerGoal: String(r.career_goal || ''),
        nextStep: String(r.next_step || ''),
        priorityRank: Number(r.priority_rank),
        actionRoute: String(r.action_route),
        actionLabel: String(r.action_label),
        status: String(r.status),
        source: String(r.source),
        createdAt: String(r.created_at),
      })),
    });
  });

  router.patch('/api/recommendations/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const id = clampString(String(req.params.id || ''), 80);
    const status = clampString(req.body?.status, 30);
    if (!['active', 'saved', 'completed', 'irrelevant'].includes(status)) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Invalid recommendation status.' });
      return;
    }
    const db = getDb();
    db.prepare(`UPDATE career_recommendations SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?`).run(
      status,
      new Date().toISOString(),
      id,
      user.id
    );
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 5. Job Applications & AI Job Matching
  // ---------------------------------------------------------------------------
  router.get('/api/jobs/employer-listings', (_req, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM jobs_catalog WHERE source_type = 'employer' AND approval_status = 'approved' AND status = 'Verified' ORDER BY created_at DESC`)
      .all() as Record<string, unknown>[];
    res.json({
      jobs: rows.map((r) => ({
        id: String(r.id),
        role: String(r.role),
        company: String(r.company),
        familyId: String(r.family_id),
        industry: String(r.industry || ''),
        location: String(r.location),
        workMode: String(r.work_mode),
        opportunityType: String(r.opportunity_type),
        experienceLevel: String(r.experience_level || 'Entry-level'),
        compensation: String(r.compensation || ''),
        eligibility: String(r.eligibility || ''),
        skills: JSON.parse(String(r.skills_json || '[]')),
        sourceUrl: String(r.source_url),
        sourceName: String(r.source_name),
        checkedOn: String(r.checked_on),
        reviewDue: String(r.review_due),
        deadline: String(r.deadline || ''),
        status: String(r.status),
        sourceType: 'employer',
        employerId: Number(r.employer_id),
        approvalStatus: String(r.approval_status),
        description: String(r.description || ''),
      })),
    });
  });

  router.get('/api/job-applications', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM job_applications WHERE user_id = ? ORDER BY updated_at DESC`)
      .all(user.id) as Record<string, unknown>[];
    res.json({
      applications: rows.map((r) => ({
        id: Number(r.id),
        jobId: String(r.job_id),
        status: String(r.status),
        notes: String(r.notes || ''),
        matchScore: r.match_score !== null && r.match_score !== undefined ? Number(r.match_score) : null,
        matchAnalysis: r.match_analysis_json ? JSON.parse(String(r.match_analysis_json)) : null,
        appliedAt: r.applied_at ? String(r.applied_at) : null,
        updatedAt: String(r.updated_at),
      })),
    });
  });

  router.post('/api/job-applications', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const jobId = clampString(req.body?.jobId, 80);
    const status = clampString(req.body?.status, 30) || 'saved';
    const notes = clampString(req.body?.notes, 1500);
    const validStatuses = ['saved', 'planning', 'applied', 'interview', 'assessment', 'offer', 'rejected', 'withdrawn'];
    if (!jobId || !validStatuses.includes(status)) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Valid jobId and application status are required.' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const appliedAt = status === 'applied' ? nowIso : null;

    db.prepare(
      `INSERT INTO job_applications (user_id, job_id, status, notes, applied_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, job_id) DO UPDATE SET
         status = excluded.status,
         notes = excluded.notes,
         applied_at = COALESCE(job_applications.applied_at, excluded.applied_at),
         updated_at = excluded.updated_at`
    ).run(user.id, jobId, status, notes, appliedAt, nowIso, nowIso);

    const row = db
      .prepare(`SELECT * FROM job_applications WHERE user_id = ? AND job_id = ?`)
      .get(user.id, jobId) as Record<string, unknown>;

    res.json({
      application: {
        id: Number(row.id),
        jobId: String(row.job_id),
        status: String(row.status),
        notes: String(row.notes || ''),
        matchScore: row.match_score !== null && row.match_score !== undefined ? Number(row.match_score) : null,
        matchAnalysis: row.match_analysis_json ? JSON.parse(String(row.match_analysis_json)) : null,
        appliedAt: row.applied_at ? String(row.applied_at) : null,
        updatedAt: String(row.updated_at),
      },
    });
  });

  router.post('/api/jobs/match', requireAuth, rateLimit(20, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const jobId = clampString(req.body?.jobId, 80);
    const jobTitle = clampString(req.body?.role, 120);
    const company = clampString(req.body?.company, 120);
    const jobSkills: string[] = Array.isArray(req.body?.skills) ? req.body.skills.map((s: unknown) => clampString(s, 60)).filter(Boolean) : [];
    const jobDescription = clampString(req.body?.description || req.body?.eligibility, 1500);

    if (!jobTitle || !company) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Job details required for match analysis.' });
      return;
    }

    const ctx = buildStudentContextSummary(user.id);
    const studentSkillLower = new Set(ctx.matchedSkills.map((s) => s.toLowerCase()));
    const matchingSkills = jobSkills.filter((s) => studentSkillLower.has(s.toLowerCase()));
    const missingSkills = jobSkills.filter((s) => !studentSkillLower.has(s.toLowerCase()));
    const baseScore = jobSkills.length > 0 ? Math.round((matchingSkills.length / jobSkills.length) * 100) : 50;

    let result = {
      matchScore: baseScore,
      summary: `Matched ${matchingSkills.length} of ${jobSkills.length} listed skills based on your recorded profile.`,
      matchingSkills,
      missingSkills,
      resumeSuggestions:
        missingSkills.length > 0
          ? [`Highlight concrete project or coursework evidence for ${missingSkills.slice(0, 3).join(', ')}.`]
          : ['Tailor your top resume summary bullet to mirror this role’s core deliverables.'],
      interviewPrepTips: [`Prepare 1 STAR story demonstrating ${jobSkills[0] || jobTitle} problem-solving.`],
    };

    const ai = getGeminiClient();
    if (ai) {
      try {
        const aiMatch = await generateJobMatchAnalysis(ai, {
          locale: user.locale,
          studentSummary: ctx.summary,
          jobTitle,
          company,
          jobSkills,
          jobDescription,
        });
        if (typeof aiMatch?.matchScore === 'number') {
          result = {
            matchScore: Math.min(100, Math.max(0, aiMatch.matchScore)),
            summary: String(aiMatch.summary || result.summary),
            matchingSkills: Array.isArray(aiMatch.matchingSkills) ? aiMatch.matchingSkills : matchingSkills,
            missingSkills: Array.isArray(aiMatch.missingSkills) ? aiMatch.missingSkills : missingSkills,
            resumeSuggestions: Array.isArray(aiMatch.resumeSuggestions) ? aiMatch.resumeSuggestions : result.resumeSuggestions,
            interviewPrepTips: Array.isArray(aiMatch.interviewPrepTips) ? aiMatch.interviewPrepTips : result.interviewPrepTips,
          };
        }
      } catch (err) {
        console.error('AI job match fallback:', err);
      }
    }

    if (jobId) {
      const db = getDb();
      db.prepare(
        `UPDATE job_applications SET match_score = ?, match_analysis_json = ?, updated_at = ? WHERE user_id = ? AND job_id = ?`
      ).run(result.matchScore, JSON.stringify(result), new Date().toISOString(), user.id, jobId);
    }

    res.json({ match: result });
  });

  // ---------------------------------------------------------------------------
  // 6. AI Project Lab Routes
  // ---------------------------------------------------------------------------
  function hydrateProject(db: ReturnType<typeof getDb>, row: Record<string, unknown>) {
    const milestones = db
      .prepare(`SELECT * FROM project_milestones WHERE project_id = ? ORDER BY sort_order ASC`)
      .all(String(row.id))
      .map((m: Record<string, unknown>) => ({
        id: Number(m.id),
        projectId: String(m.project_id),
        sortOrder: Number(m.sort_order),
        title: String(m.title),
        deliverable: String(m.deliverable || ''),
        completed: Boolean(m.completed),
        completedAt: m.completed_at ? String(m.completed_at) : null,
      }));

    const updates = db
      .prepare(`SELECT * FROM project_updates WHERE project_id = ? ORDER BY created_at DESC LIMIT 20`)
      .all(String(row.id))
      .map((u: Record<string, unknown>) => ({
        id: Number(u.id),
        projectId: String(u.project_id),
        kind: String(u.kind),
        promptText: String(u.prompt_text || ''),
        content: String(u.content),
        createdAt: String(u.created_at),
      }));

    return {
      id: String(row.id),
      templateId: row.template_id ? String(row.template_id) : null,
      track: String(row.track),
      title: String(row.title),
      difficulty: String(row.difficulty),
      problemStatement: String(row.problem_statement || ''),
      objective: String(row.objective || ''),
      requiredSkills: JSON.parse(String(row.required_skills_json || '[]')),
      recommendedStack: JSON.parse(String(row.recommended_stack_json || '[]')),
      expectedOutput: String(row.expected_output || ''),
      estimatedHours: Number(row.estimated_hours || 12),
      testingRequirements: JSON.parse(String(row.testing_requirements_json || '[]')),
      portfolioGuidance: String(row.portfolio_guidance || ''),
      status: String(row.status),
      progressPercent: Number(row.progress_percent || 0),
      githubOrEvidenceUrl: String(row.github_or_evidence_url || ''),
      demoUrl: String(row.demo_url || ''),
      evidenceNotes: String(row.evidence_notes || ''),
      generatedDocs: String(row.generated_docs || ''),
      portfolioDescription: String(row.portfolio_description || ''),
      exportedToPortfolio: Boolean(row.exported_to_portfolio),
      showcasePublicly: Boolean(row.showcase_publicly),
      milestones,
      updates,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  router.get('/api/projects', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM student_projects WHERE user_id = ? ORDER BY updated_at DESC`)
      .all(user.id) as Record<string, unknown>[];
    res.json({ projects: rows.map((r) => hydrateProject(db, r)) });
  });

  router.post('/api/projects', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const title = clampString(req.body?.title, 140);
    const track = clampString(req.body?.track, 60) || 'Web Development';
    if (!title) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Project title is required.' });
      return;
    }

    const db = getDb();
    const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const milestones: { title: string; deliverable?: string }[] = Array.isArray(req.body?.milestones) && req.body.milestones.length > 0
      ? req.body.milestones
      : [
          { title: 'Scope & Architecture Setup', deliverable: 'Repo + problem statement documented' },
          { title: 'Core Implementation', deliverable: 'Working prototype with core features' },
          { title: 'Testing & Documentation', deliverable: 'README + verification evidence' },
        ];

    withTransaction((tx) => {
      tx.prepare(
        `INSERT INTO student_projects
          (id, user_id, template_id, track, title, difficulty, problem_statement, objective, required_skills_json, recommended_stack_json, expected_output, estimated_hours, testing_requirements_json, portfolio_guidance, status, progress_percent, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`
      ).run(
        id,
        user.id,
        req.body?.templateId ? clampString(req.body.templateId, 80) : null,
        track,
        title,
        clampString(req.body?.difficulty, 30) || 'Beginner',
        clampString(req.body?.problemStatement, 1000),
        clampString(req.body?.objective, 800),
        JSON.stringify(Array.isArray(req.body?.requiredSkills) ? req.body.requiredSkills : []),
        JSON.stringify(Array.isArray(req.body?.recommendedStack) ? req.body.recommendedStack : []),
        clampString(req.body?.expectedOutput, 600),
        Math.max(1, Number(req.body?.estimatedHours) || 12),
        JSON.stringify(Array.isArray(req.body?.testingRequirements) ? req.body.testingRequirements : []),
        clampString(req.body?.portfolioGuidance, 600),
        nowIso,
        nowIso
      );

      const mStmt = tx.prepare(
        `INSERT INTO project_milestones (project_id, sort_order, title, deliverable, completed) VALUES (?, ?, ?, ?, 0)`
      );
      milestones.forEach((m, idx) => {
        mStmt.run(id, idx + 1, clampString(m.title, 160), clampString(m.deliverable || '', 240));
      });
    });

    recordReadinessSnapshot(user.id);
    const row = db.prepare(`SELECT * FROM student_projects WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ project: hydrateProject(db, row) });
  });

  router.patch('/api/projects/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const id = clampString(String(req.params.id || ''), 80);
    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM student_projects WHERE id = ? AND user_id = ?`)
      .get(id, user.id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Project not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (typeof req.body?.toggleMilestoneId === 'number') {
      const mRow = db
        .prepare(`SELECT id, completed FROM project_milestones WHERE id = ? AND project_id = ?`)
        .get(req.body.toggleMilestoneId, id) as { id: number; completed: number } | undefined;
      if (mRow) {
        const nextVal = mRow.completed ? 0 : 1;
        db.prepare(`UPDATE project_milestones SET completed = ?, completed_at = ? WHERE id = ?`).run(
          nextVal,
          nextVal ? nowIso : null,
          mRow.id
        );
      }
    }

    const allMilestones = db
      .prepare(`SELECT completed FROM project_milestones WHERE project_id = ?`)
      .all(id) as { completed: number }[];
    const computedProgress =
      allMilestones.length > 0
        ? Math.round((allMilestones.filter((m) => m.completed === 1).length / allMilestones.length) * 100)
        : Number(req.body?.progressPercent ?? existing.progress_percent);

    const nextStatus =
      req.body?.status && ['active', 'completed', 'paused'].includes(req.body.status)
        ? req.body.status
        : computedProgress === 100
          ? 'completed'
          : String(existing.status);

    db.prepare(
      `UPDATE student_projects
       SET status = ?, progress_percent = ?, github_or_evidence_url = ?, demo_url = ?, evidence_notes = ?, generated_docs = ?, portfolio_description = ?, exported_to_portfolio = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextStatus,
      computedProgress,
      req.body?.githubOrEvidenceUrl !== undefined ? clampString(req.body.githubOrEvidenceUrl, 300) : String(existing.github_or_evidence_url || ''),
      req.body?.demoUrl !== undefined ? clampString(req.body.demoUrl, 300) : String(existing.demo_url || ''),
      req.body?.evidenceNotes !== undefined ? clampString(req.body.evidenceNotes, 2000) : String(existing.evidence_notes || ''),
      req.body?.generatedDocs !== undefined ? clampString(req.body.generatedDocs, 4000) : String(existing.generated_docs || ''),
      req.body?.portfolioDescription !== undefined ? clampString(req.body.portfolioDescription, 1200) : String(existing.portfolio_description || ''),
      req.body?.exportedToPortfolio ? 1 : Number(existing.exported_to_portfolio || 0),
      nowIso,
      id,
      user.id
    );

    if (req.body?.noteText) {
      db.prepare(
        `INSERT INTO project_updates (project_id, kind, prompt_text, content, created_at) VALUES (?, 'progress', '', ?, ?)`
      ).run(id, clampString(req.body.noteText, 1200), nowIso);
    }

    // Export to portfolio if explicitly confirmed by user
    if (req.body?.exportToPortfolio === true) {
      const pRow = db.prepare(`SELECT slug, template, visibility, data_json FROM portfolios WHERE user_id = ?`).get(user.id) as
        | { slug: string; template: string; visibility: string; data_json: string }
        | undefined;
      const baseData = pRow ? JSON.parse(pRow.data_json) : {
        slug: `student-${user.id}`,
        template: 'minimal-professional',
        published: false,
        displayName: user.displayName,
        projects: [],
      };
      const projectsList: Record<string, unknown>[] = Array.isArray(baseData.projects) ? baseData.projects : [];
      if (!projectsList.some((p) => p.id === id)) {
        projectsList.push({
          id,
          title: String(existing.title),
          roleOrContext: String(existing.track),
          tools: JSON.parse(String(existing.recommended_stack_json || '[]')).join(', '),
          summary: String(req.body?.portfolioDescription || existing.portfolio_description || existing.objective),
          outcome: String(existing.expected_output),
          url: String(req.body?.githubOrEvidenceUrl || existing.github_or_evidence_url || ''),
        });
      }
      baseData.projects = projectsList;
      baseData.updatedAt = nowIso;
      db.prepare(
        `INSERT INTO portfolios (user_id, slug, template, visibility, data_json, updated_at)
         VALUES (?, ?, ?, 'private', ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
      ).run(user.id, baseData.slug || `student-${user.id}`, baseData.template || 'minimal-professional', JSON.stringify(baseData), nowIso);
      db.prepare(`UPDATE student_projects SET exported_to_portfolio = 1 WHERE id = ?`).run(id);
    }

    recordReadinessSnapshot(user.id);
    const updatedRow = db.prepare(`SELECT * FROM student_projects WHERE id = ?`).get(id) as Record<string, unknown>;
    res.json({ project: hydrateProject(db, updatedRow) });
  });

  router.delete('/api/projects/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const id = clampString(String(req.params.id || ''), 80);
    const db = getDb();
    db.prepare(`DELETE FROM student_projects WHERE id = ? AND user_id = ?`).run(id, user.id);
    res.json({ ok: true });
  });

  router.post('/api/projects/:id/assistant', requireAuth, rateLimit(25, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const id = clampString(String(req.params.id || ''), 80);
    const mode = ['explain', 'architecture', 'debug', 'readme', 'interview-pitch'].includes(req.body?.mode)
      ? req.body.mode
      : 'explain';
    const userPrompt = clampString(req.body?.prompt, 2500);
    if (!userPrompt) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Please enter a question or code snippet for the Project Assistant.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM student_projects WHERE id = ? AND user_id = ?`)
      .get(id, user.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Project not found.' });
      return;
    }

    const ai = getGeminiClient();
    let reply = '';
    let actionItems: string[] = [];

    if (ai) {
      const quota = consumeUserQuota(user.id, 'project_ai');
      if (!quota.allowed) {
        res.status(402).json({
          code: 'QUOTA_EXCEEDED',
          error: `Monthly AI Project Assistant limit reached (${quota.limit}).`,
          entitlements: quota.snapshot,
        });
        return;
      }
      try {
        const aiRes = await generateProjectAssistantResponse(ai, {
          locale: user.locale,
          projectTitle: String(row.title),
          track: String(row.track),
          objective: String(row.objective || row.problem_statement),
          stack: JSON.parse(String(row.recommended_stack_json || '[]')),
          mode,
          userPrompt,
        });
        reply = String(aiRes.reply || '');
        actionItems = Array.isArray(aiRes.actionItems) ? aiRes.actionItems : [];
      } catch (err) {
        console.error('Project AI assistant error:', err);
      }
    }

    if (!reply) {
      reply = `Offline Mentor Guide (${mode}) for "${String(row.title)}": Focus on breaking "${userPrompt.slice(0, 120)}" into a testable input-process-output step, document your assumptions in your README, and verify edge cases before marking the milestone complete.`;
      actionItems = ['Define expected inputs & outputs', 'Verify one working test case', 'Log progress in your project notes'];
    }

    const nowIso = new Date().toISOString();
    const formattedContent = actionItems.length > 0 ? `${reply}\n\nNext steps:\n- ${actionItems.join('\n- ')}` : reply;
    db.prepare(
      `INSERT INTO project_updates (project_id, kind, prompt_text, content, created_at) VALUES (?, 'ai-assistant', ?, ?, ?)`
    ).run(id, `[${mode}] ${userPrompt}`, formattedContent, nowIso);

    const updatedRow = db.prepare(`SELECT * FROM student_projects WHERE id = ?`).get(id) as Record<string, unknown>;
    res.json({
      reply: formattedContent,
      project: hydrateProject(db, updatedRow),
      entitlements: reconcileAndGetUserEntitlements(user.id),
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Employer Platform Routes (Verification & Consent-Gated)
  // ---------------------------------------------------------------------------
  router.post('/api/employer/register', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const organizationName = clampString(req.body?.organizationName, 120);
    const officialWebsite = clampString(req.body?.officialWebsite, 200);
    const businessEmail = clampString(req.body?.businessEmail || user.email, 120).toLowerCase();
    const industry = clampString(req.body?.industry, 80);
    const description = clampString(req.body?.description, 1000);
    const contactInfo = clampString(req.body?.contactInfo, 240);
    const verificationNotes = clampString(req.body?.verificationNotes, 500);

    if (!organizationName || !businessEmail) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Organization name and official business email are required.' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    withTransaction((tx) => {
      if (user.role === 'student') {
        tx.prepare(`UPDATE users SET role = 'employer', updated_at = ? WHERE id = ?`).run(nowIso, user.id);
      }
      tx.prepare(
        `INSERT INTO employers
          (user_id, organization_name, official_website, business_email, industry, description, contact_info, verification_notes, verification_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           organization_name = excluded.organization_name,
           official_website = excluded.official_website,
           business_email = excluded.business_email,
           industry = excluded.industry,
           description = excluded.description,
           contact_info = excluded.contact_info,
           verification_notes = excluded.verification_notes,
           updated_at = excluded.updated_at`
      ).run(user.id, organizationName, officialWebsite, businessEmail, industry, description, contactInfo, verificationNotes, nowIso, nowIso);
    });

    writeAuditLog(user.email, 'Submitted employer verification profile', organizationName);
    const empRow = db.prepare(`SELECT * FROM employers WHERE user_id = ?`).get(user.id);
    res.json({ employer: empRow });
  });

  router.get('/api/employer/overview', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    const employer = db.prepare(`SELECT * FROM employers WHERE user_id = ?`).get(user.id) as Record<string, unknown> | undefined;
    const postedJobs = db
      .prepare(`SELECT * FROM jobs_catalog WHERE employer_id = ? ORDER BY created_at DESC`)
      .all(user.id);
    const savedCandidates = db
      .prepare(`SELECT * FROM employer_saved_candidates WHERE employer_user_id = ? ORDER BY created_at DESC`)
      .all(user.id);
    const accessLogs = db
      .prepare(`SELECT * FROM employer_access_logs WHERE employer_user_id = ? ORDER BY created_at DESC LIMIT 30`)
      .all(user.id);

    res.json({ employer: employer || null, postedJobs, savedCandidates, accessLogs });
  });

  router.post('/api/employer/jobs', requireEmployer, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    const emp = db.prepare(`SELECT * FROM employers WHERE user_id = ?`).get(user.id) as Record<string, unknown> | undefined;
    if (!emp || emp.verification_status !== 'verified') {
      res.status(403).json({
        code: 'EMPLOYER_NOT_VERIFIED',
        error: 'Employer verification is required before posting live jobs or internships.',
      });
      return;
    }

    const role = clampString(req.body?.role, 120);
    const location = clampString(req.body?.location, 100);
    const workMode = ['On-site', 'Hybrid', 'Remote'].includes(req.body?.workMode) ? req.body.workMode : 'Hybrid';
    const opportunityType = ['Internship', 'Graduate Role', 'Entry-level', 'Full-time'].includes(req.body?.opportunityType)
      ? req.body.opportunityType
      : 'Internship';
    const familyId = clampString(req.body?.familyId, 60) || 'software-it';
    const skills = Array.isArray(req.body?.skills) ? req.body.skills.map((s: unknown) => clampString(s, 50)).filter(Boolean) : [];
    const description = clampString(req.body?.description, 2000);
    const compensation = clampString(req.body?.compensation, 80);
    const eligibility = clampString(req.body?.eligibility, 240) || 'Open to eligible students & graduates';

    if (!role || !location) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Role title and location are required.' });
      return;
    }

    const id = `emp-job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);

    db.prepare(
      `INSERT INTO jobs_catalog
        (id, role, company, family_id, industry, location, work_mode, opportunity_type, experience_level, compensation, eligibility, skills_json, source_url, source_name, checked_on, review_due, deadline, status, source_type, employer_id, approval_status, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'Verified', 'employer', ?, 'approved', ?, ?, ?)`
    ).run(
      id,
      role,
      String(emp.organization_name),
      familyId,
      String(emp.industry || 'General'),
      location,
      workMode,
      opportunityType,
      clampString(req.body?.experienceLevel, 60) || 'Fresher / Entry-level',
      compensation,
      eligibility,
      JSON.stringify(skills),
      String(emp.official_website || ''),
      String(emp.organization_name),
      today,
      today,
      user.id,
      description,
      nowIso,
      nowIso
    );

    writeAuditLog(user.email, `Posted employer job: ${role}`, id);
    res.status(201).json({ id });
  });

  router.get('/api/employer/candidates', requireEmployer, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    const emp = db.prepare(`SELECT verification_status FROM employers WHERE user_id = ?`).get(user.id) as { verification_status?: string } | undefined;
    if (!emp || emp.verification_status !== 'verified') {
      res.status(403).json({
        code: 'EMPLOYER_NOT_VERIFIED',
        error: 'Verified employer status is required to browse consented candidate portfolios.',
      });
      return;
    }

    const rows = db
      .prepare(`SELECT slug, template, data_json, updated_at FROM portfolios WHERE visibility = 'public' ORDER BY updated_at DESC LIMIT 60`)
      .all() as Record<string, unknown>[];

    const candidates = [];
    for (const r of rows) {
      try {
        const d = JSON.parse(String(r.data_json || '{}'));
        if (d.employerDiscoverable === false) continue; // Respect student consent
        const vis = d.visibility || {};
        candidates.push({
          slug: String(r.slug),
          displayName: String(d.displayName || 'HireHive Candidate'),
          headline: String(d.headline || ''),
          about: vis.about ? String(d.about || '') : '',
          skillsText: vis.skills ? String(d.skillsText || '') : '',
          skillCategories: vis.skills && Array.isArray(d.skillCategories) ? d.skillCategories : [],
          educationText: vis.education ? String(d.educationText || '') : '',
          projects: vis.projects && Array.isArray(d.projects) ? d.projects : [],
          linkedInUrl: String(d.linkedInUrl || ''),
          githubOrWorkUrl: String(d.githubOrWorkUrl || ''),
          websiteUrl: String(d.websiteUrl || ''),
          contactEmail: vis.contactEmail ? String(d.contactEmail || '') : '',
          contactLocation: vis.contactLocation ? String(d.contactLocation || '') : '',
          template: String(r.template),
          updatedAt: String(r.updated_at),
        });
      } catch {
        // skip corrupt row
      }
    }

    db.prepare(
      `INSERT INTO employer_access_logs (employer_user_id, action, target_slug, metadata_json, created_at) VALUES (?, 'browse_candidates', '*', ?, ?)`
    ).run(user.id, JSON.stringify({ count: candidates.length }), new Date().toISOString());

    res.json({ candidates });
  });

  router.post('/api/employer/candidates/save', requireEmployer, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const slug = clampString(req.body?.slug, 80);
    const notes = clampString(req.body?.notes, 500);
    if (!slug) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Candidate slug required.' });
      return;
    }
    const db = getDb();
    const existing = db
      .prepare(`SELECT id FROM employer_saved_candidates WHERE employer_user_id = ? AND candidate_slug = ?`)
      .get(user.id, slug) as { id: number } | undefined;

    if (existing && req.body?.remove) {
      db.prepare(`DELETE FROM employer_saved_candidates WHERE id = ?`).run(existing.id);
      res.json({ saved: false });
      return;
    }

    db.prepare(
      `INSERT INTO employer_saved_candidates (employer_user_id, candidate_slug, notes, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(employer_user_id, candidate_slug) DO UPDATE SET notes = excluded.notes`
    ).run(user.id, slug, notes, new Date().toISOString());
    res.json({ saved: true });
  });

  // ---------------------------------------------------------------------------
  // 8. Admin Phase 3 Extensions & Notifications
  // ---------------------------------------------------------------------------
  router.get('/api/admin/users-and-employers', requireAdmin, (_req: AuthRequest, res: Response) => {
    const db = getDb();
    const users = db
      .prepare(`SELECT id, uid, email, display_name, role, discipline, target_role_id, created_at FROM users ORDER BY created_at DESC LIMIT 100`)
      .all();
    const employers = db
      .prepare(`SELECT e.*, u.email as account_email, u.display_name FROM employers e INNER JOIN users u ON u.id = e.user_id ORDER BY e.updated_at DESC`)
      .all();
    const announcements = db.prepare(`SELECT * FROM announcements ORDER BY created_at DESC LIMIT 20`).all();
    res.json({ users, employers, announcements });
  });

  router.post('/api/admin/employers/:userId/verify', requireAdmin, (req: AuthRequest, res: Response) => {
    const admin = req.authUser!;
    const targetUserId = Number(req.params.userId);
    const status = clampString(req.body?.status, 30);
    const reason = clampString(req.body?.reason, 300);
    if (!Number.isInteger(targetUserId) || !['verified', 'rejected', 'suspended', 'pending'].includes(status)) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Valid userId and verification status required.' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE employers SET verification_status = ?, reviewed_at = ?, review_reason = ?, updated_at = ? WHERE user_id = ?`
    ).run(status, nowIso, reason, nowIso, targetUserId);

    db.prepare(
      `INSERT INTO notifications (id, user_id, title, message, category, action_route, is_read, created_at)
       VALUES (?, ?, ?, ?, 'employer', 'employer-portal', 0, ?)`
    ).run(
      `notif-${Date.now()}`,
      targetUserId,
      `Employer Verification: ${status.toUpperCase()}`,
      reason || `Your employer verification status was updated to ${status}.`,
      nowIso
    );

    writeAuditLog(admin.email, `Set employer verification to ${status}`, `employer:${targetUserId}`);
    res.json({ ok: true });
  });

  router.post('/api/admin/announcements', requireAdmin, (req: AuthRequest, res: Response) => {
    const admin = req.authUser!;
    const title = clampString(req.body?.title, 140);
    const body = clampString(req.body?.body, 1000);
    const audience = ['all', 'students', 'employers'].includes(req.body?.audience) ? req.body.audience : 'all';
    if (!title || !body) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Title and announcement message are required.' });
      return;
    }
    const db = getDb();
    const id = `ann-${Date.now()}`;
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO announcements (id, title, body, audience, is_active, created_by, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)`
    ).run(id, title, body, audience, admin.email, nowIso);
    writeAuditLog(admin.email, `Published announcement: ${title}`, audience);
    res.status(201).json({ id, title, body, audience, createdAt: nowIso });
  });

  router.get('/api/announcements', (_req, res: Response) => {
    const db = getDb();
    const announcements = db.prepare(`SELECT id, title, body, audience, created_at FROM announcements WHERE is_active = 1 ORDER BY created_at DESC LIMIT 10`).all();
    res.json({ announcements });
  });

  return router;
}
