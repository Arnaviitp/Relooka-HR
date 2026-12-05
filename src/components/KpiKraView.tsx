import React, { useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck, Sparkles, Target } from 'lucide-react';
import type { DailyDeliverableReport, Employee, KpiKraItem } from '../../shared/types';
import { Badge, Card, Modal, PageHeader, ProgressBar } from './ui';
import { recommendKpiApi } from '../lib/api';

export function KpiKraView({
  kpis,
  employees,
  dailyDeliverables = [],
  onSave,
}: {
  kpis: KpiKraItem[];
  employees: Employee[];
  dailyDeliverables?: DailyDeliverableReport[];
  onSave: (updated: KpiKraItem[]) => void;
}) {
  const [filterEmp, setFilterEmp] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: employees[0]?.id ?? '',
    kraTitle: '',
    kpiMetric: '',
    target: 100,
    current: 0,
    unit: '%',
    weightPercent: 30,
    dueDate: '2026-12-31',
    antiGamingGuardrail: '',
  });

  const filtered = kpis.filter((k) => {
    if (filterEmp !== 'ALL' && k.employeeId !== filterEmp) return false;
    if (filterStatus !== 'ALL' && k.status !== filterStatus) return false;
    return true;
  });

  const updateCurrent = (id: string, val: number) => {
    const next = kpis.map((k) => {
      if (k.id !== id) return k;
      const ratio = k.target === 0 ? (val === 0 ? 1 : 0) : val / k.target;
      const status: KpiKraItem['status'] =
        ratio >= 1 ? 'Achieved' : ratio >= 0.75 ? 'On Track' : ratio >= 0.5 ? 'At Risk' : 'Behind';
      return {
        ...k,
        current: val,
        status,
        lastUpdated: new Date().toISOString().slice(0, 10),
      };
    });
    onSave(next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === form.employeeId) ?? employees[0];
    if (!emp || !form.kraTitle.trim() || !form.kpiMetric.trim()) return;
    const item: KpiKraItem = {
      id: `kpi-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      role: emp.role,
      kraTitle: form.kraTitle,
      kpiMetric: form.kpiMetric,
      target: Number(form.target),
      current: Number(form.current),
      unit: form.unit,
      weightPercent: Number(form.weightPercent),
      dueDate: form.dueDate,
      antiGamingGuardrail:
        form.antiGamingGuardrail || 'Verify quality & outcome impact, not vanity volume.',
      status: 'On Track',
      lastUpdated: new Date().toISOString().slice(0, 10),
    };
    onSave([item, ...kpis]);
    setModalOpen(false);
    setForm({
      ...form,
      kraTitle: '',
      kpiMetric: '',
      antiGamingGuardrail: '',
    });
  };

  const approveKpi = (id: string) => {
    onSave(kpis.map((k) => (k.id === id ? { ...k, approvedByManager: true } : k)));
  };

  const handleSuggestAiKpi = async () => {
    const empId = filterEmp !== 'ALL' ? filterEmp : employees[0]?.id;
    if (!empId) return;
    const res = await recommendKpiApi(empId);
    onSave(res.kpis);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="KPI & KRA Tracker"
        subtitle="Role scorecards with anti-gaming guardrails, live target-vs-actual tracking, and manager-approved AI KPI suggestions."
        actions={
          <>
            <select
              value={filterEmp}
              onChange={(e) => setFilterEmp(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Employees ({employees.length})</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Achieved">Achieved</option>
              <option value="On Track">On Track</option>
              <option value="At Risk">At Risk</option>
              <option value="Behind">Behind</option>
            </select>
            <button
              onClick={handleSuggestAiKpi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" /> AI Suggest KPI
            </button>
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              <Plus className="w-4 h-4" /> Add KPI / KRA
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((k) => {
          const pct =
            k.target === 0
              ? k.current === 0
                ? 100
                : 35
              : Math.min(100, Math.round((k.current / k.target) * 100));
          const tone =
            k.status === 'Achieved'
              ? 'emerald'
              : k.status === 'On Track'
              ? 'indigo'
              : k.status === 'At Risk'
              ? 'amber'
              : 'rose';
          return (
            <Card key={k.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      {k.employeeName}
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      ({k.weightPercent}% weight)
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{k.role}</p>
                </div>
                <Badge tone={tone}>{k.status}</Badge>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  KRA: {k.kraTitle}
                </p>
                <p className="text-xs font-semibold text-slate-800 mt-0.5">
                  KPI: {k.kpiMetric}
                </p>
                {(() => {
                  const linkedCount = dailyDeliverables.filter(
                    (r) => r.status !== 'Draft' && (r.linkedKpiId === k.id || (r.employeeId === k.employeeId && r.linkedKraTitle === k.kraTitle))
                  ).length;
                  return linkedCount > 0 ? (
                    <p className="text-[11px] text-indigo-700 mt-1 font-medium">
                      Linked Daily Deliverable Evidence: {linkedCount} report(s)
                    </p>
                  ) : null;
                })()}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    Actual: <strong>{k.current}</strong> / Target:{' '}
                    <strong>
                      {k.target} {k.unit}
                    </strong>
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span>Update:</span>
                    <input
                      type="number"
                      aria-label={`Update actual for ${k.employeeName} ${k.kpiMetric}`}
                      value={k.current}
                      onChange={(e) => updateCurrent(k.id, Number(e.target.value))}
                      className="w-20 px-2 py-1 text-xs border border-slate-200 rounded-md text-right text-slate-800 font-medium"
                    />
                  </label>
                </div>
                <ProgressBar value={pct} tone={tone} />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Guardrail:</strong> {k.antiGamingGuardrail}
                  </span>
                </div>
                {k.approvedByManager === false ? (
                  <button
                    onClick={() => approveKpi(k.id)}
                    className="px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-medium shrink-0"
                  >
                    Approve AI KPI
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Official
                  </span>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={modalOpen} title="Add Employee KPI & KRA" onClose={() => setModalOpen(false)}>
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
          <div>
            <label className="block font-medium text-slate-700 mb-1">KRA Title *</label>
            <input
              required
              value={form.kraTitle}
              onChange={(e) => setForm({ ...form, kraTitle: e.target.value })}
              placeholder="e.g. Marketplace Supply Growth"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">KPI Metric *</label>
            <input
              required
              value={form.kpiMetric}
              onChange={(e) => setForm({ ...form, kpiMetric: e.target.value })}
              placeholder="e.g. Verified Wardrobe Listings"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Target</label>
              <input
                type="number"
                value={form.target}
                onChange={(e) => setForm({ ...form, target: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Current</label>
              <input
                type="number"
                value={form.current}
                onChange={(e) => setForm({ ...form, current: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unit</label>
              <input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Anti-Gaming Guardrail
            </label>
            <input
              value={form.antiGamingGuardrail}
              onChange={(e) => setForm({ ...form, antiGamingGuardrail: e.target.value })}
              placeholder="e.g. Quality & return rate must stay below 2%"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium"
            >
              Save KPI
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
