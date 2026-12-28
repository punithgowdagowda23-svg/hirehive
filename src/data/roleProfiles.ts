import { RoleFamilyId, RoleProfile } from '../types/hirehive';

export const ROLE_FAMILIES: { id: RoleFamilyId; label: string; tracksSummary: string }[] = [
  {
    id: 'software-it',
    label: 'Software & IT',
    tracksSummary: 'Software Dev, Frontend, Backend, Full Stack, Cybersecurity',
  },
  {
    id: 'ai-data',
    label: 'AI, Data & Analytics',
    tracksSummary: 'Data Analyst, Data Scientist, AI/ML Engineer',
  },
  {
    id: 'engineering-core',
    label: 'Engineering & Core',
    tracksSummary: 'Mechanical, electrical, electronics, civil',
  },
  {
    id: 'commerce-finance',
    label: 'Commerce & Finance',
    tracksSummary: 'Account assistant, finance analyst, tax/GST, audit',
  },
  {
    id: 'business-management',
    label: 'Business & Management',
    tracksSummary: 'Business Analyst, Digital Marketing, HR Executive, Sales Executive',
  },
  {
    id: 'arts-science-research',
    label: 'Arts, Science & Research',
    tracksSummary: 'Research assistant, content, lab assistant, communication',
  },
];

export const INDUSTRY_OPTIONS: string[] = [
  'General / Campus Hiring',
  'IT Services & SaaS Products',
  'FinTech & Banking',
  'E-Commerce & Consumer Tech',
  'Consulting & Analytics',
  'Digital Agencies & Media',
  'Manufacturing & Core Engineering',
  'Healthcare & BioTech',
  'EdTech & Education',
];

