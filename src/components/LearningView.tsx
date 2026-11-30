import React, { useState } from 'react';
import { BookOpen, CheckSquare, Plus, Square } from 'lucide-react';
import type { Employee, LdItem } from '../../shared/types';
import { Badge, Card, Modal, ProgressBar } from './ui';

export function LearningView({
  plans,
  employees,
  onSave,
}: {
  plans: LdItem[];
  employees: Employee[];
  onSave: (updated: LdItem[]) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: employees[0]?.id ?? '',
    skillGap: '',
    courseOrModule: '',
    provider: 'Internal Mentorship',
    priority: 'High' as 'High' | 'Medium' | 'Low',
    targetDate: '2026-12-30',
  });

  const toggleStep = (planId: string, stepId: string) => {
    const next = plans.map((p) => {
      if (p.id !== planId) return p;
      const checklist = p.checklist.map((s) =>
        s.id === stepId ? { ...s, done: !s.done } : s
      );
      const done = checklist.filter((s) => s.done).length;
      const pct = Math.round((done / Math.max(1, checklist.length)) * 100);
      const status: LdItem['status'] =
        pct === 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Not Started';
      return { ...p, checklist, progressPercent: pct, status };
    });
    onSave(next);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === form.employeeId) ?? employees[0];
    if (!emp || !form.skillGap.trim() || !form.courseOrModule.trim()) return;
    const item: LdItem = {
      id: `ld-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      role: emp.role,
      skillGap: form.skillGap,
      courseOrModule: form.courseOrModule,
      provider: form.provider,
      priority: form.priority,
      targetDate: form.targetDate,
      progressPercent: 0,
      status: 'Not Started',
      checklist: [
        { id: 'l1', label: 'Complete core learning module', done: false },
        { id: 'l2', label: 'Apply skill in live Relooka sprint', done: false },
        { id: 'l3', label: 'Lead review & sign-off', done: false },
      ],
    };
    onSave([item, ...plans]);
    setModalOpen(false);
    setForm({ ...form, skillGap: '', courseOrModule: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Learning &amp; Development Checklist
          </h2>
          <p className="text-xs text-slate-500">
            Targeted skill-gap closure, mentorship tracks, and sprint-applied learning checklists.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" /> Assign L&amp;D Plan
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {plans.map((p) => (
          <Card key={p.id} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{p.employeeName}</h3>
                  <p className="text-xs text-slate-500">{p.role}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge
                  tone={
                    p.priority === 'High' ? 'rose' : p.priority === 'Medium' ? 'amber' : 'slate'
                  }
                >
                  {p.priority}
                </Badge>
                <Badge
                  tone={
                    p.status === 'Completed'
                      ? 'emerald'
                      : p.status === 'In Progress'
                      ? 'indigo'
                      : 'slate'
                  }
                >
                  {p.status}
                </Badge>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1">
              <p>
                <span className="text-slate-400">Skill Gap:</span>{' '}
                <span className="font-medium text-slate-800">{p.skillGap}</span>
              </p>
              <p>
                <span className="text-slate-400">Module:</span>{' '}
                <span className="font-semibold text-indigo-700">{p.courseOrModule}</span>{' '}
                <span className="text-slate-400">({p.provider})</span>
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Completion</span>
                <span className="font-semibold text-slate-800">{p.progressPercent}%</span>
              </div>
              <ProgressBar
                value={p.progressPercent}
                tone={p.progressPercent === 100 ? 'emerald' : 'indigo'}
              />
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {p.checklist.map((step) => (
                <button
                  key={step.id}
                  onClick={() => toggleStep(p.id, step.id)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 text-xs"
                >
                  {step.done ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-300 shrink-0" />
                  )}
                  <span className={step.done ? 'line-through text-slate-400' : 'text-slate-700'}>
                    {step.label}
                  </span>
                </button>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={modalOpen} title="Assign Learning & Development Plan" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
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
          <div>
            <label className="block font-medium text-slate-700 mb-1">Identified Skill Gap *</label>
            <input
              required
              value={form.skillGap}
              onChange={(e) => setForm({ ...form, skillGap: e.target.value })}
              placeholder="e.g. Cohort Retention SQL"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Course / Training Module *</label>
            <input
              required
              value={form.courseOrModule}
              onChange={(e) => setForm({ ...form, courseOrModule: e.target.value })}
              placeholder="e.g. Marketplace Analytics Workshop"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) =>
                  setForm({ ...form, priority: e.target.value as 'High' | 'Medium' | 'Low' })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Target Date</label>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
              Assign Plan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
