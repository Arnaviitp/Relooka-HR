export type ModuleId =
  | 'overview'
  | 'daily-deliverables'
  | 'leave-management'
  | 'employee-profile'
  | 'departments'
  | 'drive-verifier'
  | 'sheets-sync'
  | 'daily-tasks'
  | 'notifications'
  | 'onboarding'
  | 'recruitment'
  | 'interviews'
  | 'kpi-kra'
  | 'performance'
  | 'learning'
  | 'retention'
  | 'compensation'
  | 'relations-succession'
  | 'offboarding'
  | 'security-audit';

export type UserRole = 'Admin' | 'HR' | 'Manager' | 'Recruiter' | 'Employee';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  employeeId?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: UserRole;
  action: string;
  target: string;
  details: string;
}

export interface AgentActivityLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actionType: string;
  category:
    | 'Leave'
    | 'Drive'
    | 'Sheets'
    | 'Email'
    | 'KPI/Tasks'
    | 'Daily Deliverables'
    | 'Onboarding/Offboarding'
    | 'Chat'
    | 'System';
  target: string;
  result: 'Success' | 'Pending Approval' | 'Blocked' | 'Error';
  requiresApproval: boolean;
  approvedBy?: string;
  details: string;
}

export interface DepartmentRole {
  id: string;
  title: string;
  departmentId: string;
  subAreas?: string[];
  defaultKras: string[];
  defaultKpis: string[];
}

export interface Department {
  id: string;
  name: string;
  head: string;
  description: string;
  roles: DepartmentRole[];
}

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  role: string;
  department: string;
  email: string;
  emailVerified?: boolean;
  instaHandle?: string;
  linkedinUrl?: string;
  engagementType: 'Co-Founder' | 'Core Team' | 'Advisor' | 'Pro-Bono' | 'Stipend' | 'Contractor';
  workMode: 'Remote' | 'Hybrid' | 'On-site';
  weeklyHours: number;
  manager: string;
  startDate: string;
  status: 'Active' | 'Onboarding' | 'Notice Period' | 'Offboarded' | 'Discontinued';
  retentionRisk: 'Low' | 'Medium' | 'High';
  pulseScore: number;
  workloadPercent: number;
  skills: string[];
  accountability: string;
}

export interface ChecklistStep {
  id: string;
  label: string;
  category?: string;
  owner?: string;
  done: boolean;
}

export interface StatusHistoryEntry {
  status: string;
  date: string;
  reason: string;
  updatedBy: string;
}

export interface OnboardingCharter {
  id: string;
  employeeName: string;
  role: string;
  department: string;
  workMode: 'Remote' | 'Hybrid' | 'On-site';
  duration: string;
  compensationModel: string;
  reportingLead: string;
  startDate: string;
  status: 'Draft' | 'Pending Signature' | 'Active' | 'Completed' | 'Discontinued / Withdrawn';
  charterMission: string;
  decisionRights: string;
  thirtyDayGoal: string;
  sixtyDayGoal: string;
  ninetyDayGoal: string;
  checklist: ChecklistStep[];
  statusHistory?: StatusHistoryEntry[];
}

export interface AssetAccessItem {
  id: string;
  employeeId: string;
  employeeName: string;
  category: 'Hardware' | 'Software' | 'Repository' | 'Cloud' | 'Email' | 'Document';
  assetName: string;
  identifier: string;
  assignedDate: string;
  condition: string;
  responsiblePerson: string;
  returnStatus: 'Assigned' | 'Returned' | 'Revoked' | 'Pending';
}

export type TrafficLight = 'GREEN' | 'YELLOW' | 'RED' | 'NOT_DUE';

export type AuthenticityLabel =
  | 'Verified'
  | 'Partially Verified'
  | 'Requires Human Review'
  | 'Unable to Verify';

