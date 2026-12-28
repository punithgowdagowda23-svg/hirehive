import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';

const migration = readFileSync(new URL('../migrations/0006_phase3_ai.sql', import.meta.url), 'utf8');

test('phase 3 AI migration creates the needed tables and cascades user deletion', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON; CREATE TABLE users (id INTEGER PRIMARY KEY);');
    db.exec(migration);
    db.exec(`
      INSERT INTO users (id) VALUES (1);
      INSERT INTO student_projects (id, user_id, track, title, created_at, updated_at)
        VALUES ('proj-1', 1, 'Software', 'Demo', '2026-01-01', '2026-01-01');
      INSERT INTO project_milestones (project_id, title) VALUES ('proj-1', 'Build');
      INSERT INTO project_updates (project_id, content, created_at) VALUES ('proj-1', 'Started', '2026-01-01');
      INSERT INTO career_recommendations (id, user_id, category, title, rationale, created_at, updated_at)
        VALUES ('rec-1', 1, 'project', 'Build', 'Practice', '2026-01-01', '2026-01-01');
      DELETE FROM users WHERE id = 1;
    `);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM career_recommendations').get()?.count, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM student_projects').get()?.count, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM project_milestones').get()?.count, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM project_updates').get()?.count, 0);
  } finally {
    db.close();
  }
});
