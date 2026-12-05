import React from 'react';
import {
  Users,
  Target,
  UserPlus,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import type { HrDatabase, ModuleId } from '../../shared/types';
import { Badge, Card, ProgressBar, StatCard } from './ui';

export function OverviewView({
  db,
  onNavigate,
  onOpenAgent,
}: {
  db: HrDatabase;
  onNavigate: (mod: ModuleId) => void;
  onOpenAgent: () => void;
}) {
  const activeCount = db.employees.filter((e) => e.status === 'Active').length;
  const avgPulse = (
    db.employees.reduce((acc, e) => acc + e.pulseScore, 0) /
    Math.max(1, db.employees.length)
  ).toFixed(1);
  const kpiHealthy = db.kpis.filter(
    (k) => k.status === 'On Track' || k.status === 'Achieved'
  ).length;
  const kpiRate = Math.round((kpiHealthy / Math.max(1, db.kpis.length)) * 100);
  const highRiskCount = db.employees.filter((e) => e.retentionRisk === 'High').length;
  const pendingCharters = db.onboardingCharters.filter(
    (c) => c.status !== 'Completed'
  ).length;

  const workloadChartData = db.employees.slice(0, 8).map((e) => ({
    name: e.name.split(' ')[0],
    workload: e.workloadPercent,
    pulse: Math.round(e.pulseScore * 10),
  }));

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active Workforce"
          value={activeCount}
          subtext={`${pendingCharters} onboarding charters in progress`}
          icon={<Users className="w-5 h-5" />}
          tone="indigo"
        />
        <StatCard
          label="KPI & KRA Health"
          value={`${kpiRate}%`}
          subtext={`${kpiHealthy} of ${db.kpis.length} metrics on track/achieved`}
          icon={<Target className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="Hiring Pipeline"
          value={db.candidates.length}
          subtext={`${db.jobDescriptions.filter((j) => j.status === 'Active').length} active JDs (SMM, Full Stack, QA)`}
          icon={<UserPlus className="w-5 h-5" />}
          tone="amber"
        />
        <StatCard
          label="Team Pulse & Risk"
          value={`${avgPulse}/10`}
          subtext={`${highRiskCount} high attrition risk • ${db.successionPlans.filter((s) => s.riskLevel === 'Critical').length} critical succession`}
          icon={<AlertTriangle className="w-5 h-5" />}
          tone={highRiskCount > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Retention Rate &amp; Team Pulse Trend
              </h3>
              <p className="text-xs text-slate-500">
                Monthly workforce retention (%) across pre-launch pilot
              </p>
            </div>
            <button
              onClick={() => onNavigate('retention')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              Details <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={db.retentionTrend}>
                <defs>
                  <linearGradient id="retGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#64748b" />
                <YAxis domain={[75, 100]} tick={{ fontSize: 12 }} stroke="#64748b" />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="retentionRate"
                  name="Retention %"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fill="url(#retGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Capacity Workload vs. Pulse Score
              </h3>
              <p className="text-xs text-slate-500">
                Identify overloaded contributors (&gt;95% capacity) early
              </p>
            </div>
            <button
              onClick={() => onNavigate('relations-succession')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              Relations <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workloadChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" interval={0} tick={{ fontSize: 11 }} stroke="#64748b" />
                <YAxis tick={{ fontSize: 12 }} stroke="#64748b" />
                <Tooltip />
                <Bar dataKey="workload" name="Workload %" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pulse" name="Pulse (x10)" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Actionable HR Command Center */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-indigo-600" />
              Onboarding Charters
            </h3>
            <button
              onClick={() => onNavigate('onboarding')}
              className="text-xs text-indigo-600 font-medium"
            >
              Manage
            </button>
          </div>
          <div className="space-y-3">
            {db.onboardingCharters.map((c) => {
              const done = c.checklist.filter((i) => i.done).length;
              const pct = Math.round((done / Math.max(1, c.checklist.length)) * 100);
              return (
                <div key={c.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-slate-900">
                      {c.employeeName}
                    </span>
                    <Badge
                      tone={
                        c.status === 'Completed'
                          ? 'emerald'
                          : c.status === 'Pending Signature'
                          ? 'amber'
                          : 'slate'
                      }
                    >
                      {c.status}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mb-2">{c.role}</p>
                  <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'indigo'} />
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-amber-600" />
              Active Hiring Funnel
            </h3>
            <button
              onClick={() => onNavigate('recruitment')}
              className="text-xs text-indigo-600 font-medium"
            >
              Checklist
            </button>
          </div>
          <div className="space-y-2.5">
            {db.candidates.map((cand) => (
              <div
                key={cand.id}
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 hover:bg-slate-50"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {cand.candidateName}
                  </p>
                  <p className="text-[11px] text-slate-500">{cand.roleApplied}</p>
                </div>
                <div className="text-right">
                  <Badge
                    tone={
                      cand.stage === 'Offer/Charter Sent' || cand.stage === 'Hired'
                        ? 'emerald'
                        : 'indigo'
                    }
                  >
                    {cand.stage}
                  </Badge>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Score: {cand.score}/100
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Priority HR Alerts
            </h3>
            <button
              onClick={onOpenAgent}
              className="text-xs text-indigo-600 font-medium"
            >
              Ask AI Agent
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-950 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold">Daily Deliverables (7-Section Template)</p>
                <p className="text-[11px] text-indigo-700 mt-0.5">
                  {(db.dailyDeliverables || []).filter((r) => r.status !== 'Draft').length} submitted reports •{' '}
                  {(db.deliverableHelpRequests || []).filter((h) => h.status !== 'Resolved').length} open help requests
                </p>
              </div>
              <button
                onClick={() => onNavigate('daily-deliverables')}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium shrink-0"
              >
                Open
              </button>
            </div>
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-100 text-rose-900">
              <p className="font-semibold">High Workload: Joel Nangsianlian Langel</p>
              <p className="text-[11px] text-rose-700 mt-0.5">
                102% load across MVP front-end &amp; creatives. Close Full Stack &amp; QA Tester hires.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-100 text-amber-900">
              <p className="font-semibold">Succession Gap: Operations Fulfilment</p>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Amrit Raj needs documented Bengaluru partner SLAs &amp; ops support backup.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Pilot Scope &amp; AI Risks Published</p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Arnav Anand delivered 5 MECE AI/ML risks &amp; 13 Must-Have pilot capabilities.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
