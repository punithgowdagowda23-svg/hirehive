import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  FolderGit2,
  Sparkles,
  Briefcase,
  Compass,
  CreditCard,
  FileSearch,
  Globe,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { Locale, RouteId } from '../types/hirehive';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    route,
    navigate,
    theme,
    toggleTheme,
    locale,
    setLocale,
    t,
    profile,
    toasts,
    dismissToast,
    isOffline,
  } = useAppState();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isStandalonePublicView = route === 'landing' || route === 'public-portfolio';

  const navItems: { id: RouteId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'recommendations', label: 'AI Recommendations', icon: Sparkles },
    { id: 'resume-roast', label: t.nav.resumeRoast, icon: FileSearch },
    { id: 'job-gap', label: t.nav.jobGap, icon: Compass },
    { id: 'project-lab', label: 'Project Lab', icon: FolderGit2 },
    { id: 'interview-studio', label: t.nav.interviewStudio, icon: MessageSquare },
    { id: 'portfolio-builder', label: t.nav.portfolioBuilder, icon: SlidersHorizontal },
    { id: 'learn', label: t.nav.learn, icon: BookOpen },
    { id: 'certifications', label: t.nav.certifications, icon: Award },
    { id: 'jobs', label: t.nav.jobs, icon: Briefcase },
    { id: 'billing', label: t.nav.billing, icon: CreditCard },
    { id: 'employer-portal', label: 'Employer Portal', icon: Building2 },
    { id: 'profile', label: t.nav.profile, icon: UserCircle },
  ];

  const activeTitle =
    navItems.find((item) => item.id === route)?.label ||
    (route === 'admin'
      ? t.nav.admin
      : route === 'privacy'
        ? t.common.privacyNotice
        : route === 'terms'
          ? t.common.termsNotice
          : t.brandName);

  const handleMobileNav = (id: RouteId) => {
    setMobileMenuOpen(false);
    navigate(id);
  };

  if (isStandalonePublicView) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-slate-900 dark:bg-[#0E1318] dark:text-slate-100 transition-colors">
        {isOffline && (
          <div className="bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 px-4 py-2 text-xs text-center border-b border-amber-200 dark:border-amber-800">
            Offline mode detected — browser-side Resume Roast, Job Gap, and saved drafts continue working locally.
          </div>
        )}
        {children}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAF8F5] text-slate-900 dark:bg-[#0E1318] dark:text-slate-100 transition-colors">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24]">
        <div className="h-14 px-5 flex items-center justify-between border-b border-[#E5DFD5] dark:border-slate-800">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#C2410C] text-white text-sm font-bold">
              H
            </span>
            <span>{t.brandName}</span>
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#C2410C]/10 text-[#C2410C] dark:bg-[#C2410C]/20 dark:text-orange-400 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-[#F3EFE8] dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {(profile.role === 'admin' || profile.isAdminMode) && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                route === 'admin'
                  ? 'bg-[#C2410C]/10 text-[#C2410C] dark:bg-[#C2410C]/20 dark:text-orange-400 font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-[#F3EFE8] dark:hover:bg-slate-800/70'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.nav.admin}</span>
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-[#E5DFD5] dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="desktop-locale" className="sr-only">
              Language
            </label>
            <div className="flex items-center gap-1.5 flex-1">
              <Globe className="w-4 h-4 text-slate-500 shrink-0" />
              <select
                id="desktop-locale"
                value={locale}
                onChange={(e) => setLocale(e.target.value as Locale)}
                className="w-full text-xs bg-[#FAF8F5] dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 rounded-md px-2 py-1.5 text-slate-800 dark:text-slate-200"
              >
                <option value="en">English</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.common.lightMode : t.common.darkMode}
              className="p-2 rounded-md border border-[#E5DFD5] dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-[#F3EFE8] dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
            <button type="button" onClick={() => navigate('privacy')} className="hover:underline">
              {t.common.privacyNotice}
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => navigate('terms')} className="hover:underline">
              {t.common.termsNotice}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Bar (Mobile <= 52px, Desktop 56px) */}
        <header className="no-print sticky top-0 z-30 h-[52px] lg:h-14 bg-white/95 dark:bg-[#151C24]/95 backdrop-blur-md border-b border-[#E5DFD5] dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#C2410C] text-white text-sm font-bold shrink-0"
              aria-label="HireHive Home"
            >
              H
            </button>
            <h1 className="text-sm lg:text-base font-semibold text-slate-900 dark:text-white truncate">
              {activeTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-[#F3EFE8] dark:hover:bg-slate-800"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="px-3 py-1.5 rounded-lg border border-[#E5DFD5] dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-[#F3EFE8] dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {profile.signedIn ? profile.displayName : t.common.signIn}
            </button>
          </div>
        </header>

        {isOffline && (
          <div className="no-print bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 px-4 py-2 text-xs text-center border-b border-amber-200 dark:border-amber-800">
            You appear offline. Local Resume Roast, Job Gap, and saved drafts stay available; live AI features require connectivity.
          </div>
        )}

        {t.common.reviewLanguageNotice && (
          <div className="no-print bg-[#F3EFE8] dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 px-4 lg:px-8 py-1.5 text-xs border-b border-[#E5DFD5] dark:border-slate-800">
            {t.common.reviewLanguageNotice}
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (compact height to stay within 15% mobile sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[58px] pb-safe bg-white/95 dark:bg-[#151C24]/95 backdrop-blur-md border-t border-[#E5DFD5] dark:border-slate-800 grid grid-cols-5"
      >
        {(
          [
            { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
            { id: 'resume-roast', label: 'Roast', icon: FileSearch },
            { id: 'job-gap', label: 'Gap', icon: Compass },
            { id: 'interview-studio', label: 'Studio', icon: MessageSquare },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleMobileNav(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium transition-colors ${
                active ? 'text-[#C2410C] dark:text-orange-400' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="mt-0.5 truncate max-w-[64px]">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
            mobileMenuOpen ? 'text-[#C2410C]' : 'text-slate-600 dark:text-slate-400'
          }`}
          aria-expanded={mobileMenuOpen}
        >
          <Menu className="w-5 h-5" />
          <span className="mt-0.5">{t.nav.more}</span>
        </button>
      </nav>

      {/* Mobile More Drawer Sheet */}
      {mobileMenuOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="All HireHive tools"
        >
          <div className="w-full bg-white dark:bg-[#151C24] rounded-t-2xl border-t border-[#E5DFD5] dark:border-slate-800 p-5 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <span className="font-display font-bold text-base text-slate-900 dark:text-white">
                {t.brandName} · {t.tagline}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 mb-5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMobileNav(item.id)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-sm font-medium min-h-[48px] ${
                      active
                        ? 'border-[#C2410C] bg-[#C2410C]/10 text-[#C2410C] dark:text-orange-400'
                        : 'border-[#E5DFD5] dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
              {(profile.role === 'admin' || profile.isAdminMode) && (
                <button
                  type="button"
                  onClick={() => handleMobileNav('admin')}
                  className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E5DFD5] dark:border-slate-800 text-left text-sm font-medium min-h-[48px] text-slate-800 dark:text-slate-200"
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.nav.admin}</span>
                </button>
              )}
            </div>

            <div className="border-t border-[#E5DFD5] dark:border-slate-800 pt-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="mobile-locale" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Language
                </label>
                <select
                  id="mobile-locale"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as Locale)}
                  className="text-sm bg-[#FAF8F5] dark:bg-slate-900 border border-[#E5DFD5] dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-slate-200"
                >
                  <option value="en">English</option>
                  <option value="kn">ಕನ್ನಡ (Kannada)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 pt-1">
                <button type="button" onClick={() => handleMobileNav('landing')} className="hover:underline">
                  {t.nav.landing}
                </button>
                <button type="button" onClick={() => handleMobileNav('privacy')} className="hover:underline">
                  {t.common.privacyNotice}
                </button>
                <button type="button" onClick={() => handleMobileNav('terms')} className="hover:underline">
                  {t.common.termsNotice}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

const ToastStack: React.FC<{
  toasts: { id: string; text: string; tone: 'neutral' | 'success' | 'error' }[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="no-print fixed bottom-20 lg:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)]"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-sm text-sm ${
            toast.tone === 'error'
              ? 'bg-red-50 dark:bg-red-950/90 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
              : toast.tone === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                : 'bg-white dark:bg-slate-900 border-[#E5DFD5] dark:border-slate-700 text-slate-900 dark:text-slate-100'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss message"
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
