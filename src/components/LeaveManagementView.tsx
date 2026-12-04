import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarOff,
  CheckCircle2,
  CheckSquare,
  Clock,
  Inbox,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  AuthUser,
  Employee,
  HrDatabase,
  LeavePolicyConfig,
  LeaveRequest,
} from '../../shared/types';
import {
  createLeaveRequestApi,
  decideLeaveApi,
  parseLeaveEmailApi,
  pollGmailLeavesApi,
  respondHandoverApi,
  saveLeavePolicyApi,
  togglePostReturnItemApi,
  updateLeaveStatusApi,
} from '../lib/api';
import { Badge, Card, Modal, PageHeader, ProgressBar, StatCard } from './ui';

function statusTone(
  status: LeaveRequest['status']
): 'amber' | 'emerald' | 'rose' | 'slate' | 'sky' | 'indigo' {
  switch (status) {
    case 'Approved':
      return 'emerald';
    case 'Pending Approval':
      return 'amber';
    case 'On Leave':
      return 'indigo';
    case 'Returned':
      return 'sky';
    case 'Rejected':
      return 'rose';
    default:
      return 'slate';
  }
}

export function LeaveManagementView({
  db,
  currentUser,
  onUpdateLeaves,
  onUpdatePolicy,
}: {
  db: HrDatabase;
  currentUser: AuthUser | null;
  onUpdateLeaves: (requests: LeaveRequest[]) => void;
  onUpdatePolicy: (policy: LeavePolicyConfig) => void;
}) {
  const [tab, setTab] = useState<'dashboard' | 'requests' | 'calendar' | 'policy'>('dashboard');
  const [calMode, setCalMode] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [refDate, setRefDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [applyOpen, setApplyOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [decisionTarget, setDecisionTarget] = useState<{
    leave: LeaveRequest;
    decision: 'Approved' | 'Rejected';
  } | null>(null);
  const [decisionComment, setDecisionComment] = useState('');
  const [banner, setBanner] = useState<{ tone: 'emerald' | 'rose' | 'amber'; text: string } | null>(null);
  const [pollingGmail, setPollingGmail] = useState(false);

  const isBalaji =
    currentUser?.employeeId === 'emp-balaji' ||
    currentUser?.email.toLowerCase() === 'gnanabalaji1195@gmail.com';
  const isHrOrAdmin = isBalaji || currentUser?.role === 'Admin' || currentUser?.role === 'HR';

  const [applyForm, setApplyForm] = useState({
    employeeId: currentUser?.employeeId || db.employees[0]?.id || '',
    leaveType: db.leavePolicy.rules[0]?.leaveType || 'Planned Leave',
    startDate: new Date().toISOString().slice(0, 10),
    lastDate: new Date().toISOString().slice(0, 10),
    expectedReturnDate: '',
    reason: '',
    pendingResponsibilities: '',
    handoverPersonId: db.employees.find((e) => e.id !== (currentUser?.employeeId || db.employees[0]?.id))?.id || '',
    coveringResponsibilities: '',
    postReturnWork: '',
  });

  const [emailForm, setEmailForm] = useState({
    senderEmail: '',
    subject: '',
    body: '',
  });

  const [policyDraft, setPolicyDraft] = useState<LeavePolicyConfig>(db.leavePolicy);

  // Dashboard metrics computed live from db.leaveRequests
  const dashboard = useMemo(() => {
    const today = refDate;
    const active = db.leaveRequests.filter((l) => l.status === 'Approved' || l.status === 'On Leave');
    const onLeaveToday = active.filter((l) => l.startDate <= today && l.lastDate >= today);
    const upcoming = db.leaveRequests.filter(
      (l) => (l.status === 'Approved' || l.status === 'Pending Approval') && l.startDate > today
    );
    const pending = db.leaveRequests.filter((l) => l.status === 'Pending Approval');
    const returningToday = active.filter((l) => l.expectedReturnDate === today);
    const returned = db.leaveRequests.filter((l) => l.status === 'Returned');

    const deptAvail = db.departments.map((d) => {
      const staff = db.employees.filter(
        (e) => e.department === d.name && e.status !== 'Offboarded' && e.status !== 'Discontinued'
      );
      const outIds = new Set(onLeaveToday.map((l) => l.employeeId));
      const out = staff.filter((e) => outIds.has(e.id)).length;
      const avail = Math.max(0, staff.length - out);
      return {
        department: d.name,
        total: staff.length,
        onLeave: out,
        available: avail,
        pct: staff.length === 0 ? 100 : Math.round((avail / staff.length) * 100),
      };
    });

    const overlaps: Array<{ dept: string; names: string; dates: string }> = [];
    const checkList = db.leaveRequests.filter(
      (l) => l.status === 'Approved' || l.status === 'On Leave' || l.status === 'Pending Approval'
    );
    for (let i = 0; i < checkList.length; i += 1) {
      for (let j = i + 1; j < checkList.length; j += 1) {
        const a = checkList[i];
        const b = checkList[j];
        if (a.employeeId === b.employeeId) continue;
        if (a.startDate <= b.lastDate && b.startDate <= a.lastDate) {
          overlaps.push({
            dept: a.department === b.department ? a.department : `${a.department} / ${b.department}`,
            names: `${a.employeeName} & ${b.employeeName}`,
            dates: `${a.startDate > b.startDate ? a.startDate : b.startDate} to ${
              a.lastDate < b.lastDate ? a.lastDate : b.lastDate
            }`,
          });
        }
      }
    }

    const unassignedHandovers = db.leaveRequests.filter(
      (l) =>
        l.status !== 'Rejected' &&
        l.status !== 'Cancelled' &&
        l.status !== 'Returned' &&
        (!l.handovers.length ||
          l.handovers.some(
            (h) => h.coveringEmployeeId === 'unassigned' || h.acceptanceStatus === 'Declined'
          ))
    );

    return {
      onLeaveToday,
      upcoming,
      pending,
      returningToday,
      returned,
      deptAvail,
      overlaps,
      unassignedHandovers,
    };
  }, [db.leaveRequests, db.departments, db.employees, refDate]);

  // Calendar dates generator
  const calendarDates = useMemo(() => {
    const base = new Date(`${refDate}T00:00:00`);
    if (calMode === 'daily') {
      return [refDate];
    }
    if (calMode === 'weekly') {
      const start = new Date(base);
      const day = start.getDay();
      start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d.toISOString().slice(0, 10);
      });
    }
    const year = base.getFullYear();
    const month = base.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = new Date(Date.UTC(year, month, i + 1));
      return d.toISOString().slice(0, 10);
    });
  }, [refDate, calMode]);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const covering = db.employees.find((x) => x.id === applyForm.handoverPersonId);
    try {
      const res = await createLeaveRequestApi({
        ...applyForm,
        handoverPersonName: covering?.name || 'Unassigned',
      });
      onUpdateLeaves(res.leaveRequests);
      setApplyOpen(false);
      setBanner({
        tone: 'emerald',
        text: `Leave request ${res.leave.requestCode} submitted in Pending Approval status and routed to Balaji (gnanabalaji1195@gmail.com).`,
      });
      setApplyForm({
        ...applyForm,
        reason: '',
        pendingResponsibilities: '',
        coveringResponsibilities: '',
        postReturnWork: '',
      });
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Failed to submit leave request.',
      });
    }
  };

  const handleEmailParse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const res = await parseLeaveEmailApi(emailForm);
      onUpdateLeaves(res.leaveRequests);
      setEmailOpen(false);
      setEmailForm({ senderEmail: '', subject: '', body: '' });
      setBanner({
        tone: 'emerald',
        text: `Email processed into Pending Approval request ${res.leave.requestCode} for ${res.leave.employeeName}. Balaji notified.`,
      });
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Could not process leave email.',
      });
    }
  };

  const handlePollGmail = async () => {
    setPollingGmail(true);
    setBanner(null);
    try {
      const res = await pollGmailLeavesApi();
      onUpdateLeaves(res.leaveRequests);
      if (res.connected) {
        setBanner({
          tone: 'emerald',
          text: `Gmail Inbox scanned (${res.scannedCount} email(s)). Imported ${res.imported.length} new leave request(s).`,
        });
      } else {
        setBanner({
          tone: 'amber',
          text: `Gmail Inbox scan unavailable: ${res.error || 'Gmail OAuth scope required'}. You can still process incoming emails via "Process Leave Email" or in-platform form.`,
        });
      }
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Gmail poll failed.',
      });
    } finally {
      setPollingGmail(false);
    }
  };

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    try {
      const res = await decideLeaveApi(
        decisionTarget.leave.id,
        decisionTarget.decision,
        decisionComment
      );
      onUpdateLeaves(res.leaveRequests);
      setDecisionTarget(null);
      setDecisionComment('');
      setBanner({
        tone: 'emerald',
        text: `Balaji ${res.leave.status.toLowerCase()} ${res.leave.requestCode} for ${res.leave.employeeName}.`,
      });
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Approval action failed.',
      });
    }
  };

  const handleLifecycle = async (
    leaveId: string,
    status: 'Cancelled' | 'On Leave' | 'Returned'
  ) => {
    try {
      const res = await updateLeaveStatusApi(leaveId, status, refDate);
      onUpdateLeaves(res.leaveRequests);
      setBanner({
        tone: 'emerald',
        text: `Updated ${res.leave.requestCode} to "${status}"${
          status === 'Returned' ? ' and generated post-return catch-up checklist.' : '.'
        }`,
      });
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    }
  };

  const handleHandoverAck = async (
    leaveId: string,
    handoverId: string,
    acceptanceStatus: 'Accepted' | 'Declined'
  ) => {
    try {
      const res = await respondHandoverApi(leaveId, handoverId, acceptanceStatus);
      onUpdateLeaves(res.leaveRequests);
      setBanner({
        tone: 'emerald',
        text: `Handover marked "${acceptanceStatus}".`,
      });
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Handover update failed.',
      });
    }
  };

  const handleToggleReturnTask = async (leaveId: string, itemId: string) => {
    try {
      const res = await togglePostReturnItemApi(leaveId, itemId);
      onUpdateLeaves(res.leaveRequests);
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Checklist toggle failed.',
      });
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await saveLeavePolicyApi({ ...policyDraft, policyConfigured: true });
      onUpdatePolicy(res.leavePolicy);
      setPolicyDraft(res.leavePolicy);
      setBanner({ tone: 'emerald', text: 'Company leave policy saved.' });
    } catch (err) {
      setBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Failed to save leave policy.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave Management & Email-to-Software Automation"
        subtitle="Verified-email leave intake, mandatory responsibility handovers, post-return checklists, and Balaji final approval."
        actions={
          <>
            {isHrOrAdmin && (
              <>
                <button
                  onClick={handlePollGmail}
                  disabled={pollingGmail}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${pollingGmail ? 'animate-spin' : ''}`} />
                  {pollingGmail ? 'Polling Gmail...' : 'Poll Gmail Inbox'}
                </button>
                <button
                  onClick={() => setEmailOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700"
                >
                  <Inbox className="w-3.5 h-3.5" /> Process Leave Email
                </button>
              </>
            )}
            <button
              onClick={() => setApplyOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Apply for Leave
            </button>
          </>
        }
      />

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.tone === 'emerald'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : banner.tone === 'amber'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} className="font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* Approver & Sub-tabs bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          {(
            [
              ['dashboard', 'Leave Dashboard'],
              ['requests', `Requests & Approvals (${db.leaveRequests.length})`],
              ['calendar', 'Leave Calendar'],
              ['policy', 'Leave Policy'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-md font-medium ${
                tab === id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="emerald">
            <ShieldCheck className="w-3.5 h-3.5 mr-1 shrink-0" />
            <span className="truncate max-w-[230px] sm:max-w-none">
              Approver: Balaji (gnanabalaji1195@gmail.com)
            </span>
          </Badge>
          <input
            type="date"
            aria-label="Reference Date"
            value={refDate}
            onChange={(e) => setRefDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs"
          />
        </div>
      </div>

      {/* TAB 1: CENTRAL LEAVE DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="On Leave Today"
              value={dashboard.onLeaveToday.length}
              subtext={dashboard.onLeaveToday.map((l) => l.employeeName).join(', ') || 'Full attendance today'}
              icon={<CalendarOff className="w-5 h-5" />}
              tone={dashboard.onLeaveToday.length > 0 ? 'indigo' : 'emerald'}
            />
            <StatCard
              label="Pending Balaji Approval"
              value={dashboard.pending.length}
              subtext="Requires Balaji sign-off"
              icon={<Clock className="w-5 h-5" />}
              tone={dashboard.pending.length > 0 ? 'amber' : 'emerald'}
            />
            <StatCard
              label="Returning Today"
              value={dashboard.returningToday.length}
              subtext={`${dashboard.returned.length} returned • ${dashboard.upcoming.length} upcoming`}
              icon={<UserCheck className="w-5 h-5" />}
              tone="indigo"
            />
            <StatCard
              label="Coverage & Overlap Alerts"
              value={dashboard.overlaps.length + dashboard.unassignedHandovers.length}
              subtext={`${dashboard.overlaps.length} overlaps • ${dashboard.unassignedHandovers.length} handover gaps`}
              icon={<AlertTriangle className="w-5 h-5" />}
              tone={
                dashboard.overlaps.length + dashboard.unassignedHandovers.length > 0
                  ? 'rose'
                  : 'emerald'
              }
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Department-Wise Availability ({refDate})
              </h3>
              <div className="space-y-3">
                {dashboard.deptAvail.map((d) => (
                  <div key={d.department} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-800">{d.department}</span>
                      <span className="text-slate-500">
                        {d.available}/{d.total} available ({d.pct}%)
                      </span>
                    </div>
                    <ProgressBar
                      value={d.pct}
                      tone={d.pct >= 80 ? 'emerald' : d.pct >= 50 ? 'amber' : 'rose'}
                    />
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Overlapping Leaves &amp; Handover Alerts
              </h3>
              {dashboard.overlaps.length === 0 && dashboard.unassignedHandovers.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No overlapping absences or unassigned handovers detected for {refDate}.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {dashboard.overlaps.map((o, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                      <p className="font-bold">Overlap Alert — {o.dept}</p>
                      <p className="mt-0.5">{o.names} ({o.dates})</p>
                    </div>
                  ))}
                  {dashboard.unassignedHandovers.map((h) => (
                    <div key={h.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                      <p className="font-bold">Handover Gap — {h.employeeName} ({h.requestCode})</p>
                      <p className="mt-0.5">
                        {h.handovers.length === 0
                          ? 'No handover person assigned yet'
                          : 'Handover pending valid assignee or declined'}{' '}
                        • Starts {h.startDate}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: REQUESTS, APPROVALS, HANDOVERS & RETURN CHECKLIST */}
      {tab === 'requests' && (
        <div className="space-y-4">
          {db.leaveRequests.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <CalendarOff className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">No leave requests recorded yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Employees can submit a leave application in-platform or via their verified company email. All requests enter <strong>Pending Approval</strong> and require final approval by <strong>Balaji</strong>.
              </p>
            </Card>
          ) : (
            db.leaveRequests.map((l) => (
              <Card key={l.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={statusTone(l.status)}>{l.status}</Badge>
                      <Badge tone="slate">{l.requestCode}</Badge>
                      <Badge tone="indigo">{l.source}</Badge>
                      <span className="text-sm font-bold text-slate-900">{l.employeeName}</span>
                      <span className="text-xs text-slate-500">
                        ({l.employeeCode} • {l.designation}, {l.department})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      <Mail className="w-3.5 h-3.5 inline mr-1 text-indigo-500" />
                      {l.officialEmail} • <strong>{l.leaveType}</strong>: {l.startDate} to {l.lastDate} ({l.numberOfDays} working day{l.numberOfDays > 1 ? 's' : ''}) • Expected Return: <strong>{l.expectedReturnDate}</strong>
                      {l.actualReturnDate && ` • Actual Return: ${l.actualReturnDate}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {l.status === 'Pending Approval' && isBalaji && (
                      <>
                        <button
                          onClick={() => setDecisionTarget({ leave: l, decision: 'Approved' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve (Balaji)
                        </button>
                        <button
                          onClick={() => setDecisionTarget({ leave: l, decision: 'Rejected' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {l.status === 'Pending Approval' && !isBalaji && (
                      <Badge tone="amber">Awaiting Balaji Approval</Badge>
                    )}
                    {l.status === 'Approved' && isHrOrAdmin && (
                      <button
                        onClick={() => handleLifecycle(l.id, 'On Leave')}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                      >
                        Mark On Leave
                      </button>
                    )}
                    {(l.status === 'Approved' || l.status === 'On Leave') && isHrOrAdmin && (
                      <button
                        onClick={() => handleLifecycle(l.id, 'Returned')}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                      >
                        Mark Returned &amp; Generate Checklist
                      </button>
                    )}
                    {(l.status === 'Pending Approval' || l.status === 'Approved') &&
                      (currentUser?.employeeId === l.employeeId || isBalaji) && (
                        <button
                          onClick={() => handleLifecycle(l.id, 'Cancelled')}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
                        >
                          Cancel
                        </button>
                      )}
                  </div>
                </div>

                {l.clarificationNeeded && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <strong>Clarification Flag:</strong> {l.clarificationNeeded}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50">
                    <p className="text-[11px] font-semibold uppercase text-slate-400">Reason &amp; Pending Work</p>
                    <p className="text-slate-800 mt-1">{l.reason}</p>
                    <p className="text-slate-500 mt-1">Pending: {l.pendingResponsibilities || '—'}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <p className="text-[11px] font-semibold uppercase text-slate-400">Handover &amp; Post-Return</p>
                    <p className="text-slate-800 mt-1">Cover: <strong>{l.handoverPersonName}</strong></p>
                    <p className="text-slate-600 mt-0.5">{l.coveringResponsibilities}</p>
                    <p className="text-slate-500 mt-1">After Return: {l.postReturnWork || '—'}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <p className="text-[11px] font-semibold uppercase text-slate-400">Approval Authority</p>
                    <p className="text-slate-800 mt-1">
                      <strong>{l.approvingManager}</strong> ({l.approvingManagerEmail})
                    </p>
                    {l.approvalDecisionDate && (
                      <p className="text-slate-600 mt-0.5">
                        Decided {l.approvalDecisionDate}: {l.approvalComments}
                      </p>
                    )}
                  </div>
                </div>

                {/* Responsibility Handovers */}
                {l.handovers.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase text-slate-400">
                      Responsibility Handover Acceptance
                    </p>
                    {l.handovers.map((h) => {
                      const canAck =
                        currentUser?.employeeId === h.coveringEmployeeId || isBalaji || currentUser?.role === 'Admin';
                      return (
                        <div
                          key={h.id}
                          className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {h.coveringEmployeeName} covering: {h.taskOrResponsibility}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Deliverable: {h.expectedDeliverable} • Deadline: {h.deadline}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge
                              tone={
                                h.acceptanceStatus === 'Accepted'
                                  ? 'emerald'
                                  : h.acceptanceStatus === 'Declined'
                                  ? 'rose'
                                  : 'amber'
                              }
                            >
                              {h.acceptanceStatus}
                            </Badge>
                            {canAck && h.acceptanceStatus === 'Pending' && (
                              <>
                                <button
                                  onClick={() => handleHandoverAck(l.id, h.id, 'Accepted')}
                                  className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-medium"
                                >
                                  Accept
                                </button>
                                <button
                                  onClick={() => handleHandoverAck(l.id, h.id, 'Declined')}
                                  className="px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-medium"
                                >
                                  Decline
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Post-Return Work Checklist */}
                {l.postReturnChecklist.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase text-slate-400">
                      Post-Return Catch-Up Checklist ({l.postReturnChecklist.filter((p) => p.completed).length}/{l.postReturnChecklist.length})
                    </p>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {l.postReturnChecklist.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => handleToggleReturnTask(l.id, item.id)}
                          className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-50 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            {item.completed ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-300 shrink-0" />
                            )}
                            <span className={item.completed ? 'line-through text-slate-400' : 'text-slate-800'}>
                              {item.title}
                            </span>
                          </div>
                          <Badge tone="slate">{item.source}</Badge>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 3: DAILY / WEEKLY / MONTHLY CALENDAR */}
      {tab === 'calendar' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600" />
              Team Leave Calendar ({calMode.toUpperCase()})
            </h3>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
              {(['daily', 'weekly', 'monthly'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setCalMode(m)}
                  className={`px-3 py-1 rounded-md capitalize font-medium ${
                    calMode === m ? 'bg-indigo-600 text-white' : 'text-slate-600'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`grid gap-2.5 ${
              calMode === 'daily'
                ? 'grid-cols-1'
                : calMode === 'weekly'
                ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
                : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
            }`}
          >
            {calendarDates.map((dateStr) => {
              const dayLeaves = db.leaveRequests.filter(
                (l) =>
                  (l.status === 'Approved' || l.status === 'On Leave' || l.status === 'Pending Approval') &&
                  l.startDate <= dateStr &&
                  l.lastDate >= dateStr
              );
              const isToday = dateStr === refDate;
              return (
                <div
                  key={dateStr}
                  className={`p-2.5 rounded-xl border min-h-[84px] text-xs space-y-1.5 ${
                    isToday ? 'border-indigo-400 bg-indigo-50/40' : 'border-slate-200 bg-white'
                  }`}
                >
                  <p className={`font-bold text-[11px] ${isToday ? 'text-indigo-700' : 'text-slate-600'}`}>
                    {dateStr}
                  </p>
                  {dayLeaves.length === 0 ? (
                    <p className="text-[10px] text-slate-400">All available</p>
                  ) : (
                    dayLeaves.map((dl) => (
                      <div
                        key={dl.id}
                        className={`px-1.5 py-1 rounded text-[10px] font-medium truncate ${
                          dl.status === 'Pending Approval'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}
                        title={`${dl.employeeName} (${dl.status})`}
                      >
                        {dl.employeeName.split(' ')[0]} • {dl.status === 'Pending Approval' ? 'Pending' : 'Leave'}
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* TAB 4: COMPANY LEAVE POLICY */}
      {tab === 'policy' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Company Leave Policy &amp; Entitlement Rules
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{policyDraft.policySourceNote}</p>
            </div>
            <Badge tone={policyDraft.policyConfigured ? 'emerald' : 'amber'}>
              {policyDraft.policyConfigured ? 'HR Policy Configured' : 'Quotas Unfixed in Charter — Configure Below'}
            </Badge>
          </div>

          <form onSubmit={handleSavePolicy} className="space-y-4 text-xs">
            <div>
              <p className="font-semibold text-slate-700 mb-2">Official Working Days</p>
              <div className="flex flex-wrap gap-2">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                  const checked = policyDraft.workingDays.includes(day);
                  return (
                    <label
                      key={day}
                      className={`px-3 py-1.5 rounded-lg border cursor-pointer font-medium ${
                        checked ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() => {
                          const nextDays = checked
                            ? policyDraft.workingDays.filter((d) => d !== day)
                            : [...policyDraft.workingDays, day];
                          setPolicyDraft({ ...policyDraft, workingDays: nextDays });
                        }}
                      />
                      {day}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              {policyDraft.rules.map((r, idx) => (
                <div key={r.id} className="p-3 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                  <div className="md:col-span-5">
                    <p className="font-bold text-slate-900">{r.leaveType}</p>
                    <p className="text-[11px] text-slate-500">{r.description}</p>
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[10px] text-slate-500">Annual Quota (blank = unfixed)</label>
                    <input
                      type="number"
                      min="0"
                      value={r.annualQuotaDays ?? ''}
                      placeholder="Not fixed"
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        const next = [...policyDraft.rules];
                        next[idx] = { ...r, annualQuotaDays: val };
                        setPolicyDraft({ ...policyDraft, rules: next });
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-500">Min Notice (days)</label>
                    <input
                      type="number"
                      min="0"
                      value={r.minNoticeDays}
                      onChange={(e) => {
                        const next = [...policyDraft.rules];
                        next[idx] = { ...r, minNoticeDays: Number(e.target.value) };
                        setPolicyDraft({ ...policyDraft, rules: next });
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2 text-right">
                    <Badge tone={r.requiresHandover ? 'indigo' : 'slate'}>
                      {r.requiresHandover ? 'Handover Req.' : 'Optional'}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>

            {isHrOrAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                >
                  Save Official Leave Policy
                </button>
              </div>
            )}
          </form>
        </Card>
      )}

      {/* IN-PLATFORM LEAVE APPLICATION MODAL */}
      <Modal open={applyOpen} title="Submit Leave Request (Routes to Balaji)" onClose={() => setApplyOpen(false)}>
        <form onSubmit={handleApplySubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Employee</label>
              <select
                value={applyForm.employeeId}
                disabled={currentUser?.role === 'Employee'}
                onChange={(e) => setApplyForm({ ...applyForm, employeeId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {db.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Leave Type</label>
              <select
                value={applyForm.leaveType}
                onChange={(e) => setApplyForm({ ...applyForm, leaveType: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                {db.leavePolicy.rules.map((r) => (
                  <option key={r.id} value={r.leaveType}>
                    {r.leaveType}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Start Date *</label>
              <input
                required
                type="date"
                value={applyForm.startDate}
                onChange={(e) => setApplyForm({ ...applyForm, startDate: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Last Date *</label>
              <input
                required
                type="date"
                value={applyForm.lastDate}
                onChange={(e) => setApplyForm({ ...applyForm, lastDate: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Expected Return</label>
              <input
                type="date"
                value={applyForm.expectedReturnDate}
                onChange={(e) => setApplyForm({ ...applyForm, expectedReturnDate: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Reason for Leave *</label>
            <input
              required
              value={applyForm.reason}
              onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })}
              placeholder="e.g. Semester examination / medical recovery"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Work Handover Person *</label>
            <select
              value={applyForm.handoverPersonId}
              onChange={(e) => setApplyForm({ ...applyForm, handoverPersonId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            >
              {db.employees
                .filter((e) => e.id !== applyForm.employeeId)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} — {e.role}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Responsibilities Assigned to Covering Employee *
            </label>
            <textarea
              required
              rows={2}
              value={applyForm.coveringResponsibilities}
              onChange={(e) => setApplyForm({ ...applyForm, coveringResponsibilities: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Pending Responsibilities</label>
            <input
              value={applyForm.pendingResponsibilities}
              onChange={(e) => setApplyForm({ ...applyForm, pendingResponsibilities: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Work to Complete After Returning *
            </label>
            <input
              required
              value={applyForm.postReturnWork}
              onChange={(e) => setApplyForm({ ...applyForm, postReturnWork: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-800 text-[11px]">
            Approving Authority: <strong>Balaji (gnanabalaji1195@gmail.com)</strong>. Requests always start as <strong>Pending Approval</strong>.
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setApplyOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
              Submit for Balaji Approval
            </button>
          </div>
        </form>
      </Modal>

      {/* PROCESS INCOMING LEAVE EMAIL MODAL */}
      <Modal open={emailOpen} title="Email-to-Leave Processor (Verified Senders Only)" onClose={() => setEmailOpen(false)}>
        <form onSubmit={handleEmailParse} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Sender Official Email *</label>
            <input
              required
              type="email"
              value={emailForm.senderEmail}
              onChange={(e) => setEmailForm({ ...emailForm, senderEmail: e.target.value })}
              placeholder="e.g. joel.langel25-07@iimv.ac.in"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Email Subject *</label>
            <input
              required
              value={emailForm.subject}
              onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })}
              placeholder="Leave Application: Dec 8 to Dec 10"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Email Body *</label>
            <textarea
              required
              rows={5}
              value={emailForm.body}
              onChange={(e) => setEmailForm({ ...emailForm, body: e.target.value })}
              placeholder={`Leave Start Date: 2026-12-08\nLast Date of Leave: 2026-12-10\nReason: Academic exam\nWork Handover Person: Arnav Anand\nResponsibilities to cover: Staging frontend QA\nAfter Return: Complete UX audit report`}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEmailOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
              Parse &amp; Create Pending Request
            </button>
          </div>
        </form>
      </Modal>

      {/* BALAJI FINAL APPROVAL DECISION MODAL */}
      <Modal
        open={Boolean(decisionTarget)}
        title={`Balaji Final Leave Decision — ${decisionTarget?.decision}`}
        onClose={() => setDecisionTarget(null)}
      >
        {decisionTarget && (
          <form onSubmit={handleDecisionSubmit} className="space-y-3 text-xs">
            <p className="text-slate-700">
              Decision for <strong>{decisionTarget.leave.employeeName}</strong> ({decisionTarget.leave.requestCode}):{' '}
              <strong>{decisionTarget.leave.startDate}</strong> to <strong>{decisionTarget.leave.lastDate}</strong>
            </p>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Approval / Rejection Comments</label>
              <textarea
                rows={3}
                value={decisionComment}
                onChange={(e) => setDecisionComment(e.target.value)}
                placeholder="Add guidance or handover conditions..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDecisionTarget(null)} className="px-4 py-2 rounded-lg border border-slate-200">
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-2 rounded-lg text-white font-medium ${
                  decisionTarget.decision === 'Approved' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                Confirm {decisionTarget.decision}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
