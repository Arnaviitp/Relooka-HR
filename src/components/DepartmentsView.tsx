import React, { useState } from 'react';
import { Building2, Plus, Shield, Users, Briefcase } from 'lucide-react';
import type { Department, Employee, HrDatabase } from '../../shared/types';
import { Badge, Card, Modal } from './ui';

export function DepartmentsView({
  db,
  onSaveDepartments,
  onSaveEmployees,
}: {
  db: HrDatabase;
  onSaveDepartments: (depts: Department[]) => void;
  onSaveEmployees: (emps: Employee[]) => void;
}) {
  const [selectedDeptId, setSelectedDeptId] = useState(db.departments[0]?.id ?? '');
  const [empModal, setEmpModal] = useState(false);
  const [deptModal, setDeptModal] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptHead, setNewDeptHead] = useState('');
  const [empForm, setEmpForm] = useState({
    name: '',
    email: '',
    department: db.departments[0]?.name ?? 'Technical Team',
    role: db.departments[0]?.roles[0]?.title ?? 'Full Stack Web Developer',
    manager: 'Debojyoti Roy',
    engagementType: 'Pro-Bono' as Employee['engagementType'],
  });

  const dept = db.departments.find((d) => d.id === selectedDeptId) ?? db.departments[0];
  const deptEmployees = db.employees.filter((e) => e.department === dept?.name);
  const deptTasks = db.dailyTasks.filter((t) => t.department === dept?.name);
  const deptPending = db.pendingCarryForwards.filter((p) =>
    deptEmployees.some((e) => e.id === p.employeeId)
  );

  const handleAddDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    const created: Department = {
      id: `dept-${Date.now()}`,
      name: newDeptName.trim(),
      head: newDeptHead.trim() || 'TBD',
      description: 'Custom department added by administrator.',
      roles: [],
    };
    onSaveDepartments([...db.departments, created]);
    setSelectedDeptId(created.id);
    setDeptModal(false);
    setNewDeptName('');
    setNewDeptHead('');
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empForm.name.trim()) return;
    const code = `REL-${String(db.employees.length + 1).padStart(3, '0')}`;
    const created: Employee = {
      id: `emp-${Date.now()}`,
      employeeCode: code,
      name: empForm.name.trim(),
      email: empForm.email.trim() || 'Pending verified email',
      department: empForm.department,
      role: empForm.role,
      engagementType: empForm.engagementType,
      workMode: 'Remote',
      weeklyHours: 20,
      manager: empForm.manager,
      startDate: new Date().toISOString().slice(0, 10),
      status: 'Active',
      retentionRisk: 'Low',
      pulseScore: 8.5,
      workloadPercent: 75,
      skills: [empForm.role],
      accountability: `Assigned to ${empForm.role} in ${empForm.department}.`,
    };
    onSaveEmployees([...db.employees, created]);
    setEmpModal(false);
    setEmpForm({ ...empForm, name: '', email: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Department &amp; Role Management ({db.departments.length} Teams)
          </h2>
          <p className="text-xs text-slate-500">
            Technical, Marketing, Finance, Operations, HR, Legal, and AI &amp; ML governance with verified employee assignments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDeptModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <Plus className="w-3.5 h-3.5" /> Add Department
          </button>
          <button
            onClick={() => setEmpModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" /> Add Verified Employee
          </button>
        </div>
      </div>

      {/* Department Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {db.departments.map((d) => {
          const count = db.employees.filter((e) => e.department === d.name).length;
          const active = dept?.id === d.id;
          return (
            <button
              key={d.id}
              onClick={() => setSelectedDeptId(d.id)}
              className={`p-3 rounded-xl border text-left transition-all ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <Building2 className={`w-4 h-4 ${active ? 'text-indigo-200' : 'text-indigo-600'}`} />
                <span className={`text-[11px] font-bold ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                  {count} staff
                </span>
              </div>
              <p className="text-xs font-bold truncate">{d.name}</p>
              <p className={`text-[10px] truncate mt-0.5 ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                {d.roles.length} roles
              </p>
            </button>
          );
        })}
      </div>

      {dept && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Roles & Governance */}
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{dept.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{dept.description}</p>
              </div>
              <Badge tone="indigo">Head: {dept.head}</Badge>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Defined Roles &amp; Default KRAs / KPIs
              </h4>
              {dept.roles.map((r) => {
                const assigned = deptEmployees.filter((e) => e.role === r.title);
                return (
                  <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                        {r.title}
                      </span>
                      <Badge tone={assigned.length > 0 ? 'emerald' : 'amber'}>
                        {assigned.length > 0
                          ? assigned.map((a) => a.name).join(', ')
                          : 'Unfilled (No Auto-Assignment)'}
                      </Badge>
                    </div>
                    {r.subAreas && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {r.subAreas.map((sub) => (
                          <Badge key={sub} tone="slate">{sub}</Badge>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                      <div>
                        <span className="font-semibold text-slate-500">KRAs:</span>
                        <ul className="list-disc pl-4 text-slate-700 mt-0.5">
                          {r.defaultKras.map((k) => <li key={k}>{k}</li>)}
                        </ul>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">KPIs:</span>
                        <ul className="list-disc pl-4 text-slate-700 mt-0.5">
                          {r.defaultKpis.map((k) => <li key={k}>{k}</li>)}
                        </ul>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Department Directory & Pending Work */}
          <div className="lg:col-span-5 space-y-5">
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                Verified Employees ({deptEmployees.length})
              </h3>
              {deptEmployees.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  No verified employees assigned to {dept.name} yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {deptEmployees.map((e) => (
                    <div key={e.id} className="p-3 rounded-lg border border-slate-100 bg-slate-50">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {e.name}{' '}
                          <span className="text-slate-400 font-normal whitespace-nowrap">
                            ({e.employeeCode})
                          </span>
                        </span>
                        <Badge tone="indigo">{e.role}</Badge>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 break-all">
                        Reports to: {e.manager} • Email: {e.email}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-600" />
                Department Tasks &amp; Pending Carry-Forwards
              </h3>
              <div className="space-y-2 text-xs">
                {deptTasks.map((t) => (
                  <div key={t.id} className="p-2.5 rounded-lg border border-slate-100 flex items-center justify-between gap-2">
                    <div className="truncate">
                      <p className="font-semibold text-slate-800 truncate">{t.title}</p>
                      <p className="text-[11px] text-slate-500">{t.employeeName} • Due {t.deadline}</p>
                    </div>
                    <Badge tone={t.status === 'GREEN' ? 'emerald' : 'amber'}>{t.status}</Badge>
                  </div>
                ))}
                {deptPending.map((p) => (
                  <div key={p.id} className="p-2.5 rounded-lg bg-amber-50 border border-amber-100">
                    <p className="font-semibold text-amber-900">{p.pendingTask}</p>
                    <p className="text-[11px] text-amber-700">{p.employeeName} • {p.week}</p>
                  </div>
                ))}
                {deptTasks.length === 0 && deptPending.length === 0 && (
                  <p className="text-xs text-slate-500">No active tasks or carry-forwards logged.</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      <Modal open={deptModal} title="Add Department" onClose={() => setDeptModal(false)}>
        <form onSubmit={handleAddDept} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Department Name *</label>
            <input required value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Department Head</label>
            <input value={newDeptHead} onChange={(e) => setNewDeptHead(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDeptModal(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">Create</button>
          </div>
        </form>
      </Modal>

      <Modal open={empModal} title="Add Verified Employee" onClose={() => setEmpModal(false)}>
        <form onSubmit={handleAddEmployee} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
              <input required value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Verified Email</label>
              <input type="email" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Department</label>
              <select value={empForm.department} onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg">
                {db.departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Role</label>
              <input value={empForm.role} onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEmpModal(false)} className="px-4 py-2 rounded-lg border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium">Add Employee</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
