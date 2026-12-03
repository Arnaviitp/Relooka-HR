import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  FolderCheck,
  FileSpreadsheet,
  ListChecks,
  Mail,
  FileSignature,
  Target,
  BookOpen,
  UserPlus,
  Mic,
  Star,
  Activity,
  Wallet,
  GitBranch,
  LogOut,
  ShieldCheck,
  Bot,
  RotateCcw,
  Menu,
  X,
  Sparkles,
  Download,
} from 'lucide-react';
import type { AuthUser, HrDatabase, ModuleId, UserRole } from '../shared/types';
import {
  fetchCurrentUser,
  fetchDatabase,
  loginUser,
  resetDatabaseApi,
  saveSection,
} from './lib/api';
import { OverviewView } from './components/OverviewView';
import { DepartmentsView } from './components/DepartmentsView';
import { DriveVerifierView } from './components/DriveVerifierView';
import { SheetsSyncView } from './components/SheetsSyncView';
import { DailyTasksView } from './components/DailyTasksView';
import { NotificationsView } from './components/NotificationsView';
import { OnboardingView } from './components/OnboardingView';
import { KpiKraView } from './components/KpiKraView';
import { LearningView } from './components/LearningView';
import { RecruitmentView } from './components/RecruitmentView';
import { InterviewsView } from './components/InterviewsView';
import { PerformanceView } from './components/PerformanceView';
import { RetentionView } from './components/RetentionView';
import { CompensationView } from './components/CompensationView';
import { RelationsSuccessionView } from './components/RelationsSuccessionView';
import { OffboardingView } from './components/OffboardingView';
import { SecurityAuditView } from './components/SecurityAuditView';
import { AgentDrawer } from './components/AgentDrawer';

const NAV_ITEMS: Array<{
  id: ModuleId;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Executive Overview', group: 'Core', icon: LayoutDashboard },
  { id: 'departments', label: 'Departments & Roles', group: 'Core', icon: Building2 },
  { id: 'drive-verifier', label: 'Drive Verification AI', group: 'Operations', icon: FolderCheck },
  { id: 'sheets-sync', label: 'Google Sheets Sync', group: 'Operations', icon: FileSpreadsheet },
  { id: 'daily-tasks', label: 'AI Daily Tasks', group: 'Operations', icon: ListChecks },
  { id: 'notifications', label: 'Email Notifications', group: 'Operations', icon: Mail },
  { id: 'onboarding', label: 'Onboarding & Assets', group: 'Talent', icon: FileSignature },
  { id: 'recruitment', label: 'Recruitment & JDs', group: 'Talent', icon: UserPlus },
  { id: 'interviews', label: 'AI 1st-Round Interviews', group: 'Talent', icon: Mic },
  { id: 'kpi-kra', label: 'KPI & KRA Tracker', group: 'Performance', icon: Target },
  { id: 'performance', label: 'Performance & Reviews', group: 'Performance', icon: Star },
  { id: 'learning', label: 'Learning & Dev', group: 'Performance', icon: BookOpen },
  { id: 'retention', label: 'Retention Metrics', group: 'People', icon: Activity },
  { id: 'compensation', label: 'Compensation & Rewards', group: 'People', icon: Wallet },
  { id: 'relations-succession', label: 'Relations & Succession', group: 'People', icon: GitBranch },
  { id: 'offboarding', label: 'Offboarding & KT', group: 'People', icon: LogOut },
  { id: 'security-audit', label: 'Security & Integrations', group: 'Governance', icon: ShieldCheck },
];

