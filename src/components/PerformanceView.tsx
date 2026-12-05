import React, { useState } from 'react';
import { AlertCircle, Award, Grid, MessageSquare, Plus, Star } from 'lucide-react';
import type {
  AppraisalRecord,
  DailyDeliverableReport,
  DailyTask,
  DeliverableHelpRequest,
  Employee,
  MonthlyAppraisalScore,
  NineBoxEntry,
  PendingCarryForward,
  QuarterlyFeedback,
  WeeklyDeliverable,
} from '../../shared/types';
import { Badge, Card, Modal, PageHeader, ProgressBar } from './ui';
import { saveNineBoxEntryApi, submitQuarterlyFeedback } from '../lib/api';

function scoreBand(pct: number): { label: 'GREEN' | 'YELLOW' | 'RED'; tone: 'emerald' | 'amber' | 'rose' } {
  if (pct >= 85) return { label: 'GREEN', tone: 'emerald' };
  if (pct >= 50) return { label: 'YELLOW', tone: 'amber' };
  return { label: 'RED', tone: 'rose' };
}

function calcWeightedAppraisal(m: MonthlyAppraisalScore): MonthlyAppraisalScore {
  const r1 = m.weeklyRhythmRating;
  const r2 = m.workstreamDeliverablesRating;
  const r3 = m.teamPanelOutcomesRating;
  const r4 = m.collaborationDocsRating;
  if (!r1 || !r2 || !r3 || !r4) {
    return { ...m, weightedScoreOutOf4: null, scoreOutOf100: null, overallRating: 'Unrated' };
  }
  const weighted = Number((r1 * 0.2 + r2 * 0.4 + r3 * 0.3 + r4 * 0.1).toFixed(2));
  const pct = Math.round((weighted / 4) * 100);
  const overallRating: MonthlyAppraisalScore['overallRating'] =
    pct >= 90 ? 'Exceeds' : pct >= 75 ? 'Meets' : pct >= 50 ? 'Partly meets' : 'Does not meet';
  return { ...m, weightedScoreOutOf4: weighted, scoreOutOf100: pct, overallRating };
}

