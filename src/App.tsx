import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FileSignature,
  Target,
  BookOpen,
  UserPlus,
  Star,
  Activity,
  Wallet,
  GitBranch,
  LogOut,
  Bot,
  RotateCcw,
  Menu,
  X,
  Sparkles,
  Download,
} from 'lucide-react';
import type { HrDatabase, ModuleId } from '../shared/types';
import { fetchDatabase, resetDatabaseApi, saveSection } from './lib/api';
import { OverviewView } from './components/OverviewView';
import { OnboardingView } from './components/OnboardingView';
import { KpiKraView } from './components/KpiKraView';
import { LearningView } from './components/LearningView';
import { RecruitmentView } from './components/RecruitmentView';
import { PerformanceView } from './components/PerformanceView';
import { RetentionView } from './components/RetentionView';
import { CompensationView } from './components/CompensationView';
import { RelationsSuccessionView } from './components/RelationsSuccessionView';
import { OffboardingView } from './components/OffboardingView';
import { AgentDrawer } from './components/AgentDrawer';

const NAV_ITEMS: Array<{
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
  { id: 'onboarding', label: 'Onboarding Charter', icon: FileSignature },
  { id: 'kpi-kra', label: 'KPI & KRA Tracker', icon: Target },
  { id: 'learning', label: 'Learning & Dev', icon: BookOpen },
  { id: 'recruitment', label: 'Recruitment & Selection', icon: UserPlus },
  { id: 'performance', label: 'Performance & Appraisals', icon: Star },
  { id: 'retention', label: 'Retention Metrics', icon: Activity },
  { id: 'compensation', label: 'Compensation & Rewards', icon: Wallet },
  { id: 'relations-succession', label: 'Relations & Succession', icon: GitBranch },
  { id: 'offboarding', label: 'Offboarding Checklist', icon: LogOut },
];

export default function App() {
  const [db, setDb] = useState<HrDatabase | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [agentOpen, setAgentOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchDatabase()
      .then(setDb)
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
      await saveSection(section, data);
    } catch {
      setSaveError(`Failed to save ${String(section)} changes.`);
    } finally {
      setSaving(false);
    }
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
      case 'onboarding':
        return db.onboardingCharters.length;
      case 'kpi-kra':
        return db.kpis.length;
      case 'learning':
        return db.learningPlans.length;
      case 'recruitment':
        return db.candidates.length;
      case 'performance':
        return db.appraisals.length;
      case 'offboarding':
        return db.offboardings.length;
      default:
        return undefined;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-20 bg-slate-900/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-slate-900 text-slate-200 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-xs">
                R
              </div>
              <span className="font-bold text-sm text-white tracking-tight">
                Relooka PeopleOS
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {db.organization.stage} • HR Command
            </p>
          </div>
          <button
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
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
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                      active
                        ? 'bg-indigo-500 text-white'
                        : 'bg-slate-800 text-slate-400'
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
            <p className="font-medium text-slate-300">HR Owners</p>
            <p className="truncate">Shubham Kumar &amp; Balaji</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={handleExport}
              className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <button
              onClick={handleReset}
              className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all ${
          agentOpen ? 'xl:mr-[420px]' : ''
        }`}
      >
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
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
                {db.organization.name} • {db.organization.domain}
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
              <button onClick={() => setSaveError(null)} className="font-semibold">
                Dismiss
              </button>
            </div>
          )}
          {activeModule === 'overview' && (
            <OverviewView
              db={db}
              onNavigate={setActiveModule}
              onOpenAgent={() => setAgentOpen(true)}
            />
          )}
          {activeModule === 'onboarding' && (
            <OnboardingView
              charters={db.onboardingCharters}
              onSave={(d) => updateSection('onboardingCharters', d)}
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
              onSaveCandidates={(d) => updateSection('candidates', d)}
            />
          )}
          {activeModule === 'performance' && (
            <PerformanceView
              appraisals={db.appraisals}
              employees={db.employees}
              onSave={(d) => updateSection('appraisals', d)}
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
        </main>
      </div>

      {/* AI HR Agent Copilot Drawer */}
      <AgentDrawer
        open={agentOpen}
        onClose={() => setAgentOpen(false)}
        onNavigate={setActiveModule}
        onDbUpdate={setDb}
      />
    </div>
  );
}
