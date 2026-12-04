import type {
  AuthUser,
  Employee,
  HrDatabase,
  LeaveHandover,
  LeaveRequest,
  LeaveStatus,
  PostReturnTask,
} from '../shared/types.js';

export const BALAJI_APPROVER = {
  employeeId: 'emp-balaji',
  name: 'Balaji',
  email: 'gnanabalaji1195@gmail.com',
} as const;

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Checks whether the given authenticated user is authorized as Balaji (Final Leave Approver).
 */
export function isBalajiApprover(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return (
    user.employeeId === BALAJI_APPROVER.employeeId ||
    user.email.toLowerCase() === BALAJI_APPROVER.email.toLowerCase()
  );
}

/**
 * Counts working days (inclusive) between two ISO YYYY-MM-DD dates using configured workingDays.
 */
export function countLeaveWorkingDays(
  startIso: string,
  lastIso: string,
  workingDays: string[]
): number {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${lastIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return 0;
  }
  const activeSet = new Set(
    workingDays.length > 0 ? workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  );
  let count = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    if (activeSet.has(DAY_NAMES[cursor.getDay()])) {
      count += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

/**
 * Computes the next working day after `lastIso` if no explicit expectedReturnDate is provided.
 */
export function computeNextWorkingDate(lastIso: string, workingDays: string[]): string {
  const end = new Date(`${lastIso}T00:00:00`);
  if (Number.isNaN(end.getTime())) return lastIso;
  const activeSet = new Set(
    workingDays.length > 0 ? workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  );
  const cursor = new Date(end);
  for (let i = 0; i < 14; i += 1) {
    cursor.setDate(cursor.getDate() + 1);
    if (activeSet.has(DAY_NAMES[cursor.getDay()])) {
      return cursor.toISOString().slice(0, 10);
    }
  }
  cursor.setDate(end.getDate() + 1);
  return cursor.toISOString().slice(0, 10);
}

function normalizeDateToken(raw: string): string | null {
  const trimmed = raw.trim();
  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const months: Record<string, string> = {
    jan: '01', january: '01',
    feb: '02', february: '02',
    mar: '03', march: '03',
    apr: '04', april: '04',
    may: '05',
    jun: '06', june: '06',
    jul: '07', july: '07',
    aug: '08', august: '08',
    sep: '09', sept: '09', september: '09',
    oct: '10', october: '10',
    nov: '11', november: '11',
    dec: '12', december: '12',
  };
  const dMonY = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+),?\s*(\d{4})?$/);
  if (dMonY && months[dMonY[2].toLowerCase()]) {
    const yr = dMonY[3] || String(new Date().getFullYear());
    return `${yr}-${months[dMonY[2].toLowerCase()]}-${dMonY[1].padStart(2, '0')}`;
  }
  const monDY = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})?$/);
  if (monDY && months[monDY[1].toLowerCase()]) {
    const yr = monDY[3] || String(new Date().getFullYear());
    return `${yr}-${months[monDY[1].toLowerCase()]}-${monDY[2].padStart(2, '0')}`;
  }
  return null;
}

export interface ParsedLeaveEmailResult {
  matchedEmployee: Employee | null;
  senderVerified: boolean;
  startDate: string;
  lastDate: string;
  expectedReturnDate: string;
  leaveType: string;
  reason: string;
  handoverPerson: Employee | null;
  handoverPersonName: string;
  coveringResponsibilities: string;
  pendingResponsibilities: string;
  postReturnWork: string;
  missingFields: string[];
}

/**
 * Extracts structured leave application details from an incoming email body/subject.
 * Strictly validates sender against verified company employee records.
 */
