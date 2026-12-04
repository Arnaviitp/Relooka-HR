import React, { useState } from 'react';
import { Bot, Database, History, Link2, Lock, ShieldCheck } from 'lucide-react';
import type {
  AgentActivityLogEntry,
  AuditLogEntry,
  AuthUser,
  IntegrationState,
  UserRole,
} from '../../shared/types';
import { backupDatabaseApi } from '../lib/api';
import { Badge, Card, PageHeader } from './ui';

export function SecurityAuditView({
  integrations,
  auditLogs,
  agentActivityLogs,
  currentUser,
  onSwitchRole,
}: {
  integrations: IntegrationState[];
  auditLogs: AuditLogEntry[];
  agentActivityLogs: AgentActivityLogEntry[];
  currentUser: AuthUser | null;
  onSwitchRole: (role: UserRole) => void;
}) {
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const handleBackup = async () => {
    try {
      const res = await backupDatabaseApi();
      setBackupMsg(`Created verified database backup: ${res.backupFile}`);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Backup failed');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations, RBAC Security & Audit Trail"
        subtitle="Live Google Workspace connection status, role-based access enforcement, database backups, and immutable action logs."
        actions={
          (currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
            <button
              onClick={handleBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
            >
              <Database className="w-3.5 h-3.5" /> Create DB Backup
            </button>
          )
        }
      />

      {backupMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {backupMsg}
        </div>
      )}

      {/* RBAC Session Card */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Active Session: {currentUser?.name} ({currentUser?.role}) — {currentUser?.email}
            </h3>
            <p className="text-xs text-slate-500">
              Confidential exit interviews &amp; private feedback are restricted on the API; only Balaji can approve/reject leaves.
            </p>
          </div>
        </div>
        {currentUser?.role === 'Admin' && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500">Admin RBAC Preview:</span>
            {(['Admin', 'HR', 'Manager', 'Recruiter', 'Employee'] as UserRole[]).map((r) => (
              <button
                key={r}
                onClick={() => onSwitchRole(r)}
                className={`px-2.5 py-1 rounded-lg border font-medium ${
                  currentUser?.role === r
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Integrations Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {integrations.map((int) => (
          <Card key={int.id} className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                {int.name}
              </span>
              <Badge
                tone={
                  int.status === 'Connected' || int.status === 'Connected (CLI)'
                    ? 'emerald'
                    : int.status === 'Awaiting Authorization'
                    ? 'amber'
                    : 'slate'
                }
              >
                {int.status}
              </Badge>
            </div>
            <p className="text-[11px] font-mono text-slate-500 truncate">{int.accountOrEndpoint}</p>
            <p className="text-xs text-slate-600">{int.note}</p>
          </Card>
        ))}
      </div>

      {/* Audit & Agent Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-600" />
              System Security Audit Trail ({auditLogs.length})
            </h3>
            <Badge tone="emerald">
              <ShieldCheck className="w-3 h-3 mr-1" /> HMAC Verified
            </Badge>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">{log.action}</span>
                  <span className="text-slate-500"> • {log.target}</span>
                  <p className="text-[11px] text-slate-600 mt-0.5">{log.details}</p>
                </div>
                <div className="text-right text-[11px] text-slate-400">
                  <p>{log.actor} ({log.actorRole})</p>
                  <p>{log.timestamp}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Bot className="w-4 h-4 text-indigo-600" />
              AI Agent Activity Log ({agentActivityLogs.length})
            </h3>
            <Badge tone="indigo">Autonomous + Approvals</Badge>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
            {agentActivityLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">{log.actionType}</span>
                  <span className="text-slate-500"> • {log.target}</span>
                  <p className="text-[11px] text-slate-600 mt-0.5">{log.details}</p>
                </div>
                <div className="text-right text-[11px]">
                  <Badge
                    tone={
                      log.result === 'Success'
                        ? 'emerald'
                        : log.result === 'Error'
                        ? 'rose'
                        : 'amber'
                    }
                  >
                    {log.result}
                  </Badge>
                  <p className="text-slate-400 mt-1">{log.timestamp}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
