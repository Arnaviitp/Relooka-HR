import React from 'react';
import { History, Link2, Lock, ShieldCheck } from 'lucide-react';
import type { AuditLogEntry, AuthUser, IntegrationState, UserRole } from '../../shared/types';
import { Badge, Card } from './ui';

export function SecurityAuditView({
  integrations,
  auditLogs,
  currentUser,
  onSwitchRole,
}: {
  integrations: IntegrationState[];
  auditLogs: AuditLogEntry[];
  currentUser: AuthUser | null;
  onSwitchRole: (role: UserRole) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Integrations, RBAC Security &amp; Audit Trail
        </h2>
        <p className="text-xs text-slate-500">
          Honest connection status for Google Workspace, LinkedIn &amp; Naukri, plus role-based access and immutable action logs.
        </p>
      </div>

      {/* RBAC Session Card */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Active Session: {currentUser?.name || 'Debojyoti Roy'} ({currentUser?.role || 'Admin'})
            </h3>
            <p className="text-xs text-slate-500">
              Confidential exit interviews &amp; private feedback are hidden from Employee/Recruiter roles on the API.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">Test RBAC Role:</span>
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

      {/* Audit Trail */}
      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-600" />
            Traceable Audit Trail ({auditLogs.length})
          </h3>
          <Badge tone="emerald">
            <ShieldCheck className="w-3 h-3 mr-1" /> HMAC Session Protected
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
    </div>
  );
}
