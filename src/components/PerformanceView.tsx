import React, { useState } from 'react';
import { Award, Plus, Star } from 'lucide-react';
import type { AppraisalRecord, Employee } from '../../shared/types';
import { Badge, Card, Modal, ProgressBar } from './ui';

export function PerformanceView({
  appraisals,
  employees,
  onSave,
}: {
  appraisals: AppraisalRecord[];
  employees: Employee[];
  onSave: (updated: AppraisalRecord[]) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: employees[0]?.id ?? '',
    cycle: 'Q4 2026 Pre-Launch',
    reviewer: 'Shubham Kumar',
    selfRating: 4.0,
    managerRating: 4.2,
    commitmentReliability: 90,
    strengths: '',
    growthAreas: '',
    growthPath: 'Core -> Lead' as AppraisalRecord['growthPath'],
  });

  const updateStatus = (id: string, status: AppraisalRecord['status']) => {
    onSave(appraisals.map((a) => (a.id === id ? { ...a, status } : a)));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === form.employeeId) ?? employees[0];
    if (!emp) return;
    const item: AppraisalRecord = {
      id: `apr-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      role: emp.role,
      cycle: form.cycle,
      reviewer: form.reviewer,
      selfRating: Number(form.selfRating),
      managerRating: Number(form.managerRating),
      commitmentReliability: Number(form.commitmentReliability),
      strengths: form.strengths || 'Strong execution and cross-functional collaboration.',
      growthAreas: form.growthAreas || 'Continue documenting SOPs and mentoring.',
      growthPath: form.growthPath,
      status: 'Manager Review',
    };
    onSave([item, ...appraisals]);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Performance Management &amp; Appraisals
          </h2>
          <p className="text-xs text-slate-500">
            Pre-launch quarterly priorities, commitment reliability, and pro-bono-to-core progression reviews.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" /> New Appraisal
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {appraisals.map((a) => (
          <Card key={a.id} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{a.employeeName}</h3>
                <p className="text-xs text-slate-500">
                  {a.role} • Reviewer: {a.reviewer}
                </p>
              </div>
              <select
                value={a.status}
                onChange={(e) =>
                  updateStatus(a.id, e.target.value as AppraisalRecord['status'])
                }
                className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50"
              >
                <option value="Pending Self-Review">Pending Self-Review</option>
                <option value="Manager Review">Manager Review</option>
                <option value="Calibrated">Calibrated</option>
                <option value="Completed">Completed</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase text-slate-400 font-semibold">
                  Self Rating
                </span>
                <p className="text-sm font-bold text-slate-800 mt-0.5 flex items-center justify-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  {a.selfRating}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-100">
                <span className="text-[10px] uppercase text-indigo-500 font-semibold">
                  Manager
                </span>
                <p className="text-sm font-bold text-indigo-700 mt-0.5 flex items-center justify-center gap-1">
                  <Star className="w-3.5 h-3.5 text-indigo-600 fill-indigo-500" />
                  {a.managerRating}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
                <span className="text-[10px] uppercase text-emerald-600 font-semibold">
                  Growth Path
                </span>
                <p className="text-xs font-bold text-emerald-700 mt-1">{a.growthPath}</p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Commitment Reliability</span>
                <span className="font-semibold text-slate-800">
                  {a.commitmentReliability}%
                </span>
              </div>
              <ProgressBar
                value={a.commitmentReliability}
                tone={a.commitmentReliability >= 90 ? 'emerald' : 'indigo'}
              />
            </div>

            <div className="text-xs space-y-1.5 pt-1">
              <p className="text-slate-700">
                <strong className="text-emerald-700">Strengths:</strong> {a.strengths}
              </p>
              <p className="text-slate-700">
                <strong className="text-amber-700">Growth Focus:</strong> {a.growthAreas}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-indigo-500" /> {a.cycle}
              </span>
              <Badge tone={a.status === 'Completed' ? 'emerald' : 'indigo'}>
                {a.status}
              </Badge>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={modalOpen} title="New Performance Appraisal" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleAdd} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Employee</label>
            <select
              value={form.employeeId}
              onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} — {e.role}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Self Rating</label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={form.selfRating}
                onChange={(e) => setForm({ ...form, selfRating: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Manager Rating</label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={form.managerRating}
                onChange={(e) => setForm({ ...form, managerRating: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Reliability %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.commitmentReliability}
                onChange={(e) =>
                  setForm({ ...form, commitmentReliability: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Strengths</label>
            <input
              value={form.strengths}
              onChange={(e) => setForm({ ...form, strengths: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Growth Areas</label>
            <input
              value={form.growthAreas}
              onChange={(e) => setForm({ ...form, growthAreas: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
              Save Appraisal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
