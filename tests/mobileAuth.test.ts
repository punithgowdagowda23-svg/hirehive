import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  hashPassword,
  internalEmailForMobile,
  isInternalEmail,
  normalizeEmail,
  normalizeMobileNumber,
  parseStudentRegistration,
  verifyPassword,
} from '../src/server/mobileAuth.ts';

const MIGRATIONS = new URL('../migrations/', import.meta.url);

test('normalizes Indian numbers and accepts international E.164 numbers', () => {
  assert.equal(normalizeMobileNumber('98765 43210'), '+919876543210');
  assert.equal(normalizeMobileNumber('+1 (202) 555-0123'), '+12025550123');
  assert.equal(normalizeMobileNumber('12345'), null);
});

test('normalizes optional email addresses and rejects invalid input', () => {
  assert.equal(normalizeEmail('  Student@Example.com '), 'student@example.com');
  assert.equal(normalizeEmail('not-an-email'), null);
  assert.equal(normalizeEmail(42), null);
});

test('registration validates required details and password confirmation', () => {
  const input = {
    fullName: 'Asha Student',
    mobileNumber: '9876543210',
    email: '',
    collegeName: 'HireHive University',
    degreeCourse: 'B.Tech',
    department: 'Computer Science',
    currentYear: '2',
    graduationYear: String(new Date().getFullYear() + 2),
    city: 'Bengaluru',
    password: 'a-secure-passphrase',
    passwordConfirmation: 'a-secure-passphrase',
  };

  const valid = parseStudentRegistration(input);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.mobileNumber, '+919876543210');
    assert.equal(valid.value.email, '');
  }
  assert.equal(parseStudentRegistration({ ...input, passwordConfirmation: 'different' }).ok, false);
  assert.equal(parseStudentRegistration({ ...input, password: 'short', passwordConfirmation: 'short' }).ok, false);
});

test('password hashes are salted and reject incorrect passwords', async () => {
  const firstHash = await hashPassword('a-secure-passphrase');
  const secondHash = await hashPassword('a-secure-passphrase');
  assert.notEqual(firstHash, 'a-secure-passphrase');
  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword('a-secure-passphrase', firstHash), true);
  assert.equal(await verifyPassword('wrong-password', firstHash), false);
  assert.equal(await verifyPassword('a-secure-passphrase', null), false);
});

test('internal optional-email addresses are hidden from user-facing email fields', () => {
  const email = internalEmailForMobile('+919876543210');
  assert.match(email, /^mobile-919876543210@no-email\.hirehive\.invalid$/);
  assert.equal(isInternalEmail(email), true);
  assert.equal(isInternalEmail('student@example.com'), false);
});

test('mobile credential schema rejects duplicate numbers without touching user data', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE);
    CREATE TABLE student_auth (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      mobile_e164 TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO users (id,uid) VALUES (1,'legacy-user'),(2,'other-user');
    INSERT INTO student_auth VALUES (1,'+919876543210','hash','t','t');
  `);

  assert.throws(() => {
    db.prepare(`INSERT INTO student_auth VALUES (2,?,'hash','t','t')`).run('+919876543210');
  }, /UNIQUE constraint failed/);
  assert.equal((db.prepare(`SELECT uid FROM users WHERE id=1`).get() as { uid: string }).uid, 'legacy-user');
});

test('the Google migration archives legacy password hashes before removing the old column', () => {
  const db = new DatabaseSync(':memory:');
  for (const file of ['0001_init.sql', '0002_referrals_and_email_verification.sql']) {
    db.exec(fs.readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }
  db.prepare(
    `INSERT INTO users (uid,email,password_hash,display_name,created_at,updated_at)
     VALUES ('legacy-user','legacy@example.com','legacy-hash','Legacy Student','t','t')`
  ).run();
  for (const file of ['0003_google_auth_and_rate_limits.sql', '0004_seed_plans.sql', '0005_mobile_auth.sql']) {
    db.exec(fs.readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }
  const columns = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
  assert.equal(columns.some((column) => column.name === 'password_hash'), false);
  assert.equal(
    (db.prepare(`SELECT password_hash FROM legacy_user_passwords WHERE user_id=1`).get() as { password_hash: string })
      .password_hash,
    'legacy-hash'
  );
});
