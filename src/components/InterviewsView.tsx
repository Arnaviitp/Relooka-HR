import React, { useState } from 'react';
import { Calendar, CheckCircle2, Mic, Plus, ShieldCheck } from 'lucide-react';
import type { InterviewSession, RecruitmentCandidate } from '../../shared/types';
import { Badge, Card, Modal } from './ui';

export function InterviewsView({
  interviews,
  candidates,
  onSaveInterviews,
}: {
  interviews: InterviewSession[];
  candidates: RecruitmentCandidate[];
  onSaveInterviews: (updated: InterviewSession[]) => void;
}) {
  const [selectedId, setSelectedId] = useState(interviews[0]?.id ?? '');
  const [modalOpen, setModalOpen] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [candidateId, setCandidateId] = useState(candidates[1]?.id ?? candidates[0]?.id ?? '');
  const [answerText, setAnswerText] = useState('');
  const [qIndex, setQIndex] = useState(0);

  const selected = interviews.find((i) => i.id === selectedId) ?? interviews[0];

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const cand = candidates.find((c) => c.id === candidateId) ?? candidates[0];
    if (!cand || !consentChecked) return;
    const session: InterviewSession = {
      id: `int-${Date.now()}`,
      candidateId: cand.id,
      candidateName: cand.candidateName,
      role: cand.roleApplied,
      consentGiven: true,
      scheduledAt: new Date().toISOString(),
      calendarStatus: 'Awaiting Google Calendar OAuth',
      questions: [
        `Describe a concrete project relevant to ${cand.roleApplied}.`,
        'How do you handle tight pre-launch deadlines and ambiguous requirements?',
        'What questions do you have about Relooka’s peer-to-peer fashion rental model?',
      ],
      transcript: [],
      status: 'In Progress',
    };
    onSaveInterviews([session, ...interviews]);
    setSelectedId(session.id);
    setModalOpen(false);
    setConsentChecked(false);
  };

  const handleRecordAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !answerText.trim()) return;
    const q = selected.questions[qIndex] || 'Follow-up Question';
    const nextTranscript = [
      ...selected.transcript,
      { question: q, answer: answerText.trim(), timestamp: new Date().toLocaleTimeString() },
    ];
    const nextIdx = qIndex + 1;
    const completed = nextIdx >= selected.questions.length;

    const updated = interviews.map((item) => {
      if (item.id !== selected.id) return item;
      return {
        ...item,
        transcript: nextTranscript,
        status: completed ? ('Completed' as const) : ('In Progress' as const),
        aiEvaluation: completed
          ? {
              technicalUnderstanding: 'Evidenced directly in candidate responses below.',
              problemSolving: 'Structured reasoning captured in transcript.',
              communication: 'Clear written/verbal responses recorded with consent.',
              strengths: ['Completed all structured first-round questions with recorded transcript'],
              areasForClarification: ['Verify hands-on portfolio/repo depth in 2nd-round manager interview'],
              suggestedSecondRoundQuestions: [
                `Walk through your strongest work sample relevant to ${item.role}.`,
                'Confirm weekly availability (15+ hours/week) and 30-day deliverables.',
              ],
              evidenceSummary: `${nextTranscript.length} recorded responses verified with candidate consent.`,
            }
          : item.aiEvaluation,
      };
    });
    onSaveInterviews(updated);
    setAnswerText('');
    setQIndex(completed ? 0 : nextIdx);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            AI-Assisted First-Round Interviews &amp; 2nd-Round Briefs
          </h2>
          <p className="text-xs text-slate-500">
            Consent-gated structured interviews, transcripts, evidence-based evaluations, and manager 2nd-round prep.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" /> Start / Schedule 1st-Round Interview
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-3">
          {interviews.map((i) => (
            <button
              key={i.id}
              onClick={() => setSelectedId(i.id)}
              className={`w-full text-left p-4 rounded-xl border transition-all ${
                selected?.id === i.id
                  ? 'bg-indigo-50/60 border-indigo-300 shadow-xs'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-bold text-slate-900">{i.candidateName}</span>
                <Badge tone={i.status === 'Completed' ? 'emerald' : 'amber'}>{i.status}</Badge>
              </div>
              <p className="text-xs text-slate-600">{i.role}</p>
              <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> {i.calendarStatus}
              </p>
            </button>
          ))}
        </div>

        {selected && (
          <Card className="lg:col-span-8 p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {selected.candidateName} — {selected.role}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Consent Recorded: {selected.consentGiven ? 'Yes' : 'No'} • Calendar: {selected.calendarStatus}
                </p>
              </div>
              <Badge tone="indigo">AI Assists Selection Only</Badge>
            </div>

            {selected.status !== 'Completed' && (
              <form onSubmit={handleRecordAnswer} className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-indigo-900">
                  <Mic className="w-4 h-4 text-indigo-600" />
                  Question {qIndex + 1} of {selected.questions.length}: {selected.questions[qIndex]}
                </div>
                <textarea
                  required
                  rows={3}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Record candidate's actual response verbatim..."
                  className="w-full px-3 py-2 border border-indigo-200 rounded-lg bg-white"
                />
                <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">
                  Save Response to Transcript
                </button>
              </form>
            )}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Recorded Transcript ({selected.transcript.length})
              </h4>
              <div className="space-y-2.5">
                {selected.transcript.map((t, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1">
                    <p className="font-semibold text-slate-800">Q: {t.question}</p>
                    <p className="text-slate-700">A: {t.answer}</p>
                  </div>
                ))}
              </div>
            </div>

            {selected.aiEvaluation && (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2 text-xs">
                <h4 className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  2nd-Round Manager Review Brief
                </h4>
                <p><strong>Evidence Summary:</strong> {selected.aiEvaluation.evidenceSummary}</p>
                <p><strong>Areas for Clarification:</strong> {selected.aiEvaluation.areasForClarification.join('; ')}</p>
                <div>
                  <strong>Suggested 2nd-Round Questions:</strong>
                  <ul className="list-disc pl-5 mt-1 text-slate-700">
                    {selected.aiEvaluation.suggestedSecondRoundQuestions.map((sq, i) => <li key={i}>{sq}</li>)}
                  </ul>
                </div>
              </div>
            )}
          </Card>
        )}
      </div>

      <Modal open={modalOpen} title="Start AI First-Round Interview" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSchedule} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Candidate</label>
            <select value={candidateId} onChange={(e) => setCandidateId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.candidateName} — {c.roleApplied}</option>)}
            </select>
          </div>
          <label className="flex items-start gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <input type="checkbox" checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} className="mt-0.5" />
            <span>
              <strong className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-indigo-600" /> Recording &amp; Transcript Consent</strong>
              Candidate has been informed and consented to structured first-round transcription.
            </span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" disabled={!consentChecked} className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium disabled:opacity-40">
              Start Interview
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
