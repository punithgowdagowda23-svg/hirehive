export type Locale = 'en' | 'kn' | 'hi';

export type ThemeMode = 'light' | 'dark';

export type RouteId =
  | 'landing'
  | 'dashboard'
  | 'analytics'
  | 'recommendations'
  | 'resume-roast'
  | 'job-gap'
  | 'project-lab'
  | 'interview-studio'
  | 'portfolio-builder'
  | 'learn'
  | 'certifications'
  | 'jobs'
  | 'billing'
  | 'profile'
  | 'employer-portal'
  | 'privacy'
  | 'terms'
  | 'admin'
  | 'public-portfolio';

export type RoleFamilyId =
  | 'software-it'
  | 'ai-data'
  | 'engineering-core'
  | 'commerce-finance'
  | 'business-management'
  | 'arts-science-research';

export type ProficiencyLevel = 'Beginner' | 'Working' | 'Proficient' | 'Advanced';

export interface RoleSkill {
  id: string;
  name: string;
  synonyms: string[];
  importance: 'must-have' | 'preferred';
  targetProficiency: ProficiencyLevel;
  observableBehavior: string;
  evidenceExample: string;
  linkedCourseId?: string;
  recommendedProject: string;
  actionType: 'learn' | 'task' | 'project' | 'interview' | 'evidence';
}

export interface RoleProfile {
  id: string;
  familyId: RoleFamilyId;
  familyLabel: string;
  title: string;
  description: string;
  exampleTracks: string[];
  skills: RoleSkill[];
  sampleBullets: {
    weak: string;
    strong: string;
  }[];
}

export interface CriterionBreakdown {
  id: string;
  label: string;
  score: number;
  maxPoints: number;
  note: string;
}

export interface ResumeRoastResult {
  roleId: string;
  roleTitle: string;
  familyLabel: string;
  totalScore: number;
  illustrativePostFixScore: number;
  criteria: CriterionBreakdown[];
  topFixes: string[];
  matchedSkills: string[];
  missingMustHaves: string[];
  plainExplanation: string;
  wordCount: number;
  analyzedAt: string;
}

export interface SkillGapProgress {
  status: 'not-started' | 'started' | 'completed';
  selfAssessed: boolean;
  proofNote: string;
  updatedAt?: string;
}