export function parseLeaveEmailContent(
  senderEmail: string,
  subject: string,
  body: string,
  db: HrDatabase
): ParsedLeaveEmailResult {
  const cleanSender = senderEmail.trim().toLowerCase();
  const matchedEmployee =
    db.employees.find(
      (e) =>
        e.emailVerified !== false &&
        e.email.includes('@') &&
        e.email.trim().toLowerCase() === cleanSender
    ) ?? null;

  const fullText = `${subject}\n${body}`;

  // Extract explicit key-value lines first, then natural-language fallbacks
  const lineValue = (patterns: RegExp[]): string => {
    for (const p of patterns) {
      const m = fullText.match(p);
      if (m && m[1]?.trim()) return m[1].trim();
    }
    return '';
  };

  const rawStart = lineValue([
    /(?:leave\s*start\s*date|start\s*date|from\s*date|from)\s*[:=-]\s*([^\n,;]+)/i,
  ]);
  const rawEnd = lineValue([
    /(?:last\s*date\s*of\s*leave|leave\s*end\s*date|end\s*date|to\s*date|until|till)\s*[:=-]\s*([^\n,;]+)/i,
  ]);
  const rawReturn = lineValue([
    /(?:expected\s*return(?:-to-work)?\s*date|return\s*date|rejoining\s*date|joining\s*date)\s*[:=-]\s*([^\n,;]+)/i,
  ]);

  let startDate = rawStart ? normalizeDateToken(rawStart) || '' : '';
  let lastDate = rawEnd ? normalizeDateToken(rawEnd) || '' : '';
  let expectedReturnDate = rawReturn ? normalizeDateToken(rawReturn) || '' : '';

  if (!startDate || !lastDate) {
    const rangeMatch = fullText.match(
      /(?:from|between|on)\s+([0-9]{4}-[0-9]{1,2}-[0-9]{1,2}|[0-9]{1,2}[/-][0-9]{1,2}[/-][0-9]{4}|[0-9]{1,2}\s+[A-Za-z]+(?:\s+\d{4})?|[A-Za-z]+\s+[0-9]{1,2}(?:,?\s*\d{4})?)\s+(?:to|till|until|-|–|and)\s+([0-9]{4}-[0-9]{1,2}-[0-9]{1,2}|[0-9]{1,2}[/-][0-9]{1,2}[/-][0-9]{4}|[0-9]{1,2}\s+[A-Za-z]+(?:\s+\d{4})?|[A-Za-z]+\s+[0-9]{1,2}(?:,?\s*\d{4})?)/i
    );
    if (rangeMatch) {
      startDate = startDate || normalizeDateToken(rangeMatch[1]) || '';
      lastDate = lastDate || normalizeDateToken(rangeMatch[2]) || '';
    } else {
      const singleDateMatches = fullText.match(
        /\b(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?)\b/gi
      );
      if (singleDateMatches && singleDateMatches.length >= 1) {
        const d1 = normalizeDateToken(singleDateMatches[0]);
        const d2 = singleDateMatches[1] ? normalizeDateToken(singleDateMatches[1]) : d1;
        startDate = startDate || d1 || '';
        lastDate = lastDate || d2 || d1 || '';
      }
    }
  }

  if (lastDate && !expectedReturnDate) {
    expectedReturnDate = computeNextWorkingDate(lastDate, db.leavePolicy.workingDays);
  }

  const leaveType =
    lineValue([/(?:leave\s*type|type)\s*[:=-]\s*([^\n]+)/i]) ||
    (/sick|fever|medical|doctor|ill|hospital/i.test(fullText)
      ? 'Medical / Sick Leave'
      : /exam|college|iim|iit|academic|class/i.test(fullText)
      ? 'Academic / Exam Leave'
      : /emergency|urgent|family/i.test(fullText)
      ? 'Emergency Leave'
      : 'Planned Leave');

  const reason =
    lineValue([/(?:reason(?:\s*for\s*leave)?|cause)\s*[:=-]\s*([^\n]+)/i]) ||
    body.split('\n').find((l) => l.trim().length > 12 && !/^(hi|hello|dear|thanks|regards)/i.test(l.trim()))?.trim() ||
    '';

  const handoverRaw = lineValue([
    /(?:work\s*handover\s*person|handover\s*(?:to|person)|covering\s*(?:employee|person)|covered\s*by)\s*[:=-]\s*([^\n]+)/i,
  ]);

  let handoverPerson: Employee | null = null;
  if (handoverRaw) {
    const low = handoverRaw.toLowerCase();
    handoverPerson =
      db.employees.find(
        (e) =>
          e.id !== matchedEmployee?.id &&
          (low.includes(e.name.toLowerCase()) ||
            low.includes(e.name.split(' ')[0].toLowerCase()) ||
            low.includes(e.email.toLowerCase()))
      ) ?? null;
  } else {
    // Search body for "handover to <EmployeeName>" or "<EmployeeName> will cover"
    const otherEmps = db.employees.filter((e) => e.id !== matchedEmployee?.id);
    for (const emp of otherEmps) {
      const first = emp.name.split(' ')[0];
      const coverPattern = new RegExp(
        `(?:handover\\s+(?:to|with)|covered\\s+by|${first}\\s+will\\s+(?:cover|handle|manage))`,
        'i'
      );
      if (coverPattern.test(fullText) && new RegExp(`\\b${first}\\b`, 'i').test(fullText)) {
        handoverPerson = emp;
        break;
      }
    }
  }

  const coveringResponsibilities = lineValue([
    /(?:responsibilities\s*(?:assigned\s*to\s*covering\s*employee|to\s*cover|handed\s*over)|covering\s*responsibilities|handover\s*(?:tasks|details|work))\s*[:=-]\s*([^\n]+)/i,
  ]);
  const pendingResponsibilities = lineValue([
    /(?:pending\s*responsibilities|pending\s*work|ongoing\s*tasks)\s*[:=-]\s*([^\n]+)/i,
  ]);
  const postReturnWork = lineValue([
    /(?:work\s*to\s*be\s*completed\s*after\s*returning|post[- ]?return\s*work|after\s*return(?:ing)?)\s*[:=-]\s*([^\n]+)/i,
  ]);

  const missingFields: string[] = [];
  if (!startDate) missingFields.push('Leave Start Date');
  if (!lastDate) missingFields.push('Last Date of Leave');
  if (!reason) missingFields.push('Reason for Leave');
  if (!handoverPerson && !handoverRaw) missingFields.push('Work Handover Person');
  if (!coveringResponsibilities && !pendingResponsibilities) {
    missingFields.push('Responsibilities to be covered during absence');
  }

  return {
    matchedEmployee,
    senderVerified: Boolean(matchedEmployee),
    startDate,
    lastDate,
    expectedReturnDate,
    leaveType,
    reason,
    handoverPerson,
    handoverPersonName: handoverPerson?.name || handoverRaw || '',
    coveringResponsibilities,
    pendingResponsibilities,
    postReturnWork,
    missingFields,
  };
}

