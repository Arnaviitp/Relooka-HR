import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AuthUser,
  DailyDeliverableReport,
  DeliverableAiReview,
  DeliverableAiSectionCheck,
  DeliverableHelpRequest,
  DeliverableReviewDecision,
  DeliverableSections,
  DeliverableStatus,
  DeliverableVersionSnapshot,
  DeliverableVisualEvidence,
  Employee,
  HrDatabase,
} from '../shared/types.js';

export const ALLOWED_EVIDENCE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.pdf',
  '.csv',
  '.xlsx',
  '.docx',
  '.txt',
  '.md',
  '.pptx',
]);

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

export function getTodayKolkataDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function stripHtml(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function getUploadsBaseDir(): string {
  const base = process.env.HR_DATA_DIR
    ? path.resolve(process.env.HR_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
  const dir = path.join(base, 'deliverables-uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export interface UploadedEvidenceFileMeta {
  fileId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  localPath: string;
  localUrl: string;
  employeeId: string;
  uploadedAt: string;
}

const UPLOAD_INDEX_FILE = 'upload-index.json';

function loadUploadIndex(): Record<string, UploadedEvidenceFileMeta> {
  const indexPath = path.join(getUploadsBaseDir(), UPLOAD_INDEX_FILE);
  if (!fs.existsSync(indexPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(indexPath, 'utf-8')) as Record<string, UploadedEvidenceFileMeta>;
  } catch {
    return {};
  }
}

function saveUploadIndex(index: Record<string, UploadedEvidenceFileMeta>): void {
  const indexPath = path.join(getUploadsBaseDir(), UPLOAD_INDEX_FILE);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), 'utf-8');
}

export function saveUploadedEvidenceFile(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  employeeId: string;
}): UploadedEvidenceFileMeta {
  const rawName = path.basename(params.fileName || 'evidence').trim();
  const ext = path.extname(rawName).toLowerCase();
  if (!ext || !ALLOWED_EVIDENCE_EXTENSIONS.has(ext)) {
    throw new Error(
      `Invalid file format "${ext || 'unknown'}". Allowed formats: ${Array.from(ALLOWED_EVIDENCE_EXTENSIONS).join(', ')}.`
    );
  }
  const cleanBase64 = params.base64Data.includes(',')
    ? params.base64Data.split(',')[1]
    : params.base64Data;
  const buf = Buffer.from(cleanBase64, 'base64');
  if (!buf.length) {
    throw new Error('Uploaded file is empty.');
  }
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new Error(`File exceeds maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`);
  }

  const fileId = `evf-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const safeName = rawName.replace(/[^A-Za-z0-9._-]/g, '_');
  const empDir = path.join(getUploadsBaseDir(), params.employeeId);
  if (!fs.existsSync(empDir)) {
    fs.mkdirSync(empDir, { recursive: true });
  }
  const localPath = path.join(empDir, `${fileId}-${safeName}`);
  fs.writeFileSync(localPath, buf);

  const meta: UploadedEvidenceFileMeta = {
    fileId,
    fileName: rawName,
    mimeType: params.mimeType || 'application/octet-stream',
    fileSize: buf.length,
    localPath,
    localUrl: `/api/deliverables/files/${fileId}`,
    employeeId: params.employeeId,
    uploadedAt: new Date().toISOString(),
  };

  const index = loadUploadIndex();
  index[fileId] = meta;
  saveUploadIndex(index);

  return meta;
}

export function getUploadedEvidenceFileMeta(fileId: string): UploadedEvidenceFileMeta | null {
  const index = loadUploadIndex();
  const meta = index[fileId];
  if (!meta || !fs.existsSync(meta.localPath)) return null;
  return meta;
}

export function isValidHttpUrl(url: string): boolean {
  if (!url || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildDriveFolderPath(reportingDate: string, employeeName: string): string {
  const [year = '2026', month = '12'] = reportingDate.split('-');
  return `Relooka / Daily Deliverables / ${year} / ${month} / ${employeeName}`;
}

export function normalizeSections(raw: Partial<DeliverableSections> | undefined): DeliverableSections {
  const s1 = raw?.section01Problem;
  const s2 = raw?.section02Hypothesis;
  const s3 = raw?.section03DataAndSources;
  const s4 = raw?.section04Conclusion;
  const s5 = raw?.section05Arguments;
  const s6 = raw?.section06UpcomingImpacts;
  const s7 = raw?.section07ImmediateHelpNeeded;

  return {
    section01Problem: {
      narrativeHtml: s1?.narrativeHtml || '',
      plainText: s1?.plainText || stripHtml(s1?.narrativeHtml || ''),
      whoIsAffected: s1?.whoIsAffected || '',
      whatIsGoingWrong: s1?.whatIsGoingWrong || '',
      whyItMattersNow: s1?.whyItMattersNow || '',
      workUndertaken: s1?.workUndertaken || '',
      notApplicableReason: s1?.notApplicableReason || '',
    },
    section02Hypothesis: {
      narrativeHtml: s2?.narrativeHtml || '',
      plainText: s2?.plainText || stripHtml(s2?.narrativeHtml || ''),
      ifWeDoX: s2?.ifWeDoX || '',
      thenYWillHappen: s2?.thenYWillHappen || '',
      becauseZ: s2?.becauseZ || '',
      proposedAction: s2?.proposedAction || '',
      expectedOutcome: s2?.expectedOutcome || '',
      notApplicableReason: s2?.notApplicableReason || '',
    },
    section03DataAndSources: {
      narrativeHtml: s3?.narrativeHtml || '',
      plainText: s3?.plainText || stripHtml(s3?.narrativeHtml || ''),
      sources: Array.isArray(s3?.sources) ? s3.sources : [],
      visuals: Array.isArray(s3?.visuals) ? s3.visuals : [],
      notApplicableReason: s3?.notApplicableReason || '',
    },
    section04Conclusion: {
      narrativeHtml: s4?.narrativeHtml || '',
      plainText: s4?.plainText || stripHtml(s4?.narrativeHtml || ''),
      findingsIndication: s4?.findingsIndication || '',
      significance: s4?.significance || '',
      notApplicableReason: s4?.notApplicableReason || '',
    },
    section05Arguments: {
      supportingHtml: s5?.supportingHtml || '',
      supportingPlainText: s5?.supportingPlainText || stripHtml(s5?.supportingHtml || ''),
      challengingHtml: s5?.challengingHtml || '',
      challengingPlainText: s5?.challengingPlainText || stripHtml(s5?.challengingHtml || ''),
      verdict: s5?.verdict || '',
      verdictExplanation: s5?.verdictExplanation || '',
      notApplicableReason: s5?.notApplicableReason || '',
    },
    section06UpcomingImpacts: {
      narrativeHtml: s6?.narrativeHtml || '',
      plainText: s6?.plainText || stripHtml(s6?.narrativeHtml || ''),
      customersImpact: s6?.customersImpact || '',
      lendersImpact: s6?.lendersImpact || '',
      operationsImpact: s6?.operationsImpact || '',
      businessPerformanceImpact: s6?.businessPerformanceImpact || '',
      productDevelopmentImpact: s6?.productDevelopmentImpact || '',
      otherStakeholdersImpact: s6?.otherStakeholdersImpact || '',
      expectedOutcome: s6?.expectedOutcome || '',
      expectedImpactDate: s6?.expectedImpactDate || '',
      shortTermImplications: s6?.shortTermImplications || '',
      longTermImplications: s6?.longTermImplications || '',
      dependenciesAndRisks: s6?.dependenciesAndRisks || '',
      alreadyAchievedNote: s6?.alreadyAchievedNote || '',
      notApplicableReason: s6?.notApplicableReason || '',
    },
    section07ImmediateHelpNeeded: {
      narrativeHtml: s7?.narrativeHtml || '',
      plainText: s7?.plainText || stripHtml(s7?.narrativeHtml || ''),
      assistanceRequired: s7?.assistanceRequired || '',
      whyNeeded: s7?.whyNeeded || '',
      requestedRecipientId: s7?.requestedRecipientId || '',
      requestedRecipientName: s7?.requestedRecipientName || '',
      requestedRecipientDepartment: s7?.requestedRecipientDepartment || '',
      alreadyTried: s7?.alreadyTried || '',
      requiredDeadline: s7?.requiredDeadline || '',
      consequenceIfNotReceived: s7?.consequenceIfNotReceived || '',
      noHelpNeeded: Boolean(s7?.noHelpNeeded),
      notApplicableReason: s7?.notApplicableReason || '',
    },
  };
}

export function validateSectionsForSubmission(sections: DeliverableSections): string[] {
  const errors: string[] = [];

  const s1Text = [
    sections.section01Problem.plainText,
    sections.section01Problem.whoIsAffected,
    sections.section01Problem.whatIsGoingWrong,
    sections.section01Problem.whyItMattersNow,
    sections.section01Problem.workUndertaken,
  ]
    .join(' ')
    .trim();
  if (!s1Text && !sections.section01Problem.notApplicableReason?.trim()) {
    errors.push('Section 01 (The Problem): Provide the problem statement details or an N/A justification.');
  }

  const s2Text = [
    sections.section02Hypothesis.plainText,
    sections.section02Hypothesis.ifWeDoX,
    sections.section02Hypothesis.thenYWillHappen,
    sections.section02Hypothesis.becauseZ,
    sections.section02Hypothesis.proposedAction,
  ]
    .join(' ')
    .trim();
  if (!s2Text && !sections.section02Hypothesis.notApplicableReason?.trim()) {
    errors.push('Section 02 (Solution Hypothesis): Provide your hypothesis ("If we do X, then Y will happen, because Z") or an N/A justification.');
  }

  const s3Text = sections.section03DataAndSources.plainText.trim();
  const s3Sources = sections.section03DataAndSources.sources;
  const s3Visuals = sections.section03DataAndSources.visuals;
  if (!s3Text && s3Sources.length === 0 && s3Visuals.length === 0 && !sections.section03DataAndSources.notApplicableReason?.trim()) {
    errors.push('Section 03 (Data and Sources): Provide research findings, sources, or visual evidence (or an N/A justification).');
  }
  s3Sources.forEach((src, i) => {
    if (!src.sourceName.trim()) {
      errors.push(`Section 03 Source #${i + 1}: Source name is required.`);
    }
    if (!src.sourceLink.trim() || !isValidHttpUrl(src.sourceLink)) {
      errors.push(`Section 03 Source #${i + 1} (${src.sourceName || 'Unnamed'}): A valid http/https source link is required.`);
    }
    if (!src.factOrMetric.trim()) {
      errors.push(`Section 03 Source #${i + 1}: Key fact, metric, or finding is required.`);
    }
  });
  s3Visuals.forEach((vis, i) => {
    if (!vis.sourceAttribution?.trim()) {
      errors.push(`Section 03 Visual #${i + 1} (${vis.title || vis.kind}): Source attribution is required under every visual.`);
    }
    if (vis.externalUrl && !isValidHttpUrl(vis.externalUrl)) {
      errors.push(`Section 03 Visual #${i + 1}: External URL must start with http:// or https://.`);
    }
  });

  const s4Text = [
    sections.section04Conclusion.plainText,
    sections.section04Conclusion.findingsIndication,
    sections.section04Conclusion.significance,
  ]
    .join(' ')
    .trim();
  if (!s4Text && !sections.section04Conclusion.notApplicableReason?.trim()) {
    errors.push('Section 04 (Conclusion): Explain what the data indicates in your own words (or provide an N/A justification).');
  }

  const s5 = sections.section05Arguments;
  const hasSupporting = Boolean(s5.supportingPlainText.trim());
  const hasChallenging = Boolean(s5.challengingPlainText.trim());
  if (!s5.notApplicableReason?.trim()) {
    if (!hasSupporting && !hasChallenging) {
      errors.push('Section 05 (Arguments For and Against): Provide supporting and/or challenging evidence.');
    }
    if (!s5.verdict) {
      errors.push('Section 05 (Arguments For and Against): Select a Final Verdict (Proved, Disproved, or Still Open).');
    } else if (!s5.verdictExplanation.trim()) {
      errors.push('Section 05 (Arguments For and Against): Provide a short explanation supporting your verdict.');
    }
  }

  const s6 = sections.section06UpcomingImpacts;
  const s6Text = [
    s6.plainText,
    s6.customersImpact,
    s6.lendersImpact,
    s6.operationsImpact,
    s6.businessPerformanceImpact,
    s6.productDevelopmentImpact,
    s6.otherStakeholdersImpact,
    s6.expectedOutcome,
  ]
    .join(' ')
    .trim();
  if (!s6Text && !s6.notApplicableReason?.trim()) {
    errors.push('Section 06 (Upcoming Impacts): Describe expected stakeholder impacts and timeframe (or provide an N/A justification).');
  }

  const s7 = sections.section07ImmediateHelpNeeded;
  if (!s7.noHelpNeeded && !s7.notApplicableReason?.trim()) {
    if (!s7.assistanceRequired.trim() && !s7.plainText.trim()) {
      errors.push('Section 07 (Immediate Help Needed): Specify the assistance needed or mark "No immediate help needed today".');
    } else if (!s7.requestedRecipientName.trim()) {
      errors.push('Section 07 (Immediate Help Needed): Select the colleague, manager, or department from whom help is requested.');
    }
  }

  return errors;
}

