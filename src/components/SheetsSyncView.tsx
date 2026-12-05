import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Table,
  AlertCircle,
} from 'lucide-react';
import type { HrDatabase, SheetsSyncRecord } from '../../shared/types';
import { syncGoogleSheetsApi } from '../lib/api';
import { Badge, Card, PageHeader } from './ui';

type SheetTab =
  | 'master'
  | 'daily-deliverables'
  | 'employee'
  | 'daily-log'
  | 'leave-register'
  | 'performance'
  | 'kpi-kra'
  | 'recruitment'
  | 'onboarding-offboarding';

export function SheetsSyncView({
  db,
  onSyncComplete,
}: {
  db: HrDatabase;
  onSyncComplete: (logs: SheetsSyncRecord[]) => void;
}) {
  const [activeTab, setActiveTab] = useState<SheetTab>('master');
  const [selectedEmpId, setSelectedEmpId] = useState(db.employees[0]?.id ?? '');
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const selectedEmp = db.employees.find((e) => e.id === selectedEmpId) ?? db.employees[0];
  const empSubs = db.workSubmissions.filter((s) => s.employeeId === selectedEmp?.id);
  const empTasks = db.dailyTasks.filter((t) => t.employeeId === selectedEmp?.id);

  const tabs: Array<{ id: SheetTab; label: string; exportSlug: string }> = [
    { id: 'master', label: '1. Master Employee Tracker', exportSlug: 'master' },
    { id: 'daily-deliverables', label: `2. Daily Deliverables (${(db.dailyDeliverables || []).filter((r) => r.status !== 'Draft').length})`, exportSlug: 'daily-deliverables' },
    { id: 'employee', label: '3. Individual Employee Tabs', exportSlug: `employee-${selectedEmp?.id || ''}` },
    { id: 'daily-log', label: '4. Daily Work Log', exportSlug: 'daily-log' },
    { id: 'leave-register', label: '5. Leave Register', exportSlug: 'leave-register' },
    { id: 'performance', label: '6. Performance Records', exportSlug: 'performance' },
    { id: 'kpi-kra', label: '7. KPI / KRA Tracker', exportSlug: 'kpi-kra' },
    { id: 'recruitment', label: '8. Recruitment Tracker', exportSlug: 'recruitment' },
    { id: 'onboarding-offboarding', label: '9. Onboarding & Offboarding', exportSlug: 'onboarding' },
  ];

  const sheetsIntegration = db.integrations.find((i) => i.id === 'gsheets');

  const handleLiveSync = async (tabsFilter?: string[]) => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await syncGoogleSheetsApi(tabsFilter);
      onSyncComplete(res.sheetsSyncLogs);
      if (res.syncRecord.status === 'Synced') {
        setSyncMsg(
          `Synced ${res.syncRecord.tabsSynced.length} tab(s) (${res.syncRecord.rowsWritten} rows) to live Google Sheet (Sheet1 preserved).`
        );
      } else {
        setSyncMsg(`Sync ${res.syncRecord.status}: ${res.syncRecord.error || 'See sync log below for retry.'}`);
      }
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : 'Google Sheets sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automated Google Sheets Employee & Performance Tracker"
        subtitle="Synchronizes structured HR tabs to Google Sheets while keeping Sheet1 ('Social Media handles') untouched."
        actions={
          <>
            <a
              href={db.organization.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open Live Sheet
            </a>
            <button
              onClick={() => handleLiveSync()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing Tabs...' : 'Sync All Tabs to Google Sheets'}
            </button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Badge tone={sheetsIntegration?.status === 'Connected' || sheetsIntegration?.status === 'Connected (CLI)' ? 'emerald' : 'amber'}>
          Google Sheets: {sheetsIntegration?.status || 'Awaiting Authorization'} • ID: {db.organization.spreadsheetId}
        </Badge>
        <span className="text-[11px] text-slate-500">
          App DB is transactional source of truth; Sheets sync preserves existing tabs &amp; prevents duplicate rows.
        </span>
      </div>

      {syncMsg && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-center justify-between">
          <span>{syncMsg}</span>
          <button onClick={() => setSyncMsg(null)} className="font-semibold text-indigo-600">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              activeTab === t.id
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            {tabs.find((t) => t.id === activeTab)?.label}
          </div>
          <div className="flex items-center gap-2">
            {activeTab === 'daily-deliverables' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Submission ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Task / Project</th>
                  <th className="px-4 py-3">Problem</th>
                  <th className="px-4 py-3">Verdict</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(db.dailyDeliverables || []).filter((r) => r.status !== 'Draft').length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                      No submitted Daily Deliverables yet. Reports sync automatically into the Daily Deliverables tab without touching Sheet1.
                    </td>
                  </tr>
                ) : (
                  (db.dailyDeliverables || [])
                    .filter((r) => r.status !== 'Draft')
                    .map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-[11px]">{r.submissionCode}</td>
                        <td className="px-4 py-3">{r.reportingDate}</td>
                        <td className="px-4 py-3 font-semibold">{r.employeeName}</td>
                        <td className="px-4 py-3">{r.linkedTaskTitle || r.linkedKpiTitle || r.projectName || r.workAssociationType}</td>
                        <td className="px-4 py-3 max-w-xs truncate">{r.sections.section01Problem.plainText || r.sections.section01Problem.whatIsGoingWrong}</td>
                        <td className="px-4 py-3">{r.sections.section05Arguments.verdict || '—'}</td>
                        <td className="px-4 py-3"><Badge tone={r.status === 'Approved' ? 'emerald' : r.status === 'Returned for Revision' ? 'rose' : 'indigo'}>{r.status}</Badge></td>
                        <td className="px-4 py-3">{r.currentReviewerName || r.reportingManager}</td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'employee' && (
              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {db.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.employeeCode})
                  </option>
                ))}
              </select>
            )}
            <a
              href={`/api/sheets/export/${tabs.find((t) => t.id === activeTab)?.exportSlug}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
          </div>
        </div>

        <div className="overflow-x-auto">
          {activeTab === 'master' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Verified Email</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Manager</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.employees.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">{e.employeeCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{e.name}</td>
                    <td className="px-4 py-3 text-slate-600">{e.email}</td>
                    <td className="px-4 py-3">{e.department}</td>
                    <td className="px-4 py-3">{e.role}</td>
                    <td className="px-4 py-3">{e.manager}</td>
                    <td className="px-4 py-3">
                      <Badge tone={e.status === 'Active' ? 'emerald' : 'amber'}>{e.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'daily-deliverables' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Submission ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Task / Project</th>
                  <th className="px-4 py-3">Problem</th>
                  <th className="px-4 py-3">Verdict</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(db.dailyDeliverables || []).filter((r) => r.status !== 'Draft').length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                      No submitted Daily Deliverables yet. Reports sync automatically into the Daily Deliverables tab without touching Sheet1.
                    </td>
                  </tr>
                ) : (
                  (db.dailyDeliverables || [])
                    .filter((r) => r.status !== 'Draft')
                    .map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-[11px]">{r.submissionCode}</td>
                        <td className="px-4 py-3">{r.reportingDate}</td>
                        <td className="px-4 py-3 font-semibold">{r.employeeName}</td>
                        <td className="px-4 py-3">{r.linkedTaskTitle || r.linkedKpiTitle || r.projectName || r.workAssociationType}</td>
                        <td className="px-4 py-3 max-w-xs truncate">{r.sections.section01Problem.plainText || r.sections.section01Problem.whatIsGoingWrong}</td>
                        <td className="px-4 py-3">{r.sections.section05Arguments.verdict || '—'}</td>
                        <td className="px-4 py-3"><Badge tone={r.status === 'Approved' ? 'emerald' : r.status === 'Returned for Revision' ? 'rose' : 'indigo'}>{r.status}</Badge></td>
                        <td className="px-4 py-3">{r.currentReviewerName || r.reportingManager}</td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'employee' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Assigned Work</th>
                  <th className="px-4 py-3">KPI/KRA</th>
                  <th className="px-4 py-3">Expected Result</th>
                  <th className="px-4 py-3">AI Verification</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Manager Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {empSubs.length === 0 && empTasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      No date-wise tasks or submissions logged yet for {selectedEmp?.name}.
                    </td>
                  </tr>
                ) : (
                  <>
                    {empSubs.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3">{s.date}</td>
                        <td className="px-4 py-3 font-medium">{s.assignedTask}</td>
                        <td className="px-4 py-3 text-slate-600">{s.kra}</td>
                        <td className="px-4 py-3 text-slate-600">{s.expectedOutput}</td>
                        <td className="px-4 py-3">{s.aiVerificationStatus}</td>
                        <td className="px-4 py-3">
                          <Badge tone={s.trafficLight === 'GREEN' ? 'emerald' : s.trafficLight === 'YELLOW' ? 'amber' : s.trafficLight === 'NOT_DUE' ? 'slate' : 'rose'}>
                            {s.trafficLight}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{s.managerOverride?.reason || s.managerFeedback || '—'}</td>
                      </tr>
                    ))}
                    {empTasks.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3">{t.date}</td>
                        <td className="px-4 py-3 font-medium">{t.title}</td>
                        <td className="px-4 py-3 text-slate-600">{t.kpi}</td>
                        <td className="px-4 py-3 text-slate-600">{t.expectedOutput}</td>
                        <td className="px-4 py-3 text-slate-400">Pending Submission</td>
                        <td className="px-4 py-3"><Badge tone="indigo">{t.status}</Badge></td>
                        <td className="px-4 py-3 text-slate-500">{t.approvedByManager ? 'Approved' : 'Awaiting Approval'}</td>
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'leave-register' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Request ID</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Handover</th>
                  <th className="px-4 py-3">Approver</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.leaveRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      Leave Register is empty. Submitted leave requests appear here automatically.
                    </td>
                  </tr>
                ) : (
                  db.leaveRequests.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 font-mono text-[11px]">{l.requestCode}</td>
                      <td className="px-4 py-3 font-semibold">{l.employeeName}</td>
                      <td className="px-4 py-3">{l.startDate} → {l.lastDate}</td>
                      <td className="px-4 py-3">{l.numberOfDays}</td>
                      <td className="px-4 py-3">{l.handoverPersonName}</td>
                      <td className="px-4 py-3">{l.approvingManager}</td>
                      <td className="px-4 py-3"><Badge tone="indigo">{l.status}</Badge></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {(activeTab === 'daily-log' || activeTab === 'performance') && (
            <div className="p-5 text-xs space-y-3">
              <div className="flex items-center gap-2 text-slate-600">
                <Table className="w-4 h-4 text-indigo-600" />
                <span>
                  Showing <strong>{db.workSubmissions.length}</strong> verification records,{' '}
                  <strong>{db.dailyTasks.length}</strong> assigned tasks, and{' '}
                  <strong>{db.weeklyDeliverables.length}</strong> weekly milestones.
                </span>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {db.workSubmissions.map((s) => (
                  <div key={s.id} className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white">
                    <div>
                      <p className="font-semibold text-slate-900">{s.date} — {s.employeeName}</p>
                      <p className="text-slate-600">{s.assignedTask}</p>
                    </div>
                    <Badge tone={s.trafficLight === 'GREEN' ? 'emerald' : s.trafficLight === 'YELLOW' ? 'amber' : 'rose'}>
                      {s.trafficLight}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'kpi-kra' && (
            <div className="p-5 text-xs text-slate-600">
              Tracking <strong>{db.kpis.length}</strong> verified KPIs/KRAs. Use <strong>Export CSV</strong> or <strong>Sync All Tabs</strong> above.
            </div>
          )}

          {activeTab === 'recruitment' && (
            <div className="p-5 text-xs text-slate-600">
              Tracking <strong>{db.candidates.length}</strong> candidates (Kamini — Discontinued/Withdrawn, Rahul — Final Review).
            </div>
          )}

          {activeTab === 'onboarding-offboarding' && (
            <div className="p-5 text-xs text-slate-600">
              Tracking <strong>{db.onboardingCharters.length}</strong> onboarding records and <strong>{db.offboardings.length}</strong> offboarding transition (Shubham Kumar).
            </div>
          )}
        </div>
      </Card>

      {/* Sync History & Failed-Sync Recovery */}
      {db.sheetsSyncLogs.length > 0 && (
        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Google Sheets Sync Audit &amp; Recovery History
          </h3>
          <div className="space-y-2 text-xs">
            {db.sheetsSyncLogs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  {log.status === 'Synced' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-semibold text-slate-900">
                      {log.status} • {log.tabsSynced.length} tab(s), {log.rowsWritten} row(s) • {log.triggeredBy}
                    </p>
                    <p className="text-[11px] text-slate-500">{log.timestamp}</p>
                    {log.error && <p className="text-[11px] text-rose-600 mt-0.5">{log.error}</p>}
                  </div>
                </div>
                {log.status !== 'Synced' && (
                  <button
                    onClick={() => handleLiveSync()}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-medium"
                  >
                    Retry Sync
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