/**
 * Generates a dynamic post-return catch-up work checklist from real tasks, carry-forwards,
 * handovers, and flagged submissions.
 */
export function buildPostReturnChecklist(
  db: HrDatabase,
  leave: LeaveRequest
): PostReturnTask[] {
  const items: PostReturnTask[] = [];
  const seen = new Set<string>();
  const addItem = (
    title: string,
    source: PostReturnTask['source'],
    dueDate?: string
  ) => {
    const key = `${source}:${title.toLowerCase()}`;
    if (seen.has(key) || !title.trim()) return;
    seen.add(key);
    items.push({
      id: `prt-${Date.now()}-${items.length + 1}`,
      title: title.trim(),
      source,
      dueDate,
      completed: false,
    });
  };

  if (leave.postReturnWork.trim()) {
    addItem(leave.postReturnWork, 'Pending Assignment', leave.expectedReturnDate);
  }

  // Work missed or assigned during leave dates
  db.dailyTasks
    .filter((t) => t.employeeId === leave.employeeId && t.status !== 'Cancelled' && t.status !== 'GREEN')
    .forEach((t) => {
      const inLeaveWindow = t.deadline >= leave.startDate && t.deadline <= leave.lastDate;
      const assignedDuringLeave = t.date >= leave.startDate && t.date <= (leave.actualReturnDate || leave.lastDate);
      if (inLeaveWindow) {
        addItem(`${t.title} (deadline fell during leave: ${t.deadline})`, 'Missed During Leave', t.deadline);
      } else if (assignedDuringLeave) {
        addItem(`${t.title} (assigned during absence)`, 'Newly Assigned', t.deadline);
      } else {
        addItem(`${t.title}`, 'Upcoming Deadline', t.deadline);
      }
    });

  // Pending carry-forwards
  db.pendingCarryForwards
    .filter((p) => p.employeeId === leave.employeeId && p.currentStatus !== 'Resolved')
    .forEach((p) => {
      addItem(`${p.pendingTask} (${p.week})`, 'Pending Assignment', p.revisedDeadline);
    });

  // Handed-over responsibilities to reclaim / follow up on
  leave.handovers.forEach((h) => {
    addItem(
      `Reclaim & review handover from ${h.coveringEmployeeName}: ${h.taskOrResponsibility}`,
      'Handed Over',
      h.deadline
    );
  });

  // Submissions needing correction / attention
  db.workSubmissions
    .filter((s) => s.employeeId === leave.employeeId && (s.trafficLight === 'RED' || s.trafficLight === 'YELLOW'))
    .forEach((s) => {
      addItem(
        `Follow up on ${s.trafficLight} verification for "${s.assignedTask}"`,
        'Awaiting Attention',
        s.dueDate
      );
    });

  if (items.length === 0) {
    addItem('Sync with reporting lead & Balaji on any updates during leave window', 'Follow-Up', leave.expectedReturnDate);
  }

  return items;
}

