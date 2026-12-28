import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { CriterionBreakdown, ResumeRoastResult, RoleProfile } from '../types/hirehive';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Extracts text from TXT, MD, DOCX, or PDF strictly inside the browser.
 * Never uploads raw file bytes to any server.
 */
export async function extractResumeTextLocally(file: File): Promise<{ text: string; fileType: string }> {
  const name = file.name.toLowerCase();
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Please choose a file smaller than 5 MB for browser parsing.');
  }

  if (name.endsWith('.txt') || name.endsWith('.md')) {
    const text = await file.text();
    return { text, fileType: 'Text' };
  }

  if (name.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return { text: result.value || '', fileType: 'DOCX' };
  }

  if (name.endsWith('.pdf')) {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];
    const maxPages = Math.min(pdf.numPages, 6);
    for (let i = 1; i <= maxPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      pages.push(strings.join(' '));
    }
    return { text: pages.join('\n'), fileType: 'PDF' };
  }

  throw new Error('Unsupported file type. Please upload PDF, DOCX, TXT, or paste your resume text below.');
}

const ACTION_VERBS = [
  'built', 'designed', 'developed', 'created', 'analysed', 'analyzed', 'reconciled', 'managed',
  'coordinated', 'drafted', 'tested', 'verified', 'documented', 'implemented', 'improved',
  'prepared', 'conducted', 'organised', 'organized', 'presented', 'automated', 'audited',
  'modelled', 'modeled', 'researched', 'edited', 'resolved', 'maintained', 'led', 'assisted',
];

/**
 * Role-aware 100-point heuristic ATS-readiness scorer.
 * Runs 100% in the browser. Never claims to be a real ATS or hiring decision.
 */
