import React, { useState } from 'react';
import {
  FileText,
  Plus,
  CheckSquare,
  Square,
  Calendar,
  UserCheck,
  Briefcase,
} from 'lucide-react';
import type { AssetAccessItem, OnboardingCharter } from '../../shared/types';
import { Badge, Card, Modal, ProgressBar } from './ui';

export function OnboardingView({
  charters,
  assets,
  onSave,
  onSaveAssets,
}: {
  charters: OnboardingCharter[];
  assets: AssetAccessItem[];
  onSave: (updated: OnboardingCharter[]) => void;
  onSaveAssets: (updated: AssetAccessItem[]) => void;
}) {
  const [viewTab, setViewTab] = useState<'charters' | 'assets'>('charters');
  const [selectedId, setSelectedId] = useState<string>(charters[0]?.id ?? '');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeName: '',
    role: '',
    department: 'Marketing & Growth',
    workMode: 'Remote' as 'Remote' | 'Hybrid' | 'On-site',
    duration: '6-9 months',
    compensationModel: 'Pro-Bono (Performance-based growth path)',
    reportingLead: 'Shubham Kumar',
    startDate: new Date().toISOString().slice(0, 10),
    charterMission: '',
    decisionRights: '',
    thirtyDayGoal: '',
    sixtyDayGoal: '',
    ninetyDayGoal: '',
  });

  const selected = charters.find((c) => c.id === selectedId) ?? charters[0];

  const toggleChecklist = (charterId: string, itemId: string) => {
    const next = charters.map((c) => {
      if (c.id !== charterId) return c;
      const checklist = c.checklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item
      );
      const allDone = checklist.every((i) => i.done);
      return {
        ...c,
        checklist,
        status: allDone ? ('Completed' as const) : c.status,
      };
    });
    onSave(next);
  };

  const updateStatus = (charterId: string, status: OnboardingCharter['status']) => {
    onSave(charters.map((c) => (c.id === charterId ? { ...c, status } : c)));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.employeeName.trim() || !form.role.trim()) return;
    const created: OnboardingCharter = {
      id: `onb-${Date.now()}`,
      ...form,
      status: 'Draft',
      charterMission:
        form.charterMission ||
        `Own key deliverables for ${form.role} aligned with Relooka's pre-launch pilot goals.`,
      decisionRights:
        form.decisionRights ||
        `Responsible for day-to-day execution; Approval: ${form.reportingLead}.`,
      thirtyDayGoal: form.thirtyDayGoal || 'Complete onboarding, tool access, and first deliverable.',
      sixtyDayGoal: form.sixtyDayGoal || 'Operate weekly KPI cadence independently.',
      ninetyDayGoal: form.ninetyDayGoal || 'Deliver measurable pilot milestone & document SOPs.',
      checklist: [
        { id: 'c1', label: 'Send Calendar Invite & Welcome Email', category: 'Admin', done: true },
        { id: 'c2', label: 'Onboarding Charter Form Signed', category: 'Legal & Charter', done: false },
        { id: 'c3', label: 'NDA & IP Assignment Acknowledged', category: 'Legal & Charter', done: false },
        { id: 'c4', label: 'Provision Workspace & Tool Access', category: 'IT Access', done: false },
        { id: 'c5', label: 'Dispatch Official Relooka Merchandise Kit', category: 'Onboarding Kit', done: false },
        { id: 'c6', label: '30-60-90 Day Goal Alignment', category: 'Role Alignment', done: false },
      ],
    };
    const next = [created, ...charters];
    onSave(next);
    setSelectedId(created.id);
    setModalOpen(false);
    setForm({
      employeeName: '',
      role: '',
      department: 'Marketing & Growth',
      workMode: 'Remote',
      duration: '6-9 months',
      compensationModel: 'Pro-Bono (Performance-based growth path)',
      reportingLead: 'Shubham Kumar',
      startDate: new Date().toISOString().slice(0, 10),
      charterMission: '',
      decisionRights: '',
      thirtyDayGoal: '',
      sixtyDayGoal: '',
      ninetyDayGoal: '',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Onboarding Charter Form &amp; Kit Tracker
          </h2>
          <p className="text-xs text-slate-500">
            Standardized charter creation, 30-60-90 day goals, NDA/IP sign-off, and official merchandise dispatch.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              onClick={() => setViewTab('charters')}
              className={`px-3 py-1.5 rounded-md font-medium ${viewTab === 'charters' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
            >
              Charters ({charters.length})
            </button>
            <button
              onClick={() => setViewTab('assets')}
              className={`px-3 py-1.5 rounded-md font-medium ${viewTab === 'assets' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
            >
              Day-1 Asset &amp; Access Register ({assets.length})
            </button>
          </div>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-xs"
          >
            <Plus className="w-4 h-4" /> New Onboarding Charter
          </button>
        </div>
      </div>

      {viewTab === 'assets' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Asset / Access Item</th>
                  <th className="px-4 py-3">Identifier (No Secrets)</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Return / Revoke Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assets.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{a.employeeName}</td>
                    <td className="px-4 py-3"><Badge tone="indigo">{a.category}</Badge></td>
                    <td className="px-4 py-3">{a.assetName}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{a.identifier}</td>
                    <td className="px-4 py-3">{a.responsiblePerson}</td>
                    <td className="px-4 py-3">
                      <select
                        value={a.returnStatus}
                        onChange={(e) =>
                          onSaveAssets(
                            assets.map((x) =>
                              x.id === a.id ? { ...x, returnStatus: e.target.value as AssetAccessItem['returnStatus'] } : x
                            )
                          )
                        }
                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="Assigned">Assigned</option>
                        <option value="Returned">Returned</option>
                        <option value="Revoked">Revoked</option>
                        <option value="Pending">Pending</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left list */}
        <div className="lg:col-span-4 space-y-3">
          {charters.map((c) => {
            const done = c.checklist.filter((i) => i.done).length;
            const pct = Math.round((done / Math.max(1, c.checklist.length)) * 100);
            const active = selected?.id === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left p-4 rounded-xl border transition-all ${
                  active
                    ? 'bg-indigo-50/60 border-indigo-300 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-slate-900">
                    {c.employeeName}
                  </span>
                  <Badge
                    tone={
                      c.status === 'Completed'
                        ? 'emerald'
                        : c.status === 'Pending Signature'
                        ? 'amber'
                        : c.status === 'Active'
                        ? 'indigo'
                        : 'slate'
                    }
                  >
                    {c.status}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 mb-2">{c.role}</p>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                  <span>{c.workMode} • {c.duration}</span>
                  <span>{done}/{c.checklist.length} steps</span>
                </div>
                <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'indigo'} />
              </button>
            );
          })}
        </div>

        {/* Right detail charter */}
        {selected && (
          <Card className="lg:col-span-8 p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    {selected.employeeName} — Onboarding Charter
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {selected.role} • {selected.department}
                </p>
              </div>
              <select
                value={selected.status}
                onChange={(e) =>
                  updateStatus(selected.id, e.target.value as OnboardingCharter['status'])
                }
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Draft">Draft</option>
                <option value="Pending Signature">Pending Signature</option>
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="Discontinued / Withdrawn">Discontinued / Withdrawn</option>
              </select>
            </div>

            {/* Meta Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50">
                <span className="text-slate-400 flex items-center gap-1 text-[11px]">
                  <Briefcase className="w-3 h-3" /> Engagement
                </span>
                <p className="font-semibold text-slate-800 mt-1">
                  {selected.workMode} • {selected.duration}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <span className="text-slate-400 flex items-center gap-1 text-[11px]">
                  <UserCheck className="w-3 h-3" /> Reporting Lead
                </span>
                <p className="font-semibold text-slate-800 mt-1">
                  {selected.reportingLead}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <span className="text-slate-400 flex items-center gap-1 text-[11px]">
                  <Calendar className="w-3 h-3" /> Start Date
                </span>
                <p className="font-semibold text-slate-800 mt-1">
                  {selected.startDate}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50">
                <span className="text-slate-400 text-[11px]">Compensation</span>
                <p className="font-semibold text-slate-800 mt-1 truncate" title={selected.compensationModel}>
                  {selected.compensationModel}
                </p>
              </div>
            </div>

            {/* Mission & Decision Rights */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Role Mission &amp; Purpose
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {selected.charterMission}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Decision Rights &amp; RACI
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {selected.decisionRights}
                </p>
              </div>
            </div>

            {/* 30-60-90 */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                30 / 60 / 90-Day Charter Milestones
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100">
                  <span className="text-[11px] font-bold text-indigo-700">DAY 30</span>
                  <p className="text-xs text-slate-700 mt-1">{selected.thirtyDayGoal}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-sky-50/50 border border-sky-100">
                  <span className="text-[11px] font-bold text-sky-700">DAY 60</span>
                  <p className="text-xs text-slate-700 mt-1">{selected.sixtyDayGoal}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-100">
                  <span className="text-[11px] font-bold text-emerald-700">DAY 90</span>
                  <p className="text-xs text-slate-700 mt-1">{selected.ninetyDayGoal}</p>
                </div>
              </div>
            </div>

            {/* Interactive Checklist */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                Onboarding &amp; Merchandise Checklist
              </h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {selected.checklist.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => toggleChecklist(selected.id, item.id)}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {item.done ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-300 shrink-0" />
                      )}
                      <span
                        className={`text-xs ${
                          item.done ? 'line-through text-slate-400' : 'text-slate-800 font-medium'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    {item.category && <Badge tone="slate">{item.category}</Badge>}
                  </button>
                ))}
              </div>
            </div>

            {selected.statusHistory && selected.statusHistory.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Preserved Status History
                </h4>
                <div className="space-y-2">
                  {selected.statusHistory.map((h, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-rose-50/60 border border-rose-100 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-rose-900">{h.status}</span>
                        <span className="text-[11px] text-rose-700">{h.date} • {h.updatedBy}</span>
                      </div>
                      <p className="text-slate-700 mt-1">{h.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}
      </div>
      )}

      {/* Create Charter Modal */}
      <Modal
        open={modalOpen}
        title="Create Onboarding Charter"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Employee / Contributor Name *
              </label>
              <input
                required
                value={form.employeeName}
                onChange={(e) => setForm({ ...form, employeeName: e.target.value })}
                placeholder="e.g. Kamini"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Role *</label>
              <input
                required
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder="e.g. QA Tester"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Work Mode</label>
              <select
                value={form.workMode}
                onChange={(e) =>
                  setForm({ ...form, workMode: e.target.value as 'Remote' | 'Hybrid' | 'On-site' })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Duration</label>
              <input
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Reporting Lead</label>
              <input
                value={form.reportingLead}
                onChange={(e) => setForm({ ...form, reportingLead: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Compensation / Engagement Model
            </label>
            <input
              value={form.compensationModel}
              onChange={(e) => setForm({ ...form, compensationModel: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Role Mission</label>
            <textarea
              rows={2}
              value={form.charterMission}
              onChange={(e) => setForm({ ...form, charterMission: e.target.value })}
              placeholder="Core accountability & outcome..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={form.thirtyDayGoal}
              onChange={(e) => setForm({ ...form, thirtyDayGoal: e.target.value })}
              placeholder="30-day goal"
              className="px-2.5 py-2 border border-slate-200 rounded-lg"
            />
            <input
              value={form.sixtyDayGoal}
              onChange={(e) => setForm({ ...form, sixtyDayGoal: e.target.value })}
              placeholder="60-day goal"
              className="px-2.5 py-2 border border-slate-200 rounded-lg"
            />
            <input
              value={form.ninetyDayGoal}
              onChange={(e) => setForm({ ...form, ninetyDayGoal: e.target.value })}
              placeholder="90-day goal"
              className="px-2.5 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium"
            >
              Create Charter
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