export interface CreateLeaveInput {
  employeeId: string;
  leaveType?: string;
  startDate: string;
  lastDate: string;
  expectedReturnDate?: string;
  reason: string;
  pendingResponsibilities: string;
  handoverPersonId?: string;
  handoverPersonName: string;
  coveringResponsibilities: string;
  coveringDeadline?: string;
  postReturnWork: string;
  source?: 'Email' | 'In-Platform';
  sourceEmailMessageId?: string;
  clarificationNeeded?: string;
}

/**
 * Creates a Pending Approval leave request with Balaji strictly configured as final approver.
 */
export function createLeaveRequest(
  db: HrDatabase,
  input: CreateLeaveInput,
  actorName: string
): LeaveRequest {
  const emp = db.employees.find((e) => e.id === input.employeeId);
  if (!emp) {
    throw new Error('Verified employee record not found for leave request.');
  }
  if (!emp.email || !emp.email.includes('@') || emp.emailVerified === false) {
    throw new Error('Cannot create leave request without a verified company email.');
  }
  if (!input.startDate || !input.lastDate) {
    throw new Error('Leave Start Date and Last Date of Leave are required.');
  }
  if (input.lastDate < input.startDate) {
    throw new Error('Last Date of Leave cannot be earlier than Leave Start Date.');
  }

  const coveringEmp =
    (input.handoverPersonId && db.employees.find((e) => e.id === input.handoverPersonId)) ||
    db.employees.find(
      (e) =>
        e.id !== emp.id &&
        e.name.toLowerCase() === input.handoverPersonName.trim().toLowerCase()
    );

  const today = new Date().toISOString().slice(0, 10);
  const expectedReturnDate =
    input.expectedReturnDate ||
    computeNextWorkingDate(input.lastDate, db.leavePolicy.workingDays);
  const numberOfDays = Math.max(
    1,
    countLeaveWorkingDays(input.startDate, input.lastDate, db.leavePolicy.workingDays)
  );
  const nextSeq = String(db.leaveRequests.length + 1).padStart(3, '0');
  const requestCode = `LVR-${today.slice(0, 4)}-${nextSeq}`;
  const reqId = `lv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  const handovers: LeaveHandover[] = [];
  if (input.handoverPersonName.trim() || input.coveringResponsibilities.trim()) {
    handovers.push({
      id: `ho-${Date.now()}`,
      originalEmployeeId: emp.id,
      originalEmployeeName: emp.name,
      coveringEmployeeId: coveringEmp?.id || 'unassigned',
      coveringEmployeeName: coveringEmp?.name || input.handoverPersonName.trim() || 'Unassigned',
      coveringEmployeeEmail: coveringEmp?.email,
      taskOrResponsibility:
        input.coveringResponsibilities.trim() || input.pendingResponsibilities.trim() || 'Interim role coverage',
      expectedDeliverable:
        input.coveringResponsibilities.trim() || 'Maintain scheduled deliverables during absence',
      deadline: input.coveringDeadline || input.lastDate,
      currentProgress: 'Handover initiated',
      driveReference: db.organization.driveFolderUrl,
      handoverDate: today,
      acceptanceStatus: 'Pending',
    });
  }

  const leave: LeaveRequest = {
    id: reqId,
    requestCode,
    employeeId: emp.id,
    employeeCode: emp.employeeCode,
    employeeName: emp.name,
    department: emp.department,
    designation: emp.role,
    officialEmail: emp.email,
    leaveType: input.leaveType || 'Planned Leave',
    requestDate: today,
    startDate: input.startDate,
    lastDate: input.lastDate,
    expectedReturnDate,
    numberOfDays,
    reason: input.reason.trim(),
    pendingResponsibilities: input.pendingResponsibilities.trim(),
    handoverPersonId: coveringEmp?.id,
    handoverPersonName: coveringEmp?.name || input.handoverPersonName.trim() || 'Unassigned',
    coveringResponsibilities: input.coveringResponsibilities.trim(),
    postReturnWork: input.postReturnWork.trim(),
    handovers,
    postReturnChecklist: [],
    // Confirmed management decision: Balaji is ALWAYS final leave approver
    approvingManager: BALAJI_APPROVER.name,
    approvingManagerEmail: BALAJI_APPROVER.email,
    status: 'Pending Approval',
    source: input.source || 'In-Platform',
    sourceEmailMessageId: input.sourceEmailMessageId,
    clarificationNeeded: input.clarificationNeeded,
    auditHistory: [
      {
        action: 'LEAVE_REQUEST_CREATED',
        actor: actorName,
        actorEmail: emp.email,
        timestamp: new Date().toISOString(),
        comment: `Created via ${input.source || 'In-Platform'}; routed to ${BALAJI_APPROVER.name} (${BALAJI_APPROVER.email}) for final approval.`,
      },
    ],
  };

  db.leaveRequests = [leave, ...db.leaveRequests];
  return leave;
}

/**
 * Transitions leave approval status. Enforces that ONLY Balaji can perform Approved/Rejected decisions.
 */
export function decideLeaveApproval(
  db: HrDatabase,
  leaveId: string,
  decision: 'Approved' | 'Rejected',
  comments: string,
  actor: AuthUser
): LeaveRequest {
  if (!isBalajiApprover(actor)) {
    throw new Error(
      `Unauthorized: Only ${BALAJI_APPROVER.name} (${BALAJI_APPROVER.email}) holds final leave approval authority.`
    );
  }
  const idx = db.leaveRequests.findIndex((l) => l.id === leaveId);
  if (idx === -1) throw new Error('Leave request not found.');

  const current = db.leaveRequests[idx];
  if (current.status !== 'Pending Approval') {
    throw new Error(`Leave request is currently "${current.status}" and cannot be decided again.`);
  }

  const now = new Date().toISOString();
  const updated: LeaveRequest = {
    ...current,
    status: decision,
    approvingManager: BALAJI_APPROVER.name,
    approvingManagerEmail: BALAJI_APPROVER.email,
    approvalDecisionDate: now.slice(0, 10),
    approvalComments: comments.trim() || (decision === 'Approved' ? 'Approved by Balaji (HR).' : 'Rejected by Balaji (HR).'),
    auditHistory: [
      ...current.auditHistory,
      {
        action: decision === 'Approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
        actor: BALAJI_APPROVER.name,
        actorEmail: BALAJI_APPROVER.email,
        timestamp: now,
        comment: comments.trim() || undefined,
      },
    ],
  };

  db.leaveRequests[idx] = updated;
  return updated;
}

/**
 * Transitions an existing leave between Cancelled, On Leave, and Returned states.
 */
export function updateLeaveLifecycleStatus(
  db: HrDatabase,
  leaveId: string,
  nextStatus: Extract<LeaveStatus, 'Cancelled' | 'On Leave' | 'Returned'>,
  actor: AuthUser,
  actualReturnDate?: string
): LeaveRequest {
  const idx = db.leaveRequests.findIndex((l) => l.id === leaveId);
  if (idx === -1) throw new Error('Leave request not found.');

  const current = db.leaveRequests[idx];
  const isOwner = actor.employeeId === current.employeeId;
  const isBalaji = isBalajiApprover(actor);

  if (nextStatus === 'Cancelled') {
    if (!isOwner && !isBalaji) {
      throw new Error('Only the requesting employee or Balaji (HR) can cancel a leave request.');
    }
    if (current.status === 'Returned' || current.status === 'Rejected') {
      throw new Error(`Cannot cancel a leave in "${current.status}" status.`);
    }
  } else {
    if (!isBalaji && actor.role !== 'Admin' && actor.role !== 'HR') {
      throw new Error('Only Balaji / HR can mark On Leave or Returned status.');
    }
    if (nextStatus === 'On Leave' && current.status !== 'Approved') {
      throw new Error('Employee can only transition to On Leave after Balaji approves the request.');
    }
    if (nextStatus === 'Returned' && current.status !== 'Approved' && current.status !== 'On Leave') {
      throw new Error('Employee must be Approved or On Leave before marking Returned.');
    }
  }

  const now = new Date().toISOString();
  const resolvedReturnDate =
    nextStatus === 'Returned' ? actualReturnDate || now.slice(0, 10) : current.actualReturnDate;

  const updated: LeaveRequest = {
    ...current,
    status: nextStatus,
    actualReturnDate: resolvedReturnDate,
    auditHistory: [
      ...current.auditHistory,
      {
        action: `STATUS_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
        actor: actor.name,
        actorEmail: actor.email,
        timestamp: now,
        comment:
          nextStatus === 'Returned'
            ? `Returned to work on ${resolvedReturnDate}; post-return checklist generated.`
            : undefined,
      },
    ],
  };

  if (nextStatus === 'Returned') {
    updated.postReturnChecklist = buildPostReturnChecklist(db, updated);
  }

  db.leaveRequests[idx] = updated;
  return updated;
}

