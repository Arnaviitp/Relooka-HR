import React, { useState } from 'react';
import { CheckSquare, LogOut, Plus, Square } from 'lucide-react';
import type { OffboardingRecord } from '../../shared/types';
import { Badge, Card, Modal, ProgressBar } from './ui';

export function OffboardingView({
  offboardings,
  onSave,
}: {
  offboardings: OffboardingRecord[];
  onSave: (updated: OffboardingRecord[]) => void;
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
        exitInterviewDone: checklist.find((s) => s.id === 'o5')?.done ?? o.exitInterviewDone,
        status: allDone ? ('Completed' as const) : ('In Progress' as const),
      };
    });
    onSave(next);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.employeeName.trim() || !form.role.trim()) return;
    const item: OffboardingRecord = {
      id: `off-${Date.now()}`,
      employeeName: form.employeeName,
      role: form.role,
      lastWorkingDay: form.lastWorkingDay,
      reason: form.reason,
      status: 'Initiated',
      exitInterviewDone: false,
      checklist: [
        { id: 'o1', label: 'Knowledge Transfer & Handover Doc', category: 'Handover', owner: 'Function Lead', done: false },
        { id: 'o2', label: 'Revoke GitHub, Figma & Tool Access', category: 'Security', owner: 'Ayan Panja', done: false },
        { id: 'o3', label: 'Suspend Google Workspace Account', category: 'Security', owner: 'Ayan Panja', done: false },
        { id: 'o4', label: 'Confirm Official Merch / Asset Return', category: 'Assets', owner: 'Balaji', done: false },
        { id: 'o5', label: 'Conduct Exit Interview & Pulse Feedback', category: 'HR', owner: 'Balaji', done: false },
        { id: 'o6', label: 'Issue Experience / Completion Letter', category: 'Closure', owner: 'Shubham Kumar', done: false },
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
            Offboarding Checklist
          </h2>
          <p className="text-xs text-slate-500">
            Structured exit workflow: knowledge transfer, credential revocation, asset return, exit interview &amp; closure.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" /> Initiate Offboarding
        </button>
      </div>

      <div
        className={`grid gap-5 ${
          offboardings.length === 1 ? 'grid-cols-1 max-w-3xl' : 'grid-cols-1 xl:grid-cols-2'
        }`}
      >
        {offboardings.map((o) => {
          const done = o.checklist.filter((s) => s.done).length;
          const pct = Math.round((done / Math.max(1, o.checklist.length)) * 100);
          return (
            <Card key={o.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-lg bg-rose-50 text-rose-600">
                    <LogOut className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {o.employeeName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {o.role} • Last Day: {o.lastWorkingDay}
                    </p>
                  </div>
                </div>
                <Badge
                  tone={
                    o.status === 'Completed'
                      ? 'emerald'
                      : o.status === 'In Progress'
                      ? 'amber'
                      : 'rose'
                  }
                >
                  {o.status}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">
                    Reason: <strong>{o.reason}</strong>
                  </span>
                  <span className="font-semibold text-slate-700">
                    {done}/{o.checklist.length} steps
                  </span>
                </div>
                <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'amber'} />
              </div>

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
                      <span
                        className={
                          step.done ? 'line-through text-slate-400' : 'text-slate-700'
                        }
                      >
                        {step.label}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">{step.owner}</span>
                  </button>
                ))}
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
              <input
                required
                value={form.employeeName}
                onChange={(e) => setForm({ ...form, employeeName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Role *</label>
              <input
                required
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Last Working Day</label>
              <input
                type="date"
                value={form.lastWorkingDay}
                onChange={(e) => setForm({ ...form, lastWorkingDay: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Reason</label>
              <select
                value={form.reason}
                onChange={(e) =>
                  setForm({ ...form, reason: e.target.value as OffboardingRecord['reason'] })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                <option value="Completed Tenure">Completed Tenure</option>
                <option value="Resignation">Resignation</option>
                <option value="Role Transition">Role Transition</option>
                <option value="Performance">Performance</option>
              </select>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-rose-600 text-white font-medium">
              Start Offboarding
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