export interface WorkSubmission {
  id: string;
  taskCode?: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  dueDate?: string;
  assignedTask: string;
  kra: string;
  kpi: string;
  expectedOutput: string;
  driveFolder: string;
  driveFileId?: string;
  submissionLink: string;
  fileName: string;
  aiVerificationStatus: AuthenticityLabel;
  trafficLight: TrafficLight;
  aiExplanation: string;
  missingItems: string[];
  authenticityChecks?: {
    contentInspected: boolean;
    metadataChecked: boolean;
    duplicateDetected: boolean;
    versionOrModifiedTime?: string;
    evidenceSummary: string;
    limitations: string[];
  };
  aiOriginalResult?: {
    trafficLight: TrafficLight;
    aiVerificationStatus: AuthenticityLabel;
    aiExplanation: string;
  };
  managerFeedback?: string;
  managerOverride?: {
    trafficLight: TrafficLight;
    reason: string;
    reviewer: string;
    timestamp: string;
  };
  verifiedAt: string;
}

export interface DailyTask {
  id: string;
  taskCode?: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  title: string;
  description: string;
  expectedOutput: string;
  priority: 'High' | 'Medium' | 'Low';
  deadline: string;
  kra: string;
  kpi: string;
  source: 'AI Recommended' | 'Manual';
  approvedByManager: boolean;
  status: 'Assigned' | 'Submitted' | 'GREEN' | 'YELLOW' | 'RED' | 'NOT_DUE' | 'Cancelled';
}

export interface PendingCarryForward {
  id: string;
  employeeId: string;
  employeeName: string;
  week: string;
  pendingTask: string;
  originalDeadline: string;
  reasonForDelay: string;
  currentStatus: 'Carried Forward' | 'In Review' | 'Resolved';
  revisedDeadline: string;
  assignedReviewer: string;
  followUpComments: string;
}

export interface QuarterlyFeedback {
  id: string;
  quarter: string;
  employeeId: string;
  employeeName: string;
  reviewerId: string;
  reviewerName: string;
  date: string;
  overallPerformance: number;
  qualityOfWork: number;
  consistency: number;
  ownership: number;
  communication: number;
  teamCollaboration: number;
  problemSolving: number;
  reliability: number;
  initiative: number;
  areasForImprovement: string;
  specificExamples: string;
  recommendations: string;
  confidential: boolean;
  employeeResponse?: string;
}

export type LeaveStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'
  | 'On Leave'
  | 'Returned';

export interface LeaveHandover {
  id: string;
  originalEmployeeId: string;
  originalEmployeeName: string;
  coveringEmployeeId: string;
  coveringEmployeeName: string;
  coveringEmployeeEmail?: string;
  taskOrResponsibility: string;
  expectedDeliverable: string;
  deadline: string;
  currentProgress: string;
  driveReference?: string;
  handoverDate: string;
  acceptanceStatus: 'Pending' | 'Accepted' | 'Declined';
  acceptedAt?: string;
  acceptanceNote?: string;
}

export interface PostReturnTask {
  id: string;
  title: string;
  source:
    | 'Missed During Leave'
    | 'Pending Assignment'
    | 'Handed Over'
    | 'Awaiting Attention'
    | 'Newly Assigned'
    | 'Upcoming Deadline'
    | 'Follow-Up';
  dueDate?: string;
  completed: boolean;
  completedAt?: string;
}

export interface LeaveApprovalHistoryEntry {
  action: string;
  actor: string;
  actorEmail?: string;
  timestamp: string;
  comment?: string;
}

export interface LeaveRequest {
  id: string;
  requestCode: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  officialEmail: string;
  leaveType: string;
  requestDate: string;
  startDate: string;
  lastDate: string;
  expectedReturnDate: string;
  actualReturnDate?: string;
  numberOfDays: number;
  reason: string;
  pendingResponsibilities: string;
  handoverPersonId?: string;
  handoverPersonName: string;
  coveringResponsibilities: string;
  postReturnWork: string;
  handovers: LeaveHandover[];
  postReturnChecklist: PostReturnTask[];
  approvingManager: string;
  approvingManagerEmail: string;
  approvalDecisionDate?: string;
  approvalComments?: string;
  status: LeaveStatus;
  source: 'Email' | 'In-Platform';
  sourceEmailMessageId?: string;
  clarificationNeeded?: string;
  auditHistory: LeaveApprovalHistoryEntry[];
}