export interface LeaveDashboardSummary {
  referenceDate: string;
  onLeaveToday: LeaveRequest[];
  upcomingLeaves: LeaveRequest[];
  pendingApprovals: LeaveRequest[];
  returningToday: LeaveRequest[];
  returnedRecently: LeaveRequest[];
  departmentAvailability: Array<{
    department: string;
    totalStaff: number;
    onLeaveCount: number;
    availableCount: number;
    availabilityPercent: number;
  }>;
  overlappingLeaves: Array<{
    department: string;
    dateOverlap: string;
    employees: string[];
    severity: 'High' | 'Medium';
    note: string;
  }>;
  unassignedHandovers: Array<{
    leaveId: string;
    requestCode: string;
    employeeName: string;
    startDate: string;
    reason: string;
  }>;
}

/**
 * Computes central leave dashboard metrics, department availability, overlaps, and handover alerts.
 */
export function computeLeaveDashboard(db: HrDatabase, refDate?: string): LeaveDashboardSummary {
  const today = refDate || new Date().toISOString().slice(0, 10);
  const activeLeaves = db.leaveRequests.filter(
    (l) => l.status === 'Approved' || l.status === 'On Leave'
  );

  const onLeaveToday = activeLeaves.filter(
    (l) => l.startDate <= today && l.lastDate >= today
  );
  const upcomingLeaves = db.leaveRequests.filter(
    (l) => (l.status === 'Approved' || l.status === 'Pending Approval') && l.startDate > today
  );
  const pendingApprovals = db.leaveRequests.filter((l) => l.status === 'Pending Approval');
  const returningToday = db.leaveRequests.filter(
    (l) =>
      (l.status === 'Approved' || l.status === 'On Leave') &&
      l.expectedReturnDate === today
  );
  const returnedRecently = db.leaveRequests.filter((l) => l.status === 'Returned');

  const departmentAvailability = db.departments.map((d) => {
    const staff = db.employees.filter(
      (e) => e.department === d.name && e.status !== 'Offboarded' && e.status !== 'Discontinued'
    );
    const onLeaveIds = new Set(onLeaveToday.map((l) => l.employeeId));
    const onLeaveCount = staff.filter((e) => onLeaveIds.has(e.id)).length;
    const totalStaff = staff.length;
    const availableCount = Math.max(0, totalStaff - onLeaveCount);
    const availabilityPercent =
      totalStaff === 0 ? 100 : Math.round((availableCount / totalStaff) * 100);
    return {
      department: d.name,
      totalStaff,
      onLeaveCount,
      availableCount,
      availabilityPercent,
    };
  });

  // Detect overlapping leaves within same department
  const overlappingLeaves: LeaveDashboardSummary['overlappingLeaves'] = [];
  const considered = db.leaveRequests.filter(
    (l) => l.status === 'Approved' || l.status === 'On Leave' || l.status === 'Pending Approval'
  );
  const checkedPairs = new Set<string>();
  for (let i = 0; i < considered.length; i += 1) {
    for (let j = i + 1; j < considered.length; j += 1) {
      const a = considered[i];
      const b = considered[j];
      if (a.employeeId === b.employeeId) continue;
      if (a.startDate <= b.lastDate && b.startDate <= a.lastDate) {
        const overlapStart = a.startDate > b.startDate ? a.startDate : b.startDate;
        const overlapEnd = a.lastDate < b.lastDate ? a.lastDate : b.lastDate;
        const sameDept = a.department === b.department;
        const pairKey = [a.id, b.id].sort().join(':');
        if (!checkedPairs.has(pairKey)) {
          checkedPairs.add(pairKey);
          overlappingLeaves.push({
            department: sameDept ? a.department : `${a.department} + ${b.department}`,
            dateOverlap: `${overlapStart} to ${overlapEnd}`,
            employees: [a.employeeName, b.employeeName],
            severity: sameDept ? 'High' : 'Medium',
            note: sameDept
              ? `Multiple members in ${a.department} absent simultaneously; verify handover coverage.`
              : `Cross-team absence overlap (${a.employeeName} & ${b.employeeName}).`,
          });
        }
      }
    }
  }

  const unassignedHandovers = db.leaveRequests
    .filter(
      (l) =>
        l.status !== 'Rejected' &&
        l.status !== 'Cancelled' &&
        l.status !== 'Returned' &&
        (!l.handovers.length ||
          l.handovers.some(
            (h) => h.coveringEmployeeId === 'unassigned' || h.acceptanceStatus === 'Declined'
          ))
    )
    .map((l) => ({
      leaveId: l.id,
      requestCode: l.requestCode,
      employeeName: l.employeeName,
      startDate: l.startDate,
      reason:
        !l.handovers.length
          ? 'No handover person assigned yet'
          : 'Handover pending valid assignee or declined by covering employee',
    }));

  return {
    referenceDate: today,
    onLeaveToday,
    upcomingLeaves,
    pendingApprovals,
    returningToday,
    returnedRecently,
    departmentAvailability,
    overlappingLeaves,
    unassignedHandovers,
  };
}
