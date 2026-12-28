import { LearningCourse } from '../types/hirehive';

export const INITIAL_COURSES: LearningCourse[] = [
  {
    id: 'data-analyst-starter',
    title: 'Data Analyst Starter',
    track: 'Technical',
    level: 'Beginner',
    durationLabel: '3 hrs · 3 lessons',
    language: 'English (subtitles planned)',
    version: 'v1.2',
    prerequisites: 'Basic spreadsheet familiarity',
    description:
      'Learn how to clean messy student or business datasets, ask structured SQL questions, and present honest 3-chart summaries.',
    isFree: true,
    status: 'published',
    lessons: [
      {
        id: 'da-l1',
        title: '01. Cleaning Messy Tables Without Losing Data',
        durationMinutes: 45,
        summary:
          'Before writing queries or making charts, reliable analysts inspect missing values, duplicate IDs, and inconsistent date formats.',
        keyTakeaways: [
          'Always duplicate raw data before applying transformations so original rows remain auditable.',
          'Check date formats (DD/MM/YYYY vs MM/DD/YYYY) before grouping by month.',
          'Document every row dropped and why, rather than silently deleting outliers.',
        ],
        practicalTask:
          'Open any CSV with at least 20 rows, list 2 data quality issues you spotted (e.g., blank cells, inconsistent casing), and write down how you fixed them.',
        quiz: {
          question: 'Why should an analyst keep an untouched copy of the raw CSV before cleaning?',
          options: [
            'To make the file size larger for cloud backups',
            'So every cleaning step remains traceable and reversible if an assumption is wrong',
            'Because Excel cannot edit CSV files directly',
          ],
          correctIndex: 1,
          explanation:
            'Keeping raw data separate preserves an audit trail so you or a teammate can verify how summary numbers were derived.',
        },
      },
      {
        id: 'da-l2',
        title: '02. Core SQL Questions: SELECT, GROUP BY & JOIN',
        durationMinutes: 65,
        summary:
          'Most entry-level analyst tasks boil down to filtering records, aggregating totals by category, and joining two lookup tables.',
        keyTakeaways: [
          'Use WHERE to filter individual rows before aggregation, and HAVING to filter grouped totals.',
          'Prefer explicit INNER JOIN or LEFT JOIN syntax and verify row counts before and after joining.',
          'Check for many-to-many accidental row multiplication after any JOIN.',
        ],
        practicalTask:
          'Write a short SQL query (or describe the logic) to count active students per department and sort from highest to lowest.',
        quiz: {
          question: 'Which clause filters rows *after* GROUP BY aggregation has been computed?',
          options: ['WHERE', 'ORDER BY', 'HAVING'],
          correctIndex: 2,
          explanation: 'WHERE filters individual rows before grouping; HAVING filters aggregated groups.',
        },
      },
      {
        id: 'da-l3',
        title: '03. Honest Charts & Plain-Language Takeaways',
        durationMinutes: 50,
        summary:
          'Decision-makers do not need 12 charts on one screen. They need clearly labelled axes, honest zero baselines, and 3 plain takeaways.',
        keyTakeaways: [
          'Start bar chart axes at zero so visual proportions match numeric differences.',
          'Use median alongside mean when a few extreme values skew the average.',
          'Title every chart with the insight or unit, not just "Chart 1".',
        ],
        practicalTask:
          'Write a 2-sentence summary of a metric trend that explicitly notes both the finding and one limitation of the sample.',
        quiz: {
          question: 'When is median usually more informative than mean for campus placement or salary figures?',
          options: [
            'When a few very high outliers skew the average upward',
            'When all numbers in the dataset are identical',
            'Whenever the dataset has fewer than 100 rows',
          ],
          correctIndex: 0,
          explanation: 'Extreme high values pull the arithmetic mean up, whereas the median represents the middle observation.',
        },
      },
    ],
  },
  {
    id: 'ai-tools-automation',
    title: 'AI Tools and Automation for Work',
    track: 'Professional Skills',
    level: 'Beginner',
    durationLabel: '2.5 hrs · 3 lessons',
    language: 'English',
    version: 'v1.1',
    prerequisites: 'None',
    description:
      'Use AI responsibly for drafting checklists, structuring notes, and building repeatable workflows—while verifying facts and protecting privacy.',
    isFree: true,
    status: 'published',
    lessons: [
      {
        id: 'ai-l1',
        title: '01. Prompting with Context, Constraints & Fact Boundaries',
        durationMinutes: 45,
        summary:
          'Vague prompts produce generic fluff. Structured prompts supply role context, exact format constraints, and forbid inventing facts.',
        keyTakeaways: [
          'State your audience, purpose, and exact facts the output may reference.',
          'Explicitly instruct models to leave missing fields blank instead of guessing.',
          'Treat all AI drafts as starting material requiring human fact-checking.',
        ],
        practicalTask:
          'Draft a prompt that converts your real project notes into 2 concise resume bullets without adding any unverified metrics.',
        quiz: {
          question: 'What is the safest way to stop an AI assistant from fabricating project metrics?',
          options: [
            'Ask it to sound more confident',
            'Provide only verified facts and instruct it to ask or omit if a number is missing',
            'Run the same prompt five times',
          ],
          correctIndex: 1,
          explanation: 'Constraining inputs and explicitly instructing omission prevents plausible-sounding fabrications.',
        },
      },
      {
        id: 'ai-l2',
        title: '02. Privacy & Data Hygiene at Study and Work',
        durationMinutes: 45,
        summary:
          'Never paste Aadhaar numbers, bank details, private client spreadsheets, or proprietary company code into unapproved external tools.',
        keyTakeaways: [
          'Redact personal identifiers (phone, address, ID numbers) before asking an AI tool for feedback.',
          'Understand whether a tool stores transcripts or trains models on your input.',
          'Prefer local browser tools when checking sensitive documents like personal resumes.',
        ],
        practicalTask:
          'Review one document you plan to share online and list 3 sensitive fields you should keep private by default.',
        quiz: {
          question: 'Which detail should be removed before pasting a sample invoice into a public AI chat?',
          options: [
            'The currency symbol',
            'Client GSTIN, bank account number, and personal phone numbers',
            'The column header names',
          ],
          correctIndex: 1,
          explanation: 'Personally identifiable and confidential financial numbers should always be redacted.',
        },
      },
      {
        id: 'ai-l3',
        title: '03. Repeatable Checklists & Simple Templates',
        durationMinutes: 50,
        summary:
          'Combine spreadsheets, calendar reminders, and structured templates to save hours on weekly study, job search, and lab tasks.',
        keyTakeaways: [
          'Automate repetitive formatting first using spreadsheet formulas or text templates.',
          'Keep human review before sending any external email or publishing a portfolio.',
          'Track job applications in one clean sheet with checked-on dates and follow-up notes.',
        ],
        practicalTask:
          'Create a 4-column personal tracking template (Opportunity, Official Link, Checked Date, Status) and record your notes.',
        quiz: {
          question: 'Where should a human always stay in the loop when using workflow automation?',
          options: [
            'Before publishing public claims or sending external communications',
            'Only after deleting backups',
            'Never, if a template worked once',
          ],
          correctIndex: 0,
          explanation: 'External communications and public claims require human verification for accuracy and appropriateness.',
        },
      },
    ],
  },
  {
    id: 'cybersecurity-basics',
    title: 'Cybersecurity Basics',
    track: 'Technical',
    level: 'Beginner',
    durationLabel: '3 hrs · 3 lessons',
    language: 'English',
    version: 'v1.0',
    prerequisites: 'Basic computer and web browsing familiarity',
    description:
      'Understand threat basics, authentication hygiene, web application security pitfalls (XSS/access control), and incident awareness.',
    isFree: true,
    status: 'published',
    lessons: [
      {
        id: 'sec-l1',
        title: '01. Authentication, Least Privilege & Account Hygiene',
        durationMinutes: 55,
        summary:
          'Most security breaches start with reused passwords, missing MFA, or granting broader access permissions than needed.',
        keyTakeaways: [
          'Apply least privilege: every student or admin account should access only its own permitted records.',
          'Use unique passphrases and multi-factor authentication on email, GitHub, and banking.',
          'Never store API keys or database service secrets in frontend code or Git commits.',
        ],
        practicalTask:
          'Audit one project repository or account and list where secrets should live (server environment variables vs browser code).',
        quiz: {
          question: 'Why must API secret keys never be placed in React frontend code?',
          options: [
            'Because React cannot read strings',
            'Because browser bundles are downloaded by every visitor and anyone can inspect the key',
            'Because CSS files overwrite environment variables',
          ],
          correctIndex: 1,
          explanation: 'All client-side JavaScript is visible in browser DevTools and network bundles.',
        },
      },
      {
        id: 'sec-l2',
        title: '02. Common Web Pitfalls: XSS, Broken Access Control & Phishing',
        durationMinutes: 60,
        summary:
          'Learn how unsanitized user inputs cause XSS and why server-side ownership checks matter for every API route.',
        keyTakeaways: [
          'Escape user-supplied and AI-generated text rather than rendering raw HTML.',
          'Always verify record ownership on the server, not just by hiding buttons in the UI.',
          'Verify official domain names before entering credentials or downloading files.',
        ],
        practicalTask:
          'Write down how you would verify that an outbound job or certification link points to the genuine official domain.',
        quiz: {
          question: 'What does broken access control mean in a student portfolio app?',
          options: [
            'The page font fails to load on slow networks',
            'Student A can read or edit Student B’s private draft by guessing its ID',
            'A user forgets their dark mode preference',
          ],
          correctIndex: 1,
          explanation: 'Broken access control occurs when authorization rules fail to restrict access to another user’s private data.',
        },
      },
      {
        id: 'sec-l3',
        title: '03. Incident Response & Safe Reporting Habits',
        durationMinutes: 45,
        summary:
          'Know what to do when credentials leak, a suspicious email arrives, or a software vulnerability is discovered.',
        keyTakeaways: [
          'Rotate exposed keys immediately rather than merely deleting the latest commit.',
          'Keep plain-language logs without recording raw passwords or private prompt contents.',
          'Report suspicious links or outdated details through structured moderation channels.',
        ],
        practicalTask:
          'Write a 3-step checklist for what to do immediately if an API key is accidentally committed to GitHub.',
        quiz: {
          question: 'If a secret key is committed to GitHub and then removed in a second commit, is it safe?',
          options: [
            'Yes, Git forgets previous commits automatically',
            'No — Git history still preserves it, so the key must be revoked and rotated immediately',
            'Only if the repository uses TypeScript',
          ],
          correctIndex: 1,
          explanation: 'Git retains commit history, so any exposed secret must be revoked and rotated.',
        },
      },
    ],
  },
  {
    id: 'accounting-gst-foundations',
    title: 'Accounting Foundations & GST Concepts',
    track: 'Commerce / Finance',
    level: 'Beginner',
    durationLabel: '3 hrs · 3 lessons',
    language: 'English',
    version: 'v1.0',
    prerequisites: 'Class 12 or B.Com/BBA basics helpful',
    description:
      'Bridge classroom commerce theory with daily workplace workflows: voucher accuracy, bank reconciliation (BRS), and practical GST checks.',
    isFree: true,
    status: 'published',
    lessons: [
      {
        id: 'acc-l1',
        title: '01. Double-Entry Accuracy & Trial Balance Checks',
        durationMinutes: 55,
        summary:
          'Understand why clean narration, date discipline, and ledger classification matter in real accounts assistant roles.',
        keyTakeaways: [
          'Distinguish capital expenditure from operating expenses consistently.',
          'Write clear voucher narrations referencing invoice numbers and vendor names.',
          'A balanced trial balance checks arithmetic equality, not classification errors.',
        ],
        practicalTask:
          'Classify 5 common office transactions (laptop purchase, broadband bill, stationery, client invoice, bank fee) into Asset, Expense, or Revenue.',
        quiz: {
          question: 'Does an equal debit and credit total in a Trial Balance guarantee zero accounting mistakes?',
          options: [
            'Yes, it proves every entry is in the right account',
            'No, compensating errors or wrong account classifications can still balance',
            'Only in TallyPrime',
          ],
          correctIndex: 1,
          explanation: 'If an expense is posted to an asset ledger with the same debit amount, the trial balance still tallies.',
        },
      },
      {
        id: 'acc-l2',
        title: '02. Bank Reconciliation Statement (BRS) in Practice',
        durationMinutes: 60,
        summary:
          'Match cash book records against bank passbook statements systematically using Excel lookups and timing difference notes.',
        keyTakeaways: [
          'Identify cheques issued but not yet presented and direct bank charges.',
          'Use unique transaction references or dates + amounts in Excel to flag mismatches.',
          'Never alter historical bank statements—record reconciling items clearly.',
        ],
        practicalTask:
          'List 3 reasons a closing bank statement balance differs from the company cash book on month-end.',
        quiz: {
          question: 'Bank charges deducted directly by the bank but not yet recorded in the cash book will:',
          options: [
            'Make the passbook balance lower than the unadjusted cash book balance',
            'Make the passbook balance higher than the cash book balance',
            'Have zero effect on either balance',
          ],
          correctIndex: 0,
          explanation: 'Direct bank deductions reduce the bank statement balance until recorded in the cash book.',
        },
      },
      {
        id: 'acc-l3',
        title: '03. Practical GST Invoice & HSN Verification',
        durationMinutes: 55,
        summary:
          'Check GSTIN format, intra-state CGST+SGST vs inter-state IGST splits, and basic input tax credit reconciliation concepts.',
        keyTakeaways: [
          'Intra-state supply uses CGST + SGST; inter-state supply uses IGST.',
          'Always cross-check vendor invoice dates and taxable values before filing summaries.',
          'Keep digital copies of tax invoices matched to purchase orders.',
        ],
        practicalTask:
          'Calculate the CGST (9%) and SGST (9%) split on a ₹10,000 intra-state taxable service invoice.',
        quiz: {
          question: 'When a registered supplier in Bengaluru sells goods to a buyer in Pune, which GST applies?',
          options: ['CGST + SGST', 'IGST', 'No GST applies to inter-state trade'],
          correctIndex: 1,
          explanation: 'Inter-state supplies across different states attract Integrated GST (IGST).',
        },
      },
    ],
  },
  {
    id: 'digital-marketing-metrics',
    title: 'Digital Marketing & Campaign Metrics',
    track: 'Business / Marketing',
    level: 'Beginner',
    durationLabel: '2 hrs · 2 lessons',
    language: 'English',
    version: 'v1.0',
    prerequisites: 'None',
    description:
      'Plan clear audience-first campaigns, write concise copy, and measure funnel metrics honestly without vanity numbers.',
    isFree: true,
    status: 'published',
    lessons: [
      {
        id: 'mkt-l1',
        title: '01. Audience Clarity & Structured Campaign Briefs',
        durationMinutes: 50,
        summary:
          'Effective campaigns start with who the message is for, what problem it solves, and one clear next action.',
        keyTakeaways: [
          'Define audience, channel, core message, and measurable goal before designing visuals.',
          'Avoid exaggerated promises; clarity converts better than hype.',
          'Use UTM parameters on links so you know which channel drove registrations.',
        ],
        practicalTask:
          'Write a 3-sentence campus workshop announcement targeting first-year students with one clear action.',
        quiz: {
          question: 'Why do marketers add UTM parameters to campaign links?',
          options: [
            'To make URLs look longer',
            'To attribute traffic and sign-ups accurately to each source and post',
            'To bypass browser security',
          ],
          correctIndex: 1,
          explanation: 'UTM parameters track which specific campaign or channel generated clicks and conversions.',
        },
      },
      {
        id: 'mkt-l2',
        title: '02. Measuring Funnel Ratios Honestly',
        durationMinutes: 55,
        summary:
          'Learn the difference between impressions, click-through rate (CTR), conversion rate, and retention.',
        keyTakeaways: [
          'High impressions with zero clicks usually signals a weak hook or mismatched audience.',
          'Always report sample size alongside percentages (e.g., 4 of 20 vs 400 of 2,000).',
          'Compare experiments fairly over the same time window.',
        ],
        practicalTask:
          'Given 1,000 impressions, 50 clicks, and 5 sign-ups, compute CTR and click-to-signup conversion rate.',
        quiz: {
          question: 'If an ad gets 2,000 impressions and 40 clicks, what is the CTR?',
          options: ['0.2%', '2.0%', '20%'],
          correctIndex: 1,
          explanation: 'CTR = (40 / 2,000) × 100 = 2.0%.',
        },
      },
    ],
  },
  {
    id: 'workplace-communication',
    title: 'Workplace Communication & Interview Readiness',
    track: 'Professional Skills',
    level: 'Beginner',
    durationLabel: '2 hrs · 2 lessons',
    language: 'English',
    version: 'v1.0',
    prerequisites: 'None',
    description:
      'Structure clear written updates, answer behavioral questions using STAR, and communicate project ownership honestly.',
    isFree: true,
    status: 'published',
    lessons: [
      {
        id: 'com-l1',
        title: '01. Explaining Your Work with the STAR Structure',
        durationMinutes: 55,
        summary:
          'Move from vague one-liners to concrete Situation, Task, Action, and honest Result stories.',
        keyTakeaways: [
          'Spend 60% of your answer on your specific Action ("what I built/checked/coordinated"), not the group background.',
          'Mention trade-offs or mistakes you fixed—honesty signals maturity.',
          'Qualitative outcomes (fewer errors, clearer handover) count even when numbers aren’t huge.',
        ],
        practicalTask:
          'Outline one college project or event you worked on using 4 short lines: Situation, Task, Action, Result.',
        quiz: {
          question: 'Which part of a STAR answer should receive the most detail in an interview?',
          options: [
            'The background history of the college',
            'Your specific Actions and decisions',
            'Unrelated hobbies',
          ],
          correctIndex: 1,
          explanation: 'Interviewers want to understand how you personally thought, acted, and solved problems.',
        },
      },
      {
        id: 'com-l2',
        title: '02. Concise Emails, Follow-Ups & Saying "I Don’t Know Yet"',
        durationMinutes: 50,
        summary:
          'Strong freshers earn trust by writing scannable emails and handling unfamiliar questions transparently.',
        keyTakeaways: [
          'Put the request or update in the first two lines of an email.',
          'When you don’t know a technical fact in an interview, explain how you would verify or test it.',
          'Never guess or bluff facts you didn’t actually do.',
        ],
        practicalTask:
          'Write a 4-line polite follow-up message after applying or completing an interview.',
        quiz: {
          question: 'What is the best response when an interviewer asks about a tool you have not used yet?',
          options: [
            'Pretend you have 2 years of experience with it',
            'State honestly what you have not used yet and connect it to a related concept you do know',
            'Change the subject immediately',
          ],
          correctIndex: 1,
          explanation: 'Honesty paired with willingness to learn builds far more credibility than bluffing.',
        },
      },
    ],
  },
];
