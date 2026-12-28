import { getDb } from './db.ts';

export interface ReadinessCategoryDetail {
  key: 'resume' | 'skill' | 'interview' | 'portfolio' | 'learning' | 'project';
  label: string;
  score: number;
  formulaExplanation: string;
  evidenceSummary: string;
}

export interface ReadinessMetrics {
  overallScore: number;
  categories: ReadinessCategoryDetail[];
  disclaimer: string;
  calculatedAt: string;
}

export interface ReadinessSnapshotDTO {
  id: number;
  overallScore: number;
  resumeScore: number;
  skillScore: number;
  interviewScore: number;
  portfolioScore: number;
  learningScore: number;
  projectScore: number;
  recordedAt: string;
}

export function computeUserReadiness(userId: number): ReadinessMetrics {
  const db = getDb();

  // 1. Resume score (latest analysis or workspace_progress)
  const latestAnalysis = db
    .prepare(`SELECT total_score, role_title, analyzed_at FROM resume_analyses WHERE user_id = ? ORDER BY analyzed_at DESC LIMIT 1`)
    .get(userId) as { total_score?: number; role_title?: string } | undefined;

  const progRow = db
    .prepare(`SELECT last_roast_json, skill_gap_json, course_progress_json, saved_certs_json FROM workspace_progress WHERE user_id = ?`)
    .get(userId) as Record<string, string | null> | undefined;

  let resumeScore = 0;
  let resumeSummary = 'No resume scan recorded yet';
  if (latestAnalysis && typeof latestAnalysis.total_score === 'number') {
    resumeScore = Math.min(100, Math.max(0, Number(latestAnalysis.total_score)));
    resumeSummary = `Latest scan: ${resumeScore}/100 for ${latestAnalysis.role_title || 'target role'}`;
  } else if (progRow?.last_roast_json) {
    try {
      const roast = JSON.parse(progRow.last_roast_json);
      resumeScore = Math.min(100, Math.max(0, Number(roast.totalScore) || 0));
      resumeSummary = `Latest scan: ${resumeScore}/100`;
    } catch {
      // ignore
    }
  }

  // 2. Skill Gap score
  const skillRows = db
    .prepare(`SELECT status, proof_note FROM user_skills WHERE user_id = ?`)
    .all(userId) as { status: string; proof_note: string }[];

  let completedSkills = skillRows.filter((s) => s.status === 'completed').length;
  let startedSkills = skillRows.filter((s) => s.status === 'started').length;
  let totalTrackedSkills = skillRows.length;

  if (totalTrackedSkills === 0 && progRow?.skill_gap_json) {
    try {
      const parsed = JSON.parse(progRow.skill_gap_json) as Record<string, { status?: string }>;
      const entries = Object.values(parsed);
      totalTrackedSkills = entries.length;
      completedSkills = entries.filter((e) => e.status === 'completed').length;
      startedSkills = entries.filter((e) => e.status === 'started').length;
    } catch {
      // ignore
    }
  }

  // Normalize against at least 8 target role skills so 1 completed skill doesn't read 100%
  const skillDenominator = Math.max(8, totalTrackedSkills);
  const skillScore = Math.min(100, Math.round(((completedSkills + startedSkills * 0.4) / skillDenominator) * 100));
  const skillSummary = `${completedSkills} completed, ${startedSkills} in progress`;

  // 3. Interview score (average of completed sessions, weighted toward recent)
  const interviewRows = db
    .prepare(`SELECT overall_score FROM interview_sessions WHERE user_id = ? AND status = 'completed' AND overall_score IS NOT NULL ORDER BY created_at DESC LIMIT 10`)
    .all(userId) as { overall_score: number }[];

  let interviewScore = 0;
  let interviewSummary = 'No completed AI/demo interviews yet';
  if (interviewRows.length > 0) {
    const avg = interviewRows.reduce((sum, r) => sum + Number(r.overall_score || 0), 0) / interviewRows.length;
    interviewScore = Math.min(100, Math.max(0, Math.round(avg)));
    interviewSummary = `Average ${interviewScore}/100 across ${interviewRows.length} completed session(s)`;
  }

  // 4. Portfolio score (completeness + published status)
  const portfolioRow = db
    .prepare(`SELECT visibility, data_json FROM portfolios WHERE user_id = ?`)
    .get(userId) as { visibility?: string; data_json?: string } | undefined;

  let portfolioScore = 0;
  let portfolioSummary = 'Portfolio not started yet';
  if (portfolioRow?.data_json) {
    try {
      const p = JSON.parse(portfolioRow.data_json);
      let pts = 15;
      if (String(p.headline || '').trim()) pts += 15;
      if (String(p.about || '').trim().length > 20) pts += 15;
      if (String(p.skillsText || '').trim()) pts += 15;
      if (Array.isArray(p.projects) && p.projects.length > 0) pts += 20;
      if (String(p.educationText || '').trim()) pts += 10;
      if (portfolioRow.visibility === 'public') pts += 10;
      portfolioScore = Math.min(100, pts);
      portfolioSummary = portfolioRow.visibility === 'public' ? 'Published public portfolio' : 'Private draft saved';
    } catch {
      // ignore
    }
  }

  // 5. Learning & Certifications score
  const courseRows = db
    .prepare(`SELECT completed_lessons_json, certificate_id FROM course_progress_records WHERE user_id = ?`)
    .all(userId) as { completed_lessons_json: string; certificate_id: string | null }[];

  let lessonsDone = 0;
  let certsEarned = 0;
  for (const r of courseRows) {
    try {
      const arr = JSON.parse(r.completed_lessons_json || '[]');
      if (Array.isArray(arr)) lessonsDone += arr.length;
    } catch {
      // ignore
    }
    if (r.certificate_id) certsEarned += 1;
  }

  const savedCertsCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM saved_certifications_records WHERE user_id = ?`).get(userId) as { cnt: number }
  ).cnt;
  const completedExternalCerts = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM saved_certifications_records WHERE user_id = ? AND status = 'completed'`)
      .get(userId) as { cnt: number }
  ).cnt;

  const learningScore = Math.min(
    100,
    lessonsDone * 10 + certsEarned * 20 + completedExternalCerts * 15 + Math.min(15, savedCertsCount * 5)
  );
  const learningSummary = `${lessonsDone} lesson(s), ${certsEarned} HireHive cert(s), ${completedExternalCerts} external cert(s)`;

  // 6. Project Lab score
  const projRows = db
    .prepare(`SELECT status, progress_percent, exported_to_portfolio FROM student_projects WHERE user_id = ?`)
    .all(userId) as { status: string; progress_percent: number; exported_to_portfolio: number }[];

  let projectScore = 0;
  let projectSummary = 'No active Project Lab builds yet';
  if (projRows.length > 0) {
    const completedProj = projRows.filter((p) => p.status === 'completed').length;
    const avgProg = projRows.reduce((s, p) => s + Number(p.progress_percent || 0), 0) / projRows.length;
    projectScore = Math.min(100, Math.round(avgProg * 0.7 + Math.min(30, completedProj * 15 + projRows.length * 5)));
    projectSummary = `${projRows.length} project(s) (${completedProj} completed)`;
  }

  // Weighted overall score
  const overallScore = Math.round(
    resumeScore * 0.22 +
      skillScore * 0.2 +
      interviewScore * 0.2 +
      portfolioScore * 0.14 +
      learningScore * 0.12 +
      projectScore * 0.12
  );

  return {
    overallScore,
    categories: [
      {
        key: 'resume',
        label: 'Resume Quality',
        score: resumeScore,
        formulaExplanation: 'Latest Resume Roast rubric score (0-100).',
        evidenceSummary: resumeSummary,
      },
      {
        key: 'skill',
        label: 'Skill Coverage',
        score: skillScore,
        formulaExplanation: 'Completed & started Job Gap skills relative to target role benchmarks.',
        evidenceSummary: skillSummary,
      },
      {
        key: 'interview',
        label: 'Interview Readiness',
        score: interviewScore,
        formulaExplanation: 'Average score across completed AI & demo interview sessions.',
        evidenceSummary: interviewSummary,
      },
      {
        key: 'portfolio',
        label: 'Portfolio Completeness',
        score: portfolioScore,
        formulaExplanation: 'Profile sections, project evidence, and publication status.',
        evidenceSummary: portfolioSummary,
      },
      {
        key: 'learning',
        label: 'Learning & Certs',
        score: learningScore,
        formulaExplanation: 'Completed lessons, HireHive certificates, and external certifications.',
        evidenceSummary: learningSummary,
      },
      {
        key: 'project',
        label: 'Project Lab',
        score: projectScore,
        formulaExplanation: 'Active & completed practical projects with milestone progress.',
        evidenceSummary: projectSummary,
      },
    ],
    disclaimer:
      'Readiness metrics are computed strictly from your recorded workspace activities and do not guarantee hiring outcomes.',
    calculatedAt: new Date().toISOString(),
  };
}

export function recordReadinessSnapshot(userId: number): ReadinessSnapshotDTO {
  const metrics = computeUserReadiness(userId);
  const byKey = Object.fromEntries(metrics.categories.map((c) => [c.key, c.score])) as Record<string, number>;
  const nowIso = new Date().toISOString();

  const db = getDb();
  const info = db
    .prepare(
      `INSERT INTO readiness_snapshots
        (user_id, overall_score, resume_score, skill_score, interview_score, portfolio_score, learning_score, project_score, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      metrics.overallScore,
      byKey.resume || 0,
      byKey.skill || 0,
      byKey.interview || 0,
      byKey.portfolio || 0,
      byKey.learning || 0,
      byKey.project || 0,
      nowIso
    );

  return {
    id: Number(info.lastInsertRowid),
    overallScore: metrics.overallScore,
    resumeScore: byKey.resume || 0,
    skillScore: byKey.skill || 0,
    interviewScore: byKey.interview || 0,
    portfolioScore: byKey.portfolio || 0,
    learningScore: byKey.learning || 0,
    projectScore: byKey.project || 0,
    recordedAt: nowIso,
  };
}
