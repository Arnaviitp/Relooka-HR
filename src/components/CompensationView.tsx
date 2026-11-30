import React, { useState } from 'react';
import { Gift, Package, Plus, Trophy, Wallet } from 'lucide-react';
import type { CompensationRecord, RewardMilestone } from '../../shared/types';
import { Badge, Card, Modal, StatCard } from './ui';

export function CompensationView({
  compensations,
  rewards,
  onSaveRewards,
  onSaveComps,
}: {
  compensations: CompensationRecord[];
  rewards: RewardMilestone[];
  onSaveRewards: (updated: RewardMilestone[]) => void;
  onSaveComps: (updated: CompensationRecord[]) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeName: compensations[0]?.employeeName ?? 'Joel Nangsianlian Langel',
    title: '',
    points: 100,
    category: 'Execution' as RewardMilestone['category'],
    awardedBy: 'Shubham Kumar',
  });

  const totalBurn = compensations.reduce((s, c) => s + c.monthlyCostInr, 0);
  const totalPoints = rewards.reduce((s, r) => s + r.points, 0);
  const deliveredKits = compensations.filter((c) => c.merchKitStatus === 'Delivered').length;

  const updateMerchStatus = (id: string, status: CompensationRecord['merchKitStatus']) => {
    onSaveComps(
      compensations.map((c) => (c.id === id ? { ...c, merchKitStatus: status } : c))
    );
  };

  const handleAward = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const item: RewardMilestone = {
      id: `rew-${Date.now()}`,
      employeeName: form.employeeName,
      title: form.title,
      points: Number(form.points),
      category: form.category,
      awardedBy: form.awardedBy,
      date: new Date().toISOString().slice(0, 10),
    };
    onSaveRewards([item, ...rewards]);
    setModalOpen(false);
    setForm({ ...form, title: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Compensation Management, Reward Systems &amp; Benefits
          </h2>
          <p className="text-xs text-slate-500">
            Engagement tiers (Pro-Bono, Stipend, Equity-Track), official merch kit tracking, and milestone rewards.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" /> Award Recognition Points
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Monthly Cash Stipends"
          value={`₹${totalBurn.toLocaleString('en-IN')}`}
          subtext="Pre-launch lean cash structure"
          icon={<Wallet className="w-5 h-5" />}
          tone="indigo"
        />
        <StatCard
          label="Recognition Points"
          value={totalPoints}
          subtext={`${rewards.length} milestone awards issued`}
          icon={<Trophy className="w-5 h-5" />}
          tone="amber"
        />
        <StatCard
          label="Official Merch Kits"
          value={`${deliveredKits}/${compensations.length}`}
          subtext="Onboarding kit & perks fulfillment"
          icon={<Package className="w-5 h-5" />}
          tone="emerald"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              Compensation Tiers &amp; Benefits Ledger
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3">Equity / Path</th>
                  <th className="px-4 py-3">Merch Kit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {compensations.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{c.employeeName}</p>
                      <p className="text-[11px] text-slate-500">{c.role}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="indigo">{c.tier}</Badge>
                      {c.monthlyCostInr > 0 && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          ₹{c.monthlyCostInr.toLocaleString('en-IN')}/mo
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-[200px]">
                      {c.equityNote}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={c.merchKitStatus}
                        onChange={(e) =>
                          updateMerchStatus(
                            c.id,
                            e.target.value as CompensationRecord['merchKitStatus']
                          )
                        }
                        className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Dispatched">Dispatched</option>
                        <option value="Delivered">Delivered</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Reward &amp; Recognition Feed
            </h3>
          </div>
          <div className="space-y-3">
            {rewards.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">{r.employeeName}</p>
                  <p className="text-xs text-slate-700 mt-0.5">{r.title}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Awarded by {r.awardedBy} • {r.date}
                  </p>
                </div>
                <Badge tone="amber">+{r.points} pts</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal open={modalOpen} title="Award Recognition Points" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleAward} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Recipient</label>
            <select
              value={form.employeeName}
              onChange={(e) => setForm({ ...form, employeeName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            >
              {compensations.map((c) => (
                <option key={c.id} value={c.employeeName}>
                  {c.employeeName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Achievement Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Zero-Defect Checkout Release"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Points</label>
              <input
                type="number"
                value={form.points}
                onChange={(e) => setForm({ ...form, points: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as RewardMilestone['category'] })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                <option value="Execution">Execution</option>
                <option value="Collaboration">Collaboration</option>
                <option value="Innovation">Innovation</option>
                <option value="Ownership">Ownership</option>
              </select>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
              Award Points
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
