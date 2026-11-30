export type ModuleId =
  | 'overview'
  | 'onboarding'
  | 'kpi-kra'
  | 'learning'
  | 'recruitment'
  | 'performance'
  | 'retention'
  | 'compensation'
  | 'relations-succession'
  | 'offboarding';

export interface Employee {
  id: string;
  name: string;
  role: string;
  department: string;
  email: string;
  engagementType: 'Co-Founder' | 'Core Team' | 'Advisor' | 'Pro-Bono' | 'Stipend' | 'Contractor';
  workMode: 'Remote' | 'Hybrid' | 'On-site';
  weeklyHours: number;
  manager: string;
  startDate: string;
  status: 'Active' | 'Onboarding' | 'Notice Period' | 'Offboarded';
  retentionRisk: 'Low' | 'Medium' | 'High';
  pulseScore: number; // 1-10
  workloadPercent: number; // 0-120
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
  status: 'Draft' | 'Pending Signature' | 'Active' | 'Completed';
  charterMission: string;
  decisionRights: string;
  thirtyDayGoal: string;
  sixtyDayGoal: string;
  ninetyDayGoal: string;
  checklist: ChecklistStep[];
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
  source: string;
  stage:
    | 'JD Created'
    | 'Calendar Invite Sent'
    | 'Screening'
    | 'Interviewing'
    | 'Final Review'
    | 'Offer/Charter Sent'
    | 'Hired'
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
  status: 'Draft' | 'Active' | 'Closed';
  summary: string;
  responsibilities: string[];
  skills: string[];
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

export interface OffboardingRecord {
  id: string;
  employeeName: string;
  role: string;
  lastWorkingDay: string;
  reason: 'Completed Tenure' | 'Resignation' | 'Role Transition' | 'Performance';
  status: 'Initiated' | 'In Progress' | 'Completed';
  exitInterviewDone: boolean;
  checklist: ChecklistStep[];
}

export interface HrDatabase {
  organization: {
    name: string;
    stage: string;
    domain: string;
    hrLeads: string[];
  };
  employees: Employee[];
  onboardingCharters: OnboardingCharter[];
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
