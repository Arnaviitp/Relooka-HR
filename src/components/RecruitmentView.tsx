import React, { useState } from 'react';
import {
  CheckSquare,
  FileText,
  Globe,
  Plus,
  Share2,
  Square,
  UserPlus,
} from 'lucide-react';
import type {
  CollegeTarget,
  DistributionRecord,
  IntegrationState,
  JobDescription,
  RecruitmentCandidate,
} from '../../shared/types';
import { Badge, Card, Modal, ProgressBar } from './ui';

const STAGES: RecruitmentCandidate['stage'][] = [
  'JD Created',
  'Calendar Invite Sent',
  'Screening',
  'Interviewing',
  'Final Review',
  'Offer/Charter Sent',
  'Hired',
  'Discontinued / Withdrawn',
  'Rejected',
];

export function RecruitmentView({
  candidates,
  jobDescriptions,
  colleges,
  distributions,
  integrations,
  onSaveCandidates,
  onSaveDistributions,
}: {
  candidates: RecruitmentCandidate[];
  jobDescriptions: JobDescription[];
  colleges: CollegeTarget[];
  distributions: DistributionRecord[];
  integrations: IntegrationState[];
  onSaveCandidates: (updated: RecruitmentCandidate[]) => void;
  onSaveDistributions: (updated: DistributionRecord[]) => void;
}) {
  const [tab, setTab] = useState<'pipeline' | 'jds' | 'distribution'>('pipeline');
  const [modalOpen, setModalOpen] = useState(false);
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [collegeSearch, setCollegeSearch] = useState('');
  const [selectedJd, setSelectedJd] = useState(jobDescriptions[0]?.title ?? '');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['LinkedIn Company Page (Manual/OAuth)']);
  const [selectedColleges, setSelectedColleges] = useState<string[]>([]);
  const [targetCandidatesText, setTargetCandidatesText] = useState('');
  const [form, setForm] = useState({
    candidateName: '',
    roleApplied: jobDescriptions[0]?.title ?? 'Full Stack Developer',
    email: '',
    source: 'LinkedIn',
    interviewer: 'Balaji',
    interviewDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const toggleStep = (candId: string, stepId: string) => {
    const next = candidates.map((c) => {
      if (c.id !== candId) return c;
      return {
        ...c,
        checklist: c.checklist.map((s) =>
          s.id === stepId ? { ...s, done: !s.done } : s
        ),
      };
    });
    onSaveCandidates(next);
  };

  const updateStage = (candId: string, stage: RecruitmentCandidate['stage']) => {
    onSaveCandidates(
      candidates.map((c) => (c.id === candId ? { ...c, stage } : c))
    );
  };

  const handleAddCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.candidateName.trim()) return;
    const newCand: RecruitmentCandidate = {
      id: `cand-${Date.now()}`,
      candidateName: form.candidateName,
      roleApplied: form.roleApplied,
      email: form.email || 'candidate@example.com',
      source: form.source,
      stage: 'Calendar Invite Sent',
      interviewer: form.interviewer,
      interviewDate: form.interviewDate,
      score: 80,
      notes: form.notes || 'Added via HR Recruitment Checklist.',
      checklist: [
        { id: 'r1', label: 'JD Published & Shared', done: true },
        { id: 'r2', label: 'Calendar Invite Sent', done: true },
        { id: 'r3', label: 'Portfolio & Resume Screened', done: false },
        { id: 'r4', label: 'Interview Conducted', done: false },
        { id: 'r5', label: 'Evaluation Scorecard Submitted', done: false },
        { id: 'r6', label: 'Onboarding Charter Sent', done: false },
      ],
    };
    onSaveCandidates([newCand, ...candidates]);
    setModalOpen(false);
    setForm({ ...form, candidateName: '', email: '', notes: '' });
  };

  const handleDistribute = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: DistributionRecord = {
      id: `dist-${Date.now()}`,
      jdTitle: selectedJd,
      platforms: selectedPlatforms,
      colleges: selectedColleges,
      targetCandidates: targetCandidatesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      distributedBy: 'Balaji',
      distributedAt: new Date().toISOString().slice(0, 10),
      status: 'Manual Export Prepared',
    };
    onSaveDistributions([rec, ...distributions]);
    setTargetModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Recruitment, Official JD Templates &amp; Distribution
          </h2>
          <p className="text-xs text-slate-500">
            Official Drive JD formatting, LinkedIn/Naukri status, college placement targeting, and selection checklists.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              onClick={() => setTab('pipeline')}
              className={`px-3 py-1.5 rounded-md font-medium ${
                tab === 'pipeline' ? 'bg-indigo-600 text-white' : 'text-slate-600'
              }`}
            >
              Candidates ({candidates.length})
            </button>
            <button
              onClick={() => setTab('jds')}
              className={`px-3 py-1.5 rounded-md font-medium ${
                tab === 'jds' ? 'bg-indigo-600 text-white' : 'text-slate-600'
              }`}
            >
              Official JDs ({jobDescriptions.length})
            </button>
            <button
              onClick={() => setTab('distribution')}
              className={`px-3 py-1.5 rounded-md font-medium ${
                tab === 'distribution' ? 'bg-indigo-600 text-white' : 'text-slate-600'
              }`}
            >
              Distribution ({distributions.length})
            </button>
          </div>
          <button
            onClick={() => setTargetModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium"
          >
            <Share2 className="w-3.5 h-3.5" /> Target &amp; Distribute JD
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <Plus className="w-4 h-4" /> Add Candidate
          </button>
        </div>
      </div>

      {tab === 'pipeline' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {candidates.map((c) => {
            const done = c.checklist.filter((s) => s.done).length;
            const pct = Math.round((done / Math.max(1, c.checklist.length)) * 100);
            return (
              <Card key={c.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {c.candidateName}
                      </h3>
                      <p className="text-xs text-slate-600">{c.roleApplied}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Interviewer: {c.interviewer} • {c.interviewDate}
                      </p>
                    </div>
                  </div>
                  <select
                    value={c.stage}
                    onChange={(e) =>
                      updateStage(c.id, e.target.value as RecruitmentCandidate['stage'])
                    }
                    className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                  {c.notes}
                </p>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">
                      Selection Checklist ({done}/{c.checklist.length})
                    </span>
                    <span className="font-semibold text-indigo-700">
                      Score: {c.score}/100
                    </span>
                  </div>
                  <ProgressBar value={pct} tone={pct === 100 ? 'emerald' : 'indigo'} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {c.checklist.map((step) => (
                    <button
                      key={step.id}
                      onClick={() => toggleStep(c.id, step.id)}
                      className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-left text-[11px]"
                    >
                      {step.done ? (
                        <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      )}
                      <span
                        className={
                          step.done ? 'line-through text-slate-400' : 'text-slate-700'
                        }
                      >
                        {step.label}
                      </span>
                    </button>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      ) : tab === 'jds' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {jobDescriptions.map((jd) => (
            <Card key={jd.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">{jd.title}</h3>
                </div>
                <Badge tone="emerald">{jd.status}</Badge>
              </div>
              <p className="text-[11px] text-slate-500">
                {jd.department} • {jd.workMode} • {jd.duration} • {jd.compensation}
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">{jd.summary}</p>
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Key Responsibilities
                </h4>
                <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {jd.responsibilities.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {jd.skills.map((s) => (
                  <Badge key={s} tone="indigo">
                    {s}
                  </Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {integrations
              .filter((i) => i.id === 'linkedin' || i.id === 'naukri')
              .map((int) => (
                <Card key={int.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-indigo-600" /> {int.name}
                    </p>
                    <p className="text-slate-600 mt-1">{int.note}</p>
                  </div>
                  <Badge tone="amber">{int.status}</Badge>
                </Card>
              ))}
          </div>
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Distribution History</h3>
            {distributions.map((d) => (
              <div key={d.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{d.jdTitle}</p>
                  <p className="text-slate-600">Platforms: {d.platforms.join(', ')}</p>
                  {d.colleges.length > 0 && <p className="text-slate-500">Colleges: {d.colleges.join(', ')}</p>}
                </div>
                <Badge tone="indigo">{d.status} • {d.distributedAt}</Badge>
              </div>
            ))}
          </Card>
        </div>
      )}

      <Modal open={targetModalOpen} title="College & Candidate Targeting Popup" onClose={() => setTargetModalOpen(false)}>
        <form onSubmit={handleDistribute} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Approved Job Opening</label>
            <select value={selectedJd} onChange={(e) => setSelectedJd(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
              {jobDescriptions.map((j) => <option key={j.id} value={j.title}>{j.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Recruitment Platforms</label>
            <div className="flex flex-wrap gap-2">
              {['Official Relooka LinkedIn Page', 'Naukri (Manual Export)', 'College T&P Cells', 'Microsoft Forms'].map((p) => (
                <label key={p} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedPlatforms.includes(p)}
                    onChange={(e) =>
                      setSelectedPlatforms((prev) =>
                        e.target.checked ? [...prev, p] : prev.filter((x) => x !== p)
                      )
                    }
                  />
                  {p}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Search &amp; Select Colleges / Placement Cells</label>
            <input
              value={collegeSearch}
              onChange={(e) => setCollegeSearch(e.target.value)}
              placeholder="Search colleges..."
              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg mb-2"
            />
            <div className="space-y-1.5 max-h-28 overflow-y-auto">
              {colleges
                .filter((c) => c.name.toLowerCase().includes(collegeSearch.toLowerCase()))
                .map((c) => (
                  <label key={c.id} className="flex items-center gap-2 p-2 rounded-lg border border-slate-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedColleges.includes(c.name)}
                      onChange={(e) =>
                        setSelectedColleges((prev) =>
                          e.target.checked ? [...prev, c.name] : prev.filter((x) => x !== c.name)
                        )
                      }
                    />
                    <span>{c.name} ({c.city})</span>
                  </label>
                ))}
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Specific Target Candidates (comma-separated)</label>
            <input
              value={targetCandidatesText}
              onChange={(e) => setTargetCandidatesText(e.target.value)}
              placeholder="e.g. Campus ambassadors, GitHub portfolios"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTargetModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">Prepare Distribution</button>
          </div>
        </form>
      </Modal>

      <Modal open={modalOpen} title="Add Recruitment Candidate" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleAddCandidate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Candidate Name *</label>
              <input
                required
                value={form.candidateName}
                onChange={(e) => setForm({ ...form, candidateName: e.target.value })}
                placeholder="e.g. Rahul"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Role Applied</label>
              <select
                value={form.roleApplied}
                onChange={(e) => setForm({ ...form, roleApplied: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              >
                {jobDescriptions.map((j) => (
                  <option key={j.id} value={j.title}>
                    {j.title}
                  </option>
                ))}
                <option value="Marketing Associate">Marketing Associate</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Interviewer</label>
              <input
                value={form.interviewer}
                onChange={(e) => setForm({ ...form, interviewer: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Interview Date</label>
              <input
                type="date"
                value={form.interviewDate}
                onChange={(e) => setForm({ ...form, interviewDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
              Add Candidate
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
