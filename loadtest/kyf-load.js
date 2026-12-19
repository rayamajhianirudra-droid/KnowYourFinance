// Load test for KnowYourFinance, written for k6 (https://k6.io).
//
// What it simulates: people who are signed in and use the app the way the
// dashboard does. Each "virtual user" (VU) opens the dashboard (session, month
// report, trends, budgets, transaction list), now and then adds a transaction,
// and pauses 1 to 3 seconds between screens like a person reading.
//
// Steps:
//   setup     creates ACCOUNTS throwaway accounts and imports a 120 row sample
//             statement into each, so reports have real data to add up
//   main      ramps up to VUS virtual users, holds for DURATION, ramps down
//   teardown  deletes every throwaway account and its data again
//
// Run it (Docker, no install):
//   docker run --rm -i --network host -e BASE_URL=http://localhost:3000 \
//     grafana/k6 run - < loadtest/kyf-load.js
//
// Settings (environment variables): BASE_URL, VUS (default 20),
// DURATION (default 1m), ACCOUNTS (default 10, at most 25 because sign up is
// rate limited to 30 per minute from one address).
//
// Pass or fail: thresholds below. k6 exits non zero if any is missed.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const VUS = Number(__ENV.VUS || 20);
const DURATION = __ENV.DURATION || '1m';
const ACCOUNTS = Math.min(Number(__ENV.ACCOUNTS || 10), 25);

// One latency number per screen, so the summary shows which call is slowest.
const reportTime = new Trend('kyf_report_ms', true);
const trendsTime = new Trend('kyf_trends_ms', true);
const listTime = new Trend('kyf_transactions_ms', true);

export const options = {
  stages: [
    { duration: '20s', target: VUS }, // ramp up
    { duration: DURATION, target: VUS }, // hold at peak
    { duration: '10s', target: 0 }, // ramp down
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'], // fewer than 1% of requests fail
    http_req_duration: ['p(95)<1000'], // 95% of requests finish within 1 second
    kyf_report_ms: ['p(95)<1500'],
  },
  setupTimeout: '3m',
  teardownTimeout: '2m',
};

const NOW = new Date();
const YEAR = NOW.getUTCFullYear();
const MONTH = NOW.getUTCMonth() + 1;

// k6 keeps a cookie jar per virtual user and would mix the throwaway
// accounts' sessions together. Every request names its session explicitly,
// with replace: true so the jar's cookie is ignored.
function as(session, extra = {}) {
  return Object.assign({ cookies: session ? { JSESSIONID: { value: session, replace: true } } : {} }, extra);
}

function sessionOf(response) {
  const values = response.cookies.JSESSIONID;
  return values && values.length ? values[values.length - 1].value : null;
}

function csrfFor(session) {
  const res = http.get(`${BASE}/api/auth/csrf`, as(session));
  return { token: res.json('token'), session: sessionOf(res) || session };
}

// A synthetic statement for this month: 120 rows of ordinary student spending.
function sampleStatement() {
  const merchants = ['KWIK TRIP', 'HY-VEE', 'STARBUCKS', 'NETFLIX', 'XCEL ENERGY', 'AMAZON MKTP', 'CHIPOTLE', 'SHELL OIL'];
  let csv = 'Date,Description,Amount\n';
  for (let i = 0; i < 120; i++) {
    const day = String((i % 27) + 1).padStart(2, '0');
    const month = String(MONTH).padStart(2, '0');
    const amount = -((i * 7.31) % 80 + 3).toFixed(2);
    csv += `${YEAR}-${month}-${day},${merchants[i % merchants.length]} ${1000 + i},${amount}\n`;
  }
  csv += `${YEAR}-${String(MONTH).padStart(2, '0')}-15,PAYROLL DEPOSIT,1640.00\n`;
  return csv;
}

export function setup() {
  const health = http.get(`${BASE}/api/health/ready`, { timeout: '120s' });
  if (health.status !== 200) {
    throw new Error(`The site is not ready (status ${health.status}). Wake it up and try again.`);
  }
  const accounts = [];
  const run = Date.now();
  for (let i = 0; i < ACCOUNTS; i++) {
    http.cookieJar().clear(BASE); // start each account with no cookies at all
    const email = `loadtest-${run}-${i}@example.test`;
    const password = `load-test-password-${run}-${i}`;
    let { token, session } = csrfFor(null);
    const signup = http.post(`${BASE}/api/auth/signup`, JSON.stringify({ email, password }),
      as(session, { headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token } }));
    if (signup.status !== 200) {
      throw new Error(`Sign up ${i} failed with ${signup.status}: ${signup.body}`);
    }
    session = sessionOf(signup) || session;
    ({ token, session } = csrfFor(session));
    const upload = http.post(`${BASE}/api/statements/upload-batch`,
      { files: http.file(sampleStatement(), 'loadtest.csv', 'text/csv') },
      as(session, { headers: { 'X-CSRF-TOKEN': token } }));
    check(upload, { 'sample statement imported': (r) => r.status === 200 });
    accounts.push({ email, password, session, token });
  }
  return { accounts };
}

export default function (data) {
  const account = data.accounts[(__VU - 1) % data.accounts.length];
  const params = as(account.session, { headers: { 'X-CSRF-TOKEN': account.token } });

  // Opening the dashboard.
  check(http.get(`${BASE}/api/auth/session`, params), { 'session ok': (r) => r.status === 200 });
  const report = http.get(`${BASE}/api/dashboard/report?year=${YEAR}&month=${MONTH}`, params);
  reportTime.add(report.timings.duration);
  check(report, { 'report ok': (r) => r.status === 200 });
  const trends = http.get(`${BASE}/api/dashboard/trends?year=${YEAR}&month=${MONTH}`, params);
  trendsTime.add(trends.timings.duration);
  check(trends, { 'trends ok': (r) => r.status === 200 });
  check(http.get(`${BASE}/api/budgets?year=${YEAR}&month=${MONTH}`, params), { 'budgets ok': (r) => r.status === 200 });
  sleep(1 + Math.random() * 2);

  // Looking through transactions.
  const list = http.get(`${BASE}/api/transactions`, params);
  listTime.add(list.timings.duration);
  check(list, { 'transactions ok': (r) => r.status === 200 });

  // About one visit in five adds a cash purchase by hand.
  if (Math.random() < 0.2) {
    const day = `${YEAR}-${String(MONTH).padStart(2, '0')}-10`;
    const add = http.post(`${BASE}/api/transactions`,
      JSON.stringify({ date: day, description: 'LOAD TEST COFFEE', amount: 4.5, type: 'EXPENSE' }),
      as(account.session, { headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': account.token } }));
    check(add, { 'add transaction ok': (r) => r.status === 200 });
  }
  sleep(1 + Math.random() * 2);
}

export function teardown(data) {
  for (const account of data.accounts) {
    const res = http.del(`${BASE}/api/auth/account`, JSON.stringify({ password: account.password }),
      as(account.session, { headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': account.token } }));
    check(res, { 'throwaway account deleted': (r) => r.status === 204 });
  }
}
