import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { Server } from 'node:http';

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relooka-hr-test-'));
process.env.HR_DATA_DIR = testDir;
process.env.HR_DB_PATH = path.join(testDir, 'test-db.json');
process.env.NODE_ENV = 'test';

const { createApp } = await import('../server/index.js');
const { buildAllSheetsMatrices } = await import('../server/googleWorkspace.js');
const { loadDatabase } = await import('../server/store.js');

let server: Server;
let baseUrl = '';

async function req(
  urlPath: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: opts.method || 'GET',
    headers: {
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json: json as Record<string, unknown> };
}

describe('Relooka HR AI Agent — End-to-End Acceptance Suite', () => {
  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('1. Verified Roster, Emails from Sheet1, and RBAC Enforcement', async () => {
    // Unauthenticated /api/db must fail with 401
    const unauth = await req('/api/db');
    assert.equal(unauth.status, 401);

    // Public roster includes all 10 verified employees
    const rosterRes = await req('/api/auth/roster');
    assert.equal(rosterRes.status, 200);
    const roster = rosterRes.json.roster as Array<{ id: string; email: string; department: string; role: string }>;
    assert.equal(roster.length, 10);
    assert.equal(
      roster.find((r) => r.id === 'emp-balaji')?.email,
      'gnanabalaji1195@gmail.com'
    );
    assert.equal(
      roster.find((r) => r.id === 'emp-rahul')?.email,
      'rahul.gugulothu26-01@iimv.ac.in'
    );
    assert.equal(
      roster.find((r) => r.id === 'emp-arnav')?.department,
      'AI & ML'
    );
    assert.equal(
      roster.find((r) => r.id === 'emp-arnav')?.role,
      'AI Engineer'
    );
    assert.equal(
      roster.find((r) => r.id === 'emp-arnav')?.email,
      'beingarnavanand@gmail.com'
    );

    // Wrong email login rejected
    const badLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-balaji', email: 'fake@example.com' },
    });
    assert.equal(badLogin.status, 401);

    // Employee login (Joel) cannot see confidential exit notes or mutate sections
    const joelLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-joel', email: 'joel.langel25-07@iimv.ac.in' },
    });
    assert.equal(joelLogin.status, 200);
    const joelToken = joelLogin.json.token as string;

    const joelDb = await req('/api/db', { token: joelToken });
    assert.equal(joelDb.status, 200);
    const offboardings = joelDb.json.offboardings as Array<{ exitInterviewNotes?: unknown }>;
    assert.equal(offboardings[0].exitInterviewNotes, undefined);

    const forbiddenUpdate = await req('/api/section/employees', {
      method: 'PUT',
      token: joelToken,
      body: { data: [] },
    });
    assert.equal(forbiddenUpdate.status, 403);
  });

  it('2. Leave Email Automation -> Pending Approval -> Balaji Only Approval -> Handover -> Return Checklist', async () => {
    const balajiLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-balaji', email: 'gnanabalaji1195@gmail.com' },
    });
    const balajiToken = balajiLogin.json.token as string;

    const devoLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-debojyoti', email: 'debojyoti.roy25-07@iimv.ac.in' },
    });
    const devoToken = devoLogin.json.token as string;

    const arnavLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-arnav', email: 'beingarnavanand@gmail.com' },
    });
    const arnavToken = arnavLogin.json.token as string;

    // Unverified sender email must be rejected
    const unverifiedEmail = await req('/api/leaves/parse-email', {
      method: 'POST',
      token: balajiToken,
      body: {
        senderEmail: 'unknown.person@example.com',
        subject: 'Leave Request',
        body: 'Start Date: 2026-12-08\nEnd Date: 2026-12-09\nReason: Personal',
      },
    });
    assert.equal(unverifiedEmail.status, 403);

    // Verified Joel email parsed into Pending Approval request routed to Balaji
    const emailRes = await req('/api/leaves/parse-email', {
      method: 'POST',
      token: balajiToken,
      body: {
        senderEmail: 'joel.langel25-07@iimv.ac.in',
        subject: 'Leave Request: Dec 8 to Dec 10',
        body: [
          'Leave Start Date: 2026-12-08',
          'Last Date of Leave: 2026-12-10',
          'Reason: End-semester exam',
          'Work Handover Person: Arnav Anand',
          'Responsibilities assigned to covering employee: Monitor staging frontend QA',
          'Work to be completed after returning: Finish UX audit report',
        ].join('\n'),
      },
    });
    assert.equal(emailRes.status, 200);
    const leave = emailRes.json.leave as {
      id: string;
      status: string;
      approvingManager: string;
      approvingManagerEmail: string;
      handovers: Array<{ id: string }>;
    };
    assert.equal(leave.status, 'Pending Approval');
    assert.equal(leave.approvingManager, 'Balaji');
    assert.equal(leave.approvingManagerEmail, 'gnanabalaji1195@gmail.com');
    assert.equal(leave.handovers.length, 1);

    // Even Admin (Debojyoti) CANNOT give final leave approval — strictly Balaji only!
    const nonBalajiApproval = await req(`/api/leaves/${leave.id}/decision`, {
      method: 'POST',
      token: devoToken,
      body: { decision: 'Approved', comments: 'Trying as Admin' },
    });
    assert.equal(nonBalajiApproval.status, 403);

    // Covering employee (Arnav) accepts handover
    const hoRes = await req(`/api/leaves/${leave.id}/handovers/${leave.handovers[0].id}/respond`, {
      method: 'POST',
      token: arnavToken,
      body: { acceptanceStatus: 'Accepted', note: 'Confirmed coverage.' },
    });
    assert.equal(hoRes.status, 200);

    // Balaji approves leave
    const balajiApproval = await req(`/api/leaves/${leave.id}/decision`, {
      method: 'POST',
      token: balajiToken,
      body: { decision: 'Approved', comments: 'Approved by Balaji with Arnav covering.' },
    });
    assert.equal(balajiApproval.status, 200);
    assert.equal((balajiApproval.json.leave as { status: string }).status, 'Approved');

    // Second overlapping leave in Technical Team triggers overlap alert on dashboard
    const overlapLeave = await req('/api/leaves', {
      method: 'POST',
      token: balajiToken,
      body: {
        employeeId: 'emp-ayan',
        leaveType: 'Planned Leave',
        startDate: '2026-12-09',
        lastDate: '2026-12-10',
        reason: 'Conference travel',
        pendingResponsibilities: 'Staging deployment',
        handoverPersonId: 'emp-arnav',
        handoverPersonName: 'Arnav Anand',
        coveringResponsibilities: 'Monitor staging health',
        postReturnWork: 'Review PR backlog',
      },
    });
    assert.equal(overlapLeave.status, 200);

    const dash = await req('/api/leaves/dashboard?date=2026-12-09', { token: balajiToken });
    assert.equal(dash.status, 200);
    const overlaps = dash.json.overlappingLeaves as Array<{ department: string }>;
    assert.ok(overlaps.some((o) => o.department === 'Technical Team'));

    // Transition Joel to On Leave -> Returned & verify Post-Return Checklist
    const onLeaveRes = await req(`/api/leaves/${leave.id}/status`, {
      method: 'POST',
      token: balajiToken,
      body: { status: 'On Leave' },
    });
    assert.equal(onLeaveRes.status, 200);

    const returnRes = await req(`/api/leaves/${leave.id}/status`, {
      method: 'POST',
      token: balajiToken,
      body: { status: 'Returned', actualReturnDate: '2026-12-11' },
    });
    assert.equal(returnRes.status, 200);
    const returnedLeave = returnRes.json.leave as {
      status: string;
      actualReturnDate: string;
      postReturnChecklist: Array<{ id: string; completed: boolean }>;
    };
    assert.equal(returnedLeave.status, 'Returned');
    assert.equal(returnedLeave.actualReturnDate, '2026-12-11');
    assert.ok(returnedLeave.postReturnChecklist.length >= 1);

    const toggleRes = await req(
      `/api/leaves/${leave.id}/return-checklist/${returnedLeave.postReturnChecklist[0].id}`,
      { method: 'POST', token: balajiToken }
    );
    assert.equal(toggleRes.status, 200);
    assert.equal(
      (toggleRes.json.leave as { postReturnChecklist: Array<{ completed: boolean }> }).postReturnChecklist[0].completed,
      true
    );
  });

  it('3. Drive Verification (NOT_DUE + Authenticity Limits + Override Retaining Original AI Result)', async () => {
    const balajiLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-balaji', email: 'gnanabalaji1195@gmail.com' },
    });
    const balajiToken = balajiLogin.json.token as string;

    // Future due date with no file -> NOT_DUE
    const notDueRes = await req('/api/drive/verify', {
      method: 'POST',
      token: balajiToken,
      body: {
        employeeId: 'emp-vijay',
        assignedTask: 'Future Q1 Budget Pack',
        expectedOutput: 'Signed budget spreadsheet',
        submissionLink: '',
        fileName: '',
        contentNotes: '',
        dueDate: '2099-01-15',
      },
    });
    assert.equal(notDueRes.status, 200);
    assert.equal((notDueRes.json.submission as { trafficLight: string }).trafficLight, 'NOT_DUE');

    // External URL without Drive extraction -> NEVER auto-marked GREEN; Requires Human Review
    const extRes = await req('/api/drive/verify', {
      method: 'POST',
      token: balajiToken,
      body: {
        employeeId: 'emp-sudipta',
        assignedTask: 'Creator outreach sheet',
        expectedOutput: 'Creator outreach sheet with 20 contacts',
        submissionLink: 'https://example.com/creator-outreach',
        fileName: 'Creator_Outreach.pdf',
        contentNotes: 'Uploaded creator outreach sheet with 20 Delhi NCR contacts.',
        dueDate: '2026-12-04',
      },
    });
    assert.equal(extRes.status, 200);
    const sub = extRes.json.submission as {
      id: string;
      trafficLight: string;
      aiVerificationStatus: string;
    };
    assert.equal(sub.trafficLight, 'YELLOW');
    assert.equal(sub.aiVerificationStatus, 'Requires Human Review');

    // Manager Override keeps original AI result intact
    const ovrRes = await req('/api/drive/override', {
      method: 'POST',
      token: balajiToken,
      body: {
        submissionId: sub.id,
        trafficLight: 'GREEN',
        reason: 'Verified manually during Sunday review.',
      },
    });
    assert.equal(ovrRes.status, 200);
    const list = ovrRes.json.workSubmissions as Array<{
      id: string;
      trafficLight: string;
      aiOriginalResult?: { trafficLight: string };
    }>;
    const updated = list.find((s) => s.id === sub.id);
    assert.equal(updated?.trafficLight, 'GREEN');
    assert.equal(updated?.aiOriginalResult?.trafficLight, 'YELLOW');
  });

  it('4. Notifications (Balaji Exclusive Mgmt Summary + Test Gate), Self-Review Guard, Agent Confirmation & Sheets Matrices', async () => {
    const balajiLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-balaji', email: 'gnanabalaji1195@gmail.com' },
    });
    const balajiToken = balajiLogin.json.token as string;

    // Non-test send blocked until test approval
    const blockedRes = await req('/api/notifications/send', {
      method: 'POST',
      token: balajiToken,
      body: { type: 'Management Summary' },
    });
    assert.equal(blockedRes.status, 200);
    const logs1 = blockedRes.json.emailLogs as Array<{ status: string; recipient: string }>;
    assert.equal(logs1[0].status, 'Blocked (Needs Test Approval)');
    assert.equal(logs1[0].recipient, 'gnanabalaji1195@gmail.com');

    // Approve test gate
    const approveGate = await req('/api/notifications/approve-test', {
      method: 'POST',
      token: balajiToken,
    });
    assert.equal(approveGate.status, 200);
    assert.equal(
      (approveGate.json.notificationConfig as { testEmailApproved: boolean }).testEmailApproved,
      true
    );

    // Quarterly feedback self-review rejected (403)
    const selfReview = await req('/api/feedback', {
      method: 'POST',
      token: balajiToken,
      body: {
        quarter: 'Q4 2026',
        reviewerId: 'emp-balaji',
        reviewerName: 'Balaji',
        employeeId: 'emp-balaji',
        employeeName: 'Balaji',
        overallPerformance: 5,
        qualityOfWork: 5,
        consistency: 5,
        ownership: 5,
        communication: 5,
        teamCollaboration: 5,
        problemSolving: 5,
        reliability: 5,
        initiative: 5,
        areasForImprovement: 'None',
        specificExamples: 'Self',
        recommendations: 'None',
        confidential: false,
      },
    });
    assert.equal(selfReview.status, 403);

    // Conversational AI Agent confirmation gate
    const agentAsk = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Assign task to Amrit: Verify dry run SLA by 2026-12-06' },
    });
    assert.equal(agentAsk.status, 200);
    assert.equal(agentAsk.json.mutated, false);
    assert.ok(agentAsk.json.pendingConfirmation);

    const agentConfirm = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Assign task to Amrit: Verify dry run SLA by 2026-12-06', confirmAction: true },
    });
    assert.equal(agentConfirm.status, 200);
    assert.equal(agentConfirm.json.mutated, true);

    // Sheets sync matrices include Master, Daily Work Log, Leave Register, Performance, and 10 employee tabs (no Sheet1 overwrite)
    const db = loadDatabase();
    assert.equal(db.notificationConfig.senderEmail, 'gnanabalaji1195@gmail.com');
    assert.ok(
      !JSON.stringify(db).toLowerCase().includes('akapoor.kapoor73@gmail.com'),
      'Personal account akapoor.kapoor73@gmail.com must not appear in HR database'
    );
    const matrices = buildAllSheetsMatrices(db);
    assert.ok(matrices.some((m) => m.tabName === 'Master Employee Tracker'));
    assert.ok(matrices.some((m) => m.tabName === 'Leave Register' && m.rows.length >= 2));
    assert.ok(!matrices.some((m) => m.tabName === 'Sheet1'));
  });

  it('5. HR Agent RBAC, Sanitized DB Return, Multi-Turn Context, Leave Workflow, Rewards Gate & Validation', async () => {
    const balajiLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-balaji', email: 'gnanabalaji1195@gmail.com' },
    });
    const balajiToken = balajiLogin.json.token as string;

    const devoLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-debojyoti', email: 'debojyoti.roy25-07@iimv.ac.in' },
    });
    const devoToken = devoLogin.json.token as string;

    const joelLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-joel', email: 'joel.langel25-07@iimv.ac.in' },
    });
    const joelToken = joelLogin.json.token as string;

    // Employee cannot query team attrition risk
    const joelRisk = await req('/api/agent/chat', {
      method: 'POST',
      token: joelToken,
      body: { message: 'Who is at high attrition risk?' },
    });
    assert.equal(joelRisk.status, 200);
    assert.match(String(joelRisk.json.reply), /Access restricted/i);

    // Employee applying leave via Agent gets confirmation gate, then sanitized db on execute
    const leaveCmd = 'Apply leave from 2026-12-18 to 2026-12-19 for family trip handover to Arnav';
    const leaveAsk = await req('/api/agent/chat', {
      method: 'POST',
      token: joelToken,
      body: { message: leaveCmd },
    });
    assert.equal(leaveAsk.status, 200);
    assert.equal(leaveAsk.json.mutated, false);
    assert.ok(leaveAsk.json.pendingConfirmation);

    const leaveExec = await req('/api/agent/chat', {
      method: 'POST',
      token: joelToken,
      body: { message: leaveCmd, confirmAction: true },
    });
    assert.equal(leaveExec.status, 200);
    assert.equal(leaveExec.json.mutated, true);
    const returnedDb = leaveExec.json.db as {
      offboardings: Array<{ exitInterviewNotes?: unknown }>;
      leaveRequests: Array<{ requestCode: string; status: string; employeeId: string }>;
    };
    assert.equal(returnedDb.offboardings[0].exitInterviewNotes, undefined);
    const createdLeave = returnedDb.leaveRequests.find(
      (l) => l.employeeId === 'emp-joel' && l.status === 'Pending Approval'
    );
    assert.ok(createdLeave);

    // Non-Balaji Admin (Debojyoti) CANNOT approve leave via Agent
    const devoApprove = await req('/api/agent/chat', {
      method: 'POST',
      token: devoToken,
      body: { message: `Approve leave ${createdLeave.requestCode}`, confirmAction: true },
    });
    assert.equal(devoApprove.status, 200);
    assert.equal(devoApprove.json.mutated, false);
    assert.match(String(devoApprove.json.reply), /Access Denied/i);

    // Balaji CAN approve leave via Agent (confirmation-gated)
    const balajiAsk = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: `Approve leave ${createdLeave.requestCode}` },
    });
    assert.equal(balajiAsk.status, 200);
    assert.equal(balajiAsk.json.mutated, false);
    assert.ok(balajiAsk.json.pendingConfirmation);

    const balajiExec = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: `Approve leave ${createdLeave.requestCode}`, confirmAction: true },
    });
    assert.equal(balajiExec.status, 200);
    assert.equal(balajiExec.json.mutated, true);
    assert.match(String(balajiExec.json.reply), /Approved/);

    // Multi-turn dossier & pronoun resolution
    const dossierRes = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Tell me about Arnav' },
    });
    assert.equal(dossierRes.status, 200);
    assert.match(String(dossierRes.json.reply), /Arnav Anand/);

    const followUp = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: {
        message: 'Show his leaves',
        history: [
          { role: 'user', content: 'Tell me about Arnav' },
          { role: 'assistant', content: String(dossierRes.json.reply) },
        ],
      },
    });
    assert.equal(followUp.status, 200);
    assert.match(String(followUp.json.reply), /Leave History — Arnav Anand/);

    // Validation & reward confirmation gate
    const badWorkload = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Update Amrit workload to 200%', confirmAction: true },
    });
    assert.equal(badWorkload.status, 200);
    assert.equal(badWorkload.json.mutated, false);
    assert.match(String(badWorkload.json.reply), /Invalid workload/i);

    const rewardAsk = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Award Amrit 50 points for sprint execution' },
    });
    assert.equal(rewardAsk.status, 200);
    assert.equal(rewardAsk.json.mutated, false);
    assert.ok(rewardAsk.json.pendingConfirmation);

    const rewardExec = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Award Amrit 50 points for sprint execution', confirmAction: true },
    });
    assert.equal(rewardExec.status, 200);
    assert.equal(rewardExec.json.mutated, true);

    // Compensation & merch kit query (previously unhandled)
    const compRes = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Show compensation & merch kit status' },
    });
    assert.equal(compRes.status, 200);
    assert.match(String(compRes.json.reply), /Compensation, Merch Kit & Recognition Summary/);
  });
});
