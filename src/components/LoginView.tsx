import React, { useEffect, useState } from 'react';
import { ArrowRight, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import type { AuthUser } from '../../shared/types';
import { fetchAuthRoster, loginUser, type RosterItem } from '../lib/api';
import { Badge, Card, RelookaLogo } from './ui';

export function LoginView({ onAuthenticated }: { onAuthenticated: (user: AuthUser) => void }) {
  const [roster, setRoster] = useState<RosterItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [rosterLoading, setRosterLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAuthRoster()
      .then((res) => {
        setRoster(res.roster);
        const balaji = res.roster.find((r) => r.id === 'emp-balaji') || res.roster[0];
        if (balaji) {
          setSelectedId(balaji.id);
          setEmailInput(balaji.email);
        }
      })
      .catch(() => setError('Unable to reach Relooka HR backend API on port 3001.'))
      .finally(() => setRosterLoading(false));
  }, []);

  const selectedMember = roster.find((r) => r.id === selectedId);

  const handleSelectChange = (id: string) => {
    setSelectedId(id);
    const found = roster.find((r) => r.id === id);
    if (found) setEmailInput(found.email);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginUser(selectedId || undefined, emailInput.trim());
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-between p-6">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between py-2">
        <RelookaLogo size="md" variant="dark" />
        <Badge tone="indigo">PeopleOS • Operations &amp; HR AI Agent</Badge>
      </div>

      <div className="max-w-md w-full mx-auto my-8">
        <Card className="p-7 space-y-6 border-slate-800 shadow-2xl">
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <RelookaLogo size="lg" variant="light" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Sign in to Relooka PeopleOS</h1>
              <p className="text-xs text-slate-500 mt-1">
                Verified team access with role-based permissions &amp; audit logging
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          {rosterLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Loading verified company roster...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Verified Team Member
                </label>
                <select
                  value={selectedId}
                  onChange={(e) => handleSelectChange(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {roster.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.employeeCode}) — {r.accessRole}
                    </option>
                  ))}
                </select>
              </div>

              {selectedMember && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{selectedMember.role}</p>
                    <p className="text-[11px] text-slate-500 truncate">{selectedMember.department}</p>
                  </div>
                  <Badge tone={selectedMember.accessRole === 'HR' || selectedMember.accessRole === 'Admin' ? 'emerald' : 'indigo'}>
                    {selectedMember.accessRole}
                  </Badge>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Official Company Email Verification
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    required
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Enter verified company email"
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <UserCheck className="w-4 h-4" />
                {loading ? 'Verifying session...' : 'Sign In to Workspace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Final leave approval authority &amp; daily management summaries are restricted to{' '}
              <strong>Balaji (gnanabalaji1195@gmail.com)</strong>. All actions are HMAC-signed and audit-logged.
            </span>
          </div>
        </Card>
      </div>

      <footer className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 py-2">
        <span className="flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" /> RELOOKA | FASHION, SHARED — MAKE FASHION CIRCULAR.
        </span>
        <span>Official Contact: relooka.core@gmail.com</span>
      </footer>
    </div>
  );
}
