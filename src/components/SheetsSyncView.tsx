import React, { useState } from 'react';
import { Download, FileSpreadsheet, Table } from 'lucide-react';
import type { HrDatabase } from '../../shared/types';
import { Badge, Card } from './ui';

type SheetTab = 'master' | 'employee' | 'daily-log' | 'weekly' | 'monthly' | 'kpi-kra' | 'recruitment' | 'onboarding-offboarding';

export function SheetsSyncView({ db }: { db: HrDatabase }) {
  const [activeTab, setActiveTab] = useState<SheetTab>('master');
  const [selectedEmpId, setSelectedEmpId] = useState(db.employees[0]?.id ?? '');

  const tabs: Array<{ id: SheetTab; label: string; exportSlug?: string }> = [
    { id: 'master', label: '1. Master Employee Tracker', exportSlug: 'master' },
    { id: 'employee', label: '2. Individual Employee Tabs' },
    { id: 'daily-log', label: '3. Daily Work Log', exportSlug: 'daily-log' },
    { id: 'weekly', label: '4. Weekly Performance' },
    { id: 'monthly', label: '5. Monthly Performance' },
    { id: 'kpi-kra', label: '6. KPI / KRA Tracker', exportSlug: 'kpi-kra' },
    { id: 'recruitment', label: '7. Recruitment Tracker', exportSlug: 'recruitment' },
    { id: 'onboarding-offboarding', label: '8. Onboarding & Offboarding', exportSlug: 'onboarding' },
  ];

  const sheetsIntegration = db.integrations.find((i) => i.id === 'gsheets');
  const selectedEmp = db.employees.find((e) => e.id === selectedEmpId) ?? db.employees[0];
  const empSubs = db.workSubmissions.filter((s) => s.employeeId === selectedEmp?.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Automated Google Sheets Employee Work Tracker
          </h2>
          <p className="text-xs text-slate-500">
            8 structured workbook tabs mirroring Relooka - KPI.xlsx with date-wise history and CSV/Sheets export.
          </p>
        </div>
        <Badge tone={sheetsIntegration?.status === 'Connected' ? 'emerald' : 'amber'}>
          Google Sheets: {sheetsIntegration?.status || 'Awaiting Authorization'}
        </Badge>
      </div>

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
            {tabs.find((t) => t.id === activeTab)?.exportSlug && (
              <a
                href={`/api/sheets/export/${tabs.find((t) => t.id === activeTab)?.exportSlug}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </a>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          {activeTab === 'master' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Manager</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.employees.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-[11px]">{e.employeeCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{e.name}</td>
                    <td className="px-4 py-3 text-slate-600">{e.email}</td>
                    <td className="px-4 py-3">{e.department}</td>
                    <td className="px-4 py-3">{e.role}</td>
                    <td className="px-4 py-3">{e.manager}</td>
                    <td className="px-4 py-3"><Badge tone="emerald">{e.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'employee' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Assigned Task</th>
                  <th className="px-4 py-3">Expected Output</th>
                  <th className="px-4 py-3">Submission</th>
                  <th className="px-4 py-3">AI Verification</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {empSubs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      No historical Drive submissions logged yet for {selectedEmp?.name}.
                    </td>
                  </tr>
                ) : (
                  empSubs.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3">{s.date}</td>
                      <td className="px-4 py-3 font-medium">{s.assignedTask}</td>
                      <td className="px-4 py-3 text-slate-600">{s.expectedOutput}</td>
                      <td className="px-4 py-3">{s.fileName}</td>
                      <td className="px-4 py-3">{s.aiVerificationStatus}</td>
                      <td className="px-4 py-3">
                        <Badge tone={s.trafficLight === 'GREEN' ? 'emerald' : s.trafficLight === 'YELLOW' ? 'amber' : 'rose'}>
                          {s.trafficLight}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {(activeTab === 'daily-log' || activeTab === 'weekly' || activeTab === 'monthly') && (
            <div className="p-5 text-xs space-y-3">
              <div className="flex items-center gap-2 text-slate-600">
                <Table className="w-4 h-4 text-indigo-600" />
                <span>
                  Showing <strong>{db.workSubmissions.length}</strong> date-wise verification records and{' '}
                  <strong>{db.dailyTasks.length}</strong> assigned tasks.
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
              Tracking <strong>{db.kpis.length}</strong> verified KPIs/KRAs. Use <strong>Export CSV</strong> above to download for Google Sheets.
            </div>
          )}

          {activeTab === 'recruitment' && (
            <div className="p-5 text-xs text-slate-600">
              Tracking <strong>{db.candidates.length}</strong> candidates (Kamini — Discontinued/Withdrawn, Rahul — Final Review). Use <strong>Export CSV</strong> above to download.
            </div>
          )}

          {activeTab === 'onboarding-offboarding' && (
            <div className="p-5 text-xs text-slate-600">
              Tracking <strong>{db.onboardingCharters.length}</strong> onboarding records and <strong>{db.offboardings.length}</strong> offboarding transition (Shubham Kumar).
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