export interface LeavePolicyRule {
  id: string;
  leaveType: string;
  annualQuotaDays: number | null;
  requiresHandover: boolean;
  minNoticeDays: number;
  description: string;
}

export interface LeavePolicyConfig {
  workingDays: string[];
  policyConfigured: boolean;
  policySourceNote: string;
  finalApproverName: string;
  finalApproverEmail: string;
  rules: LeavePolicyRule[];
}

export interface WeeklyDeliverable {
  id: string;
  week: number;
  dueDate: string;
  milestone: string;
  owners: string;
  deliverable: string;
  status: 'Completed' | 'In Progress' | 'Not Started' | 'Delayed';
  evidenceLink?: string;
  blocker?: string;
  completionDate?: string;
  onTime?: 'Yes' | 'No' | '';
  qualityRating?: 'Exceeds' | 'Meets' | 'Partly meets' | 'Does not meet' | '';
}

export interface MonthlyAppraisalScore {
  id: string;
  reviewMonth: string;
  employeeId: string;
  employeeName: string;
  workstream: string;
  inCoCreateSixMemberGroup: boolean;
  weeklyRhythmRating: 1 | 2 | 3 | 4 | null;
  workstreamDeliverablesRating: 1 | 2 | 3 | 4 | null;
  teamPanelOutcomesRating: 1 | 2 | 3 | 4 | null;
  collaborationDocsRating: 1 | 2 | 3 | 4 | null;
  weightedScoreOutOf4: number | null;
  scoreOutOf100: number | null;
  overallRating: 'Exceeds' | 'Meets' | 'Partly meets' | 'Does not meet' | 'Unrated';
  evidenceRationale: string;
  managerFeedback: string;
  memberComments: string;
  nextMonthCommitment: string;
}

