import React, { useState } from 'react';
import {
  CalendarOff,
  CheckCircle2,
  ExternalLink,
  FolderCheck,
  KeyRound,
  Mail,
  Target,
  UserCheck,
} from 'lucide-react';
import type { AuthUser, HrDatabase } from '../../shared/types';
import { Badge, Card, PageHeader, ProgressBar, RelookaLogo } from './ui';

export function EmployeeProfileView({
  db,
  currentUser,
}: {
  db: HrDatabase;
  currentUser: AuthUser | null;
}) {
  const defaultEmp =
    db.employees.find((e) => e.id === currentUser?.employeeId) || db.employees[0];
  const [selectedId, setSelectedId] = useState(defaultEmp?.id ?? '');

  const emp = db.employees.find((e) => e.id === selectedId) ?? db.employees[0];
  if (!emp) return null;

  const empAssets = db.assets.filter((a) => a.employeeId === emp.id);
  const empKpis = db.kpis.filter((k) => k.employeeId === emp.id);
  const empTasks = db.dailyTasks.filter((t) => t.employeeId === emp.id && t.status !== 'Cancelled');
  const empSubs = db.workSubmissions.filter((s) => s.employeeId === emp.id);
  const empLeaves = db.leaveRequests.filter((l) => l.employeeId === emp.id);
  const empCharter = db.onboardingCharters.find(
    (c) => c.employeeName.toLowerCase() === emp.name.toLowerCase() || emp.name.toLowerCase().includes(c.employeeName.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Profile & Accountability Record"
        subtitle="Unified view of verified email, KRAs/KPIs, Day-1 assets, leave history, and Drive submissions."
        actions={
          <select
            value={emp.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-medium"
          >
            {db.employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.employeeCode})
              </option>
            ))}
          </select>
        }
      />

      {/* Profile Hero Banner */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-lg font-bold shrink-0">
              {emp.name
                .split(' ')
                .slice(0, 2)
                .map((n) => n[0])
                .join('')}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">{emp.name}</h3>
                <Badge tone="indigo">{emp.employeeCode}</Badge>
                <Badge tone={emp.status === 'Active' ? 'emerald' : 'amber'}>{emp.status}</Badge>
                {emp.id === 'emp-balaji' && (
                  <Badge tone="emerald">Final Leave Approver</Badge>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {emp.role} • {emp.department} • Reports to: <strong>{emp.manager}</strong>
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-indigo-600" />
                  {emp.email}
                  {emp.emailVerified && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                </span>
                <span>• {emp.workMode} ({emp.weeklyHours}h/wk)</span>
                <span>• Joined {emp.startDate}</span>
                {emp.linkedinUrl && (
                  <a
                    href={emp.linkedinUrl.startsWith('http') ? emp.linkedinUrl : `https://${emp.linkedinUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                  >
                    LinkedIn <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
          <RelookaLogo size="sm" variant="light" />
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Core Accountability</p>
            <p className="text-slate-700 mt-1 leading-relaxed">{emp.accountability}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Capacity &amp; Pulse</p>
            <p className="mt-1 font-bold text-slate-900">
              Workload: {emp.workloadPercent}% • Pulse: {emp.pulseScore}/10
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Retention Risk: {emp.retentionRisk}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Engagement &amp; Charter</p>
            <p className="mt-1 font-bold text-slate-900">{emp.engagementType}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Charter: {empCharter ? empCharter.status : 'Core / Founding Roster'}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Allocated Assets & Access */}
        <Card className="p-5 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-600" />
            Allocated Assets &amp; Access ({empAssets.length})
          </h4>
          {empAssets.length === 0 ? (
            <p className="text-xs text-slate-500">No company assets/access items registered yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {empAssets.map((a) => (
                <div key={a.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{a.assetName}</p>
                    <p className="text-[11px] text-slate-500 font-mono">{a.identifier}</p>
                  </div>
                  <Badge tone={a.returnStatus === 'Assigned' ? 'indigo' : 'emerald'}>
                    {a.returnStatus}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Leave History */}
        <Card className="p-5 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <CalendarOff className="w-4 h-4 text-amber-600" />
            Leave &amp; Handover History ({empLeaves.length})
          </h4>
          {empLeaves.length === 0 ? (
            <p className="text-xs text-slate-500">No leave requests recorded for {emp.name}.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {empLeaves.map((l) => (
                <div key={l.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {l.requestCode} • {l.startDate} to {l.lastDate} ({l.numberOfDays}d)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Handover: {l.handoverPersonName} • Approver: {l.approvingManager}
                    </p>
                  </div>
                  <Badge tone={l.status === 'Approved' || l.status === 'Returned' ? 'emerald' : l.status === 'Rejected' ? 'rose' : 'amber'}>
                    {l.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* KPIs & KRAs */}
        <Card className="p-5 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Target className="w-4 h-4 text-emerald-600" />
            Assigned KRAs &amp; KPIs ({empKpis.length})
          </h4>
          {empKpis.length === 0 ? (
            <p className="text-xs text-slate-500">No KPI scorecards assigned yet.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {empKpis.map((k) => {
                const pct = k.target === 0 ? 100 : Math.min(100, Math.round((k.current / k.target) * 100));
                return (
                  <div key={k.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{k.kpiMetric}</span>
                      <Badge tone={k.status === 'Achieved' ? 'emerald' : k.status === 'On Track' ? 'indigo' : 'amber'}>
                        {k.current}/{k.target} {k.unit}
                      </Badge>
                    </div>
                    <ProgressBar value={pct} tone={k.status === 'Behind' ? 'rose' : 'indigo'} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Daily Tasks & Drive Submissions */}
        <Card className="p-5 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FolderCheck className="w-4 h-4 text-indigo-600" />
            Tasks &amp; Drive Submissions ({empTasks.length} tasks • {empSubs.length} verified)
          </h4>
          <div className="space-y-2 text-xs">
            {empTasks.map((t) => (
              <div key={t.id} className="p-2.5 rounded-lg border border-slate-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">{t.title}</p>
                  <p className="text-[11px] text-slate-500">Due {t.deadline}</p>
                </div>
                <Badge tone={t.status === 'GREEN' ? 'emerald' : t.status === 'RED' ? 'rose' : 'amber'}>
                  {t.status}
                </Badge>
              </div>
            ))}
            {empSubs.map((s) => (
              <div key={s.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">{s.fileName}</p>
                  <p className="text-[11px] text-slate-500">{s.aiVerificationStatus} • {s.date}</p>
                </div>
                <Badge tone={s.trafficLight === 'GREEN' ? 'emerald' : s.trafficLight === 'RED' ? 'rose' : 'amber'}>
                  {s.trafficLight}
                </Badge>
              </div>
            ))}
            {empTasks.length === 0 && empSubs.length === 0 && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-slate-400" /> No tasks or Drive submissions logged yet.
              </p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
