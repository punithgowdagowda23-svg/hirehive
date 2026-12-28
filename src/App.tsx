/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AdminCmsView } from './components/AdminCmsView';
import { AppShell } from './components/AppShell';
import { BillingView } from './components/BillingView';
import { CertificationsView } from './components/CertificationsView';
import { AnalyticsView } from './components/AnalyticsView';
import { EmployerPortalView } from './components/EmployerPortalView';
import { ProjectLabView } from './components/ProjectLabView';
import { RecommendationsView } from './components/RecommendationsView';
import { DashboardView } from './components/DashboardView';
import { InterviewStudioView } from './components/InterviewStudioView';
import { JobGapView } from './components/JobGapView';
import { JobsView } from './components/JobsView';
import { LandingView } from './components/LandingView';
import { LearnView } from './components/LearnView';
import { PortfolioBuilderView } from './components/PortfolioBuilderView';
import { PrivacyView, ProfileView, TermsView } from './components/ProfileAndLegalView';
import { PublicPortfolioView } from './components/PublicPortfolioView';
import { ResumeRoastView } from './components/ResumeRoastView';
import { AppStateProvider, useAppState } from './context/AppStateContext';

const RouteRenderer: React.FC = () => {
  const { route } = useAppState();

  switch (route) {
    case 'landing':
      return <LandingView />;
    case 'dashboard':
      return <DashboardView />;
    case 'analytics':
      return <AnalyticsView />;
    case 'recommendations':
      return <RecommendationsView />;
    case 'project-lab':
      return <ProjectLabView />;
    case 'employer-portal':
      return <EmployerPortalView />;
    case 'resume-roast':
      return <ResumeRoastView />;
    case 'job-gap':
      return <JobGapView />;
    case 'interview-studio':
      return <InterviewStudioView />;
    case 'portfolio-builder':
      return <PortfolioBuilderView />;
    case 'learn':
      return <LearnView />;
    case 'certifications':
      return <CertificationsView />;
    case 'jobs':
      return <JobsView />;
    case 'billing':
      return <BillingView />;
    case 'profile':
      return <ProfileView />;
    case 'privacy':
      return <PrivacyView />;
    case 'terms':
      return <TermsView />;
    case 'admin':
      return <AdminCmsView />;
    case 'public-portfolio':
      return <PublicPortfolioView />;
    default:
      return <LandingView />;
  }
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 max-w-lg mx-auto my-12 rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] space-y-3 text-center">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            View failed to render
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppStateProvider>
      <AppShell>
        <AppErrorBoundary>
          <RouteRenderer />
        </AppErrorBoundary>
      </AppShell>
    </AppStateProvider>
  );
}
