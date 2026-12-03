import React, { useState } from 'react';
import { CheckCircle2, Plus, Sparkles } from 'lucide-react';
import type { DailyTask, Employee } from '../../shared/types';
import { Badge, Card, Modal } from './ui';
import { recommendDailyTasks } from '../lib/api';

export function DailyTasksView({
  tasks,
  employees,
  onSaveTasks,
}: {
  tasks: DailyTask[];
  employees: Employee[];
  onSaveTasks: (updated: DailyTask[]) => void;
}) {
  const [loadingAi, setLoadingAi] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: employees[0]?.id ?? '',
    title: '',
    description: '',
    expectedOutput: '',
    priority: 'High' as DailyTask['priority'],
    deadline: new Date().toISOString().slice(0, 10),
    kra: '',
    kpi: '',
  });

  const handleRecommend = async () => {
    setLoadingAi(true);
    try {
      const res = await recommendDailyTasks();
      onSaveTasks(res.dailyTasks);
    } finally {
      setLoadingAi(false);
    }
  };

  const approveTask = (id: string) => {
    onSaveTasks(tasks.map((t) => (t.id === id ? { ...t, approvedByManager: true } : t)));
  };

  const updateStatus = (id: string, status: DailyTask['status']) => {
    onSaveTasks(tasks.map((t) => (t.id === id ? { ...t, status } : t)));
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === form.employeeId) ?? employees[0];
    if (!emp || !form.title.trim()) return;
    const created: DailyTask = {
      id: `dt-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department,
      date: new Date().toISOString().slice(0, 10),
      title: form.title,
      description: form.description || emp.accountability,
      expectedOutput: form.expectedOutput || 'Upload deliverable to Relooka Drive folder',
      priority: form.priority,
      deadline: form.deadline,
      kra: form.kra || emp.role,
      kpi: form.kpi || 'Deliverable Completion',
      source: 'Manual',
      approvedByManager: true,
      status: 'Assigned',
    };
    onSaveTasks([created, ...tasks]);
    setModalOpen(false);
    setForm({ ...form, title: '', description: '', expectedOutput: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            AI-Powered Daily Task Assignment
          </h2>
          <p className="text-xs text-slate-500">
            Role-aligned daily tasks tied to each employee&apos;s verified designation, KRAs, and KPIs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRecommend}
            disabled={loadingAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            {loadingAi ? 'Generating...' : 'AI Recommend Daily Tasks'}
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <Plus className="w-4 h-4" /> Assign Manual Task
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {tasks.map((t) => (
          <Card key={t.id} className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">{t.employeeName}</span>
                  <Badge tone={t.source === 'AI Recommended' ? 'indigo' : 'slate'}>
                    {t.source}
                  </Badge>
                  <Badge tone={t.priority === 'High' ? 'rose' : 'amber'}>{t.priority}</Badge>
                </div>
                <h3 className="text-sm font-bold text-slate-900 mt-1">{t.title}</h3>
              </div>
              <select
                value={t.status}
                onChange={(e) => updateStatus(t.id, e.target.value as DailyTask['status'])}
                className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50"
              >
                <option value="Assigned">Assigned</option>
                <option value="Submitted">Submitted</option>
                <option value="GREEN">GREEN</option>
                <option value="YELLOW">YELLOW</option>
                <option value="RED">RED</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <p className="text-xs text-slate-600">{t.description}</p>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px] space-y-1">
              <p><strong>Expected Output:</strong> {t.expectedOutput}</p>
              <p><strong>KRA / KPI:</strong> {t.kra} • {t.kpi}</p>
              <p><strong>Deadline:</strong> {t.deadline} (Assigned {t.date})</p>
            </div>

            <div className="flex items-center justify-between pt-1">
              {t.approvedByManager ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approved by Manager
                </span>
              ) : (
                <button
                  onClick={() => approveTask(t.id)}
                  className="px-3 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-medium"
                >
                  Approve AI Assignment
                </button>
              )}
              <span className="text-[11px] text-slate-400">{t.department}</span>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={modalOpen} title="Assign Manual Daily Task" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleManualAdd} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Employee</label>
            <select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.role}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Task Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Expected Output</label>
            <input value={form.expectedOutput} onChange={(e) => setForm({ ...form, expectedOutput: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as DailyTask['priority'] })} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Deadline</label>
              <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">Assign Task</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