/**
 * Deterministic + optional LLM AI review of a 7-section Daily Deliverable Report.
 * Never fabricates sources/stats and NEVER auto-approves (autoApproved is always false).
 */
export async function reviewDailyDeliverableWithAI(
  report: DailyDeliverableReport,
  db: HrDatabase,
  apiKey?: string
): Promise<DeliverableAiReview> {
  const s = report.sections;
  const missingInformation: string[] = [];
  const qualityObservations: string[] = [];
  const sourceVerificationFindings: string[] = [];
  const evidenceVsOpinionNotes: string[] = [];
  const duplicateOrContradictionWarnings: string[] = [];
  const improvementRecommendations: string[] = [];
  const helpRequestsIdentified: string[] = [];
  const suggestedReviewerActions: string[] = [];

  // 1. Section 01 Check
  const s1Complete = Boolean(
    s.section01Problem.notApplicableReason?.trim() ||
      (s.section01Problem.plainText.trim().length >= 25 &&
        (s.section01Problem.whoIsAffected.trim() || s.section01Problem.whatIsGoingWrong.trim())) ||
      (s.section01Problem.whoIsAffected.trim() && s.section01Problem.whatIsGoingWrong.trim())
  );
  if (!s.section01Problem.whoIsAffected.trim() && !s.section01Problem.notApplicableReason?.trim()) {
    missingInformation.push('Section 01: Explicitly name who is affected by the problem.');
  }
  if (!s.section01Problem.whyItMattersNow.trim() && !s.section01Problem.notApplicableReason?.trim()) {
    missingInformation.push('Section 01: Explain why solving this problem matters right now.');
  }

  // 2. Section 02 Check
  const hasIfThenBecause = Boolean(
    (s.section02Hypothesis.ifWeDoX.trim() && s.section02Hypothesis.thenYWillHappen.trim()) ||
      /if\s+.+then\s+.+/i.test(s.section02Hypothesis.plainText)
  );
  const s2Complete = Boolean(
    s.section02Hypothesis.notApplicableReason?.trim() ||
      (hasIfThenBecause && (s.section02Hypothesis.becauseZ.trim() || s.section02Hypothesis.plainText.trim().length >= 30))
  );
  if (!hasIfThenBecause && !s.section02Hypothesis.notApplicableReason?.trim()) {
    missingInformation.push('Section 02: Frame hypothesis specifically using "If we do X, then Y will happen, because Z."');
  }
  evidenceVsOpinionNotes.push(
    'Section 02 (Solution Hypothesis) represents the employee’s proposed hypothesis/opinion and must be evaluated against Section 03 evidence rather than treated as proven fact.'
  );

  // 3. Section 03 Check
  const validSources = s.section03DataAndSources.sources.filter(
    (src) => src.sourceName.trim() && isValidHttpUrl(src.sourceLink) && src.factOrMetric.trim()
  );
  const invalidLinkSources = s.section03DataAndSources.sources.filter(
    (src) => !isValidHttpUrl(src.sourceLink)
  );
  const unattributedVisuals = s.section03DataAndSources.visuals.filter(
    (v) => !v.sourceAttribution?.trim()
  );
  const s3Complete = Boolean(
    s.section03DataAndSources.notApplicableReason?.trim() ||
      validSources.length > 0 ||
      (s.section03DataAndSources.plainText.trim().length >= 30 && s.section03DataAndSources.visuals.length > 0)
  );

  if (validSources.length > 0) {
    sourceVerificationFindings.push(
      `Recorded ${validSources.length} source-backed factual reference(s) with valid URLs (${validSources.map((x) => x.sourceName).join(', ')}).`
    );
    evidenceVsOpinionNotes.push(
      `Evidence-backed claims identified in Section 03: ${validSources.map((x) => `"${x.factOrMetric.slice(0, 70)}" [${x.sourceName}]`).join('; ')}.`
    );
  } else if (!s.section03DataAndSources.notApplicableReason?.trim()) {
    missingInformation.push('Section 03: Add structured source citations (source name, valid link, and date) for factual claims.');
    sourceVerificationFindings.push('No structured external/internal source URLs were attached in Section 03; factual claims require source links.');
  }

  if (invalidLinkSources.length > 0) {
    sourceVerificationFindings.push(
      `${invalidLinkSources.length} source entry(ies) have missing or invalid HTTP/HTTPS links and could not be verified.`
    );
  }
  if (s.section03DataAndSources.visuals.length > 0) {
    sourceVerificationFindings.push(
      `Attached ${s.section03DataAndSources.visuals.length} visual artifact(s): ${s.section03DataAndSources.visuals.map((v) => `${v.kind} ("${v.title}")`).join(', ')}.`
    );
  }
  if (unattributedVisuals.length > 0) {
    missingInformation.push(`Section 03: ${unattributedVisuals.length} visual(s) are missing source attribution.`);
  }

  // Check for numeric claims in narrative without sources
  const narrativeNums = (s.section03DataAndSources.plainText + ' ' + s.section01Problem.plainText).match(/\b\d+(?:\.\d+)?%|\b\d{2,}\b/g);
  if (narrativeNums && narrativeNums.length > 0 && validSources.length === 0 && !s.section03DataAndSources.notApplicableReason?.trim()) {
    qualityObservations.push(
      `Detected numeric claims (${narrativeNums.slice(0, 4).join(', ')}) in prose without corresponding structured source links in Section 03.`
    );
  }

  // 4. Section 04 Check
  const s4Text = [s.section04Conclusion.plainText, s.section04Conclusion.findingsIndication, s.section04Conclusion.significance]
    .join(' ')
    .trim();
  const s4Complete = Boolean(s.section04Conclusion.notApplicableReason?.trim() || s4Text.length >= 25);
  if (!s4Complete) {
    missingInformation.push('Section 04: Provide a substantive conclusion explaining what the collected data indicates in your own words.');
  }

  // 5. Section 05 Check
  const s5 = s.section05Arguments;
  const hasProAndCon = Boolean(s5.supportingPlainText.trim() && s5.challengingPlainText.trim());
  const s5Complete = Boolean(
    s5.notApplicableReason?.trim() ||
      (hasProAndCon && s5.verdict && s5.verdictExplanation.trim())
  );
  if (!s5.notApplicableReason?.trim()) {
    if (!s5.supportingPlainText.trim()) missingInformation.push('Section 05: Add arguments/evidence supporting the hypothesis.');
    if (!s5.challengingPlainText.trim()) missingInformation.push('Section 05: Add counter-arguments, risks, or limitations challenging the hypothesis.');
    if (!s5.verdict) missingInformation.push('Section 05: Select a verdict (Proved, Disproved, or Still Open).');
    if (s5.verdict === 'Proved' && validSources.length === 0 && s.section03DataAndSources.visuals.length === 0) {
      duplicateOrContradictionWarnings.push(
        'Contradiction risk: Verdict is marked "Proved", but Section 03 has no cited sources or visual evidence. Consider "Still Open" until evidence is attached.'
      );
    }
    if (s5.verdict === 'Proved' && s5.challengingPlainText.trim().length > s5.supportingPlainText.trim().length * 2) {
      qualityObservations.push(
        'Note: Challenging arguments are substantially longer than supporting arguments while verdict is "Proved"; reviewer should verify verdict justification.'
      );
    }
  }

  // 6. Section 06 Check
  const s6 = s.section06UpcomingImpacts;
  const stakeholderFields = [
    s6.customersImpact,
    s6.lendersImpact,
    s6.operationsImpact,
    s6.businessPerformanceImpact,
    s6.productDevelopmentImpact,
    s6.otherStakeholdersImpact,
  ].filter((x) => x.trim().length > 0);
  const s6Complete = Boolean(
    s6.notApplicableReason?.trim() ||
      ((stakeholderFields.length >= 1 || s6.plainText.trim().length >= 25) &&
        (s6.expectedImpactDate.trim() || s6.shortTermImplications.trim() || s6.longTermImplications.trim()))
  );
  if (!s6.notApplicableReason?.trim()) {
    if (!s6.expectedImpactDate.trim()) {
      missingInformation.push('Section 06: Specify an expected completion or impact date.');
    }
    if (!s6.dependenciesAndRisks.trim()) {
      improvementRecommendations.push('Section 06: Document dependencies and risks alongside expected stakeholder impacts.');
    }
    evidenceVsOpinionNotes.push(
      s6.alreadyAchievedNote?.trim()
        ? `Section 06 distinguishes already-achieved outcomes ("${s6.alreadyAchievedNote.slice(0, 80)}") from projected future impacts.`
        : 'Section 06 impacts are forward-looking projections (not yet achieved outcomes).'
    );
  }

  // 7. Section 07 Check
  const s7 = s.section07ImmediateHelpNeeded;
  const s7Complete = Boolean(
    s7.noHelpNeeded ||
      s7.notApplicableReason?.trim() ||
      (s7.assistanceRequired.trim() && s7.requestedRecipientName.trim() && s7.requiredDeadline.trim())
  );
  if (!s7.noHelpNeeded && !s7.notApplicableReason?.trim()) {
    if (s7.assistanceRequired.trim()) {
      helpRequestsIdentified.push(
        `Help requested from ${s7.requestedRecipientName || 'Unspecified'} by ${s7.requiredDeadline || 'Unspecified deadline'}: ${s7.assistanceRequired}`
      );
    }
    if (!s7.alreadyTried.trim()) {
      missingInformation.push('Section 07: Describe what you have already tried before requesting help.');
    }
    if (!s7.requiredDeadline.trim()) {
      missingInformation.push('Section 07: Specify a required deadline for the help request.');
    }
    if (!s7.consequenceIfNotReceived.trim()) {
      improvementRecommendations.push('Section 07: Clarify the operational/pilot consequence if assistance is not received on time.');
    }
  }

  // Duplicate check across employee's prior reports
  const priorReports = (db.dailyDeliverables || []).filter(
    (r) => r.employeeId === report.employeeId && r.id !== report.id
  );
  const currentProb = s.section01Problem.plainText.trim().toLowerCase();
  if (currentProb.length >= 20) {
    const dup = priorReports.find((r) => {
      const prevProb = r.sections.section01Problem.plainText.trim().toLowerCase();
      return prevProb === currentProb || (prevProb.length > 30 && prevProb.slice(0, 50) === currentProb.slice(0, 50));
    });
    if (dup) {
      duplicateOrContradictionWarnings.push(
        `Potential duplicate content: Section 01 problem text closely matches prior submission ${dup.submissionCode} (${dup.reportingDate}).`
      );
    }
  }

  // Check if conclusion merely repeats problem verbatim
  if (
    s4Text.length >= 25 &&
    s.section01Problem.plainText.trim().length >= 25 &&
    s4Text.toLowerCase() === s.section01Problem.plainText.trim().toLowerCase()
  ) {
    duplicateOrContradictionWarnings.push(
      'Section 04 (Conclusion) duplicates Section 01 (The Problem) verbatim. Conclusions must synthesize Section 03 findings in your own words.'
    );
  }

  const sectionChecks: DeliverableAiSectionCheck[] = [
    {
      sectionNumber: 1,
      sectionName: 'The Problem',
      complete: s1Complete,
      summary: s1Complete ? 'Problem statement and affected stakeholders captured.' : 'Needs clearer who/what/why-now detail.',
    },
    {
      sectionNumber: 2,
      sectionName: 'Solution Hypothesis',
      complete: s2Complete,
      summary: s2Complete ? 'Hypothesis framed with proposed action and rationale.' : 'Missing structured If/Then/Because hypothesis.',
    },
    {
      sectionNumber: 3,
      sectionName: 'Data and Sources',
      complete: s3Complete,
      summary: s3Complete
        ? `${validSources.length} verified source link(s), ${s.section03DataAndSources.visuals.length} visual(s).`
        : 'Needs cited sources (name, link, date) or attributed visuals.',
    },
    {
      sectionNumber: 4,
      sectionName: 'Conclusion',
      complete: s4Complete,
      summary: s4Complete ? 'Employee-authored conclusion provided.' : 'Conclusion is too brief or missing.',
    },
    {
      sectionNumber: 5,
      sectionName: 'Arguments For and Against',
      complete: s5Complete,
      summary: s5Complete
        ? `Balanced pros/cons with verdict: ${s5.verdict || 'N/A'}.`
        : 'Requires supporting & challenging evidence plus justified verdict.',
    },
    {
      sectionNumber: 6,
      sectionName: 'Upcoming Impacts',
      complete: s6Complete,
      summary: s6Complete ? 'Expected stakeholder impacts and timeline captured.' : 'Missing stakeholder impact specifics or target date.',
    },
    {
      sectionNumber: 7,
      sectionName: 'Immediate Help Needed',
      complete: s7Complete,
      summary: s7Complete
        ? s7.noHelpNeeded
          ? 'No immediate help needed.'
          : `Actionable ask routed to ${s7.requestedRecipientName}.`
        : 'Help request needs recipient, deadline, or prior attempts.',
    },
  ];

  const completedCount = sectionChecks.filter((c) => c.complete).length;
  const completenessScore = Math.round((completedCount / 7) * 100);

  if (completenessScore === 100 && missingInformation.length === 0 && duplicateOrContradictionWarnings.length === 0) {
    qualityObservations.push('All seven template sections are substantively completed with structured evidence and clear accountability.');
    suggestedReviewerActions.push('Review attached sources/visuals and verify alignment with linked KPI/KRA; ready for manager decision.');
  } else {
    if (missingInformation.length > 0) {
      suggestedReviewerActions.push('Consider returning for revision or requesting additional info on flagged missing items.');
    }
    if (duplicateOrContradictionWarnings.length > 0) {
      suggestedReviewerActions.push('Verify flagged contradiction or duplicate content before approving.');
    }
  }
  if (helpRequestsIdentified.length > 0) {
    suggestedReviewerActions.push(`Confirm routing/acknowledgement for immediate help request to ${s7.requestedRecipientName}.`);
  }

  if (improvementRecommendations.length === 0 && completenessScore < 100) {
    improvementRecommendations.push('Complete all flagged section prompts so reviewers have full context without follow-up.');
  }

  // Optional live LLM augmentation (strictly advisory, never fabricates facts, never auto-approves)
  let modelUsed = 'Relooka Deterministic Research Reviewer v1';
  const effectiveKey = apiKey || process.env.OPENAI_API_KEY;
  if (effectiveKey && effectiveKey.startsWith('sk-')) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${effectiveKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are Relooka HR AI Reviewer. Audit the employee 7-section report strictly based on provided text. NEVER invent sources, numbers, or facts. Distinguish evidence from hypothesis/opinion. Return JSON with keys: qualityObservations (string[]), improvementRecommendations (string[]).',
            },
            {
              role: 'user',
              content: JSON.stringify({
                employee: report.employeeName,
                department: report.department,
                date: report.reportingDate,
                sections: report.sections,
              }),
            },
          ],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}') as {
          qualityObservations?: string[];
          improvementRecommendations?: string[];
        };
        if (Array.isArray(parsed.qualityObservations)) {
          qualityObservations.push(...parsed.qualityObservations.slice(0, 3));
        }
        if (Array.isArray(parsed.improvementRecommendations)) {
          improvementRecommendations.push(...parsed.improvementRecommendations.slice(0, 3));
        }
        modelUsed = 'Relooka AI Reviewer (gpt-4o-mini + Structural Guardrails)';
      }
    } catch {
      // Deterministic review already complete
    }
  }

  return {
    reviewedAt: new Date().toISOString(),
    modelUsed,
    completenessScore,
    sectionChecks,
    completenessAssessment: `${completedCount}/7 standardized sections complete (${completenessScore}%). ${
      duplicateOrContradictionWarnings.length > 0 ? 'Contradiction/duplication warning(s) flagged for human reviewer.' : ''
    }`.trim(),
    missingInformation,
    qualityObservations,
    sourceVerificationFindings,
    evidenceVsOpinionNotes,
    duplicateOrContradictionWarnings,
    improvementRecommendations,
    helpRequestsIdentified,
    suggestedReviewerActions,
    autoApproved: false,
  };
}

