import React, { useState } from 'react';
import { AlertCircle, Award, MessageSquare, Plus, Star } from 'lucide-react';
import type {
  AppraisalRecord,
  DailyTask,
  Employee,
  PendingCarryForward,
  QuarterlyFeedback,
} from '../../shared/types';
import { Badge, Card, Modal, ProgressBar } from './ui';
import { submitQuarterlyFeedback } from '../lib/api';

function scoreBand(pct: number): { label: 'GREEN' | 'YELLOW' | 'RED'; tone: 'emerald' | 'amber' | 'rose' } {
  if (pct >= 85) return { label: 'GREEN', tone: 'emerald' };
  if (pct >= 50) return { label: 'YELLOW', tone: 'amber' };
  return { label: 'RED', tone: 'rose' };
}

export function PerformanceView({
  appraisals,
  employees,
  tasks,
  pendingCarryForwards,
  quarterlyFeedbacks,
  onSave,
  onSaveFeedbacks,
}: {
  appraisals: AppraisalRecord[];
  employees: Employee[];
  tasks: DailyTask[];
  pendingCarryForwards: PendingCarryForward[];
  quarterlyFeedbacks: QuarterlyFeedback[];
  onSave: (updated: AppraisalRecord[]) => void;
  onSaveFeedbacks: (updated: QuarterlyFeedback[]) => void;
}) {
  const [tab, setTab] = useState<'weekly' | 'appraisals' | 'pending' | 'quarterly'>('weekly');
  const [fbOpen, setFbOpen] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbForm, setFbForm] = useState({
    quarter: 'Q4 2026',
    reviewerId: employees[6]?.id ?? employees[0]?.id ?? '',
    employeeId: employees[7]?.id ?? employees[1]?.id ?? '',
    overallPerformance: 4,
    qualityOfWork: 4,
    consistency: 4,
    ownership: 4,
    communication: 4,
    teamCollaboration: 4,
    problemSolving: 4,
    reliability: 4,
    initiative: 4,
    areasForImprovement: '',
    specificExamples: '',
    recommendations: '',
    confidential: false,
  });

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbError(null);
    const rev = employees.find((x) => x.id === fbForm.reviewerId);
    const emp = employees.find((x) => x.id === fbForm.employeeId);
    if (!rev || !emp) return;
    try {
      const res = await submitQuarterlyFeedback({
        ...fbForm,
        reviewerName: rev.name,
        employeeName: emp.name,
      });
      onSaveFeedbacks(res.quarterlyFeedbacks);
      setFbOpen(false);
    } catch (err) {
      setFbError(err instanceof Error ? err.message : 'Failed to submit feedback');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Employee Performance, Carry-Forward &amp; Quarterly Feedback
          </h2>
          <p className="text-xs text-slate-500">
            Weekly &amp; monthly scoring (85%+ GREEN, 50–84% YELLOW, &lt;50% RED), pending carry-forwards, and non-self quarterly reviews.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            {(
              [
                ['weekly', 'Weekly Scorecards'],
                ['appraisals', 'Monthly Appraisals'],
                ['pending', `Pending (${pendingCarryForwards.length})`],
                ['quarterly', `Quarterly (${quarterlyFeedbacks.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-md font-medium ${
                  tab === id ? 'bg-indigo-600 text-white' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setFbError(null);
              setFbOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <Plus className="w-4 h-4" /> Submit Quarterly Feedback
          </button>
        </div>
      </div>

      {tab === 'weekly' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Due Tasks</th>
                  <th className="px-4 py-3">Completed (GREEN)</th>
                  <th className="px-4 py-3">Partial (YELLOW)</th>
                  <th className="px-4 py-3">Pending / RED</th>
                  <th className="px-4 py-3">Completion %</th>
                  <th className="px-4 py-3">Band</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((e) => {
                  const empTasks = tasks.filter((t) => t.employeeId === e.id && t.status !== 'Cancelled');
                  const apr = appraisals.find((a) => a.employeeId === e.id);
                  const completed = empTasks.filter((t) => t.status === 'GREEN').length;
                  const partial = empTasks.filter((t) => t.status === 'YELLOW').length;
                  const pending = empTasks.length - completed - partial;
                  const pct =
                    empTasks.length > 0
                      ? Math.round((completed / empTasks.length) * 100)
                      : apr?.commitmentReliability ?? 0;
                  const band = scoreBand(pct);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{e.name}</p>
                        <p className="text-[11px] text-slate-500">{e.role}</p>
                      </td>
                      <td className="px-4 py-3 font-medium">{empTasks.length || '—'}</td>
                      <td className="px-4 py-3 text-emerald-700 font-semibold">{completed}</td>
                      <td className="px-4 py-3 text-amber-700 font-semibold">{partial}</td>
                      <td className="px-4 py-3 text-rose-700 font-semibold">{pending}</td>
                      <td className="px-4 py-3 w-36">
                        <div className="flex items-center gap-2">
                          <ProgressBar value={pct} tone={band.tone} />
                          <span className="font-bold">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3"><Badge tone={band.tone}>{band.label}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'appraisals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {appraisals.map((a) => (
            <Card key={a.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{a.employeeName}</h3>
                  <p className="text-xs text-slate-500">{a.role} • Reviewer: {a.reviewer}</p>
                </div>
                <select
                  value={a.status}
                  onChange={(e) =>
                    onSave(
                      appraisals.map((x) =>
                        x.id === a.id ? { ...x, status: e.target.value as AppraisalRecord['status'] } : x
                      )
                    )
                  }
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50"
                >
                  <option value="Pending Self-Review">Pending Self-Review</option>
                  <option value="Manager Review">Manager Review</option>
                  <option value="Calibrated">Calibrated</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-slate-50">
                  <span className="text-[10px] text-slate-400">Self / 4</span>
                  <p className="font-bold flex items-center justify-center gap-1"><Star className="w-3 h-3 text-amber-500" />{a.selfRating}</p>
                </div>
                <div className="p-2 rounded-lg bg-indigo-50">
                  <span className="text-[10px] text-indigo-500">Manager / 4</span>
                  <p className="font-bold text-indigo-700">{a.managerRating}</p>
                </div>
                <div className="p-2 rounded-lg bg-emerald-50">
                  <span className="text-[10px] text-emerald-600">Path</span>
                  <p className="font-bold text-emerald-700">{a.growthPath}</p>
                </div>
              </div>
              <p className="text-xs text-slate-700"><strong>Strengths:</strong> {a.strengths}</p>
              <p className="text-xs text-slate-700"><strong>Growth Focus:</strong> {a.growthAreas}</p>
              <div className="text-[11px] text-slate-400 flex items-center gap-1 pt-1 border-t border-slate-100">
                <Award className="w-3.5 h-3.5 text-indigo-500" /> {a.cycle}
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'pending' && (
        <div className="space-y-3">
          {pendingCarryForwards.map((p) => (
            <Card key={p.id} className="p-4 flex flex-wrap items-start justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge tone="amber">{p.week}</Badge>
                  <span className="font-bold text-slate-900">{p.employeeName}</span>
                  <span className="text-slate-400">Original Due: {p.originalDeadline}</span>
                </div>
                <p className="font-semibold text-slate-800">{p.pendingTask}</p>
                <p className="text-slate-600"><strong>Delay Reason:</strong> {p.reasonForDelay}</p>
                <p className="text-slate-500">Reviewer: {p.assignedReviewer} • {p.followUpComments}</p>
              </div>
              <div className="text-right">
                <Badge tone={p.currentStatus === 'Resolved' ? 'emerald' : 'rose'}>{p.currentStatus}</Badge>
                <p className="text-[11px] text-slate-500 mt-1">Revised: {p.revisedDeadline}</p>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'quarterly' && (
        <div className="space-y-4">
          {quarterlyFeedbacks.map((f) => (
            <Card key={f.id} className="p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-indigo-600" />
                  {f.employeeName} — {f.quarter}
                </span>
                <Badge tone="indigo">Reviewer: {f.reviewerName} ({f.date})</Badge>
              </div>
              <p className="text-slate-700"><strong>Evidence / Examples:</strong> {f.specificExamples}</p>
              <p className="text-slate-700"><strong>Areas for Improvement:</strong> {f.areasForImprovement}</p>
              <p className="text-slate-700"><strong>Next Quarter Recommendations:</strong> {f.recommendations}</p>
            </Card>
          ))}
        </div>
      )}

      <Modal open={fbOpen} title="Submit Quarterly Feedback (No Self-Review)" onClose={() => setFbOpen(false)}>
        <form onSubmit={handleSubmitFeedback} className="space-y-3 text-xs">
          {fbError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {fbError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Reviewer (Manager/Lead)</label>
              <select value={fbForm.reviewerId} onChange={(e) => setFbForm({ ...fbForm, reviewerId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Employee Being Reviewed</label>
              <select value={fbForm.employeeId} onChange={(e) => setFbForm({ ...fbForm, employeeId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Overall (1-5)</label>
              <input type="number" min="1" max="5" value={fbForm.overallPerformance} onChange={(e) => setFbForm({ ...fbForm, overallPerformance: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Quality (1-5)</label>
              <input type="number" min="1" max="5" value={fbForm.qualityOfWork} onChange={(e) => setFbForm({ ...fbForm, qualityOfWork: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Reliability (1-5)</label>
              <input type="number" min="1" max="5" value={fbForm.reliability} onChange={(e) => setFbForm({ ...fbForm, reliability: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Verifiable Examples *</label>
            <textarea required rows={2} value={fbForm.specificExamples} onChange={(e) => setFbForm({ ...fbForm, specificExamples: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Areas for Improvement *</label>
            <input required value={fbForm.areasForImprovement} onChange={(e) => setFbForm({ ...fbForm, areasForImprovement: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFbOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">Submit Review</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