export interface NineBoxEntry {
  employeeId: string;
  employeeName: string;
  role: string;
  performance: 'Low' | 'Medium' | 'High';
  potential: 'Low' | 'Medium' | 'High';
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export interface NotificationConfig {
  enabled: boolean;
  timezone: string;
  dailySendTime: string;
  senderEmail: string;
  adminEmails: string[];
  verified: boolean;
  testEmailApproved: boolean;
  testEmailApprovedAt?: string;
  testEmailApprovedBy?: string;
  leavePollingEnabled: boolean;
}

export interface EmailLogEntry {
  id: string;
  timestamp: string;
  recipient: string;
  type:
    | 'Daily Assignment'
    | 'Daily Deliverables Reminder'
    | 'Deliverable Review'
    | 'Help Request'
    | 'Management Summary'
    | 'Deadline Reminder'
    | 'Submission Confirmation'
    | 'Leave Request'
    | 'Leave Approval'
    | 'Leave Handover'
    | 'Return-to-Work'
    | 'Recruitment'
    | 'Offboarding'
    | 'Test Email';
  subject: string;
  status: 'Sent' | 'Queued' | 'Failed' | 'Dry-Run (Needs Gmail OAuth)' | 'Blocked (Needs Test Approval)';
  dedupeKey?: string;
  note?: string;
}

export interface SheetsSyncRecord {
  id: string;
  timestamp: string;
  spreadsheetId: string;
  tabsSynced: string[];
  rowsWritten: number;
  status: 'Synced' | 'Partial' | 'Failed';
  error?: string;
  triggeredBy: string;
}

export interface IntegrationState {
  id: 'gdrive' | 'gsheets' | 'gmail' | 'gcalendar' | 'linkedin' | 'naukri' | 'ai';
  name: string;
  status:
    | 'Connected'
    | 'Connected (CLI)'
    | 'Awaiting Authorization'
    | 'Manual Publishing Required'
    | 'Unavailable';
  accountOrEndpoint: string;
  lastChecked: string;
  note: string;
}

export interface CollegeTarget {
  id: string;
  name: string;
  city: string;
  placementCellEmail: string;
  focusRoles: string[];
}

export interface DistributionRecord {
  id: string;
  jdTitle: string;
  platforms: string[];
  colleges: string[];
  targetCandidates: string[];
  distributedBy: string;
  distributedAt: string;
  status: 'Confirmed' | 'Manual Export Prepared' | 'Awaiting Integration Auth';
}

export interface InterviewTranscriptTurn {
  question: string;
  answer: string;
  timestamp: string;
}

export interface InterviewSession {
  id: string;
  candidateId: string;
  candidateName: string;
  role: string;
  consentGiven: boolean;
  scheduledAt: string;
  calendarStatus: 'Pending Approval' | 'Scheduled' | 'Awaiting Google Calendar OAuth';
  questions: string[];
  transcript: InterviewTranscriptTurn[];
  status: 'Scheduled' | 'In Progress' | 'Completed';
  aiEvaluation?: {
    technicalUnderstanding: string;
    problemSolving: string;
    communication: string;
    strengths: string[];
    areasForClarification: string[];
    suggestedSecondRoundQuestions: string[];
    evidenceSummary: string;
  };
}

export interface KpiKraItem {
  id: string;
  employeeId: string;
  employeeName: string;
  role: string;
  kraTitle: string;
  kpiMetric: string;
  target: number;
  current: number;
  unit: string;
  weightPercent: number;
  dueDate: string;
  antiGamingGuardrail: string;
  status: 'On Track' | 'At Risk' | 'Behind' | 'Achieved';
  approvedByManager?: boolean;
  aiRecommended?: boolean;
  lastUpdated: string;
}

export interface LdItem {
  id: string;
  employeeId: string;
  employeeName: string;
  role: string;
  skillGap: string;
  courseOrModule: string;
  provider: string;
  priority: 'High' | 'Medium' | 'Low';
  targetDate: string;
  progressPercent: number;
  status: 'Not Started' | 'In Progress' | 'Completed';
  checklist: ChecklistStep[];
}

export interface RecruitmentCandidate {
  id: string;
  candidateName: string;
  roleApplied: string;
  email: string;
  phone?: string;
  college?: string;
  education?: string;
  resumeLink?: string;
  portfolioLink?: string;
  githubLink?: string;
  applicationDate?: string;
  source: string;
  stage:
    | 'JD Created'
    | 'Calendar Invite Sent'
    | 'Screening'
    | 'Interviewing'
    | 'Final Review'
    | 'Offer/Charter Sent'
    | 'Hired'
    | 'Discontinued / Withdrawn'
    | 'Rejected';
  interviewer: string;
  interviewDate: string;
  score: number;
  notes: string;
  checklist: ChecklistStep[];
}

export interface JobDescription {
  id: string;
  title: string;
  department: string;
  workMode: string;
  duration: string;
  compensation: string;
  status: 'Draft' | 'Active' | 'Approved' | 'Closed';
  summary: string;
  responsibilities: string[];
  skills: string[];
  kras?: string[];
  kpis?: string[];
  sourceDoc?: string;
}

export interface AppraisalRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  role: string;
  cycle: string;
  reviewer: string;
  selfRating: number;
  managerRating: number;
  commitmentReliability: number;
  strengths: string;
  growthAreas: string;
  growthPath: 'Pro-Bono -> Core' | 'Core -> Lead' | 'Maintain' | 'Coaching Plan';
  status: 'Pending Self-Review' | 'Manager Review' | 'Calibrated' | 'Completed';
}