export function upsertHelpRequestFromReport(
  db: HrDatabase,
  report: DailyDeliverableReport
): DeliverableHelpRequest | null {
  const s7 = report.sections.section07ImmediateHelpNeeded;
  if (s7.noHelpNeeded || s7.notApplicableReason?.trim() || (!s7.assistanceRequired.trim() && !s7.plainText.trim())) {
    return null;
  }

  const recipientEmp =
    db.employees.find((e) => e.id === s7.requestedRecipientId) ||
    db.employees.find((e) => e.name.toLowerCase() === s7.requestedRecipientName.trim().toLowerCase());

  if (!Array.isArray(db.deliverableHelpRequests)) {
    db.deliverableHelpRequests = [];
  }

  const existing = db.deliverableHelpRequests.find((h) => h.reportId === report.id);
  if (existing) {
    existing.recipientId = recipientEmp?.id || s7.requestedRecipientId;
    existing.recipientName = recipientEmp?.name || s7.requestedRecipientName;
    existing.recipientDepartment = recipientEmp?.department || s7.requestedRecipientDepartment;
    existing.recipientEmail = recipientEmp?.email;
    existing.assistanceRequired = s7.assistanceRequired.trim() || s7.plainText.trim();
    existing.whyNeeded = s7.whyNeeded.trim();
    existing.alreadyTried = s7.alreadyTried.trim();
    existing.requiredDeadline = s7.requiredDeadline.trim();
    existing.consequence = s7.consequenceIfNotReceived.trim();
    return existing;
  }

  const created: DeliverableHelpRequest = {
    id: `dhr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    reportId: report.id,
    submissionCode: report.submissionCode,
    requesterId: report.employeeId,
    requesterName: report.employeeName,
    requesterDepartment: report.department,
    recipientId: recipientEmp?.id || s7.requestedRecipientId,
    recipientName: recipientEmp?.name || s7.requestedRecipientName,
    recipientDepartment: recipientEmp?.department || s7.requestedRecipientDepartment,
    recipientEmail: recipientEmp?.email,
    assistanceRequired: s7.assistanceRequired.trim() || s7.plainText.trim(),
    whyNeeded: s7.whyNeeded.trim(),
    alreadyTried: s7.alreadyTried.trim(),
    requiredDeadline: s7.requiredDeadline.trim(),
    consequence: s7.consequenceIfNotReceived.trim(),
    status: 'Open',
    createdAt: new Date().toISOString(),
  };

  db.deliverableHelpRequests = [created, ...db.deliverableHelpRequests];
  return created;
}

export function resolveEmployeeForDeliverable(
  db: HrDatabase,
  authUser: AuthUser,
  requestedEmployeeId?: string
): Employee {
  if (requestedEmployeeId && requestedEmployeeId !== authUser.employeeId) {
    if (authUser.role !== 'Admin' && authUser.role !== 'HR') {
      throw new Error('Unauthorized: You may only create or edit daily deliverables for your own verified employee identity.');
    }
  }
  const targetId = requestedEmployeeId || authUser.employeeId || authUser.id;
  const emp = db.employees.find((e) => e.id === targetId);
  if (!emp) {
    throw new Error('Verified employee record not found for this account.');
  }
  return emp;
}

export function canViewDeliverableReport(user: AuthUser, report: DailyDeliverableReport, db: HrDatabase): boolean {
  if (user.role === 'Admin' || user.role === 'HR') return true;
  if (report.employeeId === user.employeeId) return true;
  if (user.role === 'Manager') {
    if (report.department === user.department) return true;
    if (report.reportingManager.toLowerCase() === user.name.toLowerCase()) return true;
  }
  // Allow viewing if user is explicitly the requested help recipient
  const isHelpRecipient = (db.deliverableHelpRequests || []).some(
    (h) => h.reportId === report.id && h.recipientId === user.employeeId
  );
  if (isHelpRecipient) return true;
  return false;
}

export function canReviewDeliverableReport(user: AuthUser, report: DailyDeliverableReport): { allowed: boolean; reason?: string } {
  if (user.role !== 'Admin' && user.role !== 'HR' && user.role !== 'Manager') {
    return { allowed: false, reason: 'Only authorized reviewers (Manager, HR, or Admin) can review or approve reports.' };
  }
  if (user.employeeId && user.employeeId === report.employeeId) {
    return { allowed: false, reason: 'Self-approval is prohibited. Another authorized Manager or HR reviewer must evaluate your submission.' };
  }
  return { allowed: true };
}

export function generateSubmissionCode(db: HrDatabase, emp: Employee, reportingDate: string): string {
  const datePart = reportingDate.replace(/-/g, '');
  const codePart = emp.employeeCode.replace(/[^A-Za-z0-9]/g, '');
  const countSameDay = (db.dailyDeliverables || []).filter(
    (r) => r.employeeId === emp.id && r.reportingDate === reportingDate
  ).length;
  return `DDR-${datePart}-${codePart}-${String(countSameDay + 1).padStart(2, '0')}`;
}

export function applyReportDecision(params: {
  report: DailyDeliverableReport;
  action: DeliverableReviewDecision['action'];
  comment: string;
  reviewer: AuthUser;
}): DailyDeliverableReport {
  const { report, action, comment, reviewer } = params;
  const now = new Date().toISOString();

  if ((action === 'Returned for Revision' || action === 'Requested Additional Information') && !comment.trim()) {
    throw new Error('A clear explanation is required when returning a report or requesting additional information.');
  }

  let nextStatus: DeliverableStatus = report.status;
  if (action === 'Approved') {
    nextStatus = 'Approved';
    report.approvedAt = now;
  } else if (action === 'Returned for Revision') {
    nextStatus = 'Returned for Revision';
  } else if (action === 'Requested Additional Information') {
    nextStatus = 'Additional Info Requested';
  } else if (action === 'Feedback Added' && report.status === 'Submitted') {
    nextStatus = 'Under Review';
  }

  const decision: DeliverableReviewDecision = {
    id: `drd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    versionNumber: report.currentVersion,
    action,
    reviewerId: reviewer.employeeId || reviewer.id,
    reviewerName: reviewer.name,
    reviewerRole: reviewer.role,
    comment: comment.trim(),
    timestamp: now,
  };

  report.status = nextStatus;
  report.currentReviewerId = reviewer.employeeId || reviewer.id;
  report.currentReviewerName = reviewer.name;
  report.lastReviewedAt = now;
  report.updatedAt = now;
  report.reviewHistory = [decision, ...(report.reviewHistory || [])];

  return report;
}

