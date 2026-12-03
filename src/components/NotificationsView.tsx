import React from 'react';
import { Clock, Mail, Send, ShieldCheck } from 'lucide-react';
import type { EmailLogEntry, Employee, NotificationConfig } from '../../shared/types';
import { Badge, Card } from './ui';
import { triggerNotification } from '../lib/api';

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
  onUpdateLogs: (logs: EmailLogEntry[]) => void;
}) {
  const verifiedEmployees = employees.filter((e) => e.email.includes('@'));

  const handleTrigger = async (type: 'Test Email' | 'Daily Assignment' | 'Management Summary') => {
    const res = await triggerNotification(type);
    onUpdateLogs(res.emailLogs);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Daily Email Notifications (Gmail / Asia/Kolkata)
          </h2>
          <p className="text-xs text-slate-500">
            Individual daily task emails and management summaries using verified company email IDs only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleTrigger('Test Email')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <Mail className="w-3.5 h-3.5" /> Send Test Email (Dry-Run)
          </button>
          <button
            onClick={() => handleTrigger('Daily Assignment')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <Send className="w-3.5 h-3.5" /> Queue Daily Digest
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            Notification Schedule &amp; Sender Config
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-1">Authorized Sender Email</label>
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
              <label className="block font-medium text-slate-600 mb-1">Admin Summary Recipients</label>
              <input
                value={config.adminEmails.join(', ')}
                onChange={(e) =>
                  onSaveConfig({
                    ...config,
                    adminEmails: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Verified Employee Emails: {verifiedEmployees.length}/{employees.length}</strong>
                <p className="mt-0.5 text-[11px]">
                  Only employees with verified email IDs receive notifications. Unverified addresses are never guessed.
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-7 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Email Delivery &amp; Dry-Run Audit Logs</h3>
          <div className="space-y-2.5">
            {logs.map((l) => (
              <div key={l.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{l.subject}</span>
                  <Badge tone={l.status === 'Sent' ? 'emerald' : 'amber'}>{l.status}</Badge>
                </div>
                <p className="text-slate-600">To: {l.recipient} • Type: {l.type} • {l.timestamp}</p>
                {l.note && <p className="text-[11px] text-slate-500">{l.note}</p>}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