export function scoreResumeLocally(rawText: string, role: RoleProfile): ResumeRoastResult {
  const clean = rawText.replace(/\r\n/g, '\n').trim();
  const lower = clean.toLowerCase();
  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // 1. Contact and professional links (8 pts)
  const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(clean);
  const hasPhone = /(\+?\d[\d\s-]{8,14}\d)/.test(clean);
  const hasLinkedIn = /linkedin\.com/i.test(clean);
  const hasPortfolioOrGithub = /(github\.com|gitlab\.com|behance\.net|portfolio|vercel\.app|netlify\.app)/i.test(clean);
  const needsCodeLink = role.familyId === 'software-it' || role.familyId === 'ai-data';

  let contactPts = 0;
  if (hasEmail) contactPts += 3;
  if (hasLinkedIn) contactPts += 3;
  if (needsCodeLink ? hasPortfolioOrGithub : hasPhone || hasPortfolioOrGithub) contactPts += 2;
  contactPts = Math.min(8, contactPts);

  // 2. Education and relevant sections (12 pts)
  const hasEducation = /(education|b\.tech|b\.e\.|b\.com|bba|b\.sc|b\.a\.|m\.sc|mca|cgpa|university|college)/i.test(clean);
  const hasSkillsSection = /\b(skills|technical skills|core competencies|tools)\b/i.test(clean);
  const hasProjectsOrExp = /\b(projects|experience|internship|work|activities|practical)\b/i.test(clean);
  let sectionPts = 0;
  if (hasEducation) sectionPts += 4;
  if (hasSkillsSection) sectionPts += 4;
  if (hasProjectsOrExp) sectionPts += 4;

  // 3. Role-specific relevance (22 pts)
  const matchedSkills: string[] = [];
  const missingMustHaves: string[] = [];
  let mustHaveTotal = 0;
  let mustHaveMatched = 0;
  let preferredMatched = 0;

  for (const skill of role.skills) {
    const isMatched = skill.synonyms.some((syn) => lower.includes(syn.toLowerCase()));
    if (skill.importance === 'must-have') {
      mustHaveTotal += 1;
      if (isMatched) {
        mustHaveMatched += 1;
        matchedSkills.push(skill.id);
      } else {
        missingMustHaves.push(skill.name);
      }
    } else if (isMatched) {
      preferredMatched += 1;
      matchedSkills.push(skill.id);
    }
  }

  const mustRatio = mustHaveTotal > 0 ? mustHaveMatched / mustHaveTotal : 0;
  const prefBonus = Math.min(4, preferredMatched * 2);
  const relevancePts = Math.min(22, Math.round(mustRatio * 18) + prefBonus);

  // 4. Evidence and project depth (18 pts)
  const bulletLines = lines.filter((l) => /^[-•*]/.test(l) || l.length > 45);
  const hasToolsInContext = /(using|built with|in excel|in tally|in react|in python|in sql|in autocad|using solidworks|in google sheets)/i.test(clean);
  const hasMultipleProjects = (clean.match(/\b(project|internship|prototype|workbook|campaign|study|report)\b/gi) || []).length >= 2;
  let depthPts = 4;
  if (bulletLines.length >= 4) depthPts += 5;
  else if (bulletLines.length >= 2) depthPts += 3;
  if (hasToolsInContext) depthPts += 5;
  if (hasMultipleProjects) depthPts += 4;
  depthPts = Math.min(18, depthPts);

  // 5. Impact and measurable outcomes (12 pts — genuine numbers/outcomes without pressuring fake metrics)
  const numberMatches = clean.match(/\b\d+(\.\d+)?(%|\+|x| hrs| hours| weeks| months| students| rows| items| pages| tests| vouchers)?\b/gi) || [];
  const outcomeWords = /(reduced|improved|verified|completed|attended|identifying|resolved|accuracy|zero missing)/i.test(clean);
  let impactPts = 3;
  if (numberMatches.length >= 4) impactPts += 6;
  else if (numberMatches.length >= 2) impactPts += 4;
  if (outcomeWords) impactPts += 3;
  impactPts = Math.min(12, impactPts);

  // 6. Clarity, structure and readability (12 pts)
  let clarityPts = 4;
  if (wordCount >= 120 && wordCount <= 750) clarityPts += 4;
  else if (wordCount >= 70) clarityPts += 2;
  if (lines.length >= 10) clarityPts += 4;
  else if (lines.length >= 5) clarityPts += 2;
  clarityPts = Math.min(12, clarityPts);

  // 7. Action language and communication (8 pts)
  const verbHits = ACTION_VERBS.filter((v) => new RegExp(`\\b${v}\\b`, 'i').test(clean)).length;
  const actionPts = Math.min(8, verbHits >= 5 ? 8 : verbHits >= 3 ? 6 : verbHits >= 1 ? 4 : 1);

  // 8. Professional hygiene (8 pts)
  const hasDatePattern = /\b(20\d{2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(clean);
  const hasSuspiciousPlaceholders = /(lorem ipsum|todo|insert here|your name)/i.test(clean);
  let hygienePts = 4;
  if (hasDatePattern) hygienePts += 2;
  if (!hasSuspiciousPlaceholders) hygienePts += 2;

  const criteria: CriterionBreakdown[] = [
    {
      id: 'contact',
      label: 'Contact and professional links',
      score: contactPts,
      maxPoints: 8,
      note: hasEmail && hasLinkedIn
        ? needsCodeLink && !hasPortfolioOrGithub
          ? 'Email and LinkedIn detected; adding a GitHub or portfolio link strengthens technical applications.'
          : 'Clear email and profile links detected.'
        : 'Add a clear email address and LinkedIn (plus GitHub/portfolio for tech/data roles).',
    },
    {
      id: 'education',
      label: 'Education and relevant sections',
      score: sectionPts,
      maxPoints: 12,
      note:
        sectionPts === 12
          ? 'Education, skills, and project/experience sections are clearly separated.'
          : 'Ensure dedicated headings for Education, Skills, and Projects or Practical Work.',
    },
    {
      id: 'relevance',
      label: 'Role-specific relevance',
      score: relevancePts,
      maxPoints: 22,
      note:
        missingMustHaves.length === 0
          ? `Strong alignment with ${role.title} must-have skills.`
          : `Missing clear evidence for: ${missingMustHaves.slice(0, 3).join(', ')}.`,
    },
    {
      id: 'depth',
      label: 'Evidence and project depth',
      score: depthPts,
      maxPoints: 18,
      note: hasToolsInContext
        ? 'Shows tools and specific tasks in project descriptions.'
        : 'Explain what you built or handled, which tools you used, and your personal contribution.',
    },
    {
      id: 'impact',
      label: 'Impact and measurable outcomes',
      score: impactPts,
      maxPoints: 12,
      note:
        impactPts >= 9
          ? 'Includes concrete scope or outcome details.'
          : 'Add honest scope details (e.g., rows analysed, vouchers reconciled, or test runs) — never invent percentages.',
    },
    {
      id: 'clarity',
      label: 'Clarity, structure and readability',
      score: clarityPts,
      maxPoints: 12,
      note:
        wordCount < 100
          ? 'Resume text is quite brief; expand project/coursework specifics onto 1 clean page.'
          : wordCount > 750
          ? 'Dense text detected; tighten bullets for quicker 1-page scanning.'
          : 'Readable length and line structure for a fresher resume.',
    },
    {
      id: 'action',
      label: 'Action language and communication',
      score: actionPts,
      maxPoints: 8,
      note:
        verbHits >= 3
          ? `Uses clear action verbs (${verbHits} detected).`
          : 'Start bullets with concrete verbs like Built, Reconciled, Drafted, Tested, or Coordinated.',
    },
    {
      id: 'hygiene',
      label: 'Professional hygiene',
      score: hygienePts,
      maxPoints: 8,
      note: hasSuspiciousPlaceholders
        ? 'Placeholder text detected — replace template placeholders before exporting.'
        : 'Consistent dates and clean formatting cues.',
    },
  ];

  const totalScore = criteria.reduce((acc, c) => acc + c.score, 0);

  // Pick 3 highest-impact fixes sorted by largest remaining point gap
  const topFixes = [...criteria]
    .sort((a, b) => (b.maxPoints - b.score) - (a.maxPoints - a.score))
    .slice(0, 3)
    .map((c) => `${c.label} (${c.score}/${c.maxPoints}): ${c.note}`);

  const potentialGain = Math.min(22, Math.round((100 - totalScore) * 0.45));
  const illustrativePostFixScore = Math.min(96, totalScore + potentialGain);

  const plainExplanation =
    totalScore >= 75
      ? `Your draft aligns well with ${role.title} expectations (${matchedSkills.length} role skills evidenced). Focus on refining project specifics and preparing examples for interviews.`
      : totalScore >= 50
      ? `Solid foundation for ${role.title}, with ${missingMustHaves.length > 0 ? `${missingMustHaves.length} must-have skill area(s) needing clearer evidence` : 'room to add deeper project context and action verbs'}.`
      : `Early draft for ${role.title}. Adding clear section headings, role-relevant skills, and 2 concrete projects/tasks with tools used will significantly improve clarity.`;

  return {
    roleId: role.id,
    roleTitle: role.title,
    familyLabel: role.familyLabel,
    totalScore,
    illustrativePostFixScore,
    criteria,
    topFixes,
    matchedSkills,
    missingMustHaves,
    plainExplanation,
    wordCount,
    analyzedAt: new Date().toISOString(),
  };
}
