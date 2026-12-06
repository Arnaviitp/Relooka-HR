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
  CalendarOff,
  UserCircle,
  Power,
  ClipboardList,
} from 'lucide-react';
import type { AuthUser, HrDatabase, ModuleId, UserRole } from '../shared/types';
import {
  fetchCurrentUser,
  fetchDatabase,
  resetDatabaseApi,
  saveSection,
  setAuthToken,
  switchAdminRole,
} from './lib/api';
import { RelookaLogo } from './components/ui';
import { LoginView } from './components/LoginView';
import { OverviewView } from './components/OverviewView';
import { DailyDeliverablesView } from './components/DailyDeliverablesView';
import { LeaveManagementView } from './components/LeaveManagementView';
import { EmployeeProfileView } from './components/EmployeeProfileView';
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
  { id: 'daily-deliverables', label: 'Daily Deliverables', group: 'Core', icon: ClipboardList },
  { id: 'leave-management', label: 'Leave Management', group: 'Core', icon: CalendarOff },
  { id: 'employee-profile', label: 'Employee Profiles', group: 'Core', icon: UserCircle },
  { id: 'departments', label: 'Departments & Roles', group: 'Core', icon: Building2 },
  { id: 'drive-verifier', label: 'Drive Verification AI', group: 'Operations', icon: FolderCheck },
  { id: 'sheets-sync', label: 'Google Sheets Sync', group: 'Operations', icon: FileSpreadsheet },
  { id: 'daily-tasks', label: 'AI Daily Tasks', group: 'Operations', icon: ListChecks },
  { id: 'notifications', label: 'Email Notifications', group: 'Operations', icon: Mail },
  { id: 'onboarding', label: 'Onboarding & Assets', group: 'Talent', icon: FileSignature },
  { id: 'recruitment', label: 'Recruitment & JDs', group: 'Talent', icon: UserPlus },
  { id: 'interviews', label: 'AI 1st-Round Interviews', group: 'Talent', icon: Mic },
  { id: 'kpi-kra', label: 'KPI & KRA Tracker', group: 'Performance', icon: Target },
  { id: 'performance', label: 'Performance & 9-Box', group: 'Performance', icon: Star },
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
  const [authChecked, setAuthChecked] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [agentOpen, setAgentOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1536 : false
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCurrentUser()
      .then(async (user) => {
        if (user) {
          setCurrentUser(user);
          const data = await fetchDatabase();
          setDb(data);
        }
      })
      .catch(() => setError('Failed to connect to Relooka HR backend API.'))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeModule]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAgentOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleAuthenticated = async (user: AuthUser) => {
    setCurrentUser(user);
    setError(null);
    const data = await fetchDatabase();
    setDb(data);
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setDb(null);
  };

  const updateSection = async <K extends keyof HrDatabase>(
    section: K,
    data: HrDatabase[K]
  ) => {
    if (!db) return;
    const prev = db[section];
    setDb({ ...db, [section]: data });
    setSaving(true);
    setSaveError(null);
    try {
      await saveSection(section, data);
    } catch (err) {
      setDb({ ...db, [section]: prev });
      setSaveError(
        err instanceof Error ? err.message : `Failed to save ${String(section)} changes.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchRole = async (role: UserRole) => {
    try {
      const res = await switchAdminRole(role);
      setCurrentUser(res.user);
      const fresh = await fetchDatabase();
      setDb(fresh);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Role switch denied.');
    }
  };

  const handleReset = async () => {
    try {
      const fresh = await resetDatabaseApi();
      setDb(fresh);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Reset requires Admin permission.');
    }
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

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-xs text-slate-400">
        Verifying Relooka PeopleOS session...
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView onAuthenticated={handleAuthenticated} />;
  }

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
      case 'daily-deliverables':
        return (db.dailyDeliverables || []).length || undefined;
      case 'leave-management':
        return db.leaveRequests.filter((l) => l.status === 'Pending Approval').length || db.leaveRequests.length || undefined;
      case 'employee-profile':
        return db.employees.length;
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
            <RelookaLogo size="md" variant="dark" />
            <p className="text-[10px] tracking-wider uppercase text-amber-400/90 mt-1.5 font-medium">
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
            <p className="font-medium text-slate-200 truncate">
              {currentUser.name} ({currentUser.role})
            </p>
            <p className="truncate text-[10px] text-slate-500">{currentUser.email}</p>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={handleExport}
              title="Export JSON"
              className="flex items-center justify-center gap-1 px-2 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            {currentUser.role === 'Admin' && (
              <button
                onClick={handleReset}
                title="Reset Database"
                className="flex items-center justify-center gap-1 px-2 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={handleSignOut}
              title="Sign Out"
              className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg bg-slate-900 hover:bg-rose-950 text-slate-200 hover:text-rose-300 transition-colors ${
                currentUser.role !== 'Admin' ? 'col-span-2' : ''
              }`}
            >
              <Power className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all ${agentOpen ? 'xl:mr-[420px]' : ''}`}>
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:block lg:hidden shrink-0">
              <RelookaLogo size="sm" variant="light" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {NAV_ITEMS.find((n) => n.id === activeModule)?.label}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                {db.organization.name}
                {db.organization.stage ? ` • ${db.organization.stage}` : ''}
                {saving && ' • Saving...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:block">
              <RelookaLogo size="sm" variant="light" />
            </div>
            <button
              onClick={() => setAgentOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-xs transition-colors"
            >
              <Bot className="w-4 h-4 text-indigo-300" />
              <span className="hidden sm:inline">{agentOpen ? 'Hide AI Agent' : 'Ask HR AI Agent'}</span>
              <span className="sm:hidden">AI Agent</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {saveError && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between">
              <span>{saveError}</span>
              <button onClick={() => setSaveError(null)} className="font-semibold">
                Dismiss
              </button>
            </div>
          )}

          {activeModule === 'overview' && (
            <OverviewView db={db} onNavigate={setActiveModule} onOpenAgent={() => setAgentOpen(true)} />
          )}
          {activeModule === 'daily-deliverables' && (
            <DailyDeliverablesView
              db={db}
              currentUser={currentUser}
              onDbSync={(patch) => setDb({ ...db, ...patch })}
            />
          )}
          {activeModule === 'leave-management' && (
            <LeaveManagementView
              db={db}
              currentUser={currentUser}
              onUpdateLeaves={(requests) => setDb({ ...db, leaveRequests: requests })}
              onUpdatePolicy={(policy) => setDb({ ...db, leavePolicy: policy })}
            />
          )}
          {activeModule === 'employee-profile' && (
            <EmployeeProfileView db={db} currentUser={currentUser} />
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
          {activeModule === 'sheets-sync' && (
            <SheetsSyncView
              db={db}
              onSyncComplete={(logs) => setDb({ ...db, sheetsSyncLogs: logs })}
            />
          )}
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
              onUpdateLogs={(logs, nextCfg) =>
                setDb({
                  ...db,
                  emailLogs: logs,
                  notificationConfig: nextCfg || db.notificationConfig,
                })
              }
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
              dailyDeliverables={db.dailyDeliverables}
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
              dailyDeliverables={db.dailyDeliverables}
              deliverableHelpRequests={db.deliverableHelpRequests}
              weeklyDeliverables={db.weeklyDeliverables}
              monthlyAppraisals={db.monthlyAppraisals}
              nineBoxGrid={db.nineBoxGrid}
              pendingCarryForwards={db.pendingCarryForwards}
              quarterlyFeedbacks={db.quarterlyFeedbacks}
              onSave={(d) => updateSection('appraisals', d)}
              onSaveWeeklyDeliverables={(d) => updateSection('weeklyDeliverables', d)}
              onSaveMonthlyAppraisals={(d) => updateSection('monthlyAppraisals', d)}
              onSaveNineBox={(d) => setDb({ ...db, nineBoxGrid: d })}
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
              employees={db.employees}
              assets={db.assets}
              leaveRequests={db.leaveRequests}
              onSave={(d) => updateSection('offboardings', d)}
              onSaveAssets={(d) => updateSection('assets', d)}
            />
          )}
          {activeModule === 'security-audit' && (
            <SecurityAuditView
              integrations={db.integrations}
              auditLogs={db.auditLogs}
              agentActivityLogs={db.agentActivityLogs}
              currentUser={currentUser}
              onSwitchRole={handleSwitchRole}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
          <div className="flex items-center gap-2.5">
            <RelookaLogo size="sm" variant="light" />
            <span>{db.organization.tagline}</span>
          </div>
          <span>
            Final Leave Approver &amp; Mgmt Summary: Balaji (gnanabalaji1195@gmail.com) • Official: {db.organization.officialEmail}
          </span>
        </footer>
      </div>

      <AgentDrawer
        open={agentOpen}
        onClose={() => setAgentOpen(false)}
        onNavigate={setActiveModule}
        onDbUpdate={setDb}
        activityLogs={db.agentActivityLogs}
        currentUser={currentUser}
        activeModule={activeModule}
      />
    </div>
  );
}
