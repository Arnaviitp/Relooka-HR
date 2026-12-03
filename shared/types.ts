export type ModuleId =
  | 'overview'
  | 'departments'
  | 'drive-verifier'
  | 'sheets-sync'
  | 'daily-tasks'
  | 'notifications'
  | 'onboarding'
  | 'kpi-kra'
  | 'learning'
  | 'recruitment'
  | 'interviews'
  | 'performance'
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

export type TrafficLight = 'GREEN' | 'YELLOW' | 'RED';

export interface WorkSubmission {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  assignedTask: string;
  kra: string;
  kpi: string;
  expectedOutput: string;
  driveFolder: string;
  submissionLink: string;
  fileName: string;
  aiVerificationStatus: 'Verified' | 'Partially Verified' | 'Unverifiable';
  trafficLight: TrafficLight;
  aiExplanation: string;
  missingItems: string[];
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
  status: 'Assigned' | 'Submitted' | 'GREEN' | 'YELLOW' | 'RED' | 'Cancelled';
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

export interface NotificationConfig {
  enabled: boolean;
  timezone: string;
  dailySendTime: string;
  senderEmail: string;
  adminEmails: string[];
  verified: boolean;
}

export interface EmailLogEntry {
  id: string;
  timestamp: string;
  recipient: string;
  type:
    | 'Daily Assignment'
    | 'Management Summary'
    | 'Deadline Reminder'
    | 'Submission Confirmation'
    | 'Recruitment'
    | 'Offboarding'
    | 'Test Email';
  subject: string;
  status: 'Sent' | 'Queued' | 'Failed' | 'Dry-Run (Needs Gmail OAuth)';
  note?: string;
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

export interface HrDatabase {
  organization: {
    name: string;
    stage: string;
    domain: string;
    tagline: string;
    officialEmail: string;
    driveFolderUrl: string;
    hrLeads: string[];
  };
  departments: Department[];
  employees: Employee[];
  onboardingCharters: OnboardingCharter[];
  assets: AssetAccessItem[];
  workSubmissions: WorkSubmission[];
  dailyTasks: DailyTask[];
  pendingCarryForwards: PendingCarryForward[];
  quarterlyFeedbacks: QuarterlyFeedback[];
  notificationConfig: NotificationConfig;
  emailLogs: EmailLogEntry[];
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
}
