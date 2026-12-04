import React, { useState } from 'react';
import { CheckCircle2, CheckSquare, FileCheck, LogOut, Plus, ShieldAlert, Square } from 'lucide-react';
import type { AssetAccessItem, Employee, LeaveRequest, OffboardingRecord } from '../../shared/types';
import { Badge, Card, Modal, PageHeader, ProgressBar } from './ui';

export function OffboardingView({
  offboardings,
  employees,
  assets,
  leaveRequests,
  onSave,
  onSaveAssets,
}: {
  offboardings: OffboardingRecord[];
  employees: Employee[];
  assets: AssetAccessItem[];
  leaveRequests: LeaveRequest[];
  onSave: (updated: OffboardingRecord[]) => void;
  onSaveAssets: (updated: AssetAccessItem[]) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeName: '',
    role: '',
    lastWorkingDay: new Date().toISOString().slice(0, 10),
    reason: 'Completed Tenure' as OffboardingRecord['reason'],
  });

  const toggleStep = (offId: string, stepId: string) => {
    const next = offboardings.map((o) => {
      if (o.id !== offId) return o;
      const checklist = o.checklist.map((s) =>
        s.id === stepId ? { ...s, done: !s.done } : s
      );
      const allDone = checklist.every((s) => s.done);
      return {
        ...o,
        checklist,
        status: allDone ? ('Completed' as const) : ('In Progress' as const),
      };
    });
    onSave(next);
  };

  const updateKtStatus = (
    offId: string,
    ktId: string,
    acceptanceStatus: 'Pending' | 'Accepted' | 'Correction Requested'
  ) => {
    const next = offboardings.map((o) => {
      if (o.id !== offId || !o.knowledgeTransfers) return o;
      const kts = o.knowledgeTransfers.map((k) =>
        k.id === ktId ? { ...k, acceptanceStatus } : k
      );
      const allAccepted = kts.every((k) => k.acceptanceStatus === 'Accepted');
      return {
        ...o,
        knowledgeTransfers: kts,
        approvals: {
          receiverApproved: allAccepted,
          managerApproved: o.approvals?.managerApproved ?? false,
          hrApproved: o.approvals?.hrApproved ?? false,
          clearanceIssued: o.approvals?.clearanceIssued ?? false,
        },
      };
    });
    onSave(next);
  };

  const toggleApproval = (offId: string, key: 'managerApproved' | 'hrApproved' | 'clearanceIssued') => {
    const next = offboardings.map((o) => {
      if (o.id !== offId) return o;
      const approvals = {
        receiverApproved: o.approvals?.receiverApproved ?? false,
        managerApproved: o.approvals?.managerApproved ?? false,
        hrApproved: o.approvals?.hrApproved ?? false,
        clearanceIssued: o.approvals?.clearanceIssued ?? false,
      };
      if (key === 'clearanceIssued' && (!approvals.receiverApproved || !approvals.managerApproved || !approvals.hrApproved)) {
        return o;
      }
      approvals[key] = !approvals[key];
      return { ...o, approvals };
    });
    onSave(next);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.employeeName.trim() || !form.role.trim()) return;
    const matchedEmp = employees.find(
      (e) => e.name.toLowerCase() === form.employeeName.trim().toLowerCase()
    );
    const item: OffboardingRecord = {
      id: `off-${Date.now()}`,
      employeeId: matchedEmp?.id,
      employeeName: form.employeeName,
      role: matchedEmp?.role || form.role,
      lastWorkingDay: form.lastWorkingDay,
      reason: form.reason,
      status: 'Initiated',
      exitInterviewDone: false,
      approvals: {
        receiverApproved: false,
        managerApproved: false,
        hrApproved: false,
        clearanceIssued: false,
      },
      knowledgeTransfers: [
        {
          id: `kt-${Date.now()}`,
          sender: form.employeeName,
          receiver: 'Balaji',
          description: 'Role documentation, Drive links & pending work handover',
          driveLink: 'https://drive.google.com/drive/folders/1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M',
          acceptanceStatus: 'Pending',
        },
      ],
      checklist: [
        { id: 'o1', label: 'Knowledge Transfer & Handover Doc', category: 'Handover', owner: 'Function Lead', done: false },
        { id: 'o2', label: 'Revoke GitHub, Cloud & Tool Access', category: 'Security', owner: 'Ayan Panja', done: false },
        { id: 'o3', label: 'Revoke Drive & Workspace Permissions', category: 'Security', owner: 'Ayan Panja', done: false },
        { id: 'o4', label: 'Confirm Asset Return from Day-1 Register', category: 'Assets', owner: 'Balaji', done: false },
        { id: 'o5', label: 'Conduct Exit Interview', category: 'HR', owner: 'Balaji', done: false },
        { id: 'o6', label: 'Issue Relooka Certificate of Completion', category: 'Closure', owner: 'Debojyoti Roy', done: false },
      ],
    };
    onSave([item, ...offboardings]);
    setModalOpen(false);
    setForm({ ...form, employeeName: '', role: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Offboarding, Receiver-Accepted KT &amp; Clearance Gate
          </h2>
          <p className="text-xs text-slate-500">
            Exit interviews, Day-1 asset/access recovery, receiver-accepted knowledge transfer, and conditional certificate issuance.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" /> Initiate Offboarding
        </button>
      </div>

      <div className={`grid gap-5 ${offboardings.length === 1 ? 'grid-cols-1 max-w-4xl' : 'grid-cols-1 xl:grid-cols-2'}`}>
        {offboardings.map((o) => {
          const done = o.checklist.filter((s) => s.done).length;
          const pct = Math.round((done / Math.max(1, o.checklist.length)) * 100);
          const canIssueClearance =
            Boolean(o.approvals?.receiverApproved) &&
            Boolean(o.approvals?.managerApproved) &&
            Boolean(o.approvals?.hrApproved);

          return (
            <Card key={o.id} className="p-5 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-lg bg-rose-50 text-rose-600">
                    <LogOut className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{o.employeeName}</h3>
                    <p className="text-xs text-slate-500">{o.role} • Last Day: {o.lastWorkingDay}</p>
                  </div>
                </div>
                <Badge tone={o.status === 'Completed' ? 'emerald' : o.status === 'In Progress' ? 'amber' : 'rose'}>
                  {o.status}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Reason: <strong>{o.reason}</strong></span>
                  <span className="font-semibold text-slate-700">{done}/{o.checklist.length} steps</span>
                </div>
                <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'amber'} />
              </div>

              {o.exitInterviewNotes && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <p className="font-bold text-slate-900">Confidential Exit Interview Record</p>
                  <p className="text-slate-700"><strong>Reason:</strong> {o.exitInterviewNotes.reasonForLeaving}</p>
                  <p className="text-slate-700"><strong>Open Issues:</strong> {o.exitInterviewNotes.operationalIssues}</p>
                </div>
              )}

              {o.knowledgeTransfers && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Knowledge Transfer (Requires Receiver Acceptance)
                  </h4>
                  {o.knowledgeTransfers.map((kt) => (
                    <div key={kt.id} className="p-3 rounded-xl border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{kt.description}</p>
                        <p className="text-[11px] text-slate-500">
                          Sender: {kt.sender} → Receiver: <strong>{kt.receiver}</strong>
                        </p>
                      </div>
                      <select
                        value={kt.acceptanceStatus}
                        onChange={(e) =>
                          updateKtStatus(
                            o.id,
                            kt.id,
                            e.target.value as 'Pending' | 'Accepted' | 'Correction Requested'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-medium"
                      >
                        <option value="Pending">Pending Receiver</option>
                        <option value="Accepted">Accepted</option>
                        <option value="Correction Requested">Correction Requested</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {o.checklist.map((step) => (
                    <button
                      key={step.id}
                      onClick={() => toggleStep(o.id, step.id)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-50 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        {step.done ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300 shrink-0" />
                        )}
                        <span className={step.done ? 'line-through text-slate-400' : 'text-slate-700'}>
                          {step.label}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">{step.owner}</span>
                    </button>
                  ))}
                </div>

                {/* Connected Day-1 Asset & Access Register */}
                {(() => {
                  const empAssets = assets.filter(
                    (a) =>
                      (o.employeeId && a.employeeId === o.employeeId) ||
                      a.employeeName.toLowerCase() === o.employeeName.toLowerCase()
                  );
                  const empLeaves = leaveRequests.filter(
                    (l) =>
                      ((o.employeeId && l.employeeId === o.employeeId) ||
                        l.employeeName.toLowerCase() === o.employeeName.toLowerCase()) &&
                      l.status !== 'Returned' &&
                      l.status !== 'Rejected' &&
                      l.status !== 'Cancelled'
                  );
                  return (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                      <p className="font-bold text-slate-900">
                        Connected Day-1 Asset &amp; Access Recovery ({empAssets.length})
                      </p>
                      {empAssets.length === 0 ? (
                        <p className="text-slate-500">No active assets/credentials linked in register.</p>
                      ) : (
                        empAssets.map((a) => (
                          <div key={a.id} className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-slate-100">
                            <div>
                              <span className="font-medium text-slate-800">{a.assetName}</span>
                              <span className="text-[10px] text-slate-400 ml-2 font-mono">{a.identifier}</span>
                            </div>
                            <select
                              value={a.returnStatus}
                              onChange={(e) =>
                                onSaveAssets(
                                  assets.map((x) =>
                                    x.id === a.id
                                      ? { ...x, returnStatus: e.target.value as AssetAccessItem['returnStatus'] }
                                      : x
                                  )
                                )
                              }
                              className="px-2 py-1 rounded border border-slate-200 bg-white"
                            >
                              <option value="Assigned">Assigned</option>
                              <option value="Returned">Returned</option>
                              <option value="Revoked">Revoked</option>
                              <option value="Pending">Pending</option>
                            </select>
                          </div>
                        ))
                      )}
                      {empLeaves.length > 0 && (
                        <p className="text-amber-700 font-medium">
                          Open Leave / Handover Record(s): {empLeaves.map((l) => l.requestCode).join(', ')}
                        </p>
                      )}
                    </div>
                  );
                })()}

              {/* Final Exit Clearance Gate */}
              <div className="p-4 rounded-xl bg-slate-900 text-white text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5">
                    <FileCheck className="w-4 h-4 text-emerald-400" />
                    Final Exit Clearance &amp; Certificate Gate
                  </span>
                  <Badge tone={o.approvals?.clearanceIssued ? 'emerald' : 'amber'}>
                    {o.approvals?.clearanceIssued ? 'Clearance Issued' : 'Pending Approvals'}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className={`px-2.5 py-1 rounded-md ${o.approvals?.receiverApproved ? 'bg-emerald-600' : 'bg-slate-800 text-slate-400'}`}>
                    1. Receiver KT: {o.approvals?.receiverApproved ? 'Approved' : 'Pending'}
                  </span>
                  <button
                    onClick={() => toggleApproval(o.id, 'managerApproved')}
                    className={`px-2.5 py-1 rounded-md ${o.approvals?.managerApproved ? 'bg-emerald-600' : 'bg-slate-800 hover:bg-slate-700'}`}
                  >
                    2. Manager: {o.approvals?.managerApproved ? 'Approved' : 'Approve'}
                  </button>
                  <button
                    onClick={() => toggleApproval(o.id, 'hrApproved')}
                    className={`px-2.5 py-1 rounded-md ${o.approvals?.hrApproved ? 'bg-emerald-600' : 'bg-slate-800 hover:bg-slate-700'}`}
                  >
                    3. HR: {o.approvals?.hrApproved ? 'Approved' : 'Approve'}
                  </button>
                  <button
                    disabled={!canIssueClearance}
                    onClick={() => toggleApproval(o.id, 'clearanceIssued')}
                    className="ml-auto px-3 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-medium inline-flex items-center gap-1"
                  >
                    {canIssueClearance ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                    Issue Final Clearance
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={modalOpen} title="Initiate Offboarding Checklist" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Employee Name *</label>
              <input required value={form.employeeName} onChange={(e) => setForm({ ...form, employeeName: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Role *</label>
              <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Last Working Day</label>
              <input type="date" value={form.lastWorkingDay} onChange={(e) => setForm({ ...form, lastWorkingDay: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Reason</label>
              <select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value as OffboardingRecord['reason'] })} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                <option value="Completed Tenure">Completed Tenure</option>
                <option value="Resignation">Resignation</option>
                <option value="Role Transition">Role Transition</option>
                <option value="Performance">Performance</option>
              </select>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-rose-600 text-white font-medium">Start Offboarding</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
