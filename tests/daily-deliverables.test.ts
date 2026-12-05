import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { Server } from 'node:http';

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relooka-ddr-test-'));
process.env.HR_DATA_DIR = testDir;
process.env.HR_DB_PATH = path.join(testDir, 'test-ddr-db.json');
process.env.NODE_ENV = 'test';

const { createApp } = await import('../server/index.js');
const { buildAllSheetsMatrices, buildBalajiManagementSummary, buildEmployeeDailyNotification } = await import(
  '../server/googleWorkspace.js'
);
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

function buildValidSections(localChartUrl: string) {
  return {
    section01Problem: {
      narrativeHtml: '<p>Renter checkout conversion drops at the refundable security deposit confirmation step.</p>',
      plainText: 'Renter checkout conversion drops at the refundable security deposit confirmation step.',
      whoIsAffected: 'First-time Delhi NCR occasion-wear renters',
      whatIsGoingWrong: '38% abandon checkout when shown flat INR 5000 deposit upfront',
      whyItMattersNow: 'Blocks Week 6 pilot launch conversion target',
      workUndertaken: 'Reviewed 12 usability session recordings and funnel logs',
    },
    section02Hypothesis: {
      narrativeHtml: '<p>If we introduce tiered deposits with clear refund SLA, checkout completion will rise.</p>',
      plainText: 'If we introduce tiered deposits with clear refund SLA, checkout completion will rise.',
      ifWeDoX: 'introduce tiered refundable deposits with instant UPI mandate preview',
      thenYWillHappen: 'checkout completion will increase by 18 percentage points',
      becauseZ: 'renters perceive lower upfront cash lock-in risk',
      proposedAction: 'Prototype tiered deposit UI',
      expectedOutcome: 'Higher checkout completion',
    },
    section03DataAndSources: {
      narrativeHtml: '<p>Funnel telemetry from 50 test sessions shows 38% drop-off at payment step 3.</p>',
      plainText: 'Funnel telemetry from 50 test sessions shows 38% drop-off at payment step 3.',
      sources: [
        {
          id: 'src-1',
          factOrMetric: '38% checkout abandonment at upfront deposit step (n=50)',
          sourceName: 'Relooka Staging Funnel Telemetry',
          sourceLink: 'https://drive.google.com/drive/folders/1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M',
          dateAccessedOrPublished: '2026-12-05',
          supportingNote: 'Measured across 5 test cohorts',
        },
      ],
      visuals: [
        {
          id: 'vis-1',
          kind: 'Chart',
          title: 'Checkout Funnel Drop-Off by Step',
          sourceAttribution: 'Relooka Staging Funnel Telemetry (05-Dec-2026)',
          fileName: 'funnel-chart.png',
          mimeType: 'image/png',
          localUrl: localChartUrl,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'vis-2',
          kind: 'Table',
          title: 'Deposit Option Comparison',
          sourceAttribution: 'Internal Finance & Product Pricing Model v1',
          tableData: {
            headers: ['Option', 'Upfront Hold', 'Expected Drop-Off'],
            rows: [
              ['Flat 5000', 'INR 5000', '38%'],
              ['Tiered 2000', 'INR 2000', '19%'],
            ],
          },
          createdAt: new Date().toISOString(),
        },
      ],
    },
    section04Conclusion: {
      narrativeHtml: '<p>In my own words, high flat deposits create trust friction before first rental; tiered holds mitigate this without removing damage coverage.</p>',
      plainText: 'In my own words, high flat deposits create trust friction before first rental; tiered holds mitigate this without removing damage coverage.',
      findingsIndication: 'Tiered deposit messaging reduces anxiety',
      significance: 'Unblocks pilot renter acquisition',
    },
    section05Arguments: {
      supportingHtml: '<p>11 of 14 interviewed renters preferred tiered deposit holds over flat deposits.</p>',
      supportingPlainText: '11 of 14 interviewed renters preferred tiered deposit holds over flat deposits.',
      challengingHtml: '<p>Lower deposit may not cover high-value lehenga dry-cleaning or major damage risk.</p>',
      challengingPlainText: 'Lower deposit may not cover high-value lehenga dry-cleaning or major damage risk.',
      verdict: 'Still Open',
      verdictExplanation: 'Usability data supports lower friction, but damage coverage sufficiency needs live pilot dry-run validation.',
    },
    section06UpcomingImpacts: {
      narrativeHtml: '<p>Expected improvement in renter conversion once Week 6 dry run ships.</p>',
      plainText: 'Expected improvement in renter conversion once Week 6 dry run ships.',
      customersImpact: 'Lower upfront cash lock-in for renters',
      lendersImpact: 'Protected via garment QC and ID verification',
      operationsImpact: 'Requires 24-hour post-return QC SLA',
      businessPerformanceImpact: 'Projected +18% pilot conversion',
      productDevelopmentImpact: 'Checkout deposit modal update',
      otherStakeholdersImpact: 'Finance reconciliation workflow',
      expectedOutcome: 'Higher pilot order volume',
      expectedImpactDate: '2026-12-12',
      shortTermImplications: 'Faster Week 6 pilot sign-offs',
      longTermImplications: 'Higher repeat rental retention',
      dependenciesAndRisks: 'Depends on Amrit confirming damage-claim SLA',
      alreadyAchievedNote: 'Completed UX prototype and 14 user interviews today',
    },
    section07ImmediateHelpNeeded: {
      narrativeHtml: '<p>Need Finance & Ops confirmation on tiered deposit risk cap.</p>',
      plainText: 'Need Finance & Ops confirmation on tiered deposit risk cap.',
      assistanceRequired: 'Approve tiered deposit cap and laundry damage SLA matrix',
      whyNeeded: 'Cannot finalize checkout copy without finance risk limits',
      requestedRecipientId: 'emp-amrit',
      requestedRecipientName: 'Amrit Raj',
      requestedRecipientDepartment: 'Operations Team',
      alreadyTried: 'Drafted 3 deposit tiers in Figma prototype',
      requiredDeadline: '2026-12-06',
      consequenceIfNotReceived: 'Checkout UI release slips past Sunday review panel',
      noHelpNeeded: false,
    },
  };
}

