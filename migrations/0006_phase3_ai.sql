CREATE TABLE IF NOT EXISTS career_recommendations (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  rationale TEXT NOT NULL,
  career_goal TEXT NOT NULL DEFAULT '',
  next_step TEXT NOT NULL DEFAULT '',
  priority_rank INTEGER NOT NULL DEFAULT 1,
  action_route TEXT NOT NULL DEFAULT 'dashboard',
  action_label TEXT NOT NULL DEFAULT 'Open',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'saved', 'completed', 'irrelevant')),
  source TEXT NOT NULL DEFAULT 'deterministic' CHECK (source IN ('deterministic', 'ai')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recommendations_user ON career_recommendations(user_id, priority_rank ASC);

CREATE TABLE IF NOT EXISTS student_projects (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template_id TEXT,
  track TEXT NOT NULL,
  title TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'Beginner',
  problem_statement TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  required_skills_json TEXT NOT NULL DEFAULT '[]',
  recommended_stack_json TEXT NOT NULL DEFAULT '[]',
  expected_output TEXT NOT NULL DEFAULT '',
  estimated_hours INTEGER NOT NULL DEFAULT 12,
  testing_requirements_json TEXT NOT NULL DEFAULT '[]',
  portfolio_guidance TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  progress_percent INTEGER NOT NULL DEFAULT 0,
  github_or_evidence_url TEXT NOT NULL DEFAULT '',
  demo_url TEXT NOT NULL DEFAULT '',
  evidence_notes TEXT NOT NULL DEFAULT '',
  generated_docs TEXT NOT NULL DEFAULT '',
  portfolio_description TEXT NOT NULL DEFAULT '',
  exported_to_portfolio INTEGER NOT NULL DEFAULT 0,
  showcase_publicly INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_user ON student_projects(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS project_milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  deliverable TEXT NOT NULL DEFAULT '',
  completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_project_milestones_proj ON project_milestones(project_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS project_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'progress' CHECK (kind IN ('progress', 'ai-assistant')),
  prompt_text TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_project_updates_proj ON project_updates(project_id, created_at DESC);