export const ROLE_PROFILES: RoleProfile[] = [
  {
    id: 'software-dev',
    familyId: 'software-it',
    familyLabel: 'Software & IT',
    title: 'Software Developer',
    description: 'Design reliable application logic, write clean data structures, debug systematically, and collaborate via Git.',
    exampleTracks: ['Software Engineer Trainee', 'Associate SDE', 'Application Developer'],
    skills: [
      {
        id: 'sd-dsa-oop',
        name: 'Core Programming, OOP & Problem Solving',
        synonyms: ['java', 'python', 'c++', 'oop', 'data structures', 'algorithms', 'complexity'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Choose appropriate arrays, maps, or recursion cleanly while handling edge cases.',
        evidenceExample: 'Solved problem sets and built modular CLI/app utilities with clean error checks.',
        linkedCourseId: 'ai-tools-automation',
        recommendedProject: 'Task Queue & Priority Scheduler CLI / Web Utility',
        actionType: 'project',
      },
      {
        id: 'sd-sql-db',
        name: 'Databases & SQL Modeling',
        synonyms: ['sql', 'postgresql', 'mysql', 'sqlite', 'database', 'schema', 'join'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Normalise entities cleanly and write indexed queries without N+1 bottlenecks.',
        evidenceExample: 'Designed a 3-table relational database for a student project.',
        recommendedProject: 'Library / Hostel Inventory Relational Schema with Queries',
        actionType: 'project',
      },
      {
        id: 'sd-git-testing',
        name: 'Git, Debugging & Unit Testing',
        synonyms: ['git', 'github', 'unit test', 'debugging', 'pytest', 'jest', 'vitest'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Reproduce bugs locally, write regression tests, and keep commits focused.',
        evidenceExample: 'Maintained documented GitHub repositories with clear run steps.',
        recommendedProject: 'Add unit tests and CI checklist to a codebase',
        actionType: 'task',
      },
    ],
    sampleBullets: [
      {
        weak: 'Built a Java project for college.',
        strong: 'Developed a student attendance tracker in Java and SQLite with input validation and CSV export, tested across 120 sample student rows.',
      },
    ],
  },
  {
    id: 'frontend-dev',
    familyId: 'software-it',
    familyLabel: 'Software & IT',
    title: 'Frontend Developer',
    description: 'Build responsive, accessible web interfaces using HTML, CSS, JavaScript/TypeScript, and React.',
    exampleTracks: ['Frontend Intern', 'UI Engineer Trainee', 'Web Developer'],
    skills: [
      {
        id: 'fe-js-ts',
        name: 'JavaScript & TypeScript',
        synonyms: ['javascript', 'typescript', 'es6', 'dom', 'async'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Write typed async fetch handlers, array transforms, and clean event listeners.',
        evidenceExample: 'Built an interactive form/filter module with typed API state handling.',
        linkedCourseId: 'ai-tools-automation',
        recommendedProject: 'Responsive Campus Event Directory with Search & Keyboard Navigation',
        actionType: 'project',
      },
      {
        id: 'fe-react',
        name: 'React & Component State',
        synonyms: ['react', 'hooks', 'usestate', 'useeffect', 'jsx', 'tsx', 'nextjs', 'vue'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Break UI into reusable functional components with clear props and state updates.',
        evidenceExample: 'Developed a multi-view SPA with reusable filter components and form validation.',
        linkedCourseId: 'cybersecurity-basics',
        recommendedProject: 'Student Expense & Budget Tracker in React',
        actionType: 'project',
      },
      {
        id: 'fe-html-css-a11y',
        name: 'Responsive CSS & Accessibility',
        synonyms: ['html', 'css', 'tailwind', 'flexbox', 'grid', 'responsive', 'aria', 'accessibility', 'wcag'],
        importance: 'must-have',
        targetProficiency: 'Proficient',
        observableBehavior: 'Create layouts that work cleanly from 360px mobile to 1440px desktop with keyboard focus.',
        evidenceExample: 'Refactored mobile navigation and semantic headings for screen-reader clarity.',
        recommendedProject: '360px Mobile-First Portfolio Template',
        actionType: 'task',
      },
      {
        id: 'fe-git',
        name: 'Git & Collaborative Workflow',
        synonyms: ['git', 'github', 'pull request', 'branch', 'commit', 'version control'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Create feature branches, commit meaningful diffs, and resolve merge conflicts.',
        evidenceExample: 'Maintained a documented GitHub repository with clear README setup steps.',
        recommendedProject: 'Publish clean README + live demo link for your main project',
        actionType: 'evidence',
      },
      {
        id: 'fe-api',
        name: 'REST APIs & Debugging',
        synonyms: ['rest', 'api', 'fetch', 'json', 'http', 'devtools', 'postman', 'debugging'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Handle loading, error, and empty states cleanly when calling backend endpoints.',
        evidenceExample: 'Integrated JSON API with retry and timeout handling.',
        recommendedProject: 'Weather or Public Transit Tracker with error fallback UI',
        actionType: 'interview',
      },
    ],
    sampleBullets: [
      {
        weak: 'Worked on a college website using React and CSS.',
        strong: 'Built a responsive 4-page student club portal in React and Tailwind CSS, supporting mobile layouts down to 360px and keyboard navigation.',
      },
      {
        weak: 'Used APIs in project.',
        strong: 'Integrated a REST endpoint with loading, empty, and error fallback states, reducing broken form submissions during testing.',
      },
    ],
  },
  {
    id: 'backend-dev',
    familyId: 'software-it',
    familyLabel: 'Software & IT',
    title: 'Backend Developer',
    description: 'Architect secure REST APIs, database schemas, authentication workflows, and reliable server-side services.',
    exampleTracks: ['Node.js Backend Intern', 'Python/Django Trainee', 'Java Spring Fresher'],
    skills: [
      {
        id: 'be-apis',
        name: 'REST API Design & Server Runtimes',
        synonyms: ['node', 'express', 'fastapi', 'django', 'spring', 'rest', 'http', 'api'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Design idempotent endpoints with validation, clear HTTP status codes, and structured logging.',
        evidenceExample: 'Created an Express/FastAPI backend with validation middleware.',
        recommendedProject: 'RESTful URL Shortener or Event Ticketing API',
        actionType: 'project',
      },
      {
        id: 'be-db-transactions',
        name: 'Databases, Indexing & Transactions',
        synonyms: ['postgresql', 'mysql', 'sqlite', 'mongodb', 'sql', 'transaction', 'index'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Model foreign keys, avoid race conditions with transactions, and index frequent filters.',
        evidenceExample: 'Implemented atomic order/booking transactions in SQL.',
        recommendedProject: 'Build an ACID-safe Inventory Reservation Endpoint',
        actionType: 'project',
      },
      {
        id: 'be-auth-sec',
        name: 'Authentication, Password Hashing & API Security',
        synonyms: ['auth', 'jwt', 'oauth', 'scrypt', 'bcrypt', 'csrf', 'rate limit', 'security'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Protect secrets server-side, hash credentials properly, and enforce ownership checks.',
        evidenceExample: 'Implemented role-protected CRUD endpoints with hashed passwords.',
        linkedCourseId: 'cybersecurity-basics',
        recommendedProject: 'Role-Based Auth API with Rate Limiting',
        actionType: 'learn',
      },
    ],
    sampleBullets: [
      {
        weak: 'Made backend APIs using Node.js.',
        strong: 'Implemented 8 authenticated Express REST endpoints backed by SQLite transactions, request schema validation, and per-user rate limiting.',
      },
    ],
  },
  {
    id: 'fullstack-dev',
    familyId: 'software-it',
    familyLabel: 'Software & IT',
    title: 'Full Stack Developer',
    description: 'Connect intuitive frontend experiences with secure backend APIs, relational data persistence, and deployment.',
    exampleTracks: ['Full Stack Intern', 'Product Engineer Trainee', 'MERN / PERN Fresher'],
    skills: [
      {
        id: 'fs-ui-api',
        name: 'End-to-End Frontend + Backend Integration',
        synonyms: ['react', 'typescript', 'node', 'express', 'nextjs', 'api', 'full stack'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Ship complete user journeys from validated form state to database persistence.',
        evidenceExample: 'Built a full-stack web app with auth, protected mutations, and responsive UI.',
        recommendedProject: 'Full-Stack Campus Placement Prep Tracker',
        actionType: 'project',
      },
      {
        id: 'fs-db-deploy',
        name: 'Database Modeling & Cloud Deployment',
        synonyms: ['sql', 'postgres', 'sqlite', 'docker', 'vercel', 'cloud run', 'ci/cd'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Configure environment variables safely and build reproducible production bundles.',
        evidenceExample: 'Deployed a Node + React service with env-based secrets.',
        recommendedProject: 'Deploy an end-to-end app with clean README & .env.example',
        actionType: 'evidence',
      },
    ],
    sampleBullets: [
      {
        weak: 'Created a full stack website.',
        strong: 'Built and deployed a full-stack React + Express booking portal with server-verified auth and SQLite persistence.',
      },
    ],
  },
  {
    id: 'cybersecurity-analyst',
    familyId: 'software-it',
    familyLabel: 'Software & IT',
    title: 'Cybersecurity Analyst',
    description: 'Monitor threats, assess web/network vulnerabilities, triage incident logs, and enforce least-privilege controls.',
    exampleTracks: ['SOC Analyst Tier 1', 'AppSec Trainee', 'Vulnerability Assessment Intern'],
    skills: [
      {
        id: 'sec-fundamentals',
        name: 'Network Security, TCP/IP & Log Triage',
        synonyms: ['wireshark', 'tcp/ip', 'siem', 'dns', 'firewall', 'linux', 'ports', 'logs'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Read packet/auth logs to distinguish benign traffic from suspicious scanning or brute-force attempts.',
        evidenceExample: 'Analysed sample HTTP and SSH logs in a home lab.',
        linkedCourseId: 'cybersecurity-basics',
        recommendedProject: 'SIEM / Auth Log Anomaly Triage Lab Report',
        actionType: 'learn',
      },
      {
        id: 'sec-owasp',
        name: 'OWASP Top 10 & Secure Code Review',
        synonyms: ['owasp', 'xss', 'sqli', 'csrf', 'ssrf', 'idor', 'burp suite', 'iam'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Identify injection, broken access control, and credential leaks with concrete remediation fixes.',
        evidenceExample: 'Audited sample web endpoints for IDOR and input validation flaws.',
        recommendedProject: 'Write an OWASP Remediation Report for a Demo App',
        actionType: 'project',
      },
    ],
    sampleBullets: [
      {
        weak: 'Interested in cybersecurity and ethical hacking.',
        strong: 'Completed structured OWASP Web Security labs, documenting reproducible fixes for broken access control, XSS, and unvalidated redirects.',
      },
    ],
  },
  {
    id: 'data-analyst',
    familyId: 'ai-data',
    familyLabel: 'AI, Data & Analytics',
    title: 'Data Analyst',
    description: 'Clean datasets, write SQL queries, build clear spreadsheets/dashboards, and communicate actionable findings.',
    exampleTracks: ['Data Analyst Intern', 'BI Analyst', 'Product Analytics Trainee'],
    skills: [
      {
        id: 'da-sql',
        name: 'SQL Querying & Joins',
        synonyms: ['sql', 'postgresql', 'mysql', 'sqlite', 'join', 'group by', 'cte', 'window function'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Write SELECT, JOIN, GROUP BY, and HAVING queries to answer business questions.',
        evidenceExample: 'Analysed 12,000 sample retail rows using SQL CTEs to summarise monthly cohorts.',
        linkedCourseId: 'data-analyst-starter',
        recommendedProject: 'Public Civic Dataset SQL Exploration Notebook',
        actionType: 'learn',
      },
      {
        id: 'da-excel',
        name: 'Spreadsheets & Pivot Analysis',
        synonyms: ['excel', 'google sheets', 'pivot', 'vlookup', 'xlookup', 'formula', 'spreadsheet'],
        importance: 'must-have',
        targetProficiency: 'Proficient',
        observableBehavior: 'Clean messy columns, build pivot summaries, and verify totals without manual errors.',
        evidenceExample: 'Created an automated monthly attendance & expense summary sheet using XLOOKUP and pivots.',
        linkedCourseId: 'data-analyst-starter',
        recommendedProject: 'Clean & summarise a messy CSV in Excel / Google Sheets',
        actionType: 'task',
      },
      {
        id: 'da-python',
        name: 'Python / Pandas Data Cleaning',
        synonyms: ['python', 'pandas', 'numpy', 'jupyter', 'notebook', 'data cleaning'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Handle missing values, duplicate records, and date parsing reproducibly in scripts.',
        evidenceExample: 'Wrote a Python script to validate and merge three CSV exports.',
        linkedCourseId: 'data-analyst-starter',
        recommendedProject: 'Reproducible Data Cleaning Pipeline in Python',
        actionType: 'project',
      },
      {
        id: 'da-bi',
        name: 'Data Visualisation & Storytelling',
        synonyms: ['power bi', 'tableau', 'looker', 'chart', 'dashboard', 'matplotlib', 'storytelling'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Choose honest chart scales, label units clearly, and summarise 3 takeaways.',
        evidenceExample: 'Built a Power BI dashboard comparing regional sales trends with clear plain-language captions.',
        linkedCourseId: 'data-analyst-starter',
        recommendedProject: '3-Chart Executive Summary Report on Indian Open Data',
        actionType: 'project',
      },
    ],
    sampleBullets: [
      {
        weak: 'Knows SQL, Excel, and Power BI.',
        strong: 'Cleaned a 5,000-row student survey CSV in Excel and SQL, resolving missing dates and presenting 3 department retention insights in a 1-page summary.',
      },
    ],
  },
  {
    id: 'data-scientist',
    familyId: 'ai-data',
    familyLabel: 'AI, Data & Analytics',
    title: 'Data Scientist',
    description: 'Formulate predictive hypotheses, evaluate statistical assumptions, train classical ML models, and prevent leakage.',
    exampleTracks: ['Junior Data Scientist', 'Applied Statistics Intern', 'Decision Science Trainee'],
    skills: [
      {
        id: 'ds-stats-exp',
        name: 'Statistics, Hypothesis Testing & Experimentation',
        synonyms: ['statistics', 'hypothesis', 'p-value', 'a/b test', 'distribution', 'confidence interval', 'probability'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Design clean train/validation splits and avoid false discoveries from sample bias.',
        evidenceExample: 'Analysed survey significance and confidence intervals cleanly.',
        recommendedProject: 'A/B Test Simulation & Power Analysis Notebook',
        actionType: 'project',
      },
      {
        id: 'ds-ml-eval',
        name: 'Supervised & Unsupervised ML Modeling',
        synonyms: ['scikit-learn', 'regression', 'classification', 'xgboost', 'clustering', 'f1', 'roc-auc', 'cross validation'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Compare simple baselines against gradient boosted models using precision/recall or RMSE.',
        evidenceExample: 'Trained baseline logistic regression vs random forest with K-fold CV.',
        recommendedProject: 'End-to-End Churn or Price Prediction with Error Analysis',
        actionType: 'project',
      },
    ],
    sampleBullets: [
      {
        weak: 'Built a machine learning model.',
        strong: 'Trained baseline logistic regression and tree-based classifiers in scikit-learn with stratified 5-fold cross-validation, avoiding target leakage.',
      },
    ],
  },
  {
    id: 'ai-ml-engineer',
    familyId: 'ai-data',
    familyLabel: 'AI, Data & Analytics',
    title: 'AI/ML Engineer',
    description: 'Build production AI workflows, evaluate LLM/RAG pipelines, manage embeddings, and monitor latency & safety.',
    exampleTracks: ['AI Engineer Intern', 'MLOps Trainee', 'Applied GenAI Developer'],
    skills: [
      {
        id: 'ai-llm-eval',
        name: 'Prompting, Structured Outputs & Evaluation',
        synonyms: ['llm', 'genai', 'gemini', 'rag', 'embeddings', 'vector', 'json schema', 'evaluation'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Constrain model outputs with schemas, mitigate hallucinations, and measure accuracy systematically.',
        evidenceExample: 'Built an evaluation harness testing structured JSON outputs across edge prompts.',
        linkedCourseId: 'ai-tools-automation',
        recommendedProject: 'Grounded Q&A Assistant with Citation Evaluation',
        actionType: 'project',
      },
      {
        id: 'ai-python-serving',
        name: 'Python, PyTorch/TensorFlow & Model Serving',
        synonyms: ['pytorch', 'tensorflow', 'fastapi', 'python', 'inference', 'docker', 'api'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Wrap model inference behind validated API endpoints with timeouts and rate protection.',
        evidenceExample: 'Served an NLP classifier via FastAPI with input length caps.',
        recommendedProject: 'Containerised Inference API with Latency Benchmarks',
        actionType: 'project',
      },
    ],
    sampleBullets: [
      {
        weak: 'Worked on GenAI chatbot.',
        strong: 'Engineered a server-side Gemini structured-JSON pipeline with strict prompt boundaries, timeout handling, and automated test cases.',
      },
    ],
  },
  {
    id: 'business-analyst',
    familyId: 'business-management',
    familyLabel: 'Business & Management',
    title: 'Business Analyst',
    description: 'Translate business problems into clear requirements, KPI trees, SQL/Excel insights, and stakeholder briefs.',
    exampleTracks: ['Junior Business Analyst', 'Product Analyst Trainee', 'Operations Analyst'],
    skills: [
      {
        id: 'ba-reqs',
        name: 'Requirements Gathering, User Stories & Process Mapping',
        synonyms: ['brd', 'prd', 'user story', 'flowchart', 'bpmn', 'stakeholder', 'uat'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Turn ambiguous stakeholder asks into testable acceptance criteria and process diagrams.',
        evidenceExample: 'Wrote a 2-page BRD & workflow diagram for a campus portal improvement.',
        recommendedProject: 'Campus Canteen Order Flow PRD & Process Map',
        actionType: 'project',
      },
      {
        id: 'ba-sql-kpi',
        name: 'KPI Analysis, SQL & Executive Dashboards',
        synonyms: ['sql', 'excel', 'kpi', 'funnel', 'cohort', 'power bi', 'tableau', 'root cause'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Diagnose metric drops systematically across segments using SQL and Excel.',
        evidenceExample: 'Built an executive KPI sheet comparing weekly conversion drop-offs.',
        linkedCourseId: 'data-analyst-starter',
        recommendedProject: 'Root-Cause Metric Drop Case Study',
        actionType: 'interview',
      },
    ],
    sampleBullets: [
      {
        weak: 'Good at business analysis and Excel.',
        strong: 'Mapped a 5-step campus registration bottleneck, defining 6 user stories and a KPI tracking sheet that highlighted drop-off stages.',
      },
    ],
  },
  {
    id: 'digital-marketing',
    familyId: 'business-management',
    familyLabel: 'Business & Management',
    title: 'Digital Marketing Executive',
    description: 'Plan structured campaigns, write clear customer-facing copy, track funnel metrics honestly, and optimise SEO.',
    exampleTracks: ['Digital Marketing Intern', 'Performance Marketing Trainee', 'Growth Associate'],
    skills: [
      {
        id: 'dm-content',
        name: 'Copywriting, SEO & Campaign Planning',
        synonyms: ['seo', 'content', 'copywriting', 'social media', 'campaign', 'email marketing', 'canva'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Draft concise, audience-specific copy with clean landing-page alignment and clear CTAs.',
        evidenceExample: 'Created a 2-week campus seminar awareness calendar and tracked sign-up links.',
        linkedCourseId: 'digital-marketing-metrics',
        recommendedProject: '2-Week Campus Event Campaign Brief & Copy Sample',
        actionType: 'learn',
      },
      {
        id: 'dm-metrics',
        name: 'Funnel Analytics, CTR & Attribution',
        synonyms: ['analytics', 'ctr', 'cpc', 'roas', 'conversion', 'utm', 'google analytics', 'excel'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Calculate CTR, CAC, and conversion rate accurately using tagged links without vanity metrics.',
        evidenceExample: 'Tracked UTM link clicks in a spreadsheet and summarised best-performing post format.',
        linkedCourseId: 'digital-marketing-metrics',
        recommendedProject: 'Campaign Funnel Metrics Sheet (Impressions → Signups)',
        actionType: 'task',
      },
    ],
    sampleBullets: [
      {
        weak: 'Managed Instagram page for college club.',
        strong: 'Planned and published 12 informational posts for the entrepreneurship cell, using UTM-tagged links to compare conversion rates across channels.',
      },
    ],
  },
  {
    id: 'hr-executive',
    familyId: 'business-management',
    familyLabel: 'Business & Management',
    title: 'HR Executive',
    description: 'Coordinate structured recruitment screening, employee onboarding, compliance trackers, and clear communication.',
    exampleTracks: ['HR Executive Trainee', 'Talent Acquisition Coordinator', 'People Operations Intern'],
    skills: [
      {
        id: 'hr-ta',
        name: 'Structured Screening, Scheduling & Candidate Experience',
        synonyms: ['recruitment', 'sourcing', 'screening', 'interview scheduling', 'ats', 'linkedin', 'hiring'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Screen against objective role rubrics, coordinate timely panel invites, and write clear candidate updates.',
        evidenceExample: 'Managed application trackers and scheduling for a 40-applicant campus club intake.',
        linkedCourseId: 'workplace-communication',
        recommendedProject: 'Structured Interview Rubric & Candidate Tracker Sheet',
        actionType: 'project',
      },
      {
        id: 'hr-ops',
        name: 'Onboarding, HR Operations & Policy Communication',
        synonyms: ['onboarding', 'hris', 'attendance', 'compliance', 'policy', 'engagement', 'excel'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Maintain accurate documentation checklists while handling sensitive employee data discreetly.',
        evidenceExample: 'Prepared an onboarding checklist and orientation deck for incoming club volunteers.',
        recommendedProject: 'New-Hire Day-1 to Day-30 Onboarding Checklist',
        actionType: 'task',
      },
    ],
    sampleBullets: [
      {
        weak: 'Assisted in HR activities in college.',
        strong: 'Coordinated interview scheduling and structured rubric tracking for 35 student coordinator applicants in Excel with zero missed slots.',
      },
    ],
  },
  {
    id: 'sales-executive',
    familyId: 'business-management',
    familyLabel: 'Business & Management',
    title: 'Sales Executive',
    description: 'Qualify leads thoughtfully, run discovery conversations, handle objections respectfully, and manage CRM pipelines.',
    exampleTracks: ['Inside Sales Executive', 'Business Development Trainee', 'Account Executive Associate'],
    skills: [
      {
        id: 'sales-discovery',
        name: 'Lead Qualification & Discovery Calls',
        synonyms: ['b2b', 'b2c', 'cold outreach', 'discovery', 'qualification', 'bant', 'pitch', 'negotiation'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Listen first to uncover buyer pain points before pitching value honestly.',
        evidenceExample: 'Reached out to 25 local sponsors for college fest partnerships using structured outreach.',
        linkedCourseId: 'workplace-communication',
        recommendedProject: 'B2B Discovery Call Script & Objection Playbook',
        actionType: 'interview',
      },
      {
        id: 'sales-crm',
        name: 'CRM Hygiene & Pipeline Follow-ups',
        synonyms: ['crm', 'hubspot', 'salesforce', 'pipeline', 'follow up', 'conversion', 'excel'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Log call outcomes accurately, maintain follow-up cadences, and forecast pipeline stages cleanly.',
        evidenceExample: 'Maintained a 3-stage sponsor outreach tracker in Google Sheets.',
        recommendedProject: 'Design a 5-Stage Lead Pipeline & Follow-up Cadence',
        actionType: 'project',
      },
    ],
    sampleBullets: [
      {
        weak: 'Brought sponsors for college event.',
        strong: 'Led outreach to 22 local businesses for campus seminar sponsorships, documenting follow-up stages in a shared tracker and closing 4 partners.',
      },
    ],
  },
  {
    id: 'mechanical-core',
    familyId: 'engineering-core',
    familyLabel: 'Engineering & Core',
    title: 'Graduate Engineer Trainee (Mechanical / Core)',
    description: 'Apply CAD drafting, engineering drawings, lab testing, safety standards, and structured root-cause analysis.',
    exampleTracks: ['Mechanical GET', 'CAD Design Intern', 'Electrical / Electronics Trainee'],
    skills: [
      {
        id: 'eng-cad',
        name: 'CAD Drafting & GD&T Basics',
        synonyms: ['autocad', 'solidworks', 'catia', 'fusion 360', 'creo', 'cad', 'gd&t', 'engineering drawing'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Create dimensioned 2D orthographic drawings and clean 3D part assemblies.',
        evidenceExample: 'Modelled a bracket assembly in SolidWorks with tolerance callouts.',
        recommendedProject: 'Document 1 CAD assembly with BOM and tolerance rationale',
        actionType: 'project',
      },
      {
        id: 'eng-testing',
        name: 'Lab Testing & Measurement',
        synonyms: ['testing', 'calibration', 'multimeter', 'vernier', 'lab', 'inspection', 'quality', 'qa'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Record repeatable measurements, calibrate tools, and log pass/fail tolerances.',
        evidenceExample: 'Conducted tensile/material lab tests and logged error margins accurately.',
        recommendedProject: 'Prepare a 1-page Lab Test & Error Analysis Summary',
        actionType: 'evidence',
      },
      {
        id: 'eng-safety',
        name: 'Safety & Standards Awareness',
        synonyms: ['safety', 'iso', 'ppe', 'sop', 'lockout', '5s', 'lean', 'kaizen'],
        importance: 'must-have',
        targetProficiency: 'Beginner',
        observableBehavior: 'Follow workshop SOPs, hazard checks, and 5S documentation habits.',
        evidenceExample: 'Completed workshop safety checklist and documented tool maintenance SOP.',
        linkedCourseId: 'ai-tools-automation',
        recommendedProject: 'Draft a Workshop 5S Checklist using structured templates',
        actionType: 'task',
      },
    ],
    sampleBullets: [
      {
        weak: 'Did final year project on solar dryer.',
        strong: 'Designed and fabricated a passive solar crop dryer frame using AutoCAD, compiling a 14-part Bill of Materials and logging hourly temperature readings across 5 test runs.',
      },
    ],
  },
  {
    id: 'account-assistant',
    familyId: 'commerce-finance',
    familyLabel: 'Commerce & Finance',
    title: 'Account Assistant / Junior Finance Executive',
    description: 'Manage ledger entries, bank reconciliation, GST invoice verification, and structured Excel financial summaries.',
    exampleTracks: ['Account Assistant', 'Tax & GST Trainee', 'Junior Audit / Finance Analyst'],
    skills: [
      {
        id: 'fin-accounting',
        name: 'Accounting Principles & Ledger Entries',
        synonyms: ['accounting', 'journal', 'ledger', 'trial balance', 'balance sheet', 'p&l', 'tally', 'zoho books'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Classify debit/credit entries accurately and prepare trial balances.',
        evidenceExample: 'Recorded mock purchase/sales vouchers in TallyPrime during B.Com lab.',
        linkedCourseId: 'accounting-gst-foundations',
        recommendedProject: 'Prepare a 30-entry Sample Ledger & Trial Balance Workbook',
        actionType: 'learn',
      },
      {
        id: 'fin-gst',
        name: 'GST & Basic Statutory Compliance',
        synonyms: ['gst', 'gstr', 'tds', 'tax', 'invoice', 'hsn', 'input tax credit', 'reconciliation'],
        importance: 'must-have',
        targetProficiency: 'Beginner',
        observableBehavior: 'Verify HSN codes, CGST/SGST vs IGST splits, and basic GSTR-2B matching concepts.',
        evidenceExample: 'Reconciled sample GST purchase invoices against vendor bills in Excel.',
        linkedCourseId: 'accounting-gst-foundations',
        recommendedProject: 'Complete GST Invoice Reconciliation Practice Task',
        actionType: 'task',
      },
      {
        id: 'fin-excel',
        name: 'Excel & Bank Reconciliation',
        synonyms: ['excel', 'vlookup', 'xlookup', 'pivot', 'brs', 'bank reconciliation', 'spreadsheet'],
        importance: 'must-have',
        targetProficiency: 'Proficient',
        observableBehavior: 'Match bank statement rows against book entries and flag unpresented cheques.',
        evidenceExample: 'Built an Excel Bank Reconciliation Statement identifying 4 timing differences.',
        linkedCourseId: 'accounting-gst-foundations',
        recommendedProject: 'Bank Reconciliation Statement (BRS) Sample Template',
        actionType: 'project',
      },
    ],
    sampleBullets: [
      {
        weak: 'Handled college accounts and knows Tally and Excel.',
        strong: 'Managed budget tracking and receipt reconciliation for a 40-member college commerce fest in Excel, categorising 65+ expense vouchers with clear audit notes.',
      },
    ],
  },
  {
    id: 'research-assistant',
    familyId: 'arts-science-research',
    familyLabel: 'Arts, Science & Research',
    title: 'Research / Content & Lab Assistant',
    description: 'Synthesise literature, document experiments or field observations faithfully, and present clear findings.',
    exampleTracks: ['Academic Research Assistant', 'Lab Assistant', 'Editorial / Communication Associate'],
    skills: [
      {
        id: 'res-writing',
        name: 'Structured Writing & Synthesis',
        synonyms: ['writing', 'literature review', 'editing', 'documentation', 'report', 'abstract', 'citation'],
        importance: 'must-have',
        targetProficiency: 'Proficient',
        observableBehavior: 'Summarise primary sources accurately with proper citations and zero plagiarism.',
        evidenceExample: 'Authored a 1,500-word literature synthesis comparing 8 peer-reviewed papers.',
        linkedCourseId: 'workplace-communication',
        recommendedProject: 'Write a 600-word Plain-Language Research Brief',
        actionType: 'project',
      },
      {
        id: 'res-methods',
        name: 'Research Methods & Experiment Logs',
        synonyms: ['methodology', 'experiment', 'survey', 'hypothesis', 'lab', 'protocol', 'sampling'],
        importance: 'must-have',
        targetProficiency: 'Working',
        observableBehavior: 'Document methodology, sample limitations, and raw observations transparently.',
        evidenceExample: 'Maintained a dated lab notebook recording reagent dilutions and control runs.',
        recommendedProject: 'Create a Reproducible Observation Log Template',
        actionType: 'evidence',
      },
    ],
    sampleBullets: [
      {
        weak: 'Did B.Sc project on water quality.',
        strong: 'Collected and logged pH, turbidity, and TDS measurements across 6 local water samples over 3 weeks, summarising methodology limitations in a 12-page department report.',
      },
    ],
  },
];

export interface SampleResume {
  id: string;
  label: string;
  roleId: string;
  text: string;
}

export const SAMPLE_RESUMES: SampleResume[] = [
  {
    id: 'sample-fe',
    label: 'Sample: B.Tech CSE Fresher (Frontend)',
    roleId: 'frontend-dev',
    text: `Aarav Kulkarni
Bengaluru, Karnataka | aarav.demo@example.com | linkedin.com/in/aarav-demo | github.com/aarav-demo

EDUCATION
B.E. in Computer Science & Engineering, VTU Belagavi (2022 - 2026) | CGPA: 8.1/10

SKILLS
Languages & Web: JavaScript (ES6+), TypeScript, HTML5, CSS3, React, Tailwind CSS
Tools: Git, GitHub, Chrome DevTools, REST APIs, Vitest

PROJECTS
Campus Book Exchange Web App (React, TypeScript, Tailwind CSS)
- Built a responsive search and listing interface tested on 360px mobile screens and desktop browsers.
- Implemented client-side category filters, form validation, and accessible keyboard focus states.
- Used Git feature branches with a teammate and documented setup instructions in README.

Public Transit Delay Tracker (JavaScript, REST API)
- Created an async fetch layer handling loading, empty, and timeout error states cleanly.

EXPERIENCE & ACTIVITIES
Web Volunteer, College Tech Fest (2025)
- Updated schedule tables and fixed mobile overflow issues across 3 event pages.`,
  },
  {
    id: 'sample-com',
    label: 'Sample: B.Com Graduate (Accounts & GST)',
    roleId: 'account-assistant',
    text: `Sneha Patil
Mysuru, Karnataka | sneha.patil.demo@example.com | linkedin.com/in/sneha-demo

EDUCATION
B.Com (Accounting & Taxation), University of Mysore (2023 - 2026) | 76%

SKILLS
Accounting & Tax: Journal & Ledger Entries, Trial Balance, Bank Reconciliation (BRS), TallyPrime, GST Invoice Verification (CGST/SGST/IGST, HSN Codes)
Tools: Microsoft Excel (Pivot Tables, VLOOKUP/XLOOKUP, SUMIFS), Google Sheets

PROJECTS & PRACTICAL WORK
Monthly Bank Reconciliation & Ledger Workbook (Excel, TallyPrime)
- Recorded 45 sample purchase, sales, and bank vouchers in TallyPrime and exported trial balance checks.
- Built a Bank Reconciliation Statement in Excel identifying unpresented cheques and bank charges.

Commerce Association Treasurer (2025)
- Tracked department seminar receipts and expense vouchers in a shared Google Sheet with zero missing bills.

CERTIFICATIONS (Third-party learning)
HP LIFE — Inventory Management & Cash Flow Basics (Free course completion certificate)`,
  },
  {
    id: 'sample-mkt',
    label: 'Sample: BBA Student (Marketing & Ops)',
    roleId: 'digital-marketing',
    text: `Rohan Deshmukh
Pune, Maharashtra | rohan.demo@example.com | linkedin.com/in/rohan-demo

EDUCATION
BBA in Marketing & Operations (2023 - 2026)

SKILLS
Digital Marketing: Social Media Content Planning, Basic SEO, Email Copywriting, Canva, Campaign Metrics (CTR, Conversion Rate)
Operations: Google Sheets, HubSpot CRM Basics, Event Coordination

EXPERIENCE & PROJECTS
Campus Entrepreneurship Cell — Outreach Coordinator (2024 - 2025)
- Planned a 3-week Instagram and WhatsApp announcement schedule for an innovation workshop attended by 110 students.
- Tracked registration link clicks in Google Sheets to compare morning vs evening posting times.

Student Survey on Canteen Pre-Ordering
- Surveyed 28 students and organised feedback themes into a 5-slide recommendation deck.`,
  },
  {
    id: 'sample-mech',
    label: 'Sample: Mechanical Grad (Core Engineering)',
    roleId: 'mechanical-core',
    text: `Karthik Gowda
Tumakuru, Karnataka | karthik.demo@example.com

EDUCATION
B.E. in Mechanical Engineering (2022 - 2026)

SKILLS
CAD & Design: AutoCAD (2D Drafting), SolidWorks (Part Modelling & Assemblies), Bill of Materials (BOM)
Workshop & Quality: Vernier Calliper & Micrometre Inspection, 5S Basics, Lab Testing Logs

ACADEMIC PROJECTS
Solar-Assisted Grain Dryer Prototype
- Drafted 2D orthographic drawings in AutoCAD and maintained an 18-component BOM spreadsheet in Excel.
- Recorded ambient vs chamber temperature readings across 4 daylight test sessions.

Summer Industrial Observation (4 Weeks)
- Observed CNC turning quality inspection logs and shop-floor PPE/safety checklists.`,
  },
];
