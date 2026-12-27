import { expect, test } from '@playwright/test';

const password = process.env.DEMO_PASSWORD;
const memberId = process.env.CARECLAIM_DEMO_MEMBER || 'M-DEMO-001';

async function signIn(browser, role) {
  const page = await browser.newPage();
  await page.goto('/');
  await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
  await page.getByLabel('Email').fill(role + '@demo.example.invalid');
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  return page;
}

async function select(page, field, value) {
  await page.getByRole('combobox', { name: new RegExp('^' + field) }).click();
  await page.getByRole('option', { name: value, exact: true }).click();
}

async function openRecord(page, status) {
  await page.getByRole('row').filter({ hasText: status }).first().getByRole('button', { name: 'Open' }).click();
}

test('provider, reviewer, analyst and payer complete a claim through member visibility', async ({ browser }) => {
  test.skip(!password, 'Set DEMO_PASSWORD and start an isolated demo stack.');

  const provider = await signIn(browser, 'provider');
  await provider.getByRole('button', { name: 'Eligibility', exact: true }).click();
  await select(provider, 'Organization', 'Evergreen Demo Health');
  await provider.getByLabel('Member ID').fill(memberId);
  await select(provider, 'Procedure', 'Diagnostic imaging');
  await provider.getByRole('button', { name: 'Verify eligibility' }).click();
  await expect(provider.getByText('Prior authorization required', { exact: false })).toBeVisible();

  await provider.getByRole('button', { name: 'Authorizations', exact: true }).click();
  await provider.getByRole('button', { name: 'New authorization' }).click();
  await select(provider, 'Organization', 'Evergreen Demo Health');
  await provider.getByLabel('Member ID').fill(memberId);
  await select(provider, 'Procedure', 'Diagnostic imaging');
  await select(provider, 'Diagnosis', 'Headache symptom');
  await provider.getByLabel('Clinical justification').fill('Synthetic browser workflow.');
  await provider.getByRole('button', { name: 'Save draft' }).click();
  const authorization = await provider.getByLabel('Authorization reference').inputValue();
  await provider.getByRole('button', { name: 'Submit authorization' }).click();
  await expect(provider.getByText('Submitted', { exact: true }).first()).toBeVisible();

  const reviewer = await signIn(browser, 'medical-reviewer');
  await reviewer.getByRole('button', { name: 'Authorizations', exact: true }).click();
  await openRecord(reviewer, 'Submitted');
  await reviewer.getByRole('button', { name: 'Start review' }).click();
  await select(reviewer, 'Decision', 'Approved');
  await reviewer.getByRole('button', { name: 'Record review' }).click();
  await expect(reviewer.getByText('Approved', { exact: true }).first()).toBeVisible();

  await provider.getByRole('button', { name: 'Claims', exact: true }).click();
  await provider.getByRole('button', { name: 'New claim' }).click();
  await select(provider, 'Organization', 'Evergreen Demo Health');
  await provider.getByLabel('Member ID').fill(memberId);
  await provider.getByRole('button', { name: 'Continue', exact: true }).click();
  await select(provider, 'Procedure', 'Diagnostic imaging');
  await select(provider, 'Diagnosis', 'Headache symptom');
  await provider.getByLabel('Billed amount').fill('1000');
  await provider.getByLabel('Authorization reference').fill(authorization);
  await provider.getByRole('button', { name: 'Continue', exact: true }).click();
  await provider.getByRole('button', { name: 'Save draft' }).click();
  await provider.getByRole('button', { name: 'Submit claim' }).click();
  await expect(provider.getByText('Submitted', { exact: true }).first()).toBeVisible();

  const analyst = await signIn(browser, 'claims-analyst');
  await analyst.getByRole('button', { name: 'Claims', exact: true }).click();
  await openRecord(analyst, 'Submitted');
  await analyst.getByRole('button', { name: 'Start review' }).click();
  await analyst.getByRole('button', { name: 'Calculate adjudication' }).click();
  await expect(analyst.getByText('Financial decision · Approved')).toBeVisible();
  await expect(analyst.getByText('Insurance payable $544.00', { exact: false })).toBeVisible();
  await analyst.getByRole('button', { name: 'Finalize decision' }).click();
  await expect(analyst.getByText('Approved', { exact: true }).first()).toBeVisible();

  const payer = await signIn(browser, 'payment-analyst');
  await payer.getByRole('button', { name: 'Payments', exact: true }).click();
  await payer.getByRole('button', { name: 'Process simulated payment' }).click();
  await expect(payer.getByRole('heading', { name: 'Explanation of benefits' })).toBeVisible();

  const member = await signIn(browser, 'member');
  await member.getByRole('button', { name: 'Claims', exact: true }).click();
  await member.getByRole('button', { name: 'More filters' }).click();
  await member.getByLabel('Claim reference or member ID').fill(memberId);
  await member.getByRole('button', { name: 'Apply filters' }).click();
  await openRecord(member, 'Paid');
  await expect(member.getByText('Insurance payable $544.00', { exact: false })).toBeVisible();

  if (process.env.CARECLAIM_CAPTURE_PATH) {
    await member.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(member.getByRole('heading', { name: 'Claims by status' })).toBeVisible();
    await member.screenshot({ path: process.env.CARECLAIM_CAPTURE_PATH, fullPage: true });
    await member.getByRole('button', { name: 'Claims', exact: true }).click();
    await member.getByRole('button', { name: 'More filters' }).click();
  await member.getByLabel('Claim reference or member ID').fill(memberId);
  await member.getByRole('button', { name: 'Apply filters' }).click();
  await openRecord(member, 'Paid');
  }

  await test.step('Verify narrow-screen navigation stays usable', async () => {
    await member.setViewportSize({ width: 390, height: 844 });
    await expect(member.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
    const overflow = await member.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });
});

test('member appeals a denied claim and an independent reviewer opens re-adjudication', async ({ browser, request }) => {
  test.skip(!password, 'Set DEMO_PASSWORD and start an isolated demo stack.');
  const csrf = await (await request.get('/api/auth/csrf')).json();
  const adminResponse = await request.post('/api/auth/login', { data: { email: 'admin@demo.example.invalid', password },
    headers: { [csrf.headerName]: csrf.token } });
  expect(adminResponse.status()).toBe(200);
  const admin = await adminResponse.json();
  const secondary = await request.post('/api/users', {
    data: { email: 'appeal-reviewer@demo.example.invalid', displayName: 'Appeal reviewer', password, roles: ['CLAIMS_ANALYST'] },
    headers: { authorization: 'Bearer ' + admin.accessToken },
  });
  expect(secondary.status()).toBe(201);

  const provider = await signIn(browser, 'provider');
  await provider.getByRole('button', { name: 'Claims', exact: true }).click();
  await provider.getByRole('button', { name: 'New claim' }).click();
  await select(provider, 'Organization', 'Evergreen Demo Health');
  await provider.getByLabel('Member ID').fill(memberId);
  await provider.getByRole('button', { name: 'Continue', exact: true }).click();
  await select(provider, 'Procedure', 'Diagnostic imaging');
  await select(provider, 'Diagnosis', 'Joint symptom');
  await provider.getByLabel('Billed amount').fill('180');
  await provider.getByRole('button', { name: 'Continue', exact: true }).click();
  await provider.getByRole('button', { name: 'Save draft' }).click();
  await provider.getByRole('button', { name: 'Submit claim' }).click();
  await expect(provider.getByText('Submitted', { exact: true }).first()).toBeVisible();

  const analyst = await signIn(browser, 'claims-analyst');
  await analyst.getByRole('button', { name: 'Claims', exact: true }).click();
  await openRecord(analyst, 'Submitted');
  await analyst.getByRole('button', { name: 'Start review' }).click();
  await analyst.getByRole('button', { name: 'Calculate adjudication' }).click();
  await expect(analyst.getByText('Financial decision · Denied')).toBeVisible();
  await analyst.getByRole('button', { name: 'Finalize decision' }).click();
  await expect(analyst.getByText('Denied', { exact: true }).first()).toBeVisible();

  const member = await signIn(browser, 'member');
  await member.getByRole('button', { name: 'Appeals', exact: true }).click();
  await member.getByRole('button', { name: 'Start appeal' }).click();
  await member.getByRole('combobox', { name: /^Claim to appeal/ }).click();
  await member.getByRole('option', { name: /Denied/ }).click();
  await member.getByLabel('Appeal reason').fill('Synthetic request for independent review.');
  await member.getByRole('button', { name: 'Save appeal draft' }).click();
  await member.getByRole('button', { name: 'Submit appeal' }).click();
  await expect(member.getByText('Submitted', { exact: true }).first()).toBeVisible();

  const appealReviewer = await signIn(browser, 'appeal-reviewer');
  await appealReviewer.getByRole('button', { name: 'Appeals', exact: true }).click();
  await appealReviewer.getByRole('button', { name: 'Open', exact: true }).first().click();
  await appealReviewer.getByRole('button', { name: 'Begin appeal review' }).click();
  await select(appealReviewer, 'Decision', 'Approve');
  await appealReviewer.getByLabel('Decision note').fill('Open a new case and preserve the original decision.');
  await appealReviewer.getByRole('button', { name: 'Record decision' }).click();
  await expect(appealReviewer.getByText(/Re-adjudication claim/)).toBeVisible();
});