export interface LearningLesson {
  id: string;
  title: string;
  durationMinutes: number;
  summary: string;
  keyTakeaways: string[];
  practicalTask: string;
  quiz: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface LearningCourse {
  id: string;
  title: string;
  track: 'Technical' | 'Commerce / Finance' | 'Business / Marketing' | 'Professional Skills' | 'Science / Research';
  level: 'Beginner' | 'Intermediate';
  durationLabel: string;
  language: string;
  version: string;
  prerequisites: string;
  description: string;
  isFree: boolean;
  lessons: LearningLesson[];
  status: 'published' | 'draft';
}

export interface CourseProgress {
  completedLessonIds: string[];
  quizScores: Record<string, boolean>;
  taskNotes: Record<string, string>;
  certificateId?: string;
  certificateIssuedAt?: string;
}

export type CertificationCategoryTag =
  | 'Technical'
  | 'Non-Technical'
  | 'AI & Machine Learning'
  | 'Data Analytics'
  | 'Software Development'
  | 'Cybersecurity'
  | 'Cloud Computing'
  | 'Business'
  | 'Marketing'
  | 'Communication'
  | 'Management';

export interface CertificationEntry {
  id: string;
  provider: string;
  title: string;
  discipline:
    | 'CS/IT'
    | 'AI/data'
    | 'Engineering'
    | 'Commerce/finance'
    | 'Business/marketing'
    | 'Arts/communication'
    | 'Science/research'
    | 'General employability';
  categories?: CertificationCategoryTag[];
  skillsCovered?: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'All levels';
  estimatedDuration: string;
  language: string;
  assessmentMethod: string;
  registrationRequirements?: string;
  officialUrl: string;
  freeRegistration: boolean;
  freeLearning: boolean;
  freeAssessment?: boolean;
  freeCredential: boolean;
  freeBadgeOnly: boolean;
  paidExamOrCertificate: boolean;
  conditionalStudentAccess: boolean;
  costSummary: string;
  checkedOn: string;
  nextReviewDue: string;
  verificationStatus: 'Verified' | 'Needs Review' | 'Expired';
  adminNotes: string;
  isActive?: boolean;
}

export interface SavedCertification {
  certId: string;
  status: 'planned' | 'in-progress' | 'completed';
  savedAt: string;
}

export type SeniorityLevel = 'Student / Intern' | 'Fresher (0 yrs)' | 'Junior (1-2 yrs)' | 'Mid-level (2-4 yrs)';
export type InterviewType = 'Mixed' | 'Technical' | 'Behavioral' | 'Situational' | 'Role-specific' | 'HR' | 'Case';
export type InterviewDifficulty = 'Foundation' | 'Standard' | 'Challenging';

export interface TurnEvaluation {
  turnScore: number;
  strengthNote: string;
  improvementTip: string;
}

export interface InterviewTurn {
  id: string;
  speaker: 'interviewer' | 'student';
  modality?: 'text' | 'voice';
  content: string;
  questionCategory?: string;
  focusArea?: string;
  hintText?: string;
  turnEvaluation?: TurnEvaluation;
  timestamp: string;
}

export interface InterviewFeedbackData {
  overallScore: number;
  overallSummary: string;
  categoryScores: {
    category: string;
    score: number;
    note: string;
  }[];
  strengths: string[];
  weaknesses: string[];
  missingConcepts: string[];
  betterSampleAnswers: {
    questionTopic: string;
    sampleAnswer: string;
  }[];
  recommendedTopics: string[];
  sevenDayPlan: {
    day: number;
    task: string;
  }[];
}

export interface InterviewSession {
  id: string;
  roleId: string;
  roleTitle: string;
  roleFamily: string;
  industry: string;
  seniority: SeniorityLevel;
  interviewType: InterviewType;
  difficulty: InterviewDifficulty;
  durationMinutes: number;
  totalQuestions: number;
  locale: Locale;
  mode: 'live-ai' | 'offline-demo';
  status: 'in-progress' | 'completed' | 'cancelled';
  turns: InterviewTurn[];
  feedback?: InterviewFeedbackData;
  saved: boolean;
  createdAt: string;
}

export type PortfolioTemplate =
  | 'minimal-professional'
  | 'creative-portfolio'
  | 'technical-developer'
  | 'data-ai'
  | 'business-management';

export type PortfolioSectionKey =
  | 'about'
  | 'skills'
  | 'projects'
  | 'internships'
  | 'experience'
  | 'education'
  | 'certifications'
  | 'achievements';

export interface PortfolioProjectItem {
  id: string;
  title: string;
  roleOrContext: string;
  tools: string;
  summary: string;
  outcome: string;
  url: string;
}

export interface PortfolioInternshipItem {
  id: string;
  role: string;
  organization: string;
  duration: string;
  summary: string;
}

export interface PortfolioSkillCategory {
  category: string;
  skills: string[];
}

export interface PortfolioAiSuggestions {
  suggestedHeadline: string;
  suggestedIntroduction: string;
  categorizedSkills: PortfolioSkillCategory[];
  improvedProjects: { id: string; title: string; improvedSummary: string }[];
  improvedInternshipsText: string;
  improvedExperienceText: string;
  suggestedSections: string[];
  presentationTips: string[];
  missingFieldQuestions: string[];
}

export interface PortfolioVisibility {
  about: boolean;
  skills: boolean;
  projects: boolean;
  internships: boolean;
  experience: boolean;
  education: boolean;
  certifications: boolean;
  achievements: boolean;
  contactEmail: boolean;
  contactPhone: boolean;
  contactLocation: boolean;
  resumeDownload: boolean;
}

export interface PortfolioData {
  slug: string;
  template: PortfolioTemplate;
  published: boolean;
  employerDiscoverable?: boolean;
  publishedAt?: string;
  updatedAt: string;
  aiDraftPendingReview: boolean;
  displayName: string;
  headline: string;
  about: string;
  skillsText: string;
  skillCategories: PortfolioSkillCategory[];
  educationText: string;
  internships: PortfolioInternshipItem[];
  experienceText: string;
  certificationsText: string;
  achievementsText: string;
  contactEmail: string;
  contactPhone: string;
  contactLocation: string;
  linkedInUrl: string;
  githubOrWorkUrl: string;
  websiteUrl?: string;
  projects: PortfolioProjectItem[];
  sectionOrder: PortfolioSectionKey[];
  visibility: PortfolioVisibility;
  missingFieldPrompts: string[];
}

export interface JobListing {
  id: string;
  role: string;
  company: string;
  familyId: RoleFamilyId;
  industry?: string;
  location: string;
  workMode: 'On-site' | 'Hybrid' | 'Remote';
  opportunityType: 'Internship' | 'Graduate Role' | 'Entry-level' | 'Full-time';
  experienceLevel?: string;
  compensation?: string;
  eligibility: string;
  skills: string[];
  sourceUrl: string;
  sourceName: string;
  checkedOn: string;
  reviewDue: string;
  deadline?: string;
  status: 'Verified' | 'Expired' | 'Unverified';
  sourceType?: 'curated' | 'employer';
  employerId?: number | null;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  description?: string;
}

export type JobApplicationStatus = 'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected';

export interface JobApplicationRecord {
  id: number;
  jobId: string;
  status: JobApplicationStatus;
  notes: string;
  appliedAt?: string | null;
  updatedAt: string;
}

export interface ModerationReport {
  id: string;
  targetType: 'certification' | 'job' | 'ai-feedback';
  targetId: string;
  targetTitle: string;
  reason: string;
  createdAt: string;
  status: 'open' | 'resolved';
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface ConsentSettings {
  aiInterviewContext: boolean;
  aiPortfolioDrafting: boolean;
  publicCertificateName: boolean;
}

export interface UserProfile {
  signedIn: boolean;
  uid?: string;
  role?: 'student' | 'employer' | 'admin';
  displayName: string;
  email: string;
  emailVerified?: boolean;
  hasMobileLogin?: boolean;
  education: string;
  discipline: RoleFamilyId;
  targetRoleId: string;
  locale: Locale;
  isAdminMode: boolean;
  careerInterests?: string[];
  consent: ConsentSettings;
}

export interface PlanQuotas {
  interviewSessionsPerMonth: number;
  aiHintsPerMonth: number;
  portfolioAiEnhancementsPerMonth: number;
  projectAiPerMonth?: number;
  careerRecommendationsPerMonth?: number;
  allowedTemplates: PortfolioTemplate[];
  canExportPdf: boolean;
  canPublishPortfolio: boolean;
}

export interface SubscriptionPlan {
  id: number;
  code: string;
  name: string;
  tagline: string;
  pricePaise: number;
  currency: string;
  billingIntervalDays: number;
  quotas: PlanQuotas;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

export interface EntitlementSnapshot {
  plan: SubscriptionPlan;
  subscriptionStatus: 'free' | 'active' | 'cancelled' | 'expired';
  startsAt: string | null;
  expiresAt: string | null;
  periodKey: string;
  usage: {
    interviewSessions: number;
    aiHints: number;
    portfolioAiEnhancements: number;
    projectAi?: number;
    careerRecommendations?: number;
  };
  remaining: {
    interviewSessions: number;
    aiHints: number;
    portfolioAiEnhancements: number;
    projectAi?: number;
    careerRecommendations?: number;
  };
}

export interface PaymentOrderRecord {
  id: number;
  provider: string;
  provider_order_id: string;
  amount_paise: number;
  currency: string;
  status: string;
  created_at: string;
  plan_name: string;
  plan_code: string;
}

export interface PaymentTransactionRecord {
  id: number;
  provider: string;
  provider_payment_id: string;
  signature_verified: number;
  status: string;
  amount_paise: number;
  currency: string;
  method: string;
  created_at: string;
  plan_name: string;
}

// ---------------------------------------------------------------------------
// Phase 3 Types: Readiness Analytics, AI Recommendations, Project Lab & Employer
// ---------------------------------------------------------------------------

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

export interface ReadinessSnapshot {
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

export type RecommendationCategory =
  | 'job-role'
  | 'missing-skill'
  | 'learning-path'
  | 'certification'
  | 'project'
  | 'interview-prep'
  | 'career-development';

export interface CareerRecommendationItem {
  id: string;
  category: RecommendationCategory;
  title: string;
  rationale: string;
  priorityRank: number;
  actionRoute: RouteId;
  actionLabel: string;
  status: 'active' | 'saved' | 'completed' | 'irrelevant';
  source: 'deterministic' | 'ai';
  createdAt: string;
}

export type ProjectTrackId =
  | 'AI/ML'
  | 'Data Science'
  | 'Web Development'
  | 'App Development'
  | 'Cybersecurity'
  | 'Cloud Computing'
  | 'Electronics/IoT'
  | 'Business Analytics'
  | 'Marketing'
  | 'Finance'
  | 'Management';

export interface ProjectTemplate {
  id: string;
  track: ProjectTrackId;
  isTechnical: boolean;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  problemStatement: string;
  objective: string;
  requiredSkills: string[];
  recommendedStack: string[];
  expectedOutput: string;
  estimatedHours: number;
  testingRequirements: string[];
  portfolioGuidance: string;
  milestones: { title: string; deliverable: string }[];
}

export interface ProjectMilestone {
  id: number;
  projectId: string;
  sortOrder: number;
  title: string;
  deliverable: string;
  completed: boolean;
  completedAt?: string | null;
}

export interface ProjectUpdateItem {
  id: number;
  projectId: string;
  kind: 'progress' | 'ai-assistant';
  promptText?: string;
  content: string;
  createdAt: string;
}

export interface StudentProject {
  id: string;
  templateId?: string | null;
  track: ProjectTrackId;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  problemStatement: string;
  objective: string;
  requiredSkills: string[];
  recommendedStack: string[];
  expectedOutput: string;
  estimatedHours: number;
  testingRequirements: string[];
  portfolioGuidance: string;
  status: 'active' | 'completed' | 'paused';
  progressPercent: number;
  githubOrEvidenceUrl: string;
  demoUrl: string;
  evidenceNotes: string;
  generatedDocs: string;
  portfolioDescription: string;
  exportedToPortfolio: boolean;
  showcasePublicly: boolean;
  milestones: ProjectMilestone[];
  updates: ProjectUpdateItem[];
  createdAt: string;
  updatedAt: string;
}

export type EmployerVerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';

export interface EmployerProfile {
  userId: number;
  organizationName: string;
  officialWebsite: string;
  businessEmail: string;
  industry: string;
  description: string;
  verificationNotes: string;
  verificationStatus: EmployerVerificationStatus;
  reviewedAt?: string | null;
  reviewReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicCandidateCard {
  slug: string;
  displayName: string;
  headline: string;
  about: string;
  skillsText: string;
  skillCategories: PortfolioSkillCategory[];
  educationText: string;
  projects: PortfolioProjectItem[];
  linkedInUrl: string;
  githubOrWorkUrl: string;
  websiteUrl?: string;
  contactEmail: string;
  contactLocation: string;
  template: PortfolioTemplate;
  updatedAt: string;
}