export function PerformanceView({
  appraisals,
  employees,
  tasks,
  dailyDeliverables = [],
  deliverableHelpRequests = [],
  weeklyDeliverables,
  monthlyAppraisals,
  nineBoxGrid,
  pendingCarryForwards,
  quarterlyFeedbacks,
  onSave,
  onSaveWeeklyDeliverables,
  onSaveMonthlyAppraisals,
  onSaveNineBox,
  onSaveFeedbacks,
}: {
  appraisals: AppraisalRecord[];
  employees: Employee[];
  tasks: DailyTask[];
  dailyDeliverables?: DailyDeliverableReport[];
  deliverableHelpRequests?: DeliverableHelpRequest[];
  weeklyDeliverables: WeeklyDeliverable[];
  monthlyAppraisals: MonthlyAppraisalScore[];
  nineBoxGrid: NineBoxEntry[];
  pendingCarryForwards: PendingCarryForward[];
  quarterlyFeedbacks: QuarterlyFeedback[];
  onSave: (updated: AppraisalRecord[]) => void;
  onSaveWeeklyDeliverables: (updated: WeeklyDeliverable[]) => void;
  onSaveMonthlyAppraisals: (updated: MonthlyAppraisalScore[]) => void;
  onSaveNineBox: (updated: NineBoxEntry[]) => void;
  onSaveFeedbacks: (updated: QuarterlyFeedback[]) => void;
}) {
  const [tab, setTab] = useState<'weekly' | 'deliverables-evidence' | 'milestones' | 'monthly' | 'ninebox' | 'pending' | 'quarterly'>('weekly');
  const [weekFilter, setWeekFilter] = useState<number | 'ALL'>('ALL');
  const [fbOpen, setFbOpen] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbForm, setFbForm] = useState({
    quarter: 'Q4 2026',
    reviewerId: employees[8]?.id ?? employees[0]?.id ?? '',
    employeeId: employees[5]?.id ?? employees[1]?.id ?? '',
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

  const handleNineBoxChange = async (
    entry: NineBoxEntry,
    field: 'performance' | 'potential',
    value: 'Low' | 'Medium' | 'High'
  ) => {
    const updatedEntry = { ...entry, [field]: value };
    const res = await saveNineBoxEntryApi(updatedEntry);
    onSaveNineBox(res.nineBoxGrid);
  };

  const filteredMilestones =
    weekFilter === 'ALL'
      ? weeklyDeliverables
      : weeklyDeliverables.filter((w) => w.week === weekFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Performance Management, CoCreate Appraisals & 9-Box Talent Grid"
        subtitle="Weekly completion bands (85%+ GREEN), 28 KPI-workbook milestones, 20/40/30/10 weighted appraisals, 9-Box Grid, and non-self quarterly reviews."
        actions={
          <button
            onClick={() => {
              setFbError(null);
              setFbOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <Plus className="w-4 h-4" /> Submit Quarterly Feedback
          </button>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['weekly', 'Weekly Scorecards'],
            ['deliverables-evidence', `Daily Deliverables Evidence (${dailyDeliverables.filter((r) => r.status !== 'Draft').length})`],
            ['milestones', `KPI Workbook Milestones (${weeklyDeliverables.length})`],
            ['monthly', 'Monthly Weighted Appraisal'],
            ['ninebox', '9-Box Talent Grid'],
            ['pending', `Pending Carry-Forward (${pendingCarryForwards.length})`],
            ['quarterly', `Quarterly Feedback (${quarterlyFeedbacks.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              tab === id
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: WEEKLY PERFORMANCE SCORECARDS */}
      {tab === 'weekly' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3">Completed (GREEN)</th>
                  <th className="px-4 py-3">Partial (YELLOW)</th>
                  <th className="px-4 py-3">Pending / RED</th>
                  <th className="px-4 py-3">Completion %</th>
                  <th className="px-4 py-3">Band</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((e) => {
                  const empTasks = tasks.filter(
                    (t) => t.employeeId === e.id && t.status !== 'Cancelled' && t.status !== 'NOT_DUE'
                  );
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

      {/* TAB 1b: DAILY DELIVERABLES PERFORMANCE EVIDENCE */}
      {tab === 'deliverables-evidence' && (
        <Card className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 text-xs text-slate-700">
            <strong>Daily Deliverables Evidence Integration:</strong> Report submissions serve as qualitative &amp; evidentiary performance context (not an automatic measure of task completion). Honest &ldquo;Disproved&rdquo; or &ldquo;Still Open&rdquo; research findings are valued equally alongside &ldquo;Proved&rdquo; outcomes.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Submitted Reports</th>
                  <th className="px-4 py-3">Approved</th>
                  <th className="px-4 py-3">Sources &amp; Visuals</th>
                  <th className="px-4 py-3">Hypotheses Verdict Mix</th>
                  <th className="px-4 py-3">Open Help Asks</th>
                  <th className="px-4 py-3">Latest Conclusion &amp; Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((e) => {
                  const empReps = dailyDeliverables.filter((r) => r.employeeId === e.id && r.status !== 'Draft');
                  const approved = empReps.filter((r) => r.status === 'Approved').length;
                  const evidenceCount = empReps.reduce(
                    (sum, r) =>
                      sum +
                      r.sections.section03DataAndSources.sources.length +
                      r.sections.section03DataAndSources.visuals.length,
                    0
                  );
                  const verdicts = empReps.map((r) => r.sections.section05Arguments.verdict).filter(Boolean);
                  const openHelp = deliverableHelpRequests.filter(
                    (h) => h.requesterId === e.id && h.status !== 'Resolved'
                  ).length;
                  const latest = empReps[0];
                  return (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{e.name}</p>
                        <p className="text-[11px] text-slate-500">{e.role}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold">{empReps.length}</td>
                      <td className="px-4 py-3 text-emerald-700 font-semibold">{approved}</td>
                      <td className="px-4 py-3">{evidenceCount}</td>
                      <td className="px-4 py-3">{verdicts.join(', ') || '—'}</td>
                      <td className="px-4 py-3">{openHelp}</td>
                      <td className="px-4 py-3 max-w-xs truncate text-slate-600">
                        {latest
                          ? latest.sections.section04Conclusion.plainText || latest.sections.section04Conclusion.findingsIndication
                          : 'No submissions yet'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 2: WEEKLY DELIVERABLES FROM RELOOKA - KPI.XLSX */}
      {tab === 'milestones' && (
        <Card className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div className="text-xs text-slate-700">
              <strong>Relooka - KPI.xlsx (Weekly Deliverables)</strong> — Sunday review cadence; work not in central folder counts as not delivered.
            </div>
            <select
              value={String(weekFilter)}
              onChange={(e) => setWeekFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Weeks (1–6)</option>
              {[1, 2, 3, 4, 5, 6].map((w) => (
                <option key={w} value={w}>Week {w}</option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Wk / Due</th>
                  <th className="px-4 py-3">Milestone</th>
                  <th className="px-4 py-3">Owner(s)</th>
                  <th className="px-4 py-3">Deliverable / Acceptance Evidence</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMilestones.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-bold">W{m.week}</span>
                      <p className="text-[11px] text-slate-500">{m.dueDate}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{m.milestone}</td>
                    <td className="px-4 py-3 text-slate-600">{m.owners}</td>
                    <td className="px-4 py-3 text-slate-700 max-w-md">{m.deliverable}</td>
                    <td className="px-4 py-3">
                      <select
                        value={m.status}
                        onChange={(e) =>
                          onSaveWeeklyDeliverables(
                            weeklyDeliverables.map((x) =>
                              x.id === m.id ? { ...x, status: e.target.value as WeeklyDeliverable['status'] } : x
                            )
                          )
                        }
                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="Not Started">Not Started</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Delayed">Delayed</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 3: MONTHLY WEIGHTED APPRAISAL (20% / 40% / 30% / 10%) */}
      {tab === 'monthly' && (
        <div className="space-y-5">
          <Card className="p-4 bg-indigo-50/50 border-indigo-200 text-xs text-indigo-950">
            <strong>Source Pack Evaluation Weights:</strong> Weekly operating rhythm (20%) • Individual workstream deliverables (40%) • Team outcomes at Review Panels (30%) • Collaboration &amp; documentation (10%). Operational numeric mapping: <code>4 = Exceeds, 3 = Meets, 2 = Partly meets, 1 = Does not meet</code>. Ayan Panja is tracked separately outside the 6-member CoCreate rating.
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {monthlyAppraisals.map((m) => (
              <Card key={m.id} className="p-5 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{m.employeeName}</h3>
                      {!m.inCoCreateSixMemberGroup && (
                        <Badge tone="slate">Outside 6-Member Rating</Badge>
                      )}
                    </div>
                    <p className="text-slate-500">{m.workstream} • {m.reviewMonth}</p>
                  </div>
                  <Badge
                    tone={
                      m.overallRating === 'Exceeds'
                        ? 'emerald'
                        : m.overallRating === 'Meets'
                        ? 'indigo'
                        : m.overallRating === 'Partly meets'
                        ? 'amber'
                        : m.overallRating === 'Does not meet'
                        ? 'rose'
                        : 'slate'
                    }
                  >
                    {m.scoreOutOf100 !== null ? `${m.scoreOutOf100}/100 (${m.overallRating})` : 'Unrated'}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['weeklyRhythmRating', 'Rhythm 20%'],
                      ['workstreamDeliverablesRating', 'Deliverables 40%'],
                      ['teamPanelOutcomesRating', 'Panels 30%'],
                      ['collaborationDocsRating', 'Collab/Docs 10%'],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">{label}</label>
                      <select
                        value={m[field] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value ? (Number(e.target.value) as 1 | 2 | 3 | 4) : null;
                          onSaveMonthlyAppraisals(
                            monthlyAppraisals.map((x) =>
                              x.id === m.id ? calcWeightedAppraisal({ ...x, [field]: val }) : x
                            )
                          );
                        }}
                        className="w-full px-1.5 py-1 rounded border border-slate-200 bg-white text-xs"
                      >
                        <option value="">—</option>
                        <option value="4">4 - Exceeds</option>
                        <option value="3">3 - Meets</option>
                        <option value="2">2 - Partly meets</option>
                        <option value="1">1 - Does not meet</option>
                      </select>
                    </div>
                  ))}
                </div>

                <p className="text-slate-700"><strong>Evidence:</strong> {m.evidenceRationale}</p>
                <p className="text-slate-600"><strong>Next Month Priority:</strong> {m.nextMonthCommitment}</p>
              </Card>
            ))}
          </div>

          {/* Existing Appraisal Records */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {appraisals.map((a) => (
              <Card key={a.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900">{a.employeeName}</h4>
                    <p className="text-[11px] text-slate-500">{a.cycle} • Reviewer: {a.reviewer}</p>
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
                    className="px-2 py-1 rounded border border-slate-200 bg-slate-50"
                  >
                    <option value="Pending Self-Review">Pending Self-Review</option>
                    <option value="Manager Review">Manager Review</option>
                    <option value="Calibrated">Calibrated</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <p className="text-slate-700"><strong>Strengths:</strong> {a.strengths}</p>
                <p className="text-slate-600"><strong>Growth Focus:</strong> {a.growthAreas}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: 9-BOX TALENT GRID */}
      {tab === 'ninebox' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(['High', 'Medium', 'Low'] as const).map((pot) =>
              (['Low', 'Medium', 'High'] as const).map((perf) => {
                const cellEmps = nineBoxGrid.filter((n) => n.potential === pot && n.performance === perf);
                const cellLabel =
                  pot === 'High' && perf === 'High'
                    ? 'Future Leaders / Stars'
                    : pot === 'High' && perf === 'Medium'
                    ? 'High Potential'
                    : perf === 'High'
                    ? 'Consistent Performer'
                    : pot === 'Low' && perf === 'Low'
                    ? 'Needs Immediate Support'
                    : 'Core / Developing';
                return (
                  <Card
                    key={`${pot}-${perf}`}
                    className={`p-4 space-y-2 ${
                      pot === 'High' && perf === 'High'
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : pot === 'Low' && perf === 'Low'
                        ? 'bg-rose-50/50 border-rose-200'
                        : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-900">
                        Perf: {perf} / Pot: {pot}
                      </span>
                      <Badge tone="slate">{cellEmps.length}</Badge>
                    </div>
                    <p className="text-[11px] font-medium text-indigo-700">{cellLabel}</p>
                    <div className="space-y-1.5 pt-1">
                      {cellEmps.map((ce) => (
                        <div key={ce.employeeId} className="p-2 rounded-lg bg-white border border-slate-200 text-xs">
                          <p className="font-semibold text-slate-900">{ce.employeeName}</p>
                          <p className="text-[10px] text-slate-500">{ce.role}</p>
                        </div>
                      ))}
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Grid className="w-4 h-4 text-indigo-600" />
              Calibrate Employee 9-Box Placement
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Performance</th>
                    <th className="px-4 py-3">Potential</th>
                    <th className="px-4 py-3">Evidence Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {nineBoxGrid.map((n) => (
                    <tr key={n.employeeId}>
                      <td className="px-4 py-3 font-semibold">{n.employeeName}</td>
                      <td className="px-4 py-3">
                        <select
                          value={n.performance}
                          onChange={(e) =>
                            handleNineBoxChange(n, 'performance', e.target.value as 'Low' | 'Medium' | 'High')
                          }
                          className="px-2 py-1 rounded border border-slate-200 bg-white"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={n.potential}
                          onChange={(e) =>
                            handleNineBoxChange(n, 'potential', e.target.value as 'Low' | 'Medium' | 'High')
                          }
                          className="px-2 py-1 rounded border border-slate-200 bg-white"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{n.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: PENDING CARRY-FORWARDS */}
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

      {/* TAB 6: QUARTERLY FEEDBACK */}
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
              {f.employeeResponse && (
                <p className="text-indigo-700"><strong>Employee Response:</strong> {f.employeeResponse}</p>
              )}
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
