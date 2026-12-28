import React, { useState } from 'react';
import { Download, GraduationCap, LogOut, Shield, Trash2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ROLE_FAMILIES, ROLE_PROFILES } from '../data/roleProfiles';
import { ApiErrorPayload, api } from '../lib/api';
import { Locale } from '../types/hirehive';
import { GoogleSignInButton } from './GoogleSignInButton';

type StudentAuthMode = 'login' | 'register' | 'forgot' | 'reset';

const StudentAuthPanel: React.FC = () => {
  const { registerStudent, loginWithMobile, signInWithGoogle } = useAppState();
  const [mode, setMode] = useState<StudentAuthMode>(() =>
    new URLSearchParams(window.location.search).get('reset_token') ? 'reset' : 'login'
  );
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('reset_token') || '');
  const [referralCode, setReferralCode] = useState(() => new URLSearchParams(window.location.search).get('ref') || '');
  const [fields, setFields] = useState({
    fullName: '',
    mobileNumber: '',
    email: '',
    collegeName: '',
    degreeCourse: '',
    department: '',
    currentYear: '1',
    graduationYear: String(new Date().getFullYear() + 4),
    city: '',
    password: '',
    passwordConfirmation: '',
  });
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const setField = (field: keyof typeof fields, value: string) => {
    setFields((previous) => ({ ...previous, [field]: value }));
  };

  const showError = (error: unknown, fallback: string) => {
    const payload = error as ApiErrorPayload;
    setAuthError(payload?.error || fallback);
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setBusy(true);
    try {
      await loginWithMobile(fields.mobileNumber, fields.password);
    } catch (error) {
      showError(error, 'Could not sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setBusy(true);
    try {
      const result = await registerStudent({
        fullName: fields.fullName,
        mobileNumber: fields.mobileNumber,
        email: fields.email.trim() || undefined,
        collegeName: fields.collegeName,
        degreeCourse: fields.degreeCourse,
        department: fields.department,
        currentYear: Number(fields.currentYear),
        graduationYear: Number(fields.graduationYear),
        city: fields.city,
        password: fields.password,
        passwordConfirmation: fields.passwordConfirmation,
        referralCode: referralCode.trim().toUpperCase() || undefined,
      });
      if (result.verificationEmailSent) {
        setAuthMessage('A verification link was sent to your email. Your dashboard is ready.');
      }
    } catch (error) {
      showError(error, 'Could not create your account. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setBusy(true);
    try {
      await api.auth.forgotPassword(fields.mobileNumber);
      setAuthMessage('If this account has a verified email, reset instructions will arrive there. SMS recovery is not available.');
    } catch (error) {
      showError(error, 'Password recovery is unavailable. Please contact HireHive support.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setBusy(true);
    try {
      await api.auth.resetPassword({
        token: resetToken,
        password: fields.password,
        passwordConfirmation: fields.passwordConfirmation,
      });
      setResetToken('');
      setMode('login');
      setAuthMessage('Your password has been updated. Sign in with your mobile number.');
      const url = new URL(window.location.href);
      url.searchParams.delete('reset_token');
      window.history.replaceState(null, '', url.toString());
    } catch (error) {
      showError(error, 'This reset link is invalid or expired. Request a new one.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setAuthError('');
    setBusy(true);
    try {
      await signInWithGoogle(credential, referralCode.trim().toUpperCase() || undefined);
    } catch (error) {
      showError(error, 'Google sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const currentYear = new Date().getFullYear();
  const inputClass = 'w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';

  return (
    <div className="mx-auto max-w-3xl">
      <section className="overflow-hidden rounded-3xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] shadow-xl shadow-slate-900/5">
        <div className="bg-gradient-to-r from-teal-600 via-cyan-600 to-blue-600 px-6 py-7 text-white sm:px-8">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/15 p-3"><GraduationCap className="h-7 w-7" /></div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/75">HireHive AI</p>
              <h2 className="mt-1 text-2xl font-display font-bold">
                {mode === 'register' ? 'Start your student journey' : mode === 'reset' ? 'Choose a new password' : 'Welcome back'}
              </h2>
            </div>
          </div>
          <p className="mt-3 max-w-xl text-sm text-white/85">
            {mode === 'register'
              ? 'Create your account with your mobile number. A college email is not required.'
              : mode === 'reset'
                ? 'Your secure reset link is valid for one hour.'
                : 'Sign in to continue to your saved student dashboard.'}
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="flex border-b border-[#EFEAE2] dark:border-slate-800 p-2">
            <button type="button" onClick={() => { setMode('login'); setAuthError(''); setAuthMessage(''); }}
              className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold ${mode === 'login' ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
              Log in
            </button>
            <button type="button" onClick={() => { setMode('register'); setAuthError(''); setAuthMessage(''); }}
              className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold ${mode === 'register' ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
              Create account
            </button>
          </div>
        )}

        <div className="p-5 sm:p-8">
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="mx-auto max-w-md space-y-4">
              <div>
                <label htmlFor="student-login-mobile" className="mb-1 block text-sm font-medium">Mobile number</label>
                <input id="student-login-mobile" type="tel" autoComplete="tel" required value={fields.mobileNumber}
                  onChange={(event) => setField('mobileNumber', event.target.value)} placeholder="10-digit Indian number or +country code" className={inputClass} />
              </div>
              <div>
                <label htmlFor="student-login-password" className="mb-1 block text-sm font-medium">Password</label>
                <input id="student-login-password" type="password" autoComplete="current-password" required value={fields.password}
                  onChange={(event) => setField('password', event.target.value)} className={inputClass} />
              </div>
              <div className="text-right">
                <button type="button" onClick={() => { setMode('forgot'); setAuthError(''); setAuthMessage(''); }}
                  className="text-sm font-semibold text-teal-700 dark:text-teal-300">Forgot password?</button>
              </div>
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-teal-600 px-4 py-3 font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60">
                {busy ? 'Signing in…' : 'Log in'}
              </button>
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                For an Indian number, enter 10 digits; international numbers need a +country code.
              </p>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="student-full-name" className="mb-1 block text-sm font-medium">Full name</label>
                  <input id="student-full-name" autoComplete="name" required maxLength={100} value={fields.fullName}
                    onChange={(event) => setField('fullName', event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-register-mobile" className="mb-1 block text-sm font-medium">Mobile number</label>
                  <input id="student-register-mobile" type="tel" autoComplete="tel" required value={fields.mobileNumber}
                    onChange={(event) => setField('mobileNumber', event.target.value)} placeholder="10 digits or +country code" className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-register-email" className="mb-1 block text-sm font-medium">Email <span className="text-slate-400">(optional)</span></label>
                  <input id="student-register-email" type="email" autoComplete="email" maxLength={254} value={fields.email}
                    onChange={(event) => setField('email', event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-college" className="mb-1 block text-sm font-medium">College / University</label>
                  <input id="student-college" required maxLength={160} value={fields.collegeName}
                    onChange={(event) => setField('collegeName', event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-course" className="mb-1 block text-sm font-medium">Degree / Course</label>
                  <input id="student-course" required maxLength={120} value={fields.degreeCourse}
                    onChange={(event) => setField('degreeCourse', event.target.value)} placeholder="e.g. B.Tech" className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-department" className="mb-1 block text-sm font-medium">Department / Specialization</label>
                  <input id="student-department" required maxLength={120} value={fields.department}
                    onChange={(event) => setField('department', event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-current-year" className="mb-1 block text-sm font-medium">Current year of study</label>
                  <select id="student-current-year" required value={fields.currentYear}
                    onChange={(event) => setField('currentYear', event.target.value)} className={inputClass}>
                    {Array.from({ length: 10 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}{index === 0 ? 'st' : index === 1 ? 'nd' : index === 2 ? 'rd' : 'th'} year</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="student-graduation-year" className="mb-1 block text-sm font-medium">Graduation year</label>
                  <select id="student-graduation-year" required value={fields.graduationYear}
                    onChange={(event) => setField('graduationYear', event.target.value)} className={inputClass}>
                    {Array.from({ length: 11 }, (_, index) => <option key={currentYear + index} value={currentYear + index}>{currentYear + index}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="student-city" className="mb-1 block text-sm font-medium">Student location (city)</label>
                  <input id="student-city" required maxLength={100} autoComplete="address-level2" value={fields.city}
                    onChange={(event) => setField('city', event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-referral" className="mb-1 block text-sm font-medium">Referral code <span className="text-slate-400">(optional)</span></label>
                  <input id="student-referral" value={referralCode} maxLength={32}
                    onChange={(event) => setReferralCode(event.target.value.toUpperCase())} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-register-password" className="mb-1 block text-sm font-medium">Password</label>
                  <input id="student-register-password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}
                    value={fields.password} onChange={(event) => setField('password', event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="student-confirm-password" className="mb-1 block text-sm font-medium">Confirm password</label>
                  <input id="student-confirm-password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}
                    value={fields.passwordConfirmation} onChange={(event) => setField('passwordConfirmation', event.target.value)} className={inputClass} />
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Passwords are securely hashed. Email is only needed for email recovery and referral verification; mobile SMS verification and recovery are not configured.
              </p>
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-teal-600 px-4 py-3 font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60">
                {busy ? 'Creating account…' : 'Create account'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="mx-auto max-w-md space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">Enter your registered mobile number. Reset instructions can only be sent to a verified email attached to your account.</p>
              <input aria-label="Registered mobile number" type="tel" autoComplete="tel" required value={fields.mobileNumber}
                onChange={(event) => setField('mobileNumber', event.target.value)} placeholder="Mobile number" className={inputClass} />
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-teal-600 px-4 py-3 font-semibold text-white disabled:opacity-60">
                {busy ? 'Checking…' : 'Send reset instructions'}
              </button>
              <button type="button" onClick={() => { setMode('login'); setAuthError(''); setAuthMessage(''); }}
                className="w-full text-sm font-semibold text-teal-700 dark:text-teal-300">Back to login</button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="mx-auto max-w-md space-y-4">
              <label htmlFor="reset-password" className="block text-sm font-medium">New password</label>
              <input id="reset-password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}
                value={fields.password} onChange={(event) => setField('password', event.target.value)} className={inputClass} />
              <label htmlFor="reset-confirm-password" className="block text-sm font-medium">Confirm new password</label>
              <input id="reset-confirm-password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}
                value={fields.passwordConfirmation} onChange={(event) => setField('passwordConfirmation', event.target.value)} className={inputClass} />
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-teal-600 px-4 py-3 font-semibold text-white disabled:opacity-60">
                {busy ? 'Updating…' : 'Update password'}
              </button>
            </form>
          )}

          {authError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{authError}</p>}
          {authMessage && <p role="status" className="mt-4 rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800 dark:bg-teal-950/30 dark:text-teal-200">{authMessage}</p>}

          {(mode === 'login' || mode === 'register') && (
            <details className="mx-auto mt-6 max-w-md border-t border-[#EFEAE2] pt-4 dark:border-slate-800">
              <summary className="cursor-pointer text-center text-sm font-semibold text-slate-600 dark:text-slate-300">
                Existing Google account? Sign in to keep your saved workspace
              </summary>
              <div className="mt-3">
                <GoogleSignInButton disabled={busy} onCredential={handleGoogleCredential} onError={setAuthError} />
                <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
                  You can add mobile login after signing in. Your existing subscriptions and workspace remain attached to that account.
                </p>
              </div>
            </details>
          )}
        </div>
      </section>
    </div>
  );
};

export const ProfileView: React.FC = () => {
  const {
    t,
    profile,
    updateProfile,
    logoutUser,
    claimAdminAccess,
    entitlements,
    locale,
    setLocale,
    exportAllDataJson,
    deleteAllUserData,
    navigate,
  } = useAppState();

  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminMsg, setAdminMsg] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const [linkMobile, setLinkMobile] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkPasswordConfirmation, setLinkPasswordConfirmation] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [emailToLink, setEmailToLink] = useState('');
  const [emailLinkMessage, setEmailLinkMessage] = useState('');
  const [emailLinkBusy, setEmailLinkBusy] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const familyRoles = ROLE_PROFILES.filter((r) => r.familyId === profile.discipline);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPasscode.trim()) return;
    setAdminBusy(true);
    setAdminMsg('');
    try {
      const res = await claimAdminAccess(adminPasscode.trim());
      setAdminMsg(res.message);
      setAdminPasscode('');
    } catch (err: unknown) {
      const payload = err as ApiErrorPayload;
      setAdminMsg(payload?.error || 'Admin passcode check failed.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleLinkMobileLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLinkError('');
    setLinkBusy(true);
    try {
      await api.auth.linkMobileLogin({
        mobileNumber: linkMobile,
        password: linkPassword,
        passwordConfirmation: linkPasswordConfirmation,
      });
      updateProfile({ hasMobileLogin: true });
      setLinkMobile('');
      setLinkPassword('');
      setLinkPasswordConfirmation('');
    } catch (error) {
      const payload = error as ApiErrorPayload;
      setLinkError(payload?.error || 'Could not set up mobile login. Please try again.');
    } finally {
      setLinkBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setVerificationMessage('');
    setVerificationBusy(true);
    try {
      await api.auth.resendVerification();
      setVerificationMessage('A verification link was sent to your email.');
    } catch (error) {
      const payload = error as ApiErrorPayload;
      setVerificationMessage(payload?.error || 'Could not send a verification link.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleLinkEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setEmailLinkMessage('');
    setEmailLinkBusy(true);
    try {
      const result = await api.auth.linkEmail(emailToLink);
      updateProfile({ email: emailToLink.trim().toLowerCase(), emailVerified: false });
      setEmailToLink('');
      setEmailLinkMessage(
        result.verificationEmailSent
          ? 'Email saved. Check your inbox for the verification link.'
          : 'Email saved, but verification could not be sent. Email recovery and referral eligibility require a verified email and configured email service.'
      );
    } catch (error) {
      const payload = error as ApiErrorPayload;
      setEmailLinkMessage(payload?.error || 'Could not add this email address.');
    } finally {
      setEmailLinkBusy(false);
    }
  };

  if (!profile.signedIn) return <StudentAuthPanel />;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6">
        <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{t.profile.title}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.profile.subtitle}</p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Account & Onboarding Settings */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[#EFEAE2] dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {profile.signedIn ? 'Signed-in HireHive Account' : 'Sign In with Google'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {`${profile.displayName}${profile.email ? ` (${profile.email})` : ''} · ${entitlements?.plan.name || 'Free Forever'}`}
              </p>
            </div>
            {profile.signedIn && (
              <button
                type="button"
                onClick={logoutUser}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.common.signOut}</span>
              </button>
            )}
          </div>

          {profile.email && !profile.emailVerified && (
            <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/20 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Verify your email for recovery</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">A verified email enables password recovery and referral eligibility.</p>
                {verificationMessage && <p role="status" className="mt-1 text-xs text-amber-800 dark:text-amber-200">{verificationMessage}</p>}
              </div>
              <button type="button" onClick={handleResendVerification} disabled={verificationBusy}
                className="shrink-0 rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-900 disabled:opacity-60 dark:border-amber-800 dark:text-amber-200">
                {verificationBusy ? 'Sending…' : 'Send verification link'}
              </button>
            </div>
          )}

          {profile.hasMobileLogin && !profile.email && (
            <form onSubmit={handleLinkEmail} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/20">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Add an email for account recovery</h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Email is optional. A verified email is required for password recovery and referral eligibility.</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input aria-label="Email address" type="email" autoComplete="email" required maxLength={254} value={emailToLink}
                  onChange={(event) => setEmailToLink(event.target.value)} placeholder="Email address"
                  className="min-w-0 flex-1 rounded-lg border border-[#E5DFD5] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                <button type="submit" disabled={emailLinkBusy} className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
                  {emailLinkBusy ? 'Saving…' : 'Add email'}
                </button>
              </div>
              {emailLinkMessage && <p role="status" className="text-xs text-amber-800 dark:text-amber-200">{emailLinkMessage}</p>}
            </form>
          )}

          {!profile.hasMobileLogin && (
            <form onSubmit={handleLinkMobileLogin} className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-900 dark:bg-teal-950/20">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Add mobile login</h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Link a mobile number and password to this existing account without changing your workspace or subscription.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input aria-label="Mobile number" type="tel" autoComplete="tel" required value={linkMobile}
                  onChange={(event) => setLinkMobile(event.target.value)} placeholder="Mobile number"
                  className="rounded-lg border border-[#E5DFD5] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                <input aria-label="New password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={linkPassword}
                  onChange={(event) => setLinkPassword(event.target.value)} placeholder="Password"
                  className="rounded-lg border border-[#E5DFD5] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                <input aria-label="Confirm new password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={linkPasswordConfirmation}
                  onChange={(event) => setLinkPasswordConfirmation(event.target.value)} placeholder="Confirm password"
                  className="rounded-lg border border-[#E5DFD5] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              </div>
              {linkError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{linkError}</p>}
              <button type="submit" disabled={linkBusy} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
                {linkBusy ? 'Saving…' : 'Set up mobile login'}
              </button>
            </form>
          )}

          {/* Profile Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-edu" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Degree / Year
              </label>
              <input
                id="prof-edu"
                type="text"
                value={profile.education}
                onChange={(e) => updateProfile({ education: e.target.value })}
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-lang" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Preferred Language
              </label>
              <select
                id="prof-lang"
                value={locale}
                onChange={(e) => setLocale(e.target.value as Locale)}
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="en">English</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>

            <div>
              <label htmlFor="prof-disc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Discipline Family
              </label>
              <select
                id="prof-disc"
                value={profile.discipline}
                onChange={(e) => {
                  const fam = e.target.value as typeof profile.discipline;
                  const first = ROLE_PROFILES.find((r) => r.familyId === fam);
                  updateProfile({ discipline: fam, targetRoleId: first ? first.id : profile.targetRoleId });
                }}
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {ROLE_FAMILIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Target Role Track
              </label>
              <select
                id="prof-role"
                value={profile.targetRoleId}
                onChange={(e) => updateProfile({ targetRoleId: e.target.value })}
                className="w-full rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {(familyRoles.length > 0 ? familyRoles : ROLE_PROFILES).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Server-Verified Admin RBAC Access */}
          <div className="pt-4 border-t border-[#EFEAE2] dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#C2410C]" />
                  <span>Admin CMS & Billing Console</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage subscription pricing, quotas, payment ledgers, webhook logs, and content moderation.
                </p>
              </div>
              {profile.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold whitespace-nowrap self-start sm:self-center"
                >
                  Open Admin Console
                </button>
              )}
            </div>

            {profile.signedIn && profile.role !== 'admin' && (
              <form onSubmit={handleClaimAdmin} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Enter Admin Passcode to activate (min 8 chars on first setup)"
                  className="flex-1 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={adminBusy || !adminPasscode.trim()}
                  className="px-4 py-2 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold hover:bg-[#FAF8F5] dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {adminBusy ? 'Verifying…' : 'Activate Admin'}
                </button>
              </form>
            )}
            {adminMsg && <p className="text-xs text-slate-600 dark:text-slate-300">{adminMsg}</p>}
          </div>
        </section>

        {/* Consent, Export & Deletion */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-3">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              {t.profile.consentHeading}
            </h3>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.consent.aiInterviewContext}
                onChange={(e) =>
                  updateProfile({ consent: { ...profile.consent, aiInterviewContext: e.target.checked } })
                }
                className="mt-0.5 accent-[#C2410C]"
              />
              <span>Allow AI Interview Studio to request my approved project/skill summary (still confirmed per session).</span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.consent.aiPortfolioDrafting}
                onChange={(e) =>
                  updateProfile({ consent: { ...profile.consent, aiPortfolioDrafting: e.target.checked } })
                }
                className="mt-0.5 accent-[#C2410C]"
              />
              <span>Allow AI Portfolio Builder to draft editable suggestions strictly from facts I provide.</span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.consent.publicCertificateName}
                onChange={(e) =>
                  updateProfile({ consent: { ...profile.consent, publicCertificateName: e.target.checked } })
                }
                className="mt-0.5 accent-[#C2410C]"
              />
              <span>Display my name on HireHive Certificate of Completion verification lookups.</span>
            </label>
          </div>

          <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-5 space-y-4">
            <div>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {t.profile.dataControlsHeading}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Raw resume files are never stored. Export or permanently delete your account & workspace records anytime.
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={exportAllDataJson}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#D8D0C5] dark:border-slate-700 text-xs font-semibold hover:bg-[#F3EFE8] dark:hover:bg-slate-800"
              >
                <Download className="w-4 h-4 text-[#C2410C]" />
                <span>{t.common.exportJson}</span>
              </button>

              {!confirmDeleteOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Account & All Data</span>
                </button>
              ) : (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 space-y-2.5 text-xs">
                  <p className="font-semibold text-red-900 dark:text-red-200">
                    Confirm permanent deletion of your account, interview history, progress, and portfolio data?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="flex-1 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteOpen(false);
                        deleteAllUserData();
                      }}
                      className="flex-1 py-2 rounded-lg bg-red-700 text-white font-semibold"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export const PrivacyView: React.FC = () => {
  const { navigate } = useAppState();
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 sm:p-8 space-y-4">
        <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          HireHive Plain-Language Privacy Notice
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Prepared December 2026 · Draft for pre-launch legal review
        </p>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            <strong>1. Local Resume Processing:</strong> Free Resume Roast parses PDF, DOCX, and pasted text inside your browser. Raw resume files and raw resume text are not uploaded or stored for the free check.
          </p>
          <p>
            <strong>2. Minimal Data & Explicit AI Consent:</strong> When you use AI Interview Studio or AI Portfolio Builder enhancements, only the facts you explicitly enter and approve for that session are sent through authenticated server routes.
          </p>
          <p>
            <strong>3. No Model Training by Default:</strong> Student interview transcripts and portfolio facts are not used to train foundation models without an explicit opt-in.
          </p>
          <p>
            <strong>4. Private Portfolio Drafts:</strong> Portfolio drafts remain private to you. Contact details (email, phone, city) are hidden by default and published only when you explicitly turn them on and confirm publishing.
          </p>
          <p>
            <strong>5. Export & Deletion:</strong> You can export your workspace data as JSON or delete your account and all data anytime from Profile & Privacy.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
        >
          Back to Workspace
        </button>
      </div>
    </div>
  );
};

export const TermsView: React.FC = () => {
  const { navigate } = useAppState();
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-6 sm:p-8 space-y-4">
        <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          HireHive Terms of Use & Honest Claims
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Prepared December 2026 · Draft for pre-launch legal review
        </p>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            <strong>1. Coaching, Not Hiring Decisions:</strong> Resume Roast scores, Job Gap estimates, and AI Interview feedback are educational coaching aids. They are not real employer ATS systems, recruiter judgements, or guarantees of interviews or jobs.
          </p>
          <p>
            <strong>2. No Human Resume Review Services:</strong> HireHive does not sell or provide human resume-review services, review credits, or 24-hour manual review turnarounds.
          </p>
          <p>
            <strong>3. Certificates & External Links:</strong> HireHive Certificates of Completion are non-accredited learning records. External certifications and job portals belong to their respective third-party organisations; verify terms and active openings directly on official sites.
          </p>
          <p>
            <strong>4. Fair-Use Quotas & Billing:</strong> Paid subscriptions grant expanded monthly AI Interview, hint, and AI Portfolio quotas processed through verified Razorpay Checkout and webhook confirmations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
        >
          Back to Workspace
        </button>
      </div>
    </div>
  );
};
