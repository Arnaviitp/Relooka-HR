import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Activity, AlertTriangle, HeartHandshake, Users } from 'lucide-react';
import type { Employee, RetentionTrendPoint } from '../../shared/types';
import { Badge, Card, ProgressBar, StatCard } from './ui';

export function RetentionView({
  employees,
  trend,
  onSaveEmployees,
}: {
  employees: Employee[];
  trend: RetentionTrendPoint[];
  onSaveEmployees: (updated: Employee[]) => void;
}) {
  const highRisk = employees.filter((e) => e.retentionRisk === 'High').length;
  const medRisk = employees.filter((e) => e.retentionRisk === 'Medium').length;
  const avgPulse = (
    employees.reduce((s, e) => s + e.pulseScore, 0) / Math.max(1, employees.length)
  ).toFixed(1);
  const latestRetention = trend[trend.length - 1]?.retentionRate ?? 91;

  const updateRisk = (id: string, risk: Employee['retentionRisk']) => {
    onSaveEmployees(
      employees.map((e) => (e.id === id ? { ...e, retentionRisk: risk } : e))
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Employee Retention Metrics
        </h2>
        <p className="text-xs text-slate-500">
          Attrition risk scoring, team pulse trends, and workload-burnout early warning indicators.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Retention Rate"
          value={`${latestRetention}%`}
          subtext="Pre-launch rolling retention"
          icon={<HeartHandshake className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="Avg Team Pulse"
          value={`${avgPulse}/10`}
          subtext="Bi-weekly pulse check-in"
          icon={<Activity className="w-5 h-5" />}
          tone="indigo"
        />
        <StatCard
          label="High Risk"
          value={highRisk}
          subtext={`${medRisk} medium risk contributors`}
          icon={<AlertTriangle className="w-5 h-5" />}
          tone={highRisk > 0 ? 'rose' : 'emerald'}
        />
        <StatCard
          label="Active Headcount"
          value={employees.length}
          subtext="Remote & Hybrid contributors"
          icon={<Users className="w-5 h-5" />}
          tone="slate"
        />
      </div>

      <Card className="p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-1">
          Retention % &amp; Average Pulse Trajectory
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Tracks retention alongside pulse score (x10 scale)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={trend.map((t) => ({
                ...t,
                pulseScaled: Math.round(t.avgPulse * 10),
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#64748b" />
              <YAxis domain={[70, 105]} tick={{ fontSize: 12 }} stroke="#64748b" />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="retentionRate"
                name="Retention %"
                stroke="#10b981"
                strokeWidth={2.5}
              />
              <Line
                type="monotone"
                dataKey="pulseScaled"
                name="Pulse (x10)"
                stroke="#4f46e5"
                strokeWidth={2.5}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            Individual Retention Risk &amp; Capacity Matrix
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">Engagement</th>
                <th className="px-5 py-3">Workload</th>
                <th className="px-5 py-3">Pulse</th>
                <th className="px-5 py-3">Attrition Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">{e.name}</p>
                    <p className="text-[11px] text-slate-500">{e.role}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge tone="indigo">{e.engagementType}</Badge>
                  </td>
                  <td className="px-5 py-3.5 w-44">
                    <div className="flex items-center gap-2">
                      <ProgressBar
                        value={Math.min(100, e.workloadPercent)}
                        tone={
                          e.workloadPercent >= 100
                            ? 'rose'
                            : e.workloadPercent >= 85
                            ? 'amber'
                            : 'emerald'
                        }
                      />
                      <span className="font-semibold text-slate-700 w-10 text-right">
                        {e.workloadPercent}%
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-800">
                    {e.pulseScore}/10
                  </td>
                  <td className="px-5 py-3.5">
                    <select
                      value={e.retentionRisk}
                      onChange={(ev) =>
                        updateRisk(e.id, ev.target.value as Employee['retentionRisk'])
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                        e.retentionRisk === 'High'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : e.retentionRisk === 'Medium'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
