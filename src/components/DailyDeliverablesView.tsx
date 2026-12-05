import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FolderSync,
  HelpCircle,
  History,
  ImagePlus,
  Link2,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Table2,
  BarChart3,
  Network,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AuthUser,
  DailyDeliverableReport,
  DeliverableHelpRequest,
  DeliverableReviewDecision,
  DeliverableSections,
  DeliverableSourceReference,
  DeliverableVisualEvidence,
  HrDatabase,
} from '../../shared/types';
import {
  actOnHelpRequestApi,
  retryDeliverableSyncApi,
  reviewDeliverableReportApi,
  saveDeliverableDraftApi,
  submitDeliverableReportApi,
  uploadDeliverableEvidenceApi,
} from '../lib/api';
import { Badge, Card, Modal, PageHeader, ProgressBar, RelookaLogo } from './ui';
import {
  ChartBuilderModal,
  DeliverablePreviewModal,
  RichTextEditor,
  TableBuilderModal,
  VisualEvidenceRenderer,
} from './DailyDeliverablesParts';

type SubView =
  | 'create'
  | 'my-submissions'
  | 'drafts'
  | 'submitted'
  | 'returned'
  | 'approved'
  | 'history'
  | 'help-requests'
  | 'manager-review';

function getTodayKolkataClient(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function createEmptySections(): DeliverableSections {
  return {
    section01Problem: {
      narrativeHtml: '',
      plainText: '',
      whoIsAffected: '',
      whatIsGoingWrong: '',
      whyItMattersNow: '',
      workUndertaken: '',
      notApplicableReason: '',
    },
    section02Hypothesis: {
      narrativeHtml: '',
      plainText: '',
      ifWeDoX: '',
      thenYWillHappen: '',
      becauseZ: '',
      proposedAction: '',
      expectedOutcome: '',
      notApplicableReason: '',
    },
    section03DataAndSources: {
      narrativeHtml: '',
      plainText: '',
      sources: [],
      visuals: [],
      notApplicableReason: '',
    },
    section04Conclusion: {
      narrativeHtml: '',
      plainText: '',
      findingsIndication: '',
      significance: '',
      notApplicableReason: '',
    },
    section05Arguments: {
      supportingHtml: '',
      supportingPlainText: '',
      challengingHtml: '',
      challengingPlainText: '',
      verdict: '',
      verdictExplanation: '',
      notApplicableReason: '',
    },
    section06UpcomingImpacts: {
      narrativeHtml: '',
      plainText: '',
      customersImpact: '',
      lendersImpact: '',
      operationsImpact: '',
      businessPerformanceImpact: '',
      productDevelopmentImpact: '',
      otherStakeholdersImpact: '',
      expectedOutcome: '',
      expectedImpactDate: '',
      shortTermImplications: '',
      longTermImplications: '',
      dependenciesAndRisks: '',
      alreadyAchievedNote: '',
      notApplicableReason: '',
    },
    section07ImmediateHelpNeeded: {
      narrativeHtml: '',
      plainText: '',
      assistanceRequired: '',
      whyNeeded: '',
      requestedRecipientId: '',
      requestedRecipientName: '',
      requestedRecipientDepartment: '',
      alreadyTried: '',
      requiredDeadline: '',
      consequenceIfNotReceived: '',
      noHelpNeeded: false,
      notApplicableReason: '',
    },
  };
}

function computeSectionCompletion(s: DeliverableSections): boolean[] {
  const s1 = Boolean(
    s.section01Problem.notApplicableReason?.trim() ||
      s.section01Problem.plainText.trim() ||
      (s.section01Problem.whoIsAffected.trim() && s.section01Problem.whatIsGoingWrong.trim())
  );
  const s2 = Boolean(
    s.section02Hypothesis.notApplicableReason?.trim() ||
      s.section02Hypothesis.plainText.trim() ||
      (s.section02Hypothesis.ifWeDoX.trim() && s.section02Hypothesis.thenYWillHappen.trim())
  );
  const s3 = Boolean(
    s.section03DataAndSources.notApplicableReason?.trim() ||
      s.section03DataAndSources.plainText.trim() ||
      s.section03DataAndSources.sources.length > 0 ||
      s.section03DataAndSources.visuals.length > 0
  );
  const s4 = Boolean(
    s.section04Conclusion.notApplicableReason?.trim() ||
      s.section04Conclusion.plainText.trim() ||
      s.section04Conclusion.findingsIndication.trim()
  );
  const s5 = Boolean(
    s.section05Arguments.notApplicableReason?.trim() ||
      ((s.section05Arguments.supportingPlainText.trim() || s.section05Arguments.challengingPlainText.trim()) &&
        s.section05Arguments.verdict &&
        s.section05Arguments.verdictExplanation.trim())
  );
  const s6 = Boolean(
    s.section06UpcomingImpacts.notApplicableReason?.trim() ||
      s.section06UpcomingImpacts.plainText.trim() ||
      s.section06UpcomingImpacts.customersImpact.trim() ||
      s.section06UpcomingImpacts.lendersImpact.trim() ||
      s.section06UpcomingImpacts.operationsImpact.trim() ||
      s.section06UpcomingImpacts.businessPerformanceImpact.trim() ||
      s.section06UpcomingImpacts.expectedOutcome.trim()
  );
  const s7 = Boolean(
    s.section07ImmediateHelpNeeded.noHelpNeeded ||
      s.section07ImmediateHelpNeeded.notApplicableReason?.trim() ||
      (s.section07ImmediateHelpNeeded.assistanceRequired.trim() &&
        s.section07ImmediateHelpNeeded.requestedRecipientName.trim())
  );
  return [s1, s2, s3, s4, s5, s6, s7];
}

function statusTone(status: DailyDeliverableReport['status']): 'slate' | 'indigo' | 'emerald' | 'amber' | 'rose' {
  switch (status) {
    case 'Approved':
      return 'emerald';
    case 'Returned for Revision':
    case 'Additional Info Requested':
      return 'rose';
    case 'Submitted':
    case 'Under Review':
      return 'indigo';
    default:
      return 'slate';
  }
}

function DeliverableMetricTile({
  label,
  value,
  subtext,
  icon,
  tone = 'indigo',
  onClick,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  tone?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate';
  onClick?: () => void;
}) {
  const toneMap = {
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
    slate: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 hover:border-indigo-300 hover:shadow-sm transition-all flex flex-col justify-between gap-2 min-w-0"
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
          {label}
        </span>
        <span className={`p-1.5 rounded-lg border shrink-0 ${toneMap[tone]}`}>
          {icon}
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-lg sm:text-xl font-bold text-slate-900 truncate">{value}</p>
        {subtext && (
          <p className="text-[11px] text-slate-500 truncate mt-0.5">{subtext}</p>
        )}
      </div>
    </button>
  );
}

function getRoleGuidance(department: string, role: string): string {
  const text = `${department} ${role}`.toLowerCase();
  if (text.includes('tech') || text.includes('ai') || text.includes('qa') || text.includes('product')) {
    return 'Technical / Product Guide: Document the system or UX bottleneck, hypothesis ("If we ship X..."), benchmark/log/test data with links, honest trade-offs, release impact, and any blocker needing lead sign-off.';
  }
  if (text.includes('market')) {
    return 'Marketing Guide: Document audience/funnel challenge, campaign hypothesis, creator/conversion numbers with sources, pros/cons, projected enquiry impact, and asset/approval asks.';
  }
  if (text.includes('fin')) {
    return 'Finance Guide: Document financial/compliance question, pricing or risk assumption, sourced unit-economics figures/tables, risks/limitations, runway/margin impact, and founder sign-off asks.';
  }
  if (text.includes('ops') || text.includes('logistics')) {
    return 'Operations Guide: Document fulfilment/vendor SLA issue, process hypothesis, partner quotes or dry-run metrics, operational risks, customer/lender SLA impact, and escalation asks.';
  }
  return 'Strategy / HR Guide: Document the core business/people problem, specific hypothesis, cited research & visual evidence, honest verdict, stakeholder impacts, and clear help asks.';
}

export function DailyDeliverablesView({
  db,
  currentUser,
  onDbSync,
}: {
  db: HrDatabase;
  currentUser: AuthUser;
  onDbSync: (patch: Partial<HrDatabase>) => void;
}) {
  const reports = db.dailyDeliverables || [];
  const helpRequests = db.deliverableHelpRequests || [];
  const todayIst = getTodayKolkataClient();

  const currentEmp =
    db.employees.find((e) => e.id === currentUser.employeeId) ||
    db.employees.find((e) => e.email.toLowerCase() === currentUser.email.toLowerCase()) ||
    db.employees[0];

  const isReviewer = currentUser.role === 'Admin' || currentUser.role === 'HR' || currentUser.role === 'Manager';

  const [subView, setSubView] = useState<SubView>('create');
  const [activeStep, setActiveStep] = useState<number>(1);
  const [showAllSections, setShowAllSections] = useState(false);

  // Form state
  const [editingReportId, setEditingReportId] = useState<string | undefined>(undefined);
  const [reportingDate, setReportingDate] = useState<string>(todayIst);
  const [allowDateEdit, setAllowDateEdit] = useState(false);
  const [dateOverrideReason, setDateOverrideReason] = useState('');
  const [workAssociationType, setWorkAssociationType] =
    useState<DailyDeliverableReport['workAssociationType']>('Assigned Task');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [linkedKpiId, setLinkedKpiId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [unplannedExplanation, setUnplannedExplanation] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [sections, setSections] = useState<DeliverableSections>(createEmptySections);

  // Visual & Source drafts
  const [sourceDraft, setSourceDraft] = useState<Omit<DeliverableSourceReference, 'id'>>({
    factOrMetric: '',
    sourceName: '',
    sourceLink: '',
    dateAccessedOrPublished: todayIst,
    supportingNote: '',
  });
  const [visualUploadKind, setVisualUploadKind] =
    useState<DeliverableVisualEvidence['kind']>('Screenshot');
  const [visualTitle, setVisualTitle] = useState('');
  const [visualSourceAttr, setVisualSourceAttr] = useState('');
  const [visualExternalUrl, setVisualExternalUrl] = useState('');
  const [diagramModalOpen, setDiagramModalOpen] = useState(false);
  const [diagramTitle, setDiagramTitle] = useState('');
  const [diagramText, setDiagramText] = useState('');
  const [diagramSource, setDiagramSource] = useState('');
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [chartModalOpen, setChartModalOpen] = useState(false);

  // UI feedback states
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'emerald' | 'amber' | 'rose';
    text: string;
  } | null>(null);
  const [previewReport, setPreviewReport] = useState<DailyDeliverableReport | null>(null);
  const [detailReportId, setDetailReportId] = useState<string | null>(null);

  // History filters
  const [filterDate, setFilterDate] = useState('');
  const [filterWeek, setFilterWeek] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterProject, setFilterProject] = useState('');
  const [filterTask, setFilterTask] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Manager Review modal/action state
  const [reviewTargetId, setReviewTargetId] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const myEmployeeId = currentEmp?.id || currentUser.employeeId || currentUser.id;
  const myReports = useMemo(
    () => reports.filter((r) => r.employeeId === myEmployeeId),
    [reports, myEmployeeId]
  );
  const myTasks = useMemo(
    () => db.dailyTasks.filter((t) => t.employeeId === myEmployeeId && t.status !== 'Cancelled'),
    [db.dailyTasks, myEmployeeId]
  );
  const myKpis = useMemo(
    () => db.kpis.filter((k) => k.employeeId === myEmployeeId),
    [db.kpis, myEmployeeId]
  );

  const todayReports = myReports.filter((r) => r.reportingDate === todayIst && r.status !== 'Draft');
  const lastSubmission = myReports.find((r) => r.status !== 'Draft');
  const myDrafts = myReports.filter((r) => r.status === 'Draft');
  const mySubmitted = myReports.filter((r) => r.status === 'Submitted' || r.status === 'Under Review');
  const myReturned = myReports.filter(
    (r) => r.status === 'Returned for Revision' || r.status === 'Additional Info Requested'
  );
  const myApproved = myReports.filter((r) => r.status === 'Approved');
  const myOpenHelp = helpRequests.filter(
    (h) => (h.requesterId === myEmployeeId || h.recipientId === myEmployeeId) && h.status !== 'Resolved'
  );

  const sectionDone = useMemo(() => computeSectionCompletion(sections), [sections]);
  const completedSectionsCount = sectionDone.filter(Boolean).length;
  const completionPct = Math.round((completedSectionsCount / 7) * 100);

  const resetFormToNew = () => {
    setEditingReportId(undefined);
    setReportingDate(todayIst);
    setAllowDateEdit(false);
    setDateOverrideReason('');
    setWorkAssociationType('Assigned Task');
    setLinkedTaskId('');
    setLinkedKpiId('');
    setProjectName('');
    setUnplannedExplanation('');
    setChangeSummary('');
    setSections(createEmptySections());
    setActiveStep(1);
  };

  const loadReportIntoEditor = (rep: DailyDeliverableReport) => {
    setEditingReportId(rep.id);
    setReportingDate(rep.reportingDate);
    setDateOverrideReason(rep.reportingDateOverrideReason || '');
    setAllowDateEdit(rep.reportingDate !== todayIst);
    setWorkAssociationType(rep.workAssociationType);
    setLinkedTaskId(rep.linkedTaskId || '');
    setLinkedKpiId(rep.linkedKpiId || '');
    setProjectName(rep.projectName || '');
    setUnplannedExplanation(rep.unplannedExplanation || '');
    setChangeSummary('');
    setSections(JSON.parse(JSON.stringify(rep.sections)) as DeliverableSections);
    setSubView('create');
    setActiveStep(1);
    setFeedbackBanner({
      tone: 'amber',
      text: `Loaded ${rep.submissionCode} (${rep.status}) into editor.`,
    });
  };

  const buildPayload = () => {
    const taskObj = myTasks.find((t) => t.id === linkedTaskId);
    const kpiObj = myKpis.find((k) => k.id === linkedKpiId);
    return {
      id: editingReportId,
      employeeId: myEmployeeId,
      reportingDate,
      reportingDateOverrideReason: dateOverrideReason || undefined,
      workAssociationType,
      linkedTaskId: taskObj?.id,
      linkedTaskTitle: taskObj?.title,
      linkedKpiId: kpiObj?.id,
      linkedKpiTitle: kpiObj?.kpiMetric,
      linkedKraTitle: kpiObj?.kraTitle,
      projectName: projectName || undefined,
      unplannedExplanation: unplannedExplanation || undefined,
      sections,
      changeSummary: changeSummary || undefined,
    };
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setFeedbackBanner(null);
    try {
      const res = await saveDeliverableDraftApi(buildPayload());
      setEditingReportId(res.report.id);
      onDbSync({ dailyDeliverables: res.dailyDeliverables });
      setFeedbackBanner({
        tone: 'emerald',
        text: `Draft saved (${res.report.submissionCode}) at ${new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.`,
      });
    } catch (err) {
      setFeedbackBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Failed to save draft.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmitReport = async () => {
    setSubmitting(true);
    setFeedbackBanner(null);
    try {
      const res = await submitDeliverableReportApi(buildPayload());
      onDbSync({
        dailyDeliverables: res.dailyDeliverables,
        deliverableHelpRequests: res.deliverableHelpRequests,
      });
      setPreviewReport(res.report);
      resetFormToNew();
      setFeedbackBanner({
        tone: res.syncWarning ? 'amber' : 'emerald',
        text: res.syncWarning
          ? `Report ${res.report.submissionCode} (v${res.report.currentVersion}) submitted & AI-reviewed (${res.report.aiReview?.completenessScore}%). ${res.syncWarning}`
          : `Report ${res.report.submissionCode} (v${res.report.currentVersion}) submitted, AI-reviewed, archived to Drive, and synced to Google Sheets.`,
      });
    } catch (err) {
      setFeedbackBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Submission validation failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPreview = () => {
    const taskObj = myTasks.find((t) => t.id === linkedTaskId);
    const kpiObj = myKpis.find((k) => k.id === linkedKpiId);
    const existing = editingReportId ? reports.find((r) => r.id === editingReportId) : undefined;
    const tempReport: DailyDeliverableReport = {
      id: existing?.id || 'preview',
      submissionCode: existing?.submissionCode || `PREVIEW-${reportingDate.replace(/-/g, '')}`,
      employeeId: myEmployeeId,
      employeeCode: currentEmp?.employeeCode || 'REL',
      employeeName: currentEmp?.name || currentUser.name,
      department: currentEmp?.department || currentUser.department,
      designation: currentEmp?.role || currentUser.role,
      reportingManager: currentEmp?.manager || 'Balaji',
      reportingDate,
      workAssociationType,
      linkedTaskTitle: taskObj?.title,
      linkedKpiTitle: kpiObj?.kpiMetric,
      projectName,
      unplannedExplanation,
      status: existing?.status || 'Draft',
      currentVersion: (existing?.currentVersion || 0) + 1,
      sections,
      versions: existing?.versions || [],
      aiReview: existing?.aiReview,
      reviewHistory: existing?.reviewHistory || [],
      driveReference: existing?.driveReference || {
        folderPath: `Relooka / Daily Deliverables / ${reportingDate.slice(0, 4)} / ${reportingDate.slice(5, 7)} / ${currentEmp?.name || currentUser.name}`,
        rootFolderId: db.organization.driveFolderUrl,
        attachmentDriveFiles: [],
        syncStatus: 'Pending Sync (Local Stored)',
      },
      sheetsSync: existing?.sheetsSync || {
        synced: false,
        tabName: 'Daily Deliverables',
        employeeTabName: (currentEmp?.name || currentUser.name).slice(0, 30),
        rowKey: 'preview',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPreviewReport(tempReport);
  };

  const handleAddSource = () => {
    if (!sourceDraft.factOrMetric.trim() || !sourceDraft.sourceName.trim() || !sourceDraft.sourceLink.trim()) {
      setFeedbackBanner({
        tone: 'rose',
        text: 'Please provide the key fact/number, source name, and a valid source URL.',
      });
      return;
    }
    const newSource: DeliverableSourceReference = {
      id: `src-${Date.now()}`,
      ...sourceDraft,
    };
    setSections((prev) => ({
      ...prev,
      section03DataAndSources: {
        ...prev.section03DataAndSources,
        sources: [...prev.section03DataAndSources.sources, newSource],
      },
    }));
    setSourceDraft({
      factOrMetric: '',
      sourceName: '',
      sourceLink: '',
      dateAccessedOrPublished: todayIst,
      supportingNote: '',
    });
    setFeedbackBanner(null);
  };

  const uploadFileToEvidence = async (file: File, customKind?: DeliverableVisualEvidence['kind']) => {
    if (!visualSourceAttr.trim()) {
      setFeedbackBanner({
        tone: 'rose',
        text: 'Please fill in "Source Attribution" before uploading or pasting a visual.',
      });
      return;
    }
    setUploadingFile(true);
    setFeedbackBanner(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const uploaded = await uploadDeliverableEvidenceApi({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
      });
      const visual: DeliverableVisualEvidence = {
        id: `vis-${Date.now()}`,
        kind: customKind || visualUploadKind,
        title: visualTitle.trim() || file.name,
        sourceAttribution: visualSourceAttr.trim(),
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSize: uploaded.fileSize,
        localUrl: uploaded.localUrl,
        createdAt: uploaded.uploadedAt,
      };
      setSections((prev) => ({
        ...prev,
        section03DataAndSources: {
          ...prev.section03DataAndSources,
          visuals: [...prev.section03DataAndSources.visuals, visual],
        },
      }));
      setVisualTitle('');
      setVisualSourceAttr('');
    } catch (err) {
      setFeedbackBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'File upload failed.',
      });
    } finally {
      setUploadingFile(false);
    }
  };

  const handlePasteScreenshot = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((i) => i.type.startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    const ext = file.type.split('/')[1] || 'png';
    const named = new File([file], `pasted-screenshot-${Date.now()}.${ext}`, { type: file.type });
    await uploadFileToEvidence(named, 'Screenshot');
  };

  const handleAddExternalVisual = () => {
    if (!visualTitle.trim() || !visualSourceAttr.trim() || !visualExternalUrl.trim()) {
      setFeedbackBanner({
        tone: 'rose',
        text: 'Title, external URL, and source attribution are required.',
      });
      return;
    }
    const visual: DeliverableVisualEvidence = {
      id: `vis-${Date.now()}`,
      kind: visualUploadKind,
      title: visualTitle.trim(),
      sourceAttribution: visualSourceAttr.trim(),
      externalUrl: visualExternalUrl.trim(),
      createdAt: new Date().toISOString(),
    };
    setSections((prev) => ({
      ...prev,
      section03DataAndSources: {
        ...prev.section03DataAndSources,
        visuals: [...prev.section03DataAndSources.visuals, visual],
      },
    }));
    setVisualTitle('');
    setVisualSourceAttr('');
    setVisualExternalUrl('');
    setFeedbackBanner(null);
  };

  const handleManagerReviewAction = async (
    reportId: string,
    action: DeliverableReviewDecision['action']
  ) => {
    setReviewing(true);
    setFeedbackBanner(null);
    try {
      const res = await reviewDeliverableReportApi(reportId, action, reviewComment);
      onDbSync({ dailyDeliverables: res.dailyDeliverables });
      setReviewTargetId(null);
      setReviewComment('');
      setFeedbackBanner({
        tone: 'emerald',
        text: `Updated ${res.report.submissionCode} -> ${res.report.status}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Review action failed.',
      });
    } finally {
      setReviewing(false);
    }
  };

  const handleHelpAction = async (
    helpId: string,
    action: 'Acknowledged' | 'Escalated' | 'Resolved'
  ) => {
    try {
      const res = await actOnHelpRequestApi(helpId, {
        action,
        escalatedTo: action === 'Escalated' ? 'Balaji & Debojyoti Roy' : undefined,
      });
      onDbSync({ deliverableHelpRequests: res.deliverableHelpRequests });
      setFeedbackBanner({
        tone: 'emerald',
        text: `Help request ${res.helpRequest.submissionCode} marked ${action}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Failed to update help request.',
      });
    }
  };

  const handleRetrySync = async (reportId: string) => {
    try {
      const res = await retryDeliverableSyncApi(reportId);
      onDbSync({
        dailyDeliverables: reports.map((r) => (r.id === reportId ? res.report : r)),
      });
      setFeedbackBanner({
        tone: res.report.sheetsSync.synced ? 'emerald' : 'amber',
        text: res.report.sheetsSync.synced
          ? `Retry succeeded for ${res.report.submissionCode}.`
          : `Retry queued (${res.report.sheetsSync.error || res.report.driveReference.syncError || 'Google auth required'}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Retry sync failed.',
      });
    }
  };

  const filteredHistory = useMemo(() => {
    const base = isReviewer ? reports : myReports;
    return base.filter((r) => {
      if (filterDate && r.reportingDate !== filterDate) return false;
      if (filterWeek && getIsoWeekKey(r.reportingDate) !== filterWeek) return false;
      if (filterMonth && !r.reportingDate.startsWith(filterMonth)) return false;
      if (
        filterProject &&
        !(r.projectName || '').toLowerCase().includes(filterProject.toLowerCase()) &&
        !(r.unplannedExplanation || '').toLowerCase().includes(filterProject.toLowerCase())
      ) {
        return false;
      }
      if (
        filterTask &&
        !(r.linkedTaskTitle || '').toLowerCase().includes(filterTask.toLowerCase()) &&
        !(r.linkedKpiTitle || '').toLowerCase().includes(filterTask.toLowerCase())
      ) {
        return false;
      }
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      return true;
    });
  }, [reports, myReports, isReviewer, filterDate, filterWeek, filterMonth, filterProject, filterTask, filterStatus]);

  const detailReport = reports.find((r) => r.id === detailReportId) || null;

  const STEP_META = [
    { num: 1, title: '01 – The Problem', short: 'Problem', purpose: 'The problem statement you intend to solve for the day' },
    { num: 2, title: '02 – Solution Hypothesis', short: 'Hypothesis', purpose: 'What you feel is the solution' },
    { num: 3, title: '03 – Data and Sources', short: 'Data & Sources', purpose: 'Data from the sources you have researched on (include relevant sources)' },
    { num: 4, title: '04 – Conclusion', short: 'Conclusion', purpose: 'Conclusion from the data' },
    { num: 5, title: '05 – Arguments For and Against', short: 'Arguments', purpose: 'Arguments to prove or disprove the solution hypothesis based on research' },
    { num: 6, title: '06 – Upcoming Impacts', short: 'Impacts', purpose: 'Upcoming set of impacts that your solution would make' },
    { num: 7, title: '07 – Immediate Help Needed', short: 'Help Needed', purpose: 'What immediate help you need and from whom' },
  ];

  const renderReportList = (list: DailyDeliverableReport[], emptyMsg: string, allowManage = false) => {
    if (list.length === 0) {
      return (
        <Card className="p-8 text-center text-xs text-slate-500">
          {emptyMsg}
        </Card>
      );
    }
    return (
      <div className="space-y-3">
        {list.map((rep) => {
          const completed = rep.aiReview
            ? rep.aiReview.sectionChecks.filter((c) => c.complete).length
            : computeSectionCompletion(rep.sections).filter(Boolean).length;
          const canMgrAct = allowManage && isReviewer && rep.employeeId !== myEmployeeId;
          return (
            <Card key={rep.id} className="p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {rep.submissionCode}
                    </span>
                    <Badge tone={statusTone(rep.status)}>{rep.status}</Badge>
                    <Badge tone="slate">v{rep.currentVersion || 0}</Badge>
                    <span className="text-xs font-bold text-slate-900">
                      {rep.employeeName} ({rep.department})
                    </span>
                    <span className="text-[11px] text-slate-500">• {rep.reportingDate} (IST)</span>
                  </div>
                  <p className="text-xs font-medium text-slate-800 truncate">
                    {rep.workAssociationType}:{' '}
                    {rep.linkedTaskTitle || rep.linkedKpiTitle || rep.projectName || rep.unplannedExplanation || 'Daily Research Entry'}
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-2">
                    <strong>Problem:</strong>{' '}
                    {rep.sections.section01Problem.plainText || rep.sections.section01Problem.whatIsGoingWrong || 'Draft in progress'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setPreviewReport(rep)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </button>
                  <button
                    onClick={() => setDetailReportId(rep.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700"
                  >
                    <Bot className="w-3.5 h-3.5" /> AI &amp; History
                  </button>
                  {(rep.employeeId === myEmployeeId || currentUser.role === 'Admin' || currentUser.role === 'HR') && (
                    <button
                      onClick={() => loadReportIntoEditor(rep)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                    >
                      {rep.status === 'Draft' ? 'Resume Draft' : 'Create Revision'}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                <div className="flex flex-wrap items-center gap-3">
                  <span>Sections: <strong>{completed}/7</strong></span>
                  {rep.aiReview && (
                    <span className="text-indigo-700 font-medium">
                      AI Score: {rep.aiReview.completenessScore}% (Human approval required)
                    </span>
                  )}
                  <span>
                    Drive: <strong>{rep.driveReference?.syncStatus}</strong>
                  </span>
                  <span>
                    Sheets: <strong>{rep.sheetsSync?.synced ? 'Synced' : 'Queued'}</strong>
                  </span>
                </div>
                {(!rep.sheetsSync?.synced || rep.driveReference?.syncStatus !== 'Synced') && rep.status !== 'Draft' && (
                  <button
                    onClick={() => handleRetrySync(rep.id)}
                    className="inline-flex items-center gap-1 text-amber-700 hover:underline font-medium"
                  >
                    <FolderSync className="w-3.5 h-3.5" /> Retry Google Sync
                  </button>
                )}
              </div>

              {canMgrAct && (
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setReviewTargetId(rep.id);
                      setReviewComment('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                  >
                    Open Manager Decision Panel
                  </button>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Deliverables & Standardized 7-Section Research Reporting"
        subtitle="Unified Relooka daily reporting template — document problems, hypotheses, evidence & visuals, conclusions, pros/cons, impacts, and help requests."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {myDrafts.length > 0 && subView === 'create' && !editingReportId && (
              <button
                type="button"
                onClick={() => loadReportIntoEditor(myDrafts[0])}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-medium"
              >
                <Save className="w-3.5 h-3.5" /> Resume Latest Draft ({myDrafts[0].reportingDate})
              </button>
            )}
            {(subView !== 'create' || editingReportId) && (
              <button
                type="button"
                onClick={() => {
                  resetFormToNew();
                  setSubView('create');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
              >
                <FilePlus2 className="w-4 h-4" /> New Daily Entry
              </button>
            )}
          </div>
        }
      />

      {/* Employee Reporting Dashboard KPIs — Clean 4x2 Grid with Zero Overlap */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <DeliverableMetricTile
          label="Today's Status (IST)"
          value={todayReports.length > 0 ? todayReports[0].status : 'Not Submitted'}
          subtext={`Date: ${todayIst}`}
          icon={<Calendar className="w-4 h-4" />}
          tone={todayReports.length > 0 ? 'emerald' : 'amber'}
          onClick={() => setSubView(todayReports.length > 0 ? 'my-submissions' : 'create')}
        />
        <DeliverableMetricTile
          label="Last Submission"
          value={lastSubmission ? lastSubmission.reportingDate : 'None yet'}
          subtext={lastSubmission?.submissionCode || 'Create your first entry'}
          icon={<Clock className="w-4 h-4" />}
          tone="slate"
          onClick={() => setSubView('my-submissions')}
        />
        <DeliverableMetricTile
          label="Total Submitted"
          value={myReports.filter((r) => r.status !== 'Draft').length}
          subtext="All non-draft entries"
          icon={<FileCheck2 className="w-4 h-4" />}
          tone="indigo"
          onClick={() => setSubView('my-submissions')}
        />
        <DeliverableMetricTile
          label="Draft Reports"
          value={myDrafts.length}
          subtext="Saved in progress"
          icon={<Save className="w-4 h-4" />}
          tone="slate"
          onClick={() => setSubView('drafts')}
        />
        <DeliverableMetricTile
          label="Awaiting Review"
          value={mySubmitted.length}
          subtext="Pending manager decision"
          icon={<ClipboardCheck className="w-4 h-4" />}
          tone="indigo"
          onClick={() => setSubView('submitted')}
        />
        <DeliverableMetricTile
          label="Returned for Revision"
          value={myReturned.length}
          subtext="Requires your update"
          icon={<RotateCcw className="w-4 h-4" />}
          tone={myReturned.length > 0 ? 'rose' : 'slate'}
          onClick={() => setSubView('returned')}
        />
        <DeliverableMetricTile
          label="Approved Reports"
          value={myApproved.length}
          subtext="Manager signed off"
          icon={<CheckCircle2 className="w-4 h-4" />}
          tone="emerald"
          onClick={() => setSubView('approved')}
        />
        <DeliverableMetricTile
          label="Open Help Requests"
          value={myOpenHelp.length}
          subtext="Active team escalations"
          icon={<HelpCircle className="w-4 h-4" />}
          tone={myOpenHelp.length > 0 ? 'amber' : 'slate'}
          onClick={() => setSubView('help-requests')}
        />
      </div>

      {/* Sub-Navigation */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-1.5 shadow-xs flex flex-wrap gap-1">
        {(
          [
            ['create', 'Create Daily Entry'],
            ['my-submissions', `My Submissions (${myReports.length})`],
            ['drafts', `Drafts (${myDrafts.length})`],
            ['submitted', `Submitted (${mySubmitted.length})`],
            ['returned', `Returned (${myReturned.length})`],
            ['approved', `Approved (${myApproved.length})`],
            ['history', 'Submission History'],
            ['help-requests', `Help Requests (${helpRequests.filter((h) => h.status !== 'Resolved').length})`],
            ...(isReviewer ? [['manager-review', `Manager Review (${reports.filter((r) => r.status === 'Submitted' || r.status === 'Under Review').length})`] as const] : []),
          ] as ReadonlyArray<readonly [SubView, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubView(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              subView === id
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedbackBanner.tone === 'emerald'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedbackBanner.tone === 'rose'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button onClick={() => setFeedbackBanner(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW 1: CREATE / EDIT 7-SECTION DAILY ENTRY */}
      {subView === 'create' && (
        <div className="space-y-5">
          {/* Verified Employee Identity & Work Association Banner (Matches PPTX Header) */}
          <Card className="overflow-hidden border-slate-300">
            <div className="px-5 py-3.5 bg-black text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <RelookaLogo size="sm" variant="dark" />
                <div className="text-xs">
                  <p className="font-bold text-amber-400 uppercase tracking-wider">
                    RELOOKA • DAILY RESEARCH ENTRY TEMPLATE (7 SECTIONS)
                  </p>
                  <p className="text-slate-300 text-[11px]">
                    Authenticated Identity: <strong className="text-white">{currentEmp?.name || currentUser.name}</strong> ({currentEmp?.employeeCode}) • {currentEmp?.role} • {currentEmp?.department} • Mgr: {currentEmp?.manager}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">DATE (Asia/Kolkata):</span>
                <input
                  type="date"
                  value={reportingDate}
                  readOnly={!allowDateEdit}
                  onChange={(e) => setReportingDate(e.target.value)}
                  className={`px-2.5 py-1 rounded border text-xs ${
                    allowDateEdit
                      ? 'bg-white text-slate-900 border-amber-400'
                      : 'bg-slate-900 text-amber-300 border-slate-700'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setAllowDateEdit((v) => !v)}
                  className="text-[11px] text-amber-300 hover:underline"
                >
                  {allowDateEdit ? 'Lock Today' : 'Correct Date'}
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3 text-xs">
              <div className="px-3 py-2 rounded-lg bg-indigo-50/70 border border-indigo-200/80 text-[11px] text-indigo-950 flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                <span>{getRoleGuidance(currentEmp?.department || currentUser.department, currentEmp?.role || currentUser.role)}</span>
              </div>
              {allowDateEdit && reportingDate !== todayIst && (
                <div>
                  <label className="block font-semibold text-amber-800 mb-1">
                    Date Correction Reason (Required for non-today Asia/Kolkata entries)
                  </label>
                  <input
                    value={dateOverrideReason}
                    onChange={(e) => setDateOverrideReason(e.target.value)}
                    placeholder="e.g. Backfilling verified leave-return entry authorized by manager"
                    className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Work Association Category *
                  </label>
                  <select
                    value={workAssociationType}
                    onChange={(e) =>
                      setWorkAssociationType(e.target.value as DailyDeliverableReport['workAssociationType'])
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Assigned Task">Assigned Daily Task</option>
                    <option value="KPI/KRA">Linked KPI / KRA</option>
                    <option value="Project">Active Project / Workstream</option>
                    <option value="Unplanned Initiative / Additional Work">
                      Unplanned Initiative / Additional Work
                    </option>
                  </select>
                </div>

                {workAssociationType === 'Assigned Task' && (
                  <div className="md:col-span-8">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Select Assigned Task
                    </label>
                    <select
                      value={linkedTaskId}
                      onChange={(e) => setLinkedTaskId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Select task (or choose Unplanned Initiative if none matches) --</option>
                      {myTasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          [{t.priority}] {t.title} (Due {t.deadline})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {workAssociationType === 'KPI/KRA' && (
                  <div className="md:col-span-8">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Select Linked KPI / KRA
                    </label>
                    <select
                      value={linkedKpiId}
                      onChange={(e) => setLinkedKpiId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Select KPI/KRA Scorecard --</option>
                      {myKpis.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.kraTitle} — {k.kpiMetric} ({k.current}/{k.target} {k.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {workAssociationType === 'Project' && (
                  <div className="md:col-span-8">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Project / Workstream Name *
                    </label>
                    <input
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      placeholder="e.g. Delhi NCR Pilot Fulfilment Dry Run"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                )}

                {workAssociationType === 'Unplanned Initiative / Additional Work' && (
                  <div className="md:col-span-8">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Explanation for Unplanned / Additional Work *
                    </label>
                    <input
                      value={unplannedExplanation}
                      onChange={(e) => setUnplannedExplanation(e.target.value)}
                      placeholder="Explain why this unplanned initiative was prioritized today"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                )}
              </div>

              {editingReportId && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Revision / Edit Note (Preserves original version history)
                  </label>
                  <input
                    value={changeSummary}
                    onChange={(e) => setChangeSummary(e.target.value)}
                    placeholder="e.g. Added verified lender unit economics source and updated verdict explanation"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              )}
            </div>

            {/* Progress Bar & 7-Step Selector */}
            <div className="p-4 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">
                  Template Completion: {completedSectionsCount} of 7 Sections ({completionPct}%)
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllSections((v) => !v)}
                  className="text-indigo-600 hover:underline font-medium"
                >
                  {showAllSections ? 'Switch to Step-by-Step View' : 'Expand All 7 Sections'}
                </button>
              </div>
              <ProgressBar value={completionPct} tone={completionPct === 100 ? 'emerald' : 'indigo'} />
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
                {STEP_META.map((step, idx) => {
                  const done = sectionDone[idx];
                  const isCurrent = !showAllSections && activeStep === step.num;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      onClick={() => {
                        setShowAllSections(false);
                        setActiveStep(step.num);
                      }}
                      className={`p-2 rounded-lg border text-left transition-colors text-[11px] ${
                        isCurrent
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : done
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>0{step.num}</span>
                        {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </div>
                      <p className="truncate font-medium mt-0.5">{step.short}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* SECTION 01 – THE PROBLEM */}
          {(showAllSections || activeStep === 1) && (
            <Card className="p-5 space-y-4 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    ENTRY 1 OF 7
                  </span>
                  <h3 className="text-base font-bold text-slate-900">01 – THE PROBLEM</h3>
                  <p className="text-xs text-slate-500">
                    The problem statement you intend to solve for the day — Who is affected, what is going wrong, and why does it matter now?
                  </p>
                </div>
                <Badge tone={sectionDone[0] ? 'emerald' : 'slate'}>
                  {sectionDone[0] ? 'Complete' : 'Required'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Who is affected?</label>
                  <input
                    value={sections.section01Problem.whoIsAffected}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section01Problem: { ...sections.section01Problem, whoIsAffected: e.target.value },
                      })
                    }
                    placeholder="e.g. Delhi NCR first-time garment lenders & renters"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">What exactly is going wrong?</label>
                  <input
                    value={sections.section01Problem.whatIsGoingWrong}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section01Problem: { ...sections.section01Problem, whatIsGoingWrong: e.target.value },
                      })
                    }
                    placeholder="e.g. Drop-off at deposit step during checkout"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Why does the problem matter now?</label>
                  <input
                    value={sections.section01Problem.whyItMattersNow}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section01Problem: { ...sections.section01Problem, whyItMattersNow: e.target.value },
                      })
                    }
                    placeholder="e.g. Blocks Week 6 pilot launch conversion target"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Work undertaken to understand/address it</label>
                  <input
                    value={sections.section01Problem.workUndertaken}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section01Problem: { ...sections.section01Problem, workUndertaken: e.target.value },
                      })
                    }
                    placeholder="e.g. Audited 5 user interviews and checkout session logs"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Your Entry (One or More Paragraphs) *
                </label>
                <RichTextEditor
                  ariaLabel="Section 01 Problem Narrative"
                  valueHtml={sections.section01Problem.narrativeHtml}
                  placeholder="Describe the problem statement in full detail across one or more paragraphs..."
                  onChange={(html, plain) =>
                    setSections((prev) => ({
                      ...prev,
                      section01Problem: { ...prev.section01Problem, narrativeHtml: html, plainText: plain },
                    }))
                  }
                />
              </div>

              <div className="text-xs">
                <label className="block font-medium text-slate-500 mb-1">
                  Only if genuinely Not Applicable — state reason instead of fabricating:
                </label>
                <input
                  value={sections.section01Problem.notApplicableReason || ''}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      section01Problem: { ...sections.section01Problem, notApplicableReason: e.target.value },
                    })
                  }
                  placeholder="Leave blank if applicable"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>
            </Card>
          )}

          {/* SECTION 02 – SOLUTION HYPOTHESIS */}
          {(showAllSections || activeStep === 2) && (
            <Card className="p-5 space-y-4 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    ENTRY 2 OF 7
                  </span>
                  <h3 className="text-base font-bold text-slate-900">02 – SOLUTION HYPOTHESIS</h3>
                  <p className="text-xs text-slate-500">
                    What you feel is the solution — Frame as: &ldquo;If we do X, then Y will happen, because Z.&rdquo;
                  </p>
                </div>
                <Badge tone={sectionDone[1] ? 'emerald' : 'slate'}>
                  {sectionDone[1] ? 'Complete' : 'Required'}
                </Badge>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-amber-950 mb-1">If we do X (Proposed Action) *</label>
                  <input
                    value={sections.section02Hypothesis.ifWeDoX}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section02Hypothesis: { ...sections.section02Hypothesis, ifWeDoX: e.target.value },
                      })
                    }
                    placeholder="e.g. offer tiered refundable security deposits"
                    className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-amber-950 mb-1">Then Y will happen (Expected Outcome) *</label>
                  <input
                    value={sections.section02Hypothesis.thenYWillHappen}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section02Hypothesis: { ...sections.section02Hypothesis, thenYWillHappen: e.target.value },
                      })
                    }
                    placeholder="e.g. checkout completion rises by 20%"
                    className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-amber-950 mb-1">Because Z (Rationale) *</label>
                  <input
                    value={sections.section02Hypothesis.becauseZ}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section02Hypothesis: { ...sections.section02Hypothesis, becauseZ: e.target.value },
                      })
                    }
                    placeholder="e.g. lower upfront cash friction builds renter trust"
                    className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Detailed Solution Hypothesis Narrative (One or More Paragraphs)
                </label>
                <RichTextEditor
                  ariaLabel="Section 02 Hypothesis Narrative"
                  valueHtml={sections.section02Hypothesis.narrativeHtml}
                  placeholder="Elaborate on the proposed action, expected outcome, and underlying assumptions..."
                  onChange={(html, plain) =>
                    setSections((prev) => ({
                      ...prev,
                      section02Hypothesis: { ...prev.section02Hypothesis, narrativeHtml: html, plainText: plain },
                    }))
                  }
                />
              </div>

              <div className="text-xs">
                <input
                  value={sections.section02Hypothesis.notApplicableReason || ''}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      section02Hypothesis: { ...sections.section02Hypothesis, notApplicableReason: e.target.value },
                    })
                  }
                  placeholder="N/A reason (leave blank if applicable)"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>
            </Card>
          )}

          {/* SECTION 03 – DATA AND SOURCES */}
          {(showAllSections || activeStep === 3) && (
            <Card className="p-5 space-y-5 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    ENTRY 3 OF 7
                  </span>
                  <h3 className="text-base font-bold text-slate-900">03 – DATA AND SOURCES</h3>
                  <p className="text-xs text-slate-500">
                    Key facts, numbers, and research findings with source name, link, date, and visual evidence (tables, charts, plots, diagrams, screenshots).
                  </p>
                </div>
                <Badge tone={sectionDone[2] ? 'emerald' : 'slate'}>
                  {sectionDone[2] ? 'Complete' : 'Required'}
                </Badge>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Research Findings &amp; Observations (One or More Paragraphs)
                </label>
                <RichTextEditor
                  ariaLabel="Section 03 Data Narrative"
                  valueHtml={sections.section03DataAndSources.narrativeHtml}
                  placeholder="Summarize key facts, statistics, and observations. Use structured source entries and visual frames below rather than turning tabular/chart data into long walls of text."
                  onChange={(html, plain) =>
                    setSections((prev) => ({
                      ...prev,
                      section03DataAndSources: { ...prev.section03DataAndSources, narrativeHtml: html, plainText: plain },
                    }))
                  }
                />
              </div>

              {/* Structured Source References */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-indigo-600" />
                  Structured Source Citations ({sections.section03DataAndSources.sources.length})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <input
                    value={sourceDraft.factOrMetric}
                    onChange={(e) => setSourceDraft({ ...sourceDraft, factOrMetric: e.target.value })}
                    placeholder="Key fact / number / stat *"
                    className="md:col-span-4 px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    value={sourceDraft.sourceName}
                    onChange={(e) => setSourceDraft({ ...sourceDraft, sourceName: e.target.value })}
                    placeholder="Source name *"
                    className="md:col-span-3 px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    value={sourceDraft.sourceLink}
                    onChange={(e) => setSourceDraft({ ...sourceDraft, sourceLink: e.target.value })}
                    placeholder="https://source-link... *"
                    className="md:col-span-3 px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    type="date"
                    value={sourceDraft.dateAccessedOrPublished}
                    onChange={(e) => setSourceDraft({ ...sourceDraft, dateAccessedOrPublished: e.target.value })}
                    className="md:col-span-2 px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={sourceDraft.supportingNote}
                    onChange={(e) => setSourceDraft({ ...sourceDraft, supportingNote: e.target.value })}
                    placeholder="Optional supporting context"
                    className="flex-1 min-w-[200px] px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddSource}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                  >
                    + Add Source Citation
                  </button>
                </div>

                {sections.section03DataAndSources.sources.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {sections.section03DataAndSources.sources.map((src) => (
                      <div
                        key={src.id}
                        className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-start justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{src.factOrMetric}</p>
                          <p className="text-[11px] text-slate-600">
                            {src.sourceName} • {src.dateAccessedOrPublished} •{' '}
                            <a href={src.sourceLink} target="_blank" rel="noreferrer" className="text-indigo-600 underline">
                              {src.sourceLink}
                            </a>
                          </p>
                          {src.supportingNote && <p className="text-[11px] text-slate-500">{src.supportingNote}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSections((prev) => ({
                              ...prev,
                              section03DataAndSources: {
                                ...prev.section03DataAndSources,
                                sources: prev.section03DataAndSources.sources.filter((x) => x.id !== src.id),
                              },
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Visual Evidence (Table, Chart, Plot, Diagram, Screenshot, Document) */}
              <div
                onPaste={handlePasteScreenshot}
                className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900">
                      VISUALS | TABLES, CHARTS, PLOTS, DIAGRAMS, SCREENSHOTS &amp; DOCUMENTS
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Every visual must include a Source attribution. You can also paste a screenshot directly here (Ctrl+V). Uploaded files archive to Relooka Google Drive.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTableModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 font-medium"
                    >
                      <Table2 className="w-3.5 h-3.5 text-indigo-600" /> + Table
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 font-medium"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-indigo-600" /> + Chart / Plot
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiagramModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 font-medium"
                    >
                      <Network className="w-3.5 h-3.5 text-indigo-600" /> + Diagram / Figure
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <select
                    value={visualUploadKind}
                    onChange={(e) => setVisualUploadKind(e.target.value as DeliverableVisualEvidence['kind'])}
                    className="md:col-span-3 px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Screenshot">Screenshot</option>
                    <option value="Chart">Chart Image</option>
                    <option value="Plot or Graph">Plot or Graph Image</option>
                    <option value="Diagram or Figure">Diagram or Figure Image</option>
                    <option value="Table">Table Image/CSV</option>
                    <option value="Document">Supporting Document (PDF/DOCX/XLSX)</option>
                  </select>
                  <input
                    value={visualTitle}
                    onChange={(e) => setVisualTitle(e.target.value)}
                    placeholder="Visual title *"
                    className="md:col-span-4 px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    value={visualSourceAttr}
                    onChange={(e) => setVisualSourceAttr(e.target.value)}
                    placeholder="Source attribution (required) *"
                    className="md:col-span-5 px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium cursor-pointer">
                    {uploadingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    {uploadingFile ? 'Uploading...' : 'Upload Image / Document'}
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.pdf,.csv,.xlsx,.docx,.txt,.md,.pptx"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadFileToEvidence(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    value={visualExternalUrl}
                    onChange={(e) => setVisualExternalUrl(e.target.value)}
                    placeholder="Or paste external chart/Drive link (https://...)"
                    className="flex-1 min-w-[220px] px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddExternalVisual}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-medium"
                  >
                    + Add External Visual Link
                  </button>
                </div>

                {sections.section03DataAndSources.visuals.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {sections.section03DataAndSources.visuals.map((v) => (
                      <div key={v.id} className="relative">
                        <VisualEvidenceRenderer visual={v} />
                        <button
                          type="button"
                          onClick={() =>
                            setSections((prev) => ({
                              ...prev,
                              section03DataAndSources: {
                                ...prev.section03DataAndSources,
                                visuals: prev.section03DataAndSources.visuals.filter((x) => x.id !== v.id),
                              },
                            }))
                          }
                          title="Remove visual"
                          className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-800/80 text-white hover:bg-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="text-xs">
                <input
                  value={sections.section03DataAndSources.notApplicableReason || ''}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      section03DataAndSources: { ...sections.section03DataAndSources, notApplicableReason: e.target.value },
                    })
                  }
                  placeholder="N/A reason (leave blank if applicable)"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>
            </Card>
          )}

          {/* SECTION 04 – CONCLUSION */}
          {(showAllSections || activeStep === 4) && (
            <Card className="p-5 space-y-4 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    ENTRY 4 OF 7
                  </span>
                  <h3 className="text-base font-bold text-slate-900">04 – CONCLUSION</h3>
                  <p className="text-xs text-slate-500">
                    Conclusion from the data — Explain in your own words what the data tells us and why it is significant.
                  </p>
                </div>
                <Badge tone={sectionDone[3] ? 'emerald' : 'slate'}>
                  {sectionDone[3] ? 'Complete' : 'Required'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">What do the findings indicate?</label>
                  <input
                    value={sections.section04Conclusion.findingsIndication}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section04Conclusion: { ...sections.section04Conclusion, findingsIndication: e.target.value },
                      })
                    }
                    placeholder="Key takeaway synthesized from Section 03 evidence"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">What is the significance of the findings?</label>
                  <input
                    value={sections.section04Conclusion.significance}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section04Conclusion: { ...sections.section04Conclusion, significance: e.target.value },
                      })
                    }
                    placeholder="How this informs our pilot decision or architecture"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Your Conclusion in Your Own Words (One or More Paragraphs) *
                </label>
                <RichTextEditor
                  ariaLabel="Section 04 Conclusion Narrative"
                  valueHtml={sections.section04Conclusion.narrativeHtml}
                  placeholder="Write what you have understood and what conclusions can reasonably be drawn..."
                  onChange={(html, plain) =>
                    setSections((prev) => ({
                      ...prev,
                      section04Conclusion: { ...prev.section04Conclusion, narrativeHtml: html, plainText: plain },
                    }))
                  }
                />
              </div>

              <div className="text-xs">
                <input
                  value={sections.section04Conclusion.notApplicableReason || ''}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      section04Conclusion: { ...sections.section04Conclusion, notApplicableReason: e.target.value },
                    })
                  }
                  placeholder="N/A reason (leave blank if applicable)"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>
            </Card>
          )}

          {/* SECTION 05 – ARGUMENTS FOR AND AGAINST */}
          {(showAllSections || activeStep === 5) && (
            <Card className="p-5 space-y-4 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    ENTRY 5 OF 7
                  </span>
                  <h3 className="text-base font-bold text-slate-900">05 – ARGUMENTS FOR AND AGAINST</h3>
                  <p className="text-xs text-slate-500">
                    Arguments to prove or disprove the solution hypothesis based on research. Select &ldquo;Still Open&rdquo; honestly if evidence is insufficient.
                  </p>
                </div>
                <Badge tone={sectionDone[4] ? 'emerald' : 'slate'}>
                  {sectionDone[4] ? 'Complete' : 'Required'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-emerald-800">
                    1. Arguments Supporting the Hypothesis
                  </label>
                  <RichTextEditor
                    ariaLabel="Section 05 Supporting Arguments"
                    valueHtml={sections.section05Arguments.supportingHtml}
                    placeholder="Evidence supporting the solution, positive findings, relevant research..."
                    onChange={(html, plain) =>
                      setSections((prev) => ({
                        ...prev,
                        section05Arguments: {
                          ...prev.section05Arguments,
                          supportingHtml: html,
                          supportingPlainText: plain,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-rose-800">
                    2. Arguments Challenging the Hypothesis
                  </label>
                  <RichTextEditor
                    ariaLabel="Section 05 Challenging Arguments"
                    valueHtml={sections.section05Arguments.challengingHtml}
                    placeholder="Evidence against, risks, limitations, conflicting findings, alternative explanations..."
                    onChange={(html, plain) =>
                      setSections((prev) => ({
                        ...prev,
                        section05Arguments: {
                          ...prev.section05Arguments,
                          challengingHtml: html,
                          challengingPlainText: plain,
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <label className="block font-bold text-slate-800">3. Final Verdict *</label>
                <div className="flex flex-wrap gap-2">
                  {(['Proved', 'Disproved', 'Still Open'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        setSections({
                          ...sections,
                          section05Arguments: { ...sections.section05Arguments, verdict: v },
                        })
                      }
                      className={`px-4 py-2 rounded-lg border font-semibold transition-colors ${
                        sections.section05Arguments.verdict === v
                          ? v === 'Proved'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : v === 'Disproved'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <input
                  value={sections.section05Arguments.verdictExplanation}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      section05Arguments: { ...sections.section05Arguments, verdictExplanation: e.target.value },
                    })
                  }
                  placeholder="Short explanation supporting your selected verdict *"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div className="text-xs">
                <input
                  value={sections.section05Arguments.notApplicableReason || ''}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      section05Arguments: { ...sections.section05Arguments, notApplicableReason: e.target.value },
                    })
                  }
                  placeholder="N/A reason (leave blank if applicable)"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>
            </Card>
          )}

          {/* SECTION 06 – UPCOMING IMPACTS */}
          {(showAllSections || activeStep === 6) && (
            <Card className="p-5 space-y-4 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    ENTRY 6 OF 7
                  </span>
                  <h3 className="text-base font-bold text-slate-900">06 – UPCOMING IMPACTS</h3>
                  <p className="text-xs text-slate-500">
                    Upcoming set of impacts that your solution would make — Clearly distinguish expected future impacts from outcomes already achieved.
                  </p>
                </div>
                <Badge tone={sectionDone[5] ? 'emerald' : 'slate'}>
                  {sectionDone[5] ? 'Complete' : 'Required'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Impact on Customers</label>
                  <input
                    value={sections.section06UpcomingImpacts.customersImpact}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: { ...sections.section06UpcomingImpacts, customersImpact: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Impact on Lenders</label>
                  <input
                    value={sections.section06UpcomingImpacts.lendersImpact}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: { ...sections.section06UpcomingImpacts, lendersImpact: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Impact on Operations</label>
                  <input
                    value={sections.section06UpcomingImpacts.operationsImpact}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: { ...sections.section06UpcomingImpacts, operationsImpact: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Business Performance</label>
                  <input
                    value={sections.section06UpcomingImpacts.businessPerformanceImpact}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: {
                          ...sections.section06UpcomingImpacts,
                          businessPerformanceImpact: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product Development</label>
                  <input
                    value={sections.section06UpcomingImpacts.productDevelopmentImpact}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: {
                          ...sections.section06UpcomingImpacts,
                          productDevelopmentImpact: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expected Impact / Completion Date</label>
                  <input
                    type="date"
                    value={sections.section06UpcomingImpacts.expectedImpactDate}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: {
                          ...sections.section06UpcomingImpacts,
                          expectedImpactDate: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Short-term Implications</label>
                  <input
                    value={sections.section06UpcomingImpacts.shortTermImplications}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: {
                          ...sections.section06UpcomingImpacts,
                          shortTermImplications: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Long-term Implications</label>
                  <input
                    value={sections.section06UpcomingImpacts.longTermImplications}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: {
                          ...sections.section06UpcomingImpacts,
                          longTermImplications: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Dependencies &amp; Risks</label>
                  <input
                    value={sections.section06UpcomingImpacts.dependenciesAndRisks}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section06UpcomingImpacts: {
                          ...sections.section06UpcomingImpacts,
                          dependenciesAndRisks: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block font-semibold text-slate-700 mb-1">
                  Already Achieved Today (Explicitly separated from projected impacts above)
                </label>
                <input
                  value={sections.section06UpcomingImpacts.alreadyAchievedNote || ''}
                  onChange={(e) =>
                    setSections({
                      ...sections,
                      section06UpcomingImpacts: {
                        ...sections.section06UpcomingImpacts,
                        alreadyAchievedNote: e.target.value,
                      },
                    })
                  }
                  placeholder="Optional: state only what has already been completed/verified today"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-emerald-50/40"
                />
              </div>

              <div>
                <RichTextEditor
                  ariaLabel="Section 06 Upcoming Impacts Narrative"
                  valueHtml={sections.section06UpcomingImpacts.narrativeHtml}
                  placeholder="Summarize expected upcoming impacts and timeline..."
                  onChange={(html, plain) =>
                    setSections((prev) => ({
                      ...prev,
                      section06UpcomingImpacts: { ...prev.section06UpcomingImpacts, narrativeHtml: html, plainText: plain },
                    }))
                  }
                />
              </div>
            </Card>
          )}

          {/* SECTION 07 – IMMEDIATE HELP NEEDED */}
          {(showAllSections || activeStep === 7) && (
            <Card className="p-5 space-y-4 border-l-4 border-l-amber-500">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                    ENTRY 7 OF 7
                  </span>
                  <h3 className="text-base font-bold text-slate-900">07 – IMMEDIATE HELP NEEDED</h3>
                  <p className="text-xs text-slate-500">
                    What immediate help you need and from whom — Generates an actionable help request routed directly to the selected colleague, manager, or department.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(sections.section07ImmediateHelpNeeded.noHelpNeeded)}
                    onChange={(e) =>
                      setSections({
                        ...sections,
                        section07ImmediateHelpNeeded: {
                          ...sections.section07ImmediateHelpNeeded,
                          noHelpNeeded: e.target.checked,
                        },
                      })
                    }
                  />
                  No immediate help needed today
                </label>
              </div>

              {!sections.section07ImmediateHelpNeeded.noHelpNeeded && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      What assistance is required? *
                    </label>
                    <input
                      value={sections.section07ImmediateHelpNeeded.assistanceRequired}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          section07ImmediateHelpNeeded: {
                            ...sections.section07ImmediateHelpNeeded,
                            assistanceRequired: e.target.value,
                          },
                        })
                      }
                      placeholder="e.g. Sign off on Bengaluru laundry SLA rate card"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Requested Person / Team (Verified Employee Directory) *
                    </label>
                    <select
                      value={sections.section07ImmediateHelpNeeded.requestedRecipientId || ''}
                      onChange={(e) => {
                        const emp = db.employees.find((x) => x.id === e.target.value);
                        setSections({
                          ...sections,
                          section07ImmediateHelpNeeded: {
                            ...sections.section07ImmediateHelpNeeded,
                            requestedRecipientId: emp?.id || '',
                            requestedRecipientName: emp?.name || '',
                            requestedRecipientDepartment: emp?.department || '',
                          },
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Select verified colleague or manager --</option>
                      {db.employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} — {e.role} ({e.department})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Why is it needed?</label>
                    <input
                      value={sections.section07ImmediateHelpNeeded.whyNeeded}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          section07ImmediateHelpNeeded: {
                            ...sections.section07ImmediateHelpNeeded,
                            whyNeeded: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">What have you already tried?</label>
                    <input
                      value={sections.section07ImmediateHelpNeeded.alreadyTried}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          section07ImmediateHelpNeeded: {
                            ...sections.section07ImmediateHelpNeeded,
                            alreadyTried: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Required Deadline</label>
                    <input
                      type="date"
                      value={sections.section07ImmediateHelpNeeded.requiredDeadline}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          section07ImmediateHelpNeeded: {
                            ...sections.section07ImmediateHelpNeeded,
                            requiredDeadline: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Consequence of not receiving assistance
                    </label>
                    <input
                      value={sections.section07ImmediateHelpNeeded.consequenceIfNotReceived}
                      onChange={(e) =>
                        setSections({
                          ...sections,
                          section07ImmediateHelpNeeded: {
                            ...sections.section07ImmediateHelpNeeded,
                            consequenceIfNotReceived: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div>
                <RichTextEditor
                  ariaLabel="Section 07 Immediate Help Narrative"
                  valueHtml={sections.section07ImmediateHelpNeeded.narrativeHtml}
                  placeholder="Optional extra context for your help request..."
                  minHeightClass="min-h-[80px]"
                  onChange={(html, plain) =>
                    setSections((prev) => ({
                      ...prev,
                      section07ImmediateHelpNeeded: {
                        ...prev.section07ImmediateHelpNeeded,
                        narrativeHtml: html,
                        plainText: plain,
                      },
                    }))
                  }
                />
              </div>
            </Card>
          )}

          {/* Action Footer Bar */}
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-white">
            <div className="flex items-center gap-2 text-xs">
              {!showAllSections && (
                <>
                  <button
                    type="button"
                    disabled={activeStep <= 1}
                    onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
                  >
                    Previous Section
                  </button>
                  <button
                    type="button"
                    disabled={activeStep >= 7}
                    onClick={() => setActiveStep((s) => Math.min(7, s + 1))}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
                  >
                    Next Section
                  </button>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={savingDraft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 font-medium"
              >
                <Save className="w-3.5 h-3.5" />
                {savingDraft ? 'Saving...' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={handleOpenPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-400/50 text-amber-300 hover:bg-slate-800 font-medium"
              >
                <Eye className="w-3.5 h-3.5" /> Preview Report
              </button>
              <button
                type="button"
                onClick={handleSubmitReport}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {submitting ? 'Submitting & Running AI Review...' : editingReportId ? 'Submit Daily Report / Revision' : 'Submit Daily Report'}
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* VIEW 2..6: LISTS */}
      {subView === 'my-submissions' && renderReportList(myReports, 'No daily deliverable reports created yet.')}
      {subView === 'drafts' && renderReportList(myDrafts, 'No saved draft reports.')}
      {subView === 'submitted' && renderReportList(mySubmitted, 'No reports currently awaiting review.')}
      {subView === 'returned' && renderReportList(myReturned, 'No reports returned for revision.')}
      {subView === 'approved' && renderReportList(myApproved, 'No approved reports yet.')}

      {/* VIEW 7: SUBMISSION HISTORY WITH FILTERS */}
      {subView === 'history' && (
        <div className="space-y-4">
          <Card className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              placeholder="Date"
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
            <input
              value={filterWeek}
              onChange={(e) => setFilterWeek(e.target.value)}
              placeholder="Week (e.g. 2026-W49)"
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
            <input
              value={filterProject}
              onChange={(e) => setFilterProject(e.target.value)}
              placeholder="Filter by Project..."
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
            <input
              value={filterTask}
              onChange={(e) => setFilterTask(e.target.value)}
              placeholder="Filter by Task / KPI..."
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Submitted">Submitted</option>
              <option value="Under Review">Under Review</option>
              <option value="Additional Info Requested">Additional Info Requested</option>
              <option value="Returned for Revision">Returned for Revision</option>
              <option value="Approved">Approved</option>
            </select>
          </Card>
          {renderReportList(filteredHistory, 'No daily deliverable reports match your selected filters.', isReviewer)}
        </div>
      )}

      {/* VIEW 8: ACTIONABLE HELP REQUESTS */}
      {subView === 'help-requests' && (
        <div className="space-y-3">
          {helpRequests.length === 0 ? (
            <Card className="p-8 text-center text-xs text-slate-500">
              No immediate help requests raised yet.
            </Card>
          ) : (
            helpRequests.map((h) => (
              <Card key={h.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-indigo-700">{h.submissionCode}</span>
                    <Badge
                      tone={
                        h.status === 'Resolved'
                          ? 'emerald'
                          : h.status === 'Escalated'
                          ? 'rose'
                          : h.status === 'Acknowledged'
                          ? 'indigo'
                          : 'amber'
                      }
                    >
                      {h.status}
                    </Badge>
                    <span className="font-semibold text-slate-900">
                      {h.requesterName} → {h.recipientName}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Deadline: <strong>{h.requiredDeadline || 'ASAP'}</strong>
                  </span>
                </div>
                <p className="text-slate-800 font-medium">{h.assistanceRequired}</p>
                {h.alreadyTried && <p className="text-slate-600"><strong>Already Tried:</strong> {h.alreadyTried}</p>}
                {h.consequence && <p className="text-rose-700"><strong>Consequence:</strong> {h.consequence}</p>}
                {h.status !== 'Resolved' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => handleHelpAction(h.id, 'Acknowledged')}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium"
                    >
                      Acknowledge
                    </button>
                    <button
                      onClick={() => handleHelpAction(h.id, 'Escalated')}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium"
                    >
                      Escalate to Management
                    </button>
                    <button
                      onClick={() => handleHelpAction(h.id, 'Resolved')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-medium"
                    >
                      Mark Resolved
                    </button>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* VIEW 9: MANAGER REVIEW DASHBOARD */}
      {subView === 'manager-review' && isReviewer && (
        <div className="space-y-4">
          <Card className="p-4 bg-indigo-50/50 border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <p className="font-bold text-indigo-950">
                Management Review &amp; Approval Authority ({currentUser.name} • {currentUser.role})
              </p>
              <p className="text-indigo-800">
                AI reviews are advisory only — reports are never auto-approved. Reviewers retain final decision authority.
              </p>
            </div>
            <Badge tone="indigo">
              {reports.filter((r) => r.status !== 'Draft').length} Total Submitted Reports
            </Badge>
          </Card>
          {renderReportList(
            reports.filter((r) => r.status !== 'Draft'),
            'No submitted daily deliverable reports awaiting review yet.',
            true
          )}
        </div>
      )}

      {/* MODALS */}
      <TableBuilderModal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        onInsert={(v) =>
          setSections((prev) => ({
            ...prev,
            section03DataAndSources: {
              ...prev.section03DataAndSources,
              visuals: [...prev.section03DataAndSources.visuals, v],
            },
          }))
        }
      />

      <ChartBuilderModal
        open={chartModalOpen}
        onClose={() => setChartModalOpen(false)}
        onInsert={(v) =>
          setSections((prev) => ({
            ...prev,
            section03DataAndSources: {
              ...prev.section03DataAndSources,
              visuals: [...prev.section03DataAndSources.visuals, v],
            },
          }))
        }
      />

      <Modal open={diagramModalOpen} title="Insert Diagram or Figure (Section 03)" onClose={() => setDiagramModalOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!diagramSource.trim()) return;
            setSections((prev) => ({
              ...prev,
              section03DataAndSources: {
                ...prev.section03DataAndSources,
                visuals: [
                  ...prev.section03DataAndSources.visuals,
                  {
                    id: `vis-${Date.now()}`,
                    kind: 'Diagram or Figure',
                    title: diagramTitle.trim() || 'Process Diagram',
                    sourceAttribution: diagramSource.trim(),
                    diagramText: diagramText.trim(),
                    createdAt: new Date().toISOString(),
                  },
                ],
              },
            }));
            setDiagramModalOpen(false);
            setDiagramTitle('');
            setDiagramText('');
            setDiagramSource('');
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Diagram Title *</label>
            <input
              required
              value={diagramTitle}
              onChange={(e) => setDiagramTitle(e.target.value)}
              placeholder="e.g. Rental Pickup & QC Flow"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Flow / Diagram Specification *</label>
            <textarea
              required
              rows={4}
              value={diagramText}
              onChange={(e) => setDiagramText(e.target.value)}
              placeholder="[Lender] -> [Pickup OTP] -> [Laundry QC] -> [Renter Delivery]"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Source Attribution (Required) *</label>
            <input
              required
              value={diagramSource}
              onChange={(e) => setDiagramSource(e.target.value)}
              placeholder="e.g. Operations Fulfilment SOP v1"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDiagramModalOpen(false)} className="px-3.5 py-2 border border-slate-200 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium">
              Insert Diagram
            </button>
          </div>
        </form>
      </Modal>

      <DeliverablePreviewModal
        report={previewReport}
        open={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
      />

      {/* AI Review, Version History & Audit Drawer Modal */}
      <Modal
        open={Boolean(detailReport)}
        title={detailReport ? `AI Review & Version History — ${detailReport.submissionCode}` : 'Details'}
        onClose={() => setDetailReportId(null)}
      >
        {detailReport && (
          <div className="space-y-4 text-xs">
            {detailReport.aiReview ? (
              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600" /> AI Completeness: {detailReport.aiReview.completenessScore}%
                  </span>
                  <Badge tone="amber">autoApproved: false</Badge>
                </div>
                <p className="text-slate-700">{detailReport.aiReview.completenessAssessment}</p>
                {detailReport.aiReview.evidenceVsOpinionNotes.length > 0 && (
                  <div>
                    <p className="font-semibold text-indigo-900">Evidence vs. Hypothesis/Opinion:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {detailReport.aiReview.evidenceVsOpinionNotes.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  </div>
                )}
                {detailReport.aiReview.sourceVerificationFindings.length > 0 && (
                  <div>
                    <p className="font-semibold text-indigo-900">Source Verification:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {detailReport.aiReview.sourceVerificationFindings.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  </div>
                )}
                {detailReport.aiReview.missingInformation.length > 0 && (
                  <div>
                    <p className="font-semibold text-amber-900">Missing Information:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                      {detailReport.aiReview.missingInformation.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  </div>
                )}
                {detailReport.aiReview.duplicateOrContradictionWarnings.length > 0 && (
                  <div>
                    <p className="font-semibold text-rose-800">Duplication / Contradiction Warnings:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-rose-800">
                      {detailReport.aiReview.duplicateOrContradictionWarnings.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  </div>
                )}
                {detailReport.aiReview.improvementRecommendations.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-900">Improvement Recommendations:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {detailReport.aiReview.improvementRecommendations.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  </div>
                )}
                {detailReport.aiReview.suggestedReviewerActions.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-900">Suggested Reviewer Actions:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {detailReport.aiReview.suggestedReviewerActions.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-500">AI review runs automatically upon submission.</p>
            )}

            <div className="space-y-1.5">
              <p className="font-bold text-slate-900">Review &amp; Decision History ({detailReport.reviewHistory.length})</p>
              {detailReport.reviewHistory.map((d) => (
                <div key={d.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex justify-between font-semibold">
                    <span>{d.action} (v{d.versionNumber})</span>
                    <span className="text-slate-500">{d.reviewerName} ({d.reviewerRole})</span>
                  </div>
                  {d.comment && <p className="text-slate-600 mt-0.5">{d.comment}</p>}
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <p className="font-bold text-slate-900">Preserved Submission Versions ({detailReport.versions.length})</p>
              {detailReport.versions.map((v) => (
                <div key={v.versionNumber} className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="font-semibold">Version {v.versionNumber}</span> — {v.changeSummary}
                    <p className="text-[11px] text-slate-500">{v.savedBy} • {v.savedAt}</p>
                  </div>
                  <Badge tone="slate">{v.statusAtSnapshot}</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Manager Decision Modal */}
      <Modal
        open={Boolean(reviewTargetId)}
        title="Manager Review & Decision"
        onClose={() => setReviewTargetId(null)}
      >
        {reviewTargetId && (
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Reviewer Feedback / Correction Instructions (Required if Returning or Requesting Info)
              </label>
              <textarea
                rows={4}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Enter specific feedback, approval notes, or what needs correction..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={reviewing}
                onClick={() => handleManagerReviewAction(reviewTargetId, 'Approved')}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Approve
              </button>
              <button
                disabled={reviewing}
                onClick={() => handleManagerReviewAction(reviewTargetId, 'Returned for Revision')}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                Return for Revision
              </button>
              <button
                disabled={reviewing}
                onClick={() => handleManagerReviewAction(reviewTargetId, 'Requested Additional Information')}
                className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              >
                Request Additional Info
              </button>
              <button
                disabled={reviewing}
                onClick={() => handleManagerReviewAction(reviewTargetId, 'Feedback Added')}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold"
              >
                Add Feedback
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
