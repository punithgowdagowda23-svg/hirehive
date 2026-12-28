import { Locale } from '../types/hirehive';

export interface TranslationDictionary {
  brandName: string;
  tagline: string;
  nav: {
    landing: string;
    dashboard: string;
    resumeRoast: string;
    jobGap: string;
    interviewStudio: string;
    portfolioBuilder: string;
    learn: string;
    certifications: string;
    jobs: string;
    billing: string;
    profile: string;
    admin: string;
    more: string;
  };
  common: {
    lightMode: string;
    darkMode: string;
    signIn: string;
    signOut: string;
    getStarted: string;
    openDashboard: string;
    save: string;
    cancel: string;
    retry: string;
    delete: string;
    exportJson: string;
    loading: string;
    aiGeneratedLabel: string;
    demoDataLabel: string;
    privacyNotice: string;
    termsNotice: string;
    reviewLanguageNotice: string;
  };
  landing: {
    eyebrow: string;
    heroTitle: string;
    heroSubtitle: string;
    primaryCta: string;
    secondaryCta: string;
    noHumanReviewBanner: string;
    disciplinesHeading: string;
    modulesHeading: string;
    plansHeading: string;
    plansSubheading: string;
  };
  dashboard: {
    welcomePrefix: string;
    readinessOverview: string;
    quickActions: string;
    recommendedRoles: string;
    emptyHint: string;
  };
  resumeRoast: {
    title: string;
    subtitle: string;
    privacyBanner: string;
    selectRoleLabel: string;
    runScan: string;
    skipUpload: string;
    illustrativeNote: string;
  };
  jobGap: {
    title: string;
    subtitle: string;
    estimateDisclaimer: string;
  };
  interview: {
    title: string;
    subtitle: string;
    guardrailNotice: string;
    startSession: string;
    offlineDemoBtn: string;
    submitAnswer: string;
    flagFeedback: string;
  };
  portfolio: {
    title: string;
    subtitle: string;
    integrityNotice: string;
    aiDraftBtn: string;
    previewBtn: string;
    publishBtn: string;
    unpublishBtn: string;
  };
  learn: {
    title: string;
    subtitle: string;
    certificateDisclaimer: string;
  };
  certifications: {
    title: string;
    subtitle: string;
    externalDisclaimer: string;
  };
  jobs: {
    title: string;
    subtitle: string;
    directoryDisclaimer: string;
  };
  profile: {
    title: string;
    subtitle: string;
    consentHeading: string;
    dataControlsHeading: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationDictionary> = {
  en: {
    brandName: 'HireHive',
    tagline: 'Learn it. Build it. Get hired.',
    nav: {
      landing: 'Overview',
      dashboard: 'Dashboard',
      resumeRoast: 'Resume Roast',
      jobGap: 'Job Gap',
      interviewStudio: 'Interview Studio',
      portfolioBuilder: 'Portfolio Builder',
      learn: 'Learn',
      certifications: 'Free Certifications',
      jobs: 'Jobs',
      billing: 'Plans & Billing',
      profile: 'Profile & Privacy',
      admin: 'Admin CMS',
      more: 'More',
    },
    common: {
      lightMode: 'Light',
      darkMode: 'Dark',
      signIn: 'Sign in',
      signOut: 'Sign out',
      getStarted: 'Start Career Check',
      openDashboard: 'Open Workspace',
      save: 'Save',
      cancel: 'Cancel',
      retry: 'Retry',
      delete: 'Delete',
      exportJson: 'Export My Data (JSON)',
      loading: 'Processing…',
      aiGeneratedLabel: 'AI-generated coaching — may contain inaccuracies; verify critical details.',
      demoDataLabel: 'Sample demo data for evaluation',
      privacyNotice: 'Privacy Notice',
      termsNotice: 'Terms of Use',
      reviewLanguageNotice: '',
    },
    landing: {
      eyebrow: 'For Technical & Non-Technical Indian Students',
      heroTitle: 'Move from career uncertainty to demonstrable job readiness.',
      heroSubtitle:
        'Role-aware resume checks in your browser, honest skill-gap mapping, practical micro-courses, verified free certifications, one-on-one AI mock interviews, and a student-controlled portfolio builder.',
      primaryCta: 'Launch Career Workspace',
      secondaryCta: 'Try Free Browser Resume Roast',
      noHumanReviewBanner:
        'Transparent by design: HireHive uses local rule-based checks and AI coaching. We do not offer human resume reviews, review queues, or guaranteed job placements.',
      disciplinesHeading: 'Built for every campus stream — never judged by one template',
      modulesHeading: 'One connected workflow from skills to applications',
      plansHeading: 'Flexible Student Plans & Quotas',
      plansSubheading:
        'Local browser Resume Roast and core learning tools remain accessible on Free Forever. Paid Razorpay tiers unlock expanded AI Interview Studio sessions, hints, AI Portfolio enhancements, and all 5 templates.',
    },
    dashboard: {
      welcomePrefix: 'Welcome back,',
      readinessOverview: 'Your Readiness Progress',
      quickActions: 'Recommended Next Steps',
      recommendedRoles: 'Curated Roles Explained for Your Profile',
      emptyHint: 'Run a local Resume Roast or update your Job Gap skills to personalise your workspace.',
    },
    resumeRoast: {
      title: 'Resume Roast — Local ATS-Readiness Check',
      subtitle:
        'Select your target role family first so a B.Com, Mechanical, or Marketing resume is scored fairly on relevant evidence.',
      privacyBanner:
        'Local browser processing: Your PDF, DOCX, or text stays on this device. Raw resume text is never uploaded or sent to an AI model for the free scan.',
      selectRoleLabel: 'Target Role Family & Track',
      runScan: 'Score Resume Locally',
      skipUpload: 'Skip upload & enter skills manually',
      illustrativeNote: 'Illustrative post-fix estimate only — never a promise or hiring prediction.',
    },
    jobGap: {
      title: 'Job Gap Meter',
      subtitle: 'Compare your demonstrated evidence against must-have and preferred skills for your chosen track.',
      estimateDisclaimer:
        'Estimate based solely on the resume text, self-assessments, and portfolio facts you supplied. Keyword presence does not prove workplace competence.',
    },
    interview: {
      title: 'AI Interview Studio',
      subtitle: 'Private one-on-one text mock interviews tailored to your role, seniority, and language.',
      guardrailNotice:
        'AI feedback is coaching, not a hiring decision, personality diagnosis, or guarantee. Protected attributes (gender, caste, religion, accent, disability) are never scored.',
      startSession: 'Start AI Mock Interview',
      offlineDemoBtn: 'Practice in Offline Demo Mode',
      submitAnswer: 'Submit Answer',
      flagFeedback: 'Flag inaccurate feedback',
    },
    portfolio: {
      title: 'AI Portfolio Builder',
      subtitle: 'Guided portfolio editor built strictly from facts you provide. Private draft by default.',
      integrityNotice:
        'Integrity guarantee: AI drafts never invent employers, grades, metrics, or projects. Contact fields stay hidden unless you explicitly enable them.',
      aiDraftBtn: 'Draft Copy with AI',
      previewBtn: 'Preview',
      publishBtn: 'Publish Portfolio',
      unpublishBtn: 'Unpublish',
    },
    learn: {
      title: 'Learning Hub',
      subtitle: 'Focused micro-courses with practical tasks, quizzes, and verifiable completion records.',
      certificateDisclaimer:
        'HireHive Certificates of Completion are non-accredited learning records and are not equivalent to government-approved or third-party professional certifications.',
    },
    certifications: {
      title: 'Free Certification Directory',
      subtitle: 'Verified third-party learning portals with transparent registration, learning, badge, and exam cost labels.',
      externalDisclaimer:
        'HireHive does not issue third-party certificates. Verify current eligibility and exam fees directly on the official provider site before enrolling.',
    },
    jobs: {
      title: 'Curated Jobs & Internships',
      subtitle: 'Manually checked official career links with clear eligibility, checked-on dates, and expiry filtering.',
      directoryDisclaimer:
        'Sample curated directory. Always confirm active openings and eligibility directly on the employer career portal.',
    },
    profile: {
      title: 'Profile, Consent & Data Controls',
      subtitle: 'Manage your discipline, language, AI data consent, JSON export, and complete account deletion.',
      consentHeading: 'Explicit Consent Controls',
      dataControlsHeading: 'Export & Deletion Rights',
    },
  },
  kn: {
    brandName: 'HireHive',
    tagline: 'ಕಲಿಯಿರಿ. ನಿರ್ಮಿಸಿ. ಉದ್ಯೋಗ ಪಡೆಯಿರಿ.',
    nav: {
      landing: 'ಅವಲೋಕನ',
      dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      resumeRoast: 'ರೆಸ್ಯೂಮ್ ಪರಿಶೀಲನೆ',
      jobGap: 'ಕೌಶಲ್ಯ ಅಂತರ',
      interviewStudio: 'AI ಸಂದರ್ಶನ ಸ್ಟುಡಿಯೋ',
      portfolioBuilder: 'ಪೋರ್ಟ್‌ಫೋಲಿಯೋ ಬಿಲ್ಡರ್',
      learn: 'ಕಲಿಕೆ',
      certifications: 'ಉಚಿತ ಪ್ರಮಾಣಪತ್ರಗಳು',
      jobs: 'ಉದ್ಯೋಗಗಳು',
      billing: 'ಯೋಜನೆಗಳು ಮತ್ತು ಬಿಲ್ಲಿಂಗ್',
      profile: 'ಪ್ರೊಫೈಲ್ ಮತ್ತು ಗೌಪ್ಯತೆ',
      admin: 'ಆಡಳಿತ CMS',
      more: 'ಇನ್ನಷ್ಟು',
    },
    common: {
      lightMode: 'ಬೆಳಕು',
      darkMode: 'ಕತ್ತಲೆ',
      signIn: 'ಸೈನ್ ಇನ್',
      signOut: 'ಸೈನ್ ಔಟ್',
      getStarted: 'ವೃತ್ತಿ ಪರಿಶೀಲನೆ ಪ್ರಾರಂಭಿಸಿ',
      openDashboard: 'ಕಾರ್ಯಕ್ಷೇತ್ರ ತೆರೆಯಿರಿ',
      save: 'ಉಳಿಸಿ',
      cancel: 'ರದ್ದುಮಾಡಿ',
      retry: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
      delete: 'ಅಳಿಸಿ',
      exportJson: 'ನನ್ನ ಡೇಟಾ ರಫ್ತು (JSON)',
      loading: 'ಪ್ರಕ್ರಿಯೆ ನಡೆಯುತ್ತಿದೆ…',
      aiGeneratedLabel: 'AI-ರಚಿತ ಮಾರ್ಗದರ್ಶನ — ದೋಷಗಳಿರಬಹುದು; ಪ್ರಮುಖ ಮಾಹಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ.',
      demoDataLabel: 'ಮೌಲ್ಯಮಾಪನಕ್ಕಾಗಿ ಮಾದರಿ ಡೇಟಾ',
      privacyNotice: 'ಗೌಪ್ಯತಾ ಸೂಚನೆ',
      termsNotice: 'ಬಳಕೆಯ ನಿಯಮಗಳು',
      reviewLanguageNotice: 'ಕನ್ನಡ ಕಾನೂನು/ಗೌಪ್ಯತಾ ಪಠ್ಯವು ವಾಣಿಜ್ಯ ಬಿಡುಗಡೆಯ ಮೊದಲು ತಜ್ಞರ ಪರಿಶೀಲನೆಗೆ ಒಳಪಟ್ಟಿರುತ್ತದೆ.',
    },
    landing: {
      eyebrow: 'ತಾಂತ್ರಿಕ ಮತ್ತು ತಾಂತ್ರಿಕೇತರ ಭಾರತೀಯ ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ',
      heroTitle: 'ವೃತ್ತಿ ಗೊಂದಲದಿಂದ ಸ್ಪಷ್ಟ ಉದ್ಯೋಗ ಸಿದ್ಧತೆಗೆ ಸಾಗಿ.',
      heroSubtitle:
        'ನಿಮ್ಮ ಬ್ರೌಸರ್‌ನಲ್ಲಿಯೇ ಪಾತ್ರ-ಆಧಾರಿತ ರೆಸ್ಯೂಮ್ ಪರಿಶೀಲನೆ, ಕೌಶಲ್ಯ ಅಂತರ ವಿಶ್ಲೇಷಣೆ, ಪ್ರಾಯೋಗಿಕ ಕೋರ್ಸ್‌ಗಳು, ಉಚಿತ ಪ್ರಮಾಣಪತ್ರ ಮಾರ್ಗದರ್ಶಿ, AI ಸಂದರ್ಶನ ಅಭ್ಯಾಸ ಮತ್ತು ಪೋರ್ಟ್‌ಫೋಲಿಯೋ ನಿರ್ಮಾಣ.',
      primaryCta: 'ಕಾರ್ಯಕ್ಷೇತ್ರ ಪ್ರಾರಂಭಿಸಿ',
      secondaryCta: 'ಉಚಿತ ಬ್ರೌಸರ್ ರೆಸ್ಯೂಮ್ ಪರಿಶೀಲನೆ',
      noHumanReviewBanner:
        'ಪಾರದರ್ಶಕ ವಿನ್ಯಾಸ: HireHive ಸ್ಥಳೀಯ ನಿಯಮ-ಆಧಾರಿತ ಪರಿಶೀಲನೆ ಮತ್ತು AI ತರಬೇತಿಯನ್ನು ಬಳಸುತ್ತದೆ. ಮಾನವ ರೆಸ್ಯೂಮ್ ವಿಮರ್ಶೆ ಅಥವಾ ಉದ್ಯೋಗ ಖಾತರಿಯನ್ನು ನೀಡುವುದಿಲ್ಲ.',
      disciplinesHeading: 'ಪ್ರತಿ ವಿಭಾಗದ ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ',
      modulesHeading: 'ಕೌಶಲ್ಯದಿಂದ ಅರ್ಜಿಯವರೆಗೆ ಒಂದೇ ಮಾರ್ಗದರ್ಶಿ',
      plansHeading: 'ವಿದ್ಯಾರ್ಥಿ ಯೋಜನೆಗಳು ಮತ್ತು ಕೋಟಾಗಳು',
      plansSubheading:
        'ಸ್ಥಳೀಯ ಬ್ರೌಸರ್ ರೆಸ್ಯೂಮ್ ಪರಿಶೀಲನೆ ಮತ್ತು ಮೂಲ ಕಲಿಕಾ ಸಾಧನಗಳು Free Forever ನಲ್ಲಿ ಲಭ್ಯ. ಪಾವತಿಸಿದ ಯೋಜನೆಗಳು ಹೆಚ್ಚಿನ AI ಸಂದರ್ಶನಗಳು ಮತ್ತು ಎಲ್ಲಾ 5 ಪೋರ್ಟ್‌ಫೋಲಿಯೋ ಟೆಂಪ್ಲೇಟ್‌ಗಳನ್ನು ಅನ್‌ಲಾಕ್ ಮಾಡುತ್ತವೆ.',
    },
    dashboard: {
      welcomePrefix: 'ಮರಳಿ ಸ್ವಾಗತ,',
      readinessOverview: 'ನಿಮ್ಮ ಸಿದ್ಧತಾ ಪ್ರಗತಿ',
      quickActions: 'ಮುಂದಿನ ಶಿಫಾರಸು ಹಂತಗಳು',
      recommendedRoles: 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ಗೆ ಸೂಕ್ತವಾದ ಪಾತ್ರಗಳು',
      emptyHint: 'ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರವನ್ನು ವೈಯಕ್ತೀಕರಿಸಲು ರೆಸ್ಯೂಮ್ ಪರಿಶೀಲನೆ ನಡೆಸಿ.',
    },
    resumeRoast: {
      title: 'ರೆಸ್ಯೂಮ್ ರೋಸ್ಟ್ — ಸ್ಥಳೀಯ ATS ಪರಿಶೀಲನೆ',
      subtitle: 'ಮೊದಲು ನಿಮ್ಮ ಗುರಿ ಪಾತ್ರದ ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
      privacyBanner: 'ಸ್ಥಳೀಯ ಬ್ರೌಸರ್ ಪ್ರಕ್ರಿಯೆ: ನಿಮ್ಮ ರೆಸ್ಯೂಮ್ ಪಠ್ಯವನ್ನು ಸರ್ವರ್ ಅಥವಾ AI ಗೆ ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ.',
      selectRoleLabel: 'ಗುರಿ ಪಾತ್ರ ವಿಭಾಗ',
      runScan: 'ಸ್ಥಳೀಯವಾಗಿ ಸ್ಕೋರ್ ಮಾಡಿ',
      skipUpload: 'ಅಪ್‌ಲೋಡ್ ಬಿಟ್ಟು ಕೌಶಲ್ಯಗಳನ್ನು ನಮೂದಿಸಿ',
      illustrativeNote: 'ಇದು ಕೇವಲ ಅಂದಾಜು ಮಾತ್ರ — ಉದ್ಯೋಗ ಖಾತರಿಯಲ್ಲ.',
    },
    jobGap: {
      title: 'ಉದ್ಯೋಗ ಕೌಶಲ್ಯ ಅಂತರ ಮೀಟರ್',
      subtitle: 'ನಿಮ್ಮ ಗುರಿ ಪಾತ್ರಕ್ಕೆ ಅಗತ್ಯವಿರುವ ಕೌಶಲ್ಯಗಳೊಂದಿಗೆ ನಿಮ್ಮ ಸಾಕ್ಷ್ಯವನ್ನು ಹೋಲಿಸಿ.',
      estimateDisclaimer: 'ನೀವು ನೀಡಿದ ಮಾಹಿತಿಯ ಆಧಾರದ ಮೇಲಿನ ಅಂದಾಜು ಮಾತ್ರ.',
    },
    interview: {
      title: 'AI ಸಂದರ್ಶನ ಸ್ಟುಡಿಯೋ',
      subtitle: 'ನಿಮ್ಮ ಪಾತ್ರ ಮತ್ತು ಮಟ್ಟಕ್ಕೆ ತಕ್ಕಂತೆ ಖಾಸಗಿ ಪಠ್ಯ ಅಣಕು ಸಂದರ್ಶನ.',
      guardrailNotice: 'AI ಪ್ರತಿಕ್ರಿಯೆಯು ಕೇವಲ ತರಬೇತಿಯಾಗಿದೆ; ನೇಮಕಾತಿ ನಿರ್ಧಾರವಲ್ಲ.',
      startSession: 'AI ಸಂದರ್ಶನ ಪ್ರಾರಂಭಿಸಿ',
      offlineDemoBtn: 'ಆಫ್‌ಲೈನ್ ಡೆಮೊ ಮೋಡ್‌ನಲ್ಲಿ ಅಭ್ಯಾಸ ಮಾಡಿ',
      submitAnswer: 'ಉತ್ತರ ಸಲ್ಲಿಸಿ',
      flagFeedback: 'ತಪ್ಪಾದ ಪ್ರತಿಕ್ರಿಯೆ ವರದಿ ಮಾಡಿ',
    },
    portfolio: {
      title: 'AI ಪೋರ್ಟ್‌ಫೋಲಿಯೋ ಬಿಲ್ಡರ್',
      subtitle: 'ನೀವು ನೀಡಿದ ಸತ್ಯಾಂಶಗಳಿಂದ ಮಾತ್ರ ಪೋರ್ಟ್‌ಫೋಲಿಯೋ ರಚಿಸಿ. ಪೂರ್ವನಿಯೋಜಿತವಾಗಿ ಖಾಸಗಿ.',
      integrityNotice: 'AI ಯಾವುದೇ ಸುಳ್ಳು ಯೋಜನೆಗಳು ಅಥವಾ ಅಂಕಿಅಂಶಗಳನ್ನು ಸೇರಿಸುವುದಿಲ್ಲ.',
      aiDraftBtn: 'AI ಮೂಲಕ ಕರಡು ರಚಿಸಿ',
      previewBtn: 'ಮುನ್ನೋಟ',
      publishBtn: 'ಪ್ರಕಟಿಸಿ',
      unpublishBtn: 'ಪ್ರಕಟಣೆ ಹಿಂಪಡೆಯಿರಿ',
    },
    learn: {
      title: 'ಕಲಿಕಾ ಕೇಂದ್ರ',
      subtitle: 'ಪ್ರಾಯೋಗಿಕ ಕಾರ್ಯಗಳು ಮತ್ತು ರಸಪ್ರಶ್ನೆಗಳೊಂದಿಗೆ ಕಿರು ಕೋರ್ಸ್‌ಗಳು.',
      certificateDisclaimer: 'HireHive ಪೂರ್ಣಗೊಳಿಸುವಿಕೆ ಪ್ರಮಾಣಪತ್ರವು ಮಾನ್ಯತೆ ಪಡೆದ ವೃತ್ತಿಪರ ಪ್ರಮಾಣಪತ್ರವಲ್ಲ.',
    },
    certifications: {
      title: 'ಉಚಿತ ಪ್ರಮಾಣಪತ್ರ ಕೋಶ',
      subtitle: 'ಸ್ಪಷ್ಟ ಶುಲ್ಕ ಮತ್ತು ಅರ್ಹತಾ ಲೇಬಲ್‌ಗಳೊಂದಿಗೆ ಅಧಿಕೃತ ಕಲಿಕಾ ತಾಣಗಳು.',
      externalDisclaimer: 'HireHive ಮೂರನೇ ವ್ಯಕ್ತಿಯ ಪ್ರಮಾಣಪತ್ರಗಳನ್ನು ನೀಡುವುದಿಲ್ಲ.',
    },
    jobs: {
      title: 'ಪರಿಶೀಲಿಸಿದ ಉದ್ಯೋಗಗಳು ಮತ್ತು ಇಂಟರ್ನ್‌ಶಿಪ್‌ಗಳು',
      subtitle: 'ಪರಿಶೀಲಿಸಿದ ದಿನಾಂಕ ಮತ್ತು ಅಧಿಕೃತ ಅರ್ಜಿ ಲಿಂಕ್‌ಗಳೊಂದಿಗೆ ಅವಕಾಶಗಳು.',
      directoryDisclaimer: 'ಮಾದರಿ ಪಟ್ಟಿ — ಅಧಿಕೃತ ತಾಣದಲ್ಲಿ ಸಕ್ರಿಯ ಸ್ಥಿತಿಯನ್ನು ದೃಢೀಕರಿಸಿ.',
    },
    profile: {
      title: 'ಪ್ರೊಫೈಲ್, ಸಮ್ಮತಿ ಮತ್ತು ಡೇಟಾ ನಿಯಂತ್ರಣಗಳು',
      subtitle: 'ನಿಮ್ಮ ವಿಭಾಗ, ಭಾಷೆ, ಸಮ್ಮತಿ ಮತ್ತು ಡೇಟಾ ಅಳಿಸುವಿಕೆಯನ್ನು ನಿರ್ವಹಿಸಿ.',
      consentHeading: 'ಸ್ಪಷ್ಟ ಸಮ್ಮತಿ ನಿಯಂತ್ರಣಗಳು',
      dataControlsHeading: 'ರಫ್ತು ಮತ್ತು ಅಳಿಸುವಿಕೆ ಹಕ್ಕುಗಳು',
    },
  },
  hi: {
    brandName: 'HireHive',
    tagline: 'सीखें। बनाएं। नौकरी पाएं।',
    nav: {
      landing: 'परिचय',
      dashboard: 'डैशबोर्ड',
      resumeRoast: 'रिज़्यूमे जांच',
      jobGap: 'कौशल अंतर',
      interviewStudio: 'AI साक्षात्कार स्टूडियो',
      portfolioBuilder: 'पोर्टफोलियो बिल्डर',
      learn: 'लर्निंग हब',
      certifications: 'मुफ़्त प्रमाणपत्र',
      jobs: 'नौकरियां',
      billing: 'प्लान और बिलिंग',
      profile: 'प्रोफ़ाइल और गोपनीयता',
      admin: 'एडमिन CMS',
      more: 'अधिक',
    },
    common: {
      lightMode: 'लाइट',
      darkMode: 'डार्क',
      signIn: 'साइन इन',
      signOut: 'साइन आउट',
      getStarted: 'करियर जांच शुरू करें',
      openDashboard: 'वर्कस्पेस खोलें',
      save: 'सहेजें',
      cancel: 'रद्द करें',
      retry: 'पुनः प्रयास करें',
      delete: 'हटाएं',
      exportJson: 'मेरा डेटा निर्यात करें (JSON)',
      loading: 'प्रोसेस हो रहा है…',
      aiGeneratedLabel: 'AI-जनित कोचिंग — त्रुटियां संभव हैं; मुख्य विवरण स्वयं जांचें।',
      demoDataLabel: 'मूल्यांकन के लिए नमूना डेटा',
      privacyNotice: 'गोपनीयता सूचना',
      termsNotice: 'उपयोग की शर्तें',
      reviewLanguageNotice: 'व्यावसायिक लॉन्च से पहले हिंदी कानूनी/गोपनीयता पाठ की विशेषज्ञ समीक्षा आवश्यक है।',
    },
    landing: {
      eyebrow: 'तकनीकी और गैर-तकनीकी भारतीय छात्रों के लिए',
      heroTitle: 'करियर की अनिश्चितता से प्रमाणित जॉब रेडीनेस तक बढ़ें।',
      heroSubtitle:
        'ब्राउज़र में भूमिका-आधारित रिज़्यूमे जांच, कौशल-अंतर विश्लेषण, व्यावहारिक मिनी-कोर्स, सत्यापित मुफ़्त प्रमाणपत्र निर्देशिका, AI मॉक इंटरव्यू और छात्र-नियंत्रित पोर्टफोलियो बिल्डर।',
      primaryCta: 'करियर वर्कस्पेस खोलें',
      secondaryCta: 'मुफ़्त ब्राउज़र रिज़्यूमे जांच',
      noHumanReviewBanner:
        'पारदर्शी डिज़ाइन: HireHive स्थानीय नियम-आधारित जांच और AI कोचिंग का उपयोग करता है। कोई मानव रिज़्यूमे समीक्षा या नौकरी की गारंटी नहीं है।',
      disciplinesHeading: 'हर स्ट्रीम के लिए — एक ही टेम्पलेट से कभी नहीं परखा जाता',
      modulesHeading: 'कौशल से आवेदन तक एक जुड़ा हुआ मार्ग',
      plansHeading: 'छात्र सब्सक्रिप्शन प्लान और कोटा',
      plansSubheading:
        'स्थानीय ब्राउज़र रिज़्यूमे जांच और मुख्य लर्निंग टूल्स Free Forever में उपलब्ध हैं। पेड प्लान अतिरिक्त AI इंटरव्यू सत्र, हिंट और सभी 5 पोर्टफोलियो टेम्पलेट अनलॉक करते हैं।',
    },
    dashboard: {
      welcomePrefix: 'वापसी पर स्वागत है,',
      readinessOverview: 'आपकी तैयारी की प्रगति',
      quickActions: 'सुझाए गए अगले कदम',
      recommendedRoles: 'आपकी प्रोफ़ाइल के लिए उपयुक्त भूमिकाएं',
      emptyHint: 'अपने वर्कस्पेस को वैयक्तिकृत करने के लिए स्थानीय रिज़्यूमे जांच चलाएं।',
    },
    resumeRoast: {
      title: 'रिज़्यूमे रोस्ट — स्थानीय ATS तैयारी जांच',
      subtitle: 'निष्पक्ष स्कोरिंग के लिए पहले अपना लक्ष्य रोल परिवार चुनें।',
      privacyBanner: 'स्थानीय ब्राउज़र प्रोसेसिंग: आपका रिज़्यूमे डेटा इस डिवाइस पर रहता है और मुफ़्त स्कैन के लिए कभी अपलोड नहीं होता।',
      selectRoleLabel: 'लक्ष्य भूमिका परिवार और ट्रैक',
      runScan: 'स्थानीय रूप से स्कोर करें',
      skipUpload: 'अपलोड छोड़ें और कौशल मैन्युअल रूप से दर्ज करें',
      illustrativeNote: 'केवल उदाहरण अनुमान — कोई वादा या भर्ती भविष्यवाणी नहीं।',
    },
    jobGap: {
      title: 'जॉब गैप मीटर',
      subtitle: 'अपने चुने हुए ट्रैक के लिए आवश्यक और वांछित कौशलों से अपने प्रमाणों की तुलना करें।',
      estimateDisclaimer: 'केवल आपके द्वारा दिए गए टेक्स्ट और प्रोफ़ाइल जानकारी पर आधारित अनुमान।',
    },
    interview: {
      title: 'AI साक्षात्कार स्टूडियो',
      subtitle: 'आपकी भूमिका, स्तर और भाषा के अनुसार निजी टेक्स्ट मॉक इंटरव्यू।',
      guardrailNotice: 'AI फ़ीडबैक केवल कोचिंग है, भर्ती निर्णय या व्यक्तित्व निदान नहीं।',
      startSession: 'AI मॉक इंटरव्यू शुरू करें',
      offlineDemoBtn: 'ऑफ़लाइन डेमो मोड में अभ्यास करें',
      submitAnswer: 'उत्तर सबमिट करें',
      flagFeedback: 'गलत फ़ीडबैक की रिपोर्ट करें',
    },
    portfolio: {
      title: 'AI पोर्टफोलियो बिल्डर',
      subtitle: 'केवल आपके द्वारा दिए गए तथ्यों से निर्देशित पोर्टफोलियो संपादक। डिफ़ॉल्ट रूप से निजी ड्राफ़्ट।',
      integrityNotice: 'ईमानदारी नियम: AI कभी भी नियोक्ता, अंक या प्रोजेक्ट काल्पनिक रूप से नहीं जोड़ता।',
      aiDraftBtn: 'AI से ड्राफ़्ट तैयार करें',
      previewBtn: 'पूर्वावलोकन',
      publishBtn: 'प्रकाशित करें',
      unpublishBtn: 'अप्रकाशित करें',
    },
    learn: {
      title: 'लर्निंग हब',
      subtitle: 'व्यावहारिक कार्यों, क्विज़ और सत्यापन योग्य पूर्णता रिकॉर्ड के साथ माइक्रो-कोर्स।',
      certificateDisclaimer: 'HireHive पूर्णता प्रमाणपत्र गैर-मान्यता प्राप्त है और सरकारी या तृतीय-पक्ष प्रमाणपत्र के बराबर नहीं है।',
    },
    certifications: {
      title: 'मुफ़्त प्रमाणपत्र निर्देशिका',
      subtitle: 'स्पष्ट पंजीकरण, लर्निंग, बैज और परीक्षा शुल्क लेबल वाले सत्यापित स्रोत।',
      externalDisclaimer: 'HireHive बाहरी प्रमाणपत्र जारी नहीं करता। नामांकन से पहले आधिकारिक साइट पर शर्तें जांचें।',
    },
    jobs: {
      title: 'क्यूरेटेड नौकरियां और इंटर्नशिप',
      subtitle: 'जांची गई तारीख और आधिकारिक करियर लिंक के साथ अवसर।',
      directoryDisclaimer: 'नमूना निर्देशिका — कृपया नियोक्ता पोर्टल पर सक्रिय स्थिति की पुष्टि करें।',
    },
    profile: {
      title: 'प्रोफ़ाइल, सहमति और डेटा नियंत्रण',
      subtitle: 'अपना विषय, भाषा, AI सहमति, JSON निर्यात और खाता हटाना प्रबंधित करें।',
      consentHeading: 'स्पष्ट सहमति नियंत्रण',
      dataControlsHeading: 'डेटा निर्यात और हटाने के अधिकार',
    },
  },
};