export function createVersionSnapshot(
  report: DailyDeliverableReport,
  savedBy: string,
  changeSummary: string
): DeliverableVersionSnapshot {
  return {
    versionNumber: report.currentVersion,
    savedAt: new Date().toISOString(),
    savedBy,
    statusAtSnapshot: report.status,
    changeSummary,
    sections: JSON.parse(JSON.stringify(report.sections)) as DeliverableSections,
    aiReview: report.aiReview ? (JSON.parse(JSON.stringify(report.aiReview)) as DeliverableAiReview) : undefined,
  };
}

export function serializeReportToMarkdown(report: DailyDeliverableReport): string {
  const s = report.sections;
  return [
    `# RELOOKA | DAILY RESEARCH & DELIVERABLES ENTRY`,
    `**Submission ID:** ${report.submissionCode} (v${report.currentVersion})`,
    `**Employee:** ${report.employeeName} (${report.employeeCode}) — ${report.designation}, ${report.department}`,
    `**Reporting Manager:** ${report.reportingManager}`,
    `**Reporting Date (IST):** ${report.reportingDate}`,
    `**Work Association:** ${report.workAssociationType} ${
      report.linkedTaskTitle || report.linkedKpiTitle || report.projectName || report.unplannedExplanation || ''
    }`,
    `**Status:** ${report.status}`,
    '',
    `## 01 — THE PROBLEM`,
    s.section01Problem.notApplicableReason
      ? `*Not Applicable:* ${s.section01Problem.notApplicableReason}`
      : [
          s.section01Problem.plainText,
          s.section01Problem.whoIsAffected && `- **Who is affected:** ${s.section01Problem.whoIsAffected}`,
          s.section01Problem.whatIsGoingWrong && `- **What is going wrong:** ${s.section01Problem.whatIsGoingWrong}`,
          s.section01Problem.whyItMattersNow && `- **Why it matters now:** ${s.section01Problem.whyItMattersNow}`,
          s.section01Problem.workUndertaken && `- **Work undertaken:** ${s.section01Problem.workUndertaken}`,
        ]
          .filter(Boolean)
          .join('\n'),
    '',
    `## 02 — SOLUTION HYPOTHESIS`,
    s.section02Hypothesis.notApplicableReason
      ? `*Not Applicable:* ${s.section02Hypothesis.notApplicableReason}`
      : [
          s.section02Hypothesis.ifWeDoX &&
            `**Hypothesis:** If we do ${s.section02Hypothesis.ifWeDoX}, then ${s.section02Hypothesis.thenYWillHappen}, because ${s.section02Hypothesis.becauseZ}.`,
          s.section02Hypothesis.plainText,
        ]
          .filter(Boolean)
          .join('\n'),
    '',
    `## 03 — DATA AND SOURCES`,
    s.section03DataAndSources.plainText,
    ...s.section03DataAndSources.sources.map(
      (src) => `- **${src.factOrMetric}** — *${src.sourceName}* (${src.dateAccessedOrPublished}): ${src.sourceLink}`
    ),
    ...s.section03DataAndSources.visuals.map(
      (v) => `- **[Visual: ${v.kind}] ${v.title}** — Source: ${v.sourceAttribution} ${v.driveLink || v.localUrl || ''}`
    ),
    '',
    `## 04 — CONCLUSION`,
    s.section04Conclusion.plainText || s.section04Conclusion.findingsIndication,
    '',
    `## 05 — ARGUMENTS FOR AND AGAINST`,
    `**Supporting:** ${s.section05Arguments.supportingPlainText}`,
    `**Challenging:** ${s.section05Arguments.challengingPlainText}`,
    `**Final Verdict:** ${s.section05Arguments.verdict} — ${s.section05Arguments.verdictExplanation}`,
    '',
    `## 06 — UPCOMING IMPACTS`,
    [
      s.section06UpcomingImpacts.plainText,
      s.section06UpcomingImpacts.customersImpact && `- **Customers:** ${s.section06UpcomingImpacts.customersImpact}`,
      s.section06UpcomingImpacts.lendersImpact && `- **Lenders:** ${s.section06UpcomingImpacts.lendersImpact}`,
      s.section06UpcomingImpacts.operationsImpact && `- **Operations:** ${s.section06UpcomingImpacts.operationsImpact}`,
      s.section06UpcomingImpacts.businessPerformanceImpact &&
        `- **Business Performance:** ${s.section06UpcomingImpacts.businessPerformanceImpact}`,
      s.section06UpcomingImpacts.expectedImpactDate && `- **Expected Date:** ${s.section06UpcomingImpacts.expectedImpactDate}`,
    ]
      .filter(Boolean)
      .join('\n'),
    '',
    `## 07 — IMMEDIATE HELP NEEDED`,
    s.section07ImmediateHelpNeeded.noHelpNeeded
      ? 'No immediate help needed.'
      : [
          `- **Ask:** ${s.section07ImmediateHelpNeeded.assistanceRequired}`,
          `- **Requested From:** ${s.section07ImmediateHelpNeeded.requestedRecipientName}`,
          `- **Deadline:** ${s.section07ImmediateHelpNeeded.requiredDeadline}`,
          `- **Already Tried:** ${s.section07ImmediateHelpNeeded.alreadyTried}`,
          `- **Consequence:** ${s.section07ImmediateHelpNeeded.consequenceIfNotReceived}`,
        ].join('\n'),
  ].join('\n');
}
