import React, { useState } from 'react';
import { CheckCircle2, Clock, Mail, Send, ShieldCheck } from 'lucide-react';
import type { EmailLogEntry, Employee, NotificationConfig } from '../../shared/types';
import { Badge, Card, PageHeader } from './ui';
import { approveTestEmailApi, triggerNotification } from '../lib/api';

export function NotificationsView({
  config,
  logs,
  employees,
  onSaveConfig,
  onUpdateLogs,
}: {
  config: NotificationConfig;
  logs: EmailLogEntry[];
  employees: Employee[];
  onSaveConfig: (cfg: NotificationConfig) => void;
  onUpdateLogs: (logs: EmailLogEntry[], nextConfig?: NotificationConfig) => void;
}) {
  const [sending, setSending] = useState(false);
  const verifiedEmployees = employees.filter(
    (e) => e.emailVerified !== false && e.email.includes('@')
  );

  const handleTrigger = async (
    type: 'Test Email' | 'Daily Assignment' | 'Daily Deliverables Reminder' | 'Management Summary'
  ) => {
    setSending(true);
    try {
      const res = await triggerNotification(type);
      onUpdateLogs(res.emailLogs, res.notificationConfig);
    } finally {
      setSending(false);
    }
  };

  const handleApproveTest = async () => {
    const res = await approveTestEmailApi();
    onSaveConfig(res.notificationConfig);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Email Notifications (Gmail / Asia/Kolkata)"
        subtitle="Individual daily notifications for verified employees and exclusive company-wide management summaries to Balaji."
        actions={
          <>
            <button
              onClick={() => handleTrigger('Test Email')}
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <Mail className="w-3.5 h-3.5" /> Send Test Email to Balaji
            </button>
            <button
              onClick={() => handleTrigger('Management Summary')}
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700"
            >
              <Send className="w-3.5 h-3.5" /> Send Balaji Summary
            </button>
            <button
              onClick={() => handleTrigger('Daily Deliverables Reminder')}
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-800"
            >
              <Send className="w-3.5 h-3.5" /> Send Daily Deliverables Reminder
            </button>
            <button
              onClick={() => handleTrigger('Daily Assignment')}
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              <Send className="w-3.5 h-3.5" /> Send Daily Digest Batch
            </button>
          </>
        }
      />

      {/* Test Email Gate Banner */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
        <div className="flex items-start gap-2.5 text-xs">
          <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${config.testEmailApproved ? 'text-emerald-600' : 'text-amber-600'}`} />
          <div>
            <p className="font-bold text-slate-900">
              {config.testEmailApproved
                ? `Test-Email Gate Approved (${config.testEmailApprovedBy || 'HR'} • ${config.testEmailApprovedAt?.slice(0, 10) || ''})`
                : 'Initial Test-Email Approval Required Before Automated Company-Wide Sends'}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Management summaries are strictly locked to <strong>Balaji (gnanabalaji1195@gmail.com)</strong>. Duplicate emails on the same day are blocked automatically.
            </p>
          </div>
        </div>
        {!config.testEmailApproved && (
          <button
            onClick={handleApproveTest}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Approve Automated Notifications
          </button>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            Notification Schedule &amp; Balaji Summary Scope
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-1">Authorized Sender Account</label>
              <input
                value={config.senderEmail}
                onChange={(e) => onSaveConfig({ ...config, senderEmail: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Timezone</label>
                <input
                  value={config.timezone}
                  onChange={(e) => onSaveConfig({ ...config, timezone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Daily Send Time</label>
                <input
                  type="time"
                  value={config.dailySendTime}
                  onChange={(e) => onSaveConfig({ ...config, dailySendTime: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">
                Exclusive Management Summary Recipient (Locked)
              </label>
              <input
                readOnly
                value="gnanabalaji1195@gmail.com (Balaji — HR & Final Leave Approver)"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-700 font-medium"
              />
            </div>

            <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 space-y-1">
              <p className="font-bold">Balaji receives automatic alerts for:</p>
              <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                <li>New leave applications &amp; pending leave approvals</li>
                <li>Employee daily work completion &amp; overdue/incomplete tasks</li>
                <li>Daily Deliverables submissions, missing reports &amp; unresolved help requests</li>
                <li>AI document verification results &amp; performance reports</li>
                <li>Upcoming leaves, employee returns &amp; HR alerts</li>
              </ul>
            </div>

            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Verified Employee Emails: {verifiedEmployees.length}/{employees.length}</strong>
                <p className="mt-0.5 text-[11px]">
                  All company emails are imported from Google Sheets Sheet1. Unverified addresses are never guessed.
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-7 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Email Delivery &amp; Recovery Logs ({logs.length})
          </h3>
          <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{l.subject}</span>
                  <Badge
                    tone={
                      l.status === 'Sent'
                        ? 'emerald'
                        : l.status === 'Failed'
                        ? 'rose'
                        : 'amber'
                    }
                  >
                    {l.status}
                  </Badge>
                </div>
                <p className="text-slate-600">
                  To: <strong>{l.recipient}</strong> • Type: {l.type} • {l.timestamp}
                </p>
                {l.note && <p className="text-[11px] text-slate-500">{l.note}</p>}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