export interface RetentionTrendPoint {
  month: string;
  retentionRate: number;
  headcount: number;
  avgPulse: number;
  highRiskCount: number;
}

export interface CompensationRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  role: string;
  tier: 'Pro-Bono' | 'Stipend' | 'Core Equity-Track' | 'Advisor' | 'Full-Time';
  monthlyCostInr: number;
  equityNote: string;
  merchKitStatus: 'Delivered' | 'Dispatched' | 'Pending';
  benefits: string[];
  nextReviewDate: string;
}

export interface RewardMilestone {
  id: string;
  employeeName: string;
  title: string;
  points: number;
  category: 'Execution' | 'Collaboration' | 'Innovation' | 'Ownership';
  awardedBy: string;
  date: string;
}

export interface RelationLog {
  id: string;
  employeeId: string;
  employeeName: string;
  type: '1:1 Check-in' | 'Pulse Survey' | 'Workload Escalation' | 'Recognition' | 'Conflict Resolution';
  date: string;
  sentiment: 'Positive' | 'Neutral' | 'Concern';
  summary: string;
  actionOwner: string;
  resolved: boolean;
}

export interface SuccessionPlan {
  id: string;
  functionName: string;
  criticalOwner: string;
  role: string;
  riskLevel: 'Critical' | 'Moderate' | 'Covered';
  primarySuccessor: string;
  readiness: 'Ready Now' | '1-3 Months' | '3-6 Months' | 'Gap - Needs Hire';
  notes: string;
}

export interface KnowledgeTransferItem {
  id: string;
  sender: string;
  receiver: string;
  description: string;
  driveLink: string;
  completionDate?: string;
  acceptanceStatus: 'Pending' | 'Accepted' | 'Correction Requested';
  receiverFeedback?: string;
}

export interface OffboardingRecord {
  id: string;
  employeeId?: string;
  employeeName: string;
  role: string;
  lastWorkingDay: string;
  reason: 'Completed Tenure' | 'Resignation' | 'Role Transition' | 'Performance';
  status: 'Initiated' | 'In Progress' | 'Completed';
  exitInterviewDone: boolean;
  exitInterviewNotes?: {
    reasonForLeaving: string;
    workExperience: string;
    teamFeedback: string;
    operationalIssues: string;
    suggestions: string;
  };
  knowledgeTransfers?: KnowledgeTransferItem[];
  approvals?: {
    receiverApproved: boolean;
    managerApproved: boolean;
    hrApproved: boolean;
    clearanceIssued: boolean;
  };
  checklist: ChecklistStep[];
}

export type DeliverableStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Additional Info Requested'
  | 'Returned for Revision'
  | 'Approved';

export type DeliverableVerdict = 'Proved' | 'Disproved' | 'Still Open' | '';

export interface DeliverableSourceReference {
  id: string;
  factOrMetric: string;
  sourceName: string;
  sourceLink: string;
  dateAccessedOrPublished: string;
  supportingNote: string;
}

export interface DeliverableVisualEvidence {
  id: string;
  kind: 'Table' | 'Chart' | 'Plot or Graph' | 'Diagram or Figure' | 'Screenshot' | 'Document';
  title: string;
  sourceAttribution: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  localUrl?: string;
  driveFileId?: string;
  driveLink?: string;
  tableData?: {
    headers: string[];
    rows: string[][];
  };
  chartConfig?: {
    chartType: 'bar' | 'line' | 'pie';
    labels: string[];
    values: number[];
    unit?: string;
  };
  diagramText?: string;
  externalUrl?: string;
  createdAt: string;
}

