import React, { useState } from 'react';
import { CheckCircle2, GitBranch, MessageSquareHeart, Plus } from 'lucide-react';
import type { Employee, RelationLog, SuccessionPlan } from '../../shared/types';
import { Badge, Card, Modal } from './ui';

export function RelationsSuccessionView({
  relations,
  successionPlans,
  employees,
  onSaveRelations,
}: {
  relations: RelationLog[];
  successionPlans: SuccessionPlan[];
  employees: Employee[];
  onSaveRelations: (updated: RelationLog[]) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: employees[0]?.id ?? '',
    type: '1:1 Check-in' as RelationLog['type'],
    sentiment: 'Positive' as RelationLog['sentiment'],
    summary: '',
    actionOwner: 'Shubham Kumar',
  });

  const toggleResolved = (id: string) => {
    onSaveRelations(
      relations.map((r) => (r.id === id ? { ...r, resolved: !r.resolved } : r))
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === form.employeeId) ?? employees[0];
    if (!emp || !form.summary.trim()) return;
    const item: RelationLog = {
      id: `rel-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      type: form.type,
      date: new Date().toISOString().slice(0, 10),
      sentiment: form.sentiment,
      summary: form.summary,
      actionOwner: form.actionOwner,
      resolved: form.sentiment === 'Positive',
    };
    onSaveRelations([item, ...relations]);
    setModalOpen(false);
    setForm({ ...form, summary: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Employee Relations &amp; Succession Planning
          </h2>
          <p className="text-xs text-slate-500">
            1:1 pulse logs, workload escalations, and single-point-of-failure succession readiness.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" /> Log 1:1 / Relation Note
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Relations Log */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Employee Relations &amp; Escalation Log
            </h3>
          </div>
          <div className="space-y-3">
            {relations.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-900">
                      {r.employeeName}
                    </span>
                    <span className="text-[11px] text-slate-400 ml-2">
                      {r.type} • {r.date}
                    </span>
                  </div>
                  <Badge
                    tone={
                      r.sentiment === 'Concern'
                        ? 'rose'
                        : r.sentiment === 'Neutral'
                        ? 'amber'
                        : 'emerald'
                    }
                  >
                    {r.sentiment}
                  </Badge>
                </div>
                <p className="text-xs text-slate-700">{r.summary}</p>
                <div className="flex items-center justify-between pt-1 text-[11px]">
                  <span className="text-slate-500">Owner: {r.actionOwner}</span>
                  <button
                    onClick={() => toggleResolved(r.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                      r.resolved
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {r.resolved ? 'Resolved' : 'Mark Resolved'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Succession Matrix */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-rose-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Critical Function Succession Matrix
            </h3>
          </div>
          <div className="space-y-3">
            {successionPlans.map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-xl border border-slate-200 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900">
                    {s.functionName}
                  </h4>
                  <Badge
                    tone={
                      s.riskLevel === 'Critical'
                        ? 'rose'
                        : s.riskLevel === 'Moderate'
                        ? 'amber'
                        : 'emerald'
                    }
                  >
                    {s.riskLevel} Risk
                  </Badge>
                </div>
                <p className="text-xs text-slate-600">
                  <strong>Owner:</strong> {s.criticalOwner} ({s.role})
                </p>
                <p className="text-xs text-indigo-700">
                  <strong>Successor:</strong> {s.primarySuccessor} •{' '}
                  <span className="font-semibold">{s.readiness}</span>
                </p>
                <p className="text-[11px] text-slate-500">{s.notes}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal open={modalOpen} title="Log Employee Relation / 1:1 Note" onClose={() => setModalOpen(false)}>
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
                  {e.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm({ ...form, type: e.target.value as RelationLog['type'] })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                <option value="1:1 Check-in">1:1 Check-in</option>
                <option value="Pulse Survey">Pulse Survey</option>
                <option value="Workload Escalation">Workload Escalation</option>
                <option value="Recognition">Recognition</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Sentiment</label>
              <select
                value={form.sentiment}
                onChange={(e) =>
                  setForm({ ...form, sentiment: e.target.value as RelationLog['sentiment'] })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                <option value="Positive">Positive</option>
                <option value="Neutral">Neutral</option>
                <option value="Concern">Concern</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Summary *</label>
            <textarea
              required
              rows={3}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
              Save Log
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
