import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SCRYPT_COST = 16_384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;
const PASSWORD_HASH_PREFIX = 'scrypt';
const INTERNAL_EMAIL_DOMAIN = 'no-email.hirehive.invalid';
const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export interface StudentRegistration {
  fullName: string;
  mobileNumber: string;
  email: string;
  collegeName: string;
  degreeCourse: string;
  department: string;
  currentYear: number;
  graduationYear: number;
  city: string;
  password: string;
  referralCode: string;
}

export type StudentRegistrationResult =
  | { ok: true; value: StudentRegistration }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function normalizeMobileNumber(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!input || input.length > 32 || !/^\+?[\d\s().-]+$/.test(input)) return null;
  const digits = input.replace(/\D/g, '');

  if (!input.startsWith('+') && digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  if (!input.startsWith('+') && digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  if (input.startsWith('+') && /^[1-9]\d{7,14}$/.test(digits)) {
    return `+${digits}`;
  }
  return null;
}

export function validatePassword(value: unknown): string | null {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    return 'Use a password between 10 and 128 characters.';
  }
  return null;
}

export function parseStudentRegistration(value: unknown): StudentRegistrationResult {
  if (!isRecord(value)) return { ok: false, error: 'Registration details are required.' };

  const fullName = readText(value.fullName, 100);
  const mobileNumber = normalizeMobileNumber(value.mobileNumber);
  const rawEmail = value.email;
  const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';
  const normalizedEmail = email ? normalizeEmail(email) : '';
  const collegeName = readText(value.collegeName, 160);
  const degreeCourse = readText(value.degreeCourse, 120);
  const department = readText(value.department, 120);
  const city = readText(value.city, 100);
  const currentYear = Number(value.currentYear);
  const graduationYear = Number(value.graduationYear);
  const password = typeof value.password === 'string' ? value.password : '';
  const referralCode = readText(value.referralCode, 32).toUpperCase();
  const passwordError = validatePassword(password);

  if (!fullName) return { ok: false, error: 'Enter your full name.' };
  if (!mobileNumber) return { ok: false, error: 'Enter a valid mobile number, including a country code for international numbers.' };
  if ((rawEmail && typeof rawEmail !== 'string') || email.length > 254 || (email && !normalizedEmail)) {
    return { ok: false, error: 'Enter a valid email address or leave it blank.' };
  }
  if (!collegeName || !degreeCourse || !department || !city) {
    return { ok: false, error: 'Complete your college, course, department, and city details.' };
  }
  if (!Number.isInteger(currentYear) || currentYear < 1 || currentYear > 10) {
    return { ok: false, error: 'Select a valid current year of study.' };
  }
  const thisYear = new Date().getFullYear();
  if (!Number.isInteger(graduationYear) || graduationYear < thisYear || graduationYear > thisYear + 10) {
    return { ok: false, error: `Enter a graduation year between ${thisYear} and ${thisYear + 10}.` };
  }
  if (passwordError) return { ok: false, error: passwordError };
  if (value.passwordConfirmation !== password) {
    return { ok: false, error: 'Passwords do not match.' };
  }

  return {
    ok: true,
    value: {
      fullName,
      mobileNumber,
      email: normalizedEmail || '',
      collegeName,
      degreeCourse,
      department,
      currentYear,
      graduationYear,
      city,
      password,
      referralCode,
    },
  };
}

export function internalEmailForMobile(mobileNumber: string): string {
  return `mobile-${mobileNumber.replace(/\D/g, '')}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function isInternalEmail(email: unknown): boolean {
  return typeof email === 'string' && email.toLowerCase().endsWith(`@${INTERNAL_EMAIL_DOMAIN}`);
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
    maxmem: 64 * 1024 * 1024,
  });
  return `${PASSWORD_HASH_PREFIX}$${SCRYPT_COST}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLELIZATION}$${encodeBase64Url(salt)}$${encodeBase64Url(hash)}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  const encoded = storedHash || DUMMY_PASSWORD_HASH;
  const [algorithm, costText, blockSizeText, parallelizationText, saltText, hashText, extra] = encoded.split('$');
  if (
    algorithm !== PASSWORD_HASH_PREFIX ||
    Number(costText) !== SCRYPT_COST ||
    Number(blockSizeText) !== SCRYPT_BLOCK_SIZE ||
    Number(parallelizationText) !== SCRYPT_PARALLELIZATION ||
    !saltText ||
    !hashText ||
    extra !== undefined
  ) {
    return false;
  }

  try {
    const salt = decodeBase64Url(saltText);
    const expected = decodeBase64Url(hashText);
    if (salt.length !== 16 || expected.length !== 32) return false;
    const actual = scryptSync(password, salt, 32, {
      N: SCRYPT_COST,
      r: SCRYPT_BLOCK_SIZE,
      p: SCRYPT_PARALLELIZATION,
      maxmem: 64 * 1024 * 1024,
    });
    return timingSafeEqual(actual, expected) && Boolean(storedHash);
  } catch {
    return false;
  }
}