export interface DeliverableSections {
  section01Problem: {
    narrativeHtml: string;
    plainText: string;
    whoIsAffected: string;
    whatIsGoingWrong: string;
    whyItMattersNow: string;
    workUndertaken: string;
    notApplicableReason?: string;
  };
  section02Hypothesis: {
    narrativeHtml: string;
    plainText: string;
    ifWeDoX: string;
    thenYWillHappen: string;
    becauseZ: string;
    proposedAction: string;
    expectedOutcome: string;
    notApplicableReason?: string;
  };
  section03DataAndSources: {
    narrativeHtml: string;
    plainText: string;
    sources: DeliverableSourceReference[];
    visuals: DeliverableVisualEvidence[];
    notApplicableReason?: string;
  };
  section04Conclusion: {
    narrativeHtml: string;
    plainText: string;
    findingsIndication: string;
    significance: string;
    notApplicableReason?: string;
  };
  section05Arguments: {
    supportingHtml: string;
    supportingPlainText: string;
    challengingHtml: string;
    challengingPlainText: string;
    verdict: DeliverableVerdict;
    verdictExplanation: string;
    notApplicableReason?: string;
  };
  section06UpcomingImpacts: {
    narrativeHtml: string;
    plainText: string;
    customersImpact: string;
    lendersImpact: string;
    operationsImpact: string;
    businessPerformanceImpact: string;
    productDevelopmentImpact: string;
    otherStakeholdersImpact: string;
    expectedOutcome: string;
    expectedImpactDate: string;
    shortTermImplications: string;
    longTermImplications: string;
    dependenciesAndRisks: string;
    alreadyAchievedNote?: string;
    notApplicableReason?: string;
  };
  section07ImmediateHelpNeeded: {
    narrativeHtml: string;
    plainText: string;
    assistanceRequired: string;
    whyNeeded: string;
    requestedRecipientId?: string;
    requestedRecipientName: string;
    requestedRecipientDepartment?: string;
    alreadyTried: string;
    requiredDeadline: string;
    consequenceIfNotReceived: string;
    noHelpNeeded?: boolean;
    notApplicableReason?: string;
  };
}

export interface DeliverableAiSectionCheck {
  sectionNumber: number;
  sectionName: string;
  complete: boolean;
  summary: string;
}

export interface DeliverableAiReview {
  reviewedAt: string;
  modelUsed: string;
  completenessScore: number;
  sectionChecks: DeliverableAiSectionCheck[];
  completenessAssessment: string;
  missingInformation: string[];
  qualityObservations: string[];
  sourceVerificationFindings: string[];
  evidenceVsOpinionNotes: string[];
  duplicateOrContradictionWarnings: string[];
  improvementRecommendations: string[];
  helpRequestsIdentified: string[];
  suggestedReviewerActions: string[];
  autoApproved: false;
}

export interface DeliverableReviewDecision {
  id: string;
  versionNumber: number;
  action:
    | 'Submitted'
    | 'Resubmitted'
    | 'Approved'
    | 'Returned for Revision'
    | 'Requested Additional Information'
    | 'Feedback Added'
    | 'Help Escalated';
  reviewerId: string;
  reviewerName: string;
  reviewerRole: UserRole;
  comment: string;
  timestamp: string;
}

export interface DeliverableVersionSnapshot {
  versionNumber: number;
  savedAt: string;
  savedBy: string;
  statusAtSnapshot: DeliverableStatus;
  changeSummary: string;
  sections: DeliverableSections;
  aiReview?: DeliverableAiReview;
}

export interface DeliverableHelpRequest {
  id: string;
  reportId: string;
  submissionCode: string;
  requesterId: string;
  requesterName: string;
  requesterDepartment: string;
  recipientId?: string;
  recipientName: string;
  recipientDepartment?: string;
  recipientEmail?: string;
  assistanceRequired: string;
  whyNeeded: string;
  alreadyTried: string;
  requiredDeadline: string;
  consequence: string;
  status: 'Open' | 'Acknowledged' | 'Escalated' | 'Resolved';
  escalatedTo?: string;
  escalatedAt?: string;
  resolvedAt?: string;
  resolutionNote?: string;
  createdAt: string;
}