describe('Relooka Daily Deliverables (7-Section Template) — End-to-End Suite', () => {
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

  it('1. Full Lifecycle: Upload, Draft, Validation, Submit, AI Review, Revisions, Manager Decision, Help Routing, RBAC & Resilience', async () => {
    // Sign in as Joel (Employee), Rahul (Employee), Balaji (HR), Debojyoti (Admin)
    const joelLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-joel', email: 'joel.langel25-07@iimv.ac.in' },
    });
    const joelToken = joelLogin.json.token as string;

    const rahulLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-rahul', email: 'rahul.gugulothu26-01@iimv.ac.in' },
    });
    const rahulToken = rahulLogin.json.token as string;

    const balajiLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-balaji', email: 'gnanabalaji1195@gmail.com' },
    });
    const balajiToken = balajiLogin.json.token as string;

    const amritLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { employeeId: 'emp-amrit', email: 'amrit.raj25-07@iimv.ac.in' },
    });
    const amritToken = amritLogin.json.token as string;

    // 1. Check Asia/Kolkata reporting date endpoint
    const listInit = await req('/api/deliverables', { token: joelToken });
    assert.equal(listInit.status, 200);
    assert.match(String(listInit.json.todayKolkata), /^\d{4}-\d{2}-\d{2}$/);
    const todayIst = String(listInit.json.todayKolkata);

    // 2. Reject invalid file format (.exe)
    const badUpload = await req('/api/deliverables/upload', {
      method: 'POST',
      token: joelToken,
      body: {
        fileName: 'malware.exe',
        mimeType: 'application/octet-stream',
        base64Data: Buffer.from('MZfake').toString('base64'),
      },
    });
    assert.equal(badUpload.status, 400);

    // 3. Upload valid PNG chart
    const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const goodUpload = await req('/api/deliverables/upload', {
      method: 'POST',
      token: joelToken,
      body: {
        fileName: 'funnel-chart.png',
        mimeType: 'image/png',
        base64Data: pngBase64,
      },
    });
    assert.equal(goodUpload.status, 200);
    const localChartUrl = String(goodUpload.json.localUrl);
    assert.ok(localChartUrl.startsWith('/api/deliverables/files/'));

    // Unauthorized employee (Rahul) cannot access Joel's uploaded file
    const unauthFileRes = await fetch(`${baseUrl}${localChartUrl}`, {
      headers: { Authorization: `Bearer ${rahulToken}` },
    });
    assert.equal(unauthFileRes.status, 403);

    // 4. Missing sections rejected
    const missingSectionsRes = await req('/api/deliverables/submit', {
      method: 'POST',
      token: joelToken,
      body: {
        workAssociationType: 'Assigned Task',
        sections: {},
      },
    });
    assert.equal(missingSectionsRes.status, 400);
    assert.ok(Array.isArray(missingSectionsRes.json.validationErrors));

    // 5. Empty source link rejected
    const validSections = buildValidSections(localChartUrl);
    const badSourceSections = structuredClone(validSections);
    badSourceSections.section03DataAndSources.sources[0].sourceLink = '';
    const badSourceRes = await req('/api/deliverables/submit', {
      method: 'POST',
      token: joelToken,
      body: {
        workAssociationType: 'Assigned Task',
        sections: badSourceSections,
      },
    });
    assert.equal(badSourceRes.status, 400);

    // 6. Save Draft -> Reopen & Edit -> Submit
    const draftRes = await req('/api/deliverables/draft', {
      method: 'POST',
      token: joelToken,
      body: {
        reportingDate: todayIst,
        workAssociationType: 'Project',
        projectName: 'Checkout Deposit Redesign',
        sections: {
          section01Problem: validSections.section01Problem,
        },
      },
    });
    assert.equal(draftRes.status, 200);
    const draftReport = draftRes.json.report as { id: string; status: string; submissionCode: string };
    assert.equal(draftReport.status, 'Draft');

    // Submit completed draft (with simulateGoogleFailure: true to verify resilient fallback first)
    const submitRes = await req('/api/deliverables/submit', {
      method: 'POST',
      token: joelToken,
      body: {
        id: draftReport.id,
        reportingDate: todayIst,
        workAssociationType: 'Project',
        projectName: 'Checkout Deposit Redesign',
        sections: validSections,
        simulateGoogleFailure: true,
      },
    });
    assert.equal(submitRes.status, 200);
    const submitted = submitRes.json.report as {
      id: string;
      submissionCode: string;
      status: string;
      currentVersion: number;
      aiReview: { completenessScore: number; autoApproved: boolean; evidenceVsOpinionNotes: string[] };
      driveReference: { syncStatus: string; folderPath: string };
      sheetsSync: { synced: boolean; tabName: string };
      versions: unknown[];
    };
    assert.equal(submitted.status, 'Submitted');
    assert.equal(submitted.currentVersion, 1);
    assert.equal(submitted.versions.length, 1);
    assert.equal(submitted.aiReview.completenessScore, 100);
    assert.equal(submitted.aiReview.autoApproved, false);
    assert.ok(submitted.aiReview.evidenceVsOpinionNotes.length >= 2);
    assert.equal(submitted.driveReference.syncStatus, 'Failed (Retry Queued)');
    assert.ok(submitted.driveReference.folderPath.includes('Relooka / Daily Deliverables /'));
    assert.equal(submitted.sheetsSync.synced, false);
    assert.ok(submitRes.json.syncWarning);

    const helpReq = submitRes.json.helpRequest as { id: string; recipientId: string; status: string };
    assert.equal(helpReq.recipientId, 'emp-amrit');
    assert.equal(helpReq.status, 'Open');

    // 7. Duplicate submission blocked (409)
    const dupRes = await req('/api/deliverables/submit', {
      method: 'POST',
      token: joelToken,
      body: {
        reportingDate: todayIst,
        workAssociationType: 'Project',
        projectName: 'Checkout Deposit Redesign',
        sections: validSections,
        simulateGoogleFailure: true,
      },
    });
    assert.equal(dupRes.status, 409);

    // 8. Unauthorized employee (Rahul) cannot view Joel's report (403)
    const unauthView = await req(`/api/deliverables/${submitted.id}`, { token: rahulToken });
    assert.equal(unauthView.status, 403);

    // Help recipient (Amrit) CAN view and acknowledge the help request
    const amritHelpAck = await req(`/api/deliverables/help-requests/${helpReq.id}/action`, {
      method: 'POST',
      token: amritToken,
      body: { action: 'Acknowledged', note: 'Reviewing laundry SLA matrix today.' },
    });
    assert.equal(amritHelpAck.status, 200);
    assert.equal((amritHelpAck.json.helpRequest as { status: string }).status, 'Acknowledged');

    // 9. Employee cannot approve/review (403) & Returning requires comment (400)
    const empApproveAttempt = await req(`/api/deliverables/${submitted.id}/review`, {
      method: 'POST',
      token: joelToken,
      body: { action: 'Approved', comment: 'Self approve' },
    });
    assert.equal(empApproveAttempt.status, 403);

    const emptyReturnAttempt = await req(`/api/deliverables/${submitted.id}/review`, {
      method: 'POST',
      token: balajiToken,
      body: { action: 'Returned for Revision', comment: '' },
    });
    assert.equal(emptyReturnAttempt.status, 400);

    // 10. Balaji returns report for revision -> Joel resubmits v2 -> Balaji approves v2
    const returnRes = await req(`/api/deliverables/${submitted.id}/review`, {
      method: 'POST',
      token: balajiToken,
      body: { action: 'Returned for Revision', comment: 'Add Finance fallback note in Section 06.' },
    });
    assert.equal(returnRes.status, 200);
    assert.equal((returnRes.json.report as { status: string }).status, 'Returned for Revision');

    const revisedSections = structuredClone(validSections);
    revisedSections.section06UpcomingImpacts.dependenciesAndRisks =
      'Depends on Amrit & Vijay confirming damage-claim reserve cap.';
    const resubmitRes = await req('/api/deliverables/submit', {
      method: 'POST',
      token: joelToken,
      body: {
        id: submitted.id,
        reportingDate: todayIst,
        workAssociationType: 'KPI/KRA',
        linkedKpiId: 'kpi-joel-1',
        linkedKpiTitle: 'UX Redesign of Top Friction Points',
        linkedKraTitle: 'UI/UX & Frontend MVP Delivery',
        sections: revisedSections,
        changeSummary: 'Added Vijay finance reserve dependency per Balaji feedback',
        simulateGoogleFailure: true,
      },
    });
    assert.equal(resubmitRes.status, 200);
    const v2 = resubmitRes.json.report as { currentVersion: number; versions: unknown[]; status: string };
    assert.equal(v2.currentVersion, 2);
    assert.equal(v2.versions.length, 2);
    assert.equal(v2.status, 'Submitted');

    const approveRes = await req(`/api/deliverables/${submitted.id}/review`, {
      method: 'POST',
      token: balajiToken,
      body: { action: 'Approved', comment: 'Verified UX evidence and finance dependency. Approved.' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal((approveRes.json.report as { status: string }).status, 'Approved');

    // 11. Verify Google Sheets matrices ('Daily Deliverables' tab exists, no duplicates, Sheet1 untouched)
    const db = loadDatabase();
    const matrices = buildAllSheetsMatrices(db);
    const ddTab = matrices.find((m) => m.tabName === 'Daily Deliverables');
    assert.ok(ddTab);
    assert.equal(ddTab.rows.length, 1);
    assert.equal(ddTab.headers[0], 'Submission ID');
    assert.equal(ddTab.headers[13], 'Reviewer');
    assert.ok(!matrices.some((m) => m.tabName === 'Sheet1'));

    // 12. Verify Daily Notifications & Management Summary & AI Agent integration
    const empNotif = buildEmployeeDailyNotification(db, 'emp-joel');
    assert.ok(empNotif.includes('Daily Deliverables'));
    const mgmtSummary = buildBalajiManagementSummary(db);
    assert.ok(mgmtSummary.includes('Daily Deliverables & Research Reports'));
    assert.ok(mgmtSummary.includes('Joel Nangsianlian Langel'));

    const agentRes = await req('/api/agent/chat', {
      method: 'POST',
      token: balajiToken,
      body: { message: 'Show daily deliverables status and help requests' },
    });
    assert.equal(agentRes.status, 200);
    assert.ok(String(agentRes.json.reply).includes('Daily Deliverables'));
  });
});
