import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderSearch,
  RefreshCw,
  ShieldAlert,
  UploadCloud,
} from 'lucide-react';
import type { Employee, TrafficLight, WorkSubmission } from '../../shared/types';
import { Badge, Card, Modal } from './ui';
import { fetchLiveDriveFiles, overrideVerification, verifyDriveSubmission } from '../lib/api';

function lightTone(light: TrafficLight): 'emerald' | 'amber' | 'rose' {
  return light === 'GREEN' ? 'emerald' : light === 'YELLOW' ? 'amber' : 'rose';
}

export function DriveVerifierView({
  submissions,
  employees,
  driveFolderUrl,
  onUpdateSubmissions,
}: {
  submissions: WorkSubmission[];
  employees: Employee[];
  driveFolderUrl: string;
  onUpdateSubmissions: (updated: WorkSubmission[]) => void;
}) {
  const [liveFiles, setLiveFiles] = useState<Array<{ id: string; name: string; mimeType: string }>>([]);
  const [driveStatus, setDriveStatus] = useState<string | null>(null);
  const [loadingDrive, setLoadingDrive] = useState(false);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: employees[0]?.id ?? '',
    assignedTask: '',
    expectedOutput: '',
    submissionLink: '',
    fileName: '',
    contentNotes: '',
  });

  const [overrideTarget, setOverrideTarget] = useState<WorkSubmission | null>(null);
  const [overrideLight, setOverrideLight] = useState<TrafficLight>('GREEN');
  const [overrideReason, setOverrideReason] = useState('');

  const handleSyncDrive = async () => {
    setLoadingDrive(true);
    try {
      const res = await fetchLiveDriveFiles();
      setLiveFiles(res.files || []);
      setDriveStatus(
        res.connected
          ? `Connected to Drive Folder ${res.folderId} (${res.files.length} files found)`
          : `Drive CLI unavailable in web runtime: ${res.error}`
      );
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await verifyDriveSubmission(form);
    onUpdateSubmissions(res.workSubmissions);
    setSubmitOpen(false);
    setForm({
      ...form,
      assignedTask: '',
      expectedOutput: '',
      submissionLink: '',
      fileName: '',
      contentNotes: '',
    });
  };

  const handleOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget || !overrideReason.trim()) return;
    const res = await overrideVerification({
      submissionId: overrideTarget.id,
      trafficLight: overrideLight,
      reason: overrideReason,
      reviewer: 'Authorized Manager',
    });
    onUpdateSubmissions(res.workSubmissions);
    setOverrideTarget(null);
    setOverrideReason('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Centralized Google Drive &amp; Document Verification Agent
          </h2>
          <p className="text-xs text-slate-500">
            Verifies submitted Drive files against task descriptions &amp; KPIs using mandatory RED / YELLOW / GREEN coding.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={driveFolderUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Drive Folder
          </a>
          <button
            onClick={handleSyncDrive}
            disabled={loadingDrive}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
            Scan Drive Folder
          </button>
          <button
            onClick={() => setSubmitOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <UploadCloud className="w-3.5 h-3.5" /> Submit &amp; Verify Work
          </button>
        </div>
      </div>

      {driveStatus && (
        <Card className="p-4 bg-slate-50 border-slate-200 text-xs space-y-2">
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            <FolderSearch className="w-4 h-4 text-indigo-600" />
            {driveStatus}
          </div>
          {liveFiles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {liveFiles.map((f) => (
                <Badge key={f.id} tone="indigo">{f.name}</Badge>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Mandatory Traffic Light Legend */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
          <strong>GREEN:</strong> Completely &amp; correctly completed with supporting evidence.
        </div>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
          <strong>YELLOW:</strong> Partially completed, incomplete, or requiring corrections.
        </div>
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
          <strong>RED:</strong> Not submitted, not completed, or completed incorrectly.
        </div>
      </div>

      {/* Submissions Audit List */}
      <div className="space-y-4">
        {submissions.map((s) => (
          <Card key={s.id} className="p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone={lightTone(s.trafficLight)}>{s.trafficLight}</Badge>
                  <Badge tone="slate">{s.aiVerificationStatus}</Badge>
                  <span className="text-xs font-bold text-slate-900">{s.employeeName}</span>
                  <span className="text-[11px] text-slate-400">• {s.department} • {s.date}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 mt-1.5">{s.assignedTask}</h3>
                <p className="text-xs text-slate-500">Expected Output: {s.expectedOutput}</p>
              </div>
              <div className="flex items-center gap-2">
                {s.submissionLink && (
                  <a
                    href={s.submissionLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-indigo-600 hover:bg-slate-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> {s.fileName}
                  </a>
                )}
                <button
                  onClick={() => {
                    setOverrideTarget(s);
                    setOverrideLight(s.trafficLight);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                >
                  Manager Override
                </button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700 space-y-1.5">
              <p>
                <strong>AI Verification Analysis:</strong> {s.aiExplanation}
              </p>
              {s.missingItems.length > 0 && (
                <div className="text-rose-700">
                  <strong>Missing / Required Corrections:</strong>
                  <ul className="list-disc pl-5 mt-0.5">
                    {s.missingItems.map((m, idx) => <li key={idx}>{m}</li>)}
                  </ul>
                </div>
              )}
              {s.managerOverride && (
                <p className="text-indigo-700 flex items-center gap-1.5 pt-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <strong>Manager Override ({s.managerOverride.trafficLight}):</strong> {s.managerOverride.reason} — <em>{s.managerOverride.reviewer}</em>
                </p>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={submitOpen} title="Submit Work for AI Drive Verification" onClose={() => setSubmitOpen(false)}>
        <form onSubmit={handleVerify} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Employee</label>
            <select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.role}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Assigned Task *</label>
            <input required value={form.assignedTask} onChange={(e) => setForm({ ...form, assignedTask: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Expected Output *</label>
            <input required value={form.expectedOutput} onChange={(e) => setForm({ ...form, expectedOutput: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Drive File Name</label>
              <input value={form.fileName} onChange={(e) => setForm({ ...form, fileName: e.target.value })} placeholder="e.g. Q4_Report.pdf" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Google Drive URL</label>
              <input value={form.submissionLink} onChange={(e) => setForm({ ...form, submissionLink: e.target.value })} placeholder="https://drive.google.com/..." className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Evidence / Deliverable Summary</label>
            <textarea rows={3} value={form.contentNotes} onChange={(e) => setForm({ ...form, contentNotes: e.target.value })} placeholder="Paste key findings, links, or deliverable evidence..." className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubmitOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">Run AI Verification</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(overrideTarget)} title="Manager Override (Audit Logged)" onClose={() => setOverrideTarget(null)}>
        <form onSubmit={handleOverride} className="space-y-3 text-xs">
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            Every manager override is permanently recorded in the audit log.
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">New Status</label>
            <select value={overrideLight} onChange={(e) => setOverrideLight(e.target.value as TrafficLight)} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
              <option value="GREEN">GREEN (Verified Complete)</option>
              <option value="YELLOW">YELLOW (Needs Corrections)</option>
              <option value="RED">RED (Incomplete / Rejected)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Override Reason *</label>
            <textarea required rows={3} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOverrideTarget(null)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white font-medium">Save Override</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