export interface DeliverableDriveReference {
  folderPath: string;
  rootFolderId: string;
  reportDriveFileId?: string;
  reportDriveUrl?: string;
  attachmentDriveFiles: Array<{
    visualId: string;
    fileName: string;
    driveFileId?: string;
    driveUrl?: string;
  }>;
  syncStatus: 'Synced' | 'Pending Sync (Local Stored)' | 'Failed (Retry Queued)';
  lastSyncedAt?: string;
  syncError?: string;
}

export interface DeliverableSheetsSyncStatus {
  synced: boolean;
  lastSyncedAt?: string;
  tabName: string;
  employeeTabName: string;
  rowKey: string;
  error?: string;
}

export interface DailyDeliverableReport {
  id: string;
  submissionCode: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  reportingManager: string;
  reportingDate: string;
  reportingDateOverrideReason?: string;
  workAssociationType:
    | 'Assigned Task'
    | 'Project'
    | 'KPI/KRA'
    | 'Unplanned Initiative / Additional Work';
  linkedTaskId?: string;
  linkedTaskTitle?: string;
  linkedKpiId?: string;
  linkedKpiTitle?: string;
  linkedKraTitle?: string;
  projectName?: string;
  unplannedExplanation?: string;
  status: DeliverableStatus;
  currentVersion: number;
  sections: DeliverableSections;
  versions: DeliverableVersionSnapshot[];
  aiReview?: DeliverableAiReview;
  reviewHistory: DeliverableReviewDecision[];
  currentReviewerName?: string;
  currentReviewerId?: string;
  lastReviewedAt?: string;
  driveReference: DeliverableDriveReference;
  sheetsSync: DeliverableSheetsSyncStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
}

export interface HrDatabase {
  organization: {
    name: string;
    stage: string;
    domain: string;
    tagline: string;
    officialEmail: string;
    driveFolderUrl: string;
    spreadsheetId: string;
    spreadsheetUrl: string;
    hrLeads: string[];
    finalLeaveApprover: {
      employeeId: string;
      name: string;
      email: string;
    };
  };
  departments: Department[];
  employees: Employee[];
  leavePolicy: LeavePolicyConfig;
  leaveRequests: LeaveRequest[];
  onboardingCharters: OnboardingCharter[];
  assets: AssetAccessItem[];
  workSubmissions: WorkSubmission[];
  dailyTasks: DailyTask[];
  dailyDeliverables: DailyDeliverableReport[];
  deliverableHelpRequests: DeliverableHelpRequest[];
  weeklyDeliverables: WeeklyDeliverable[];
  monthlyAppraisals: MonthlyAppraisalScore[];
  nineBoxGrid: NineBoxEntry[];
  pendingCarryForwards: PendingCarryForward[];
  quarterlyFeedbacks: QuarterlyFeedback[];
  notificationConfig: NotificationConfig;
  emailLogs: EmailLogEntry[];
  sheetsSyncLogs: SheetsSyncRecord[];
  integrations: IntegrationState[];
  collegeTargets: CollegeTarget[];
  distributions: DistributionRecord[];
  interviews: InterviewSession[];
  kpis: KpiKraItem[];
  learningPlans: LdItem[];
  candidates: RecruitmentCandidate[];
  jobDescriptions: JobDescription[];
  appraisals: AppraisalRecord[];
  retentionTrend: RetentionTrendPoint[];
  compensations: CompensationRecord[];
  rewards: RewardMilestone[];
  relations: RelationLog[];
  successionPlans: SuccessionPlan[];
  offboardings: OffboardingRecord[];
  auditLogs: AuditLogEntry[];
  agentActivityLogs: AgentActivityLogEntry[];
}

export interface AgentAction {
  label: string;
  module?: ModuleId;
  mutated?: boolean;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  actions?: AgentAction[];
  suggestedPrompts?: string[];
  pendingConfirmation?: {
    id: string;
    summary: string;
    command: string;
  };
}