export default function App() {
  const [db, setDb] = useState<HrDatabase | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [agentOpen, setAgentOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([fetchCurrentUser(), fetchDatabase()])
      .then(([user, data]) => {
        setCurrentUser(user);
        setDb(data);
      })
      .catch(() => setError('Failed to connect to Relooka HR backend API.'));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeModule]);

  const updateSection = async <K extends keyof HrDatabase>(
    section: K,
    data: HrDatabase[K]
  ) => {
    if (!db) return;
    setDb({ ...db, [section]: data });
    setSaving(true);
    setSaveError(null);
    try {
      await saveSection(section, data, currentUser);
    } catch {
      setSaveError(`Failed to save ${String(section)} changes.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchRole = async (role: UserRole) => {
    const res = await loginUser(undefined, role);
    setCurrentUser(res.user);
    const fresh = await fetchDatabase();
    setDb(fresh);
  };

  const handleReset = async () => {
    const fresh = await resetDatabaseApi();
    setDb(fresh);
  };

  const handleExport = () => {
    if (!db) return;
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relooka-hr-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md bg-white p-6 rounded-2xl border border-rose-200 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">{error}</p>
          <p className="text-xs text-slate-500">
            Make sure the Express API server is running on port 3001.
          </p>
        </div>
      </div>
    );
  }

  if (!db) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs text-slate-500">
        Loading Relooka PeopleOS...
      </div>
    );
  }

  const getBadgeCount = (id: ModuleId): number | undefined => {
    switch (id) {
      case 'departments':
        return db.departments.length;
      case 'drive-verifier':
        return db.workSubmissions.length;
      case 'daily-tasks':
        return db.dailyTasks.length;
      case 'onboarding':
        return db.onboardingCharters.length;
      case 'kpi-kra':
        return db.kpis.length;
      case 'recruitment':
        return db.candidates.length;
      case 'interviews':
        return db.interviews.length;
      case 'offboarding':
        return db.offboardings.length;
      default:
        return undefined;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-20 bg-slate-900/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar with Official ReLooka Logo */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-black text-slate-200 flex flex-col border-r border-slate-800 transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <img
              src="/relooka-logo.jpg"
              alt="ReLooka Official Logo"
              className="h-9 w-auto object-contain object-left"
            />
            <p className="text-[10px] tracking-wider uppercase text-amber-400/90 mt-1 font-medium">
              Fashion, Shared • Operations OS
            </p>
          </div>
          <button
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            const count = getBadgeCount(item.id);
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveModule(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 text-[11px] text-slate-400 space-y-2">
          <div className="px-2">
            <p className="font-medium text-slate-300">
              {currentUser?.name || 'Debojyoti Roy'} ({currentUser?.role || 'Admin'})
            </p>
            <p className="truncate text-[10px] text-slate-500">{db.organization.officialEmail}</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={handleExport}
              className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <button
              onClick={handleReset}
              className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all ${agentOpen ? 'xl:mr-[420px]' : ''}`}>
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                {NAV_ITEMS.find((n) => n.id === activeModule)?.label}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                {db.organization.name} • {db.organization.stage}
                {saving && ' • Saving...'}
              </p>
            </div>
          </div>

          <button
            onClick={() => setAgentOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-xs transition-colors"
          >
            <Bot className="w-4 h-4 text-indigo-300" />
            <span>{agentOpen ? 'Hide AI Agent' : 'Ask HR AI Agent'}</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {saveError && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between">
              <span>{saveError}</span>
              <button onClick={() => setSaveError(null)} className="font-semibold">Dismiss</button>
            </div>
          )}

          {activeModule === 'overview' && (
            <OverviewView db={db} onNavigate={setActiveModule} onOpenAgent={() => setAgentOpen(true)} />
          )}
          {activeModule === 'departments' && (
            <DepartmentsView
              db={db}
              onSaveDepartments={(d) => updateSection('departments', d)}
              onSaveEmployees={(d) => updateSection('employees', d)}
            />
          )}
          {activeModule === 'drive-verifier' && (
            <DriveVerifierView
              submissions={db.workSubmissions}
              employees={db.employees}
              driveFolderUrl={db.organization.driveFolderUrl}
              onUpdateSubmissions={(d) => setDb({ ...db, workSubmissions: d })}
            />
          )}
          {activeModule === 'sheets-sync' && <SheetsSyncView db={db} />}
          {activeModule === 'daily-tasks' && (
            <DailyTasksView
              tasks={db.dailyTasks}
              employees={db.employees}
              onSaveTasks={(d) => updateSection('dailyTasks', d)}
            />
          )}
          {activeModule === 'notifications' && (
            <NotificationsView
              config={db.notificationConfig}
              logs={db.emailLogs}
              employees={db.employees}
              onSaveConfig={(d) => updateSection('notificationConfig', d)}
              onUpdateLogs={(d) => setDb({ ...db, emailLogs: d })}
            />
          )}
          {activeModule === 'onboarding' && (
            <OnboardingView
              charters={db.onboardingCharters}
              assets={db.assets}
              onSave={(d) => updateSection('onboardingCharters', d)}
              onSaveAssets={(d) => updateSection('assets', d)}
            />
          )}
          {activeModule === 'kpi-kra' && (
            <KpiKraView
              kpis={db.kpis}
              employees={db.employees}
              onSave={(d) => updateSection('kpis', d)}
            />
          )}
          {activeModule === 'learning' && (
            <LearningView
              plans={db.learningPlans}
              employees={db.employees}
              onSave={(d) => updateSection('learningPlans', d)}
            />
          )}
          {activeModule === 'recruitment' && (
            <RecruitmentView
              candidates={db.candidates}
              jobDescriptions={db.jobDescriptions}
              colleges={db.collegeTargets}
              distributions={db.distributions}
              integrations={db.integrations}
              onSaveCandidates={(d) => updateSection('candidates', d)}
              onSaveDistributions={(d) => updateSection('distributions', d)}
            />
          )}
          {activeModule === 'interviews' && (
            <InterviewsView
              interviews={db.interviews}
              candidates={db.candidates}
              onSaveInterviews={(d) => updateSection('interviews', d)}
            />
          )}
          {activeModule === 'performance' && (
            <PerformanceView
              appraisals={db.appraisals}
              employees={db.employees}
              tasks={db.dailyTasks}
              pendingCarryForwards={db.pendingCarryForwards}
              quarterlyFeedbacks={db.quarterlyFeedbacks}
              onSave={(d) => updateSection('appraisals', d)}
              onSaveFeedbacks={(d) => setDb({ ...db, quarterlyFeedbacks: d })}
            />
          )}
          {activeModule === 'retention' && (
            <RetentionView
              employees={db.employees}
              trend={db.retentionTrend}
              onSaveEmployees={(d) => updateSection('employees', d)}
            />
          )}
          {activeModule === 'compensation' && (
            <CompensationView
              compensations={db.compensations}
              rewards={db.rewards}
              onSaveRewards={(d) => updateSection('rewards', d)}
              onSaveComps={(d) => updateSection('compensations', d)}
            />
          )}
          {activeModule === 'relations-succession' && (
            <RelationsSuccessionView
              relations={db.relations}
              successionPlans={db.successionPlans}
              employees={db.employees}
              onSaveRelations={(d) => updateSection('relations', d)}
            />
          )}
          {activeModule === 'offboarding' && (
            <OffboardingView
              offboardings={db.offboardings}
              onSave={(d) => updateSection('offboardings', d)}
            />
          )}
          {activeModule === 'security-audit' && (
            <SecurityAuditView
              integrations={db.integrations}
              auditLogs={db.auditLogs}
              currentUser={currentUser}
              onSwitchRole={handleSwitchRole}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>{db.organization.tagline}</span>
          <span>Official Contact: {db.organization.officialEmail}</span>
        </footer>
      </div>

      <AgentDrawer
        open={agentOpen}
        onClose={() => setAgentOpen(false)}
        onNavigate={setActiveModule}
        onDbUpdate={setDb}
      />
    </div>
  );
}
