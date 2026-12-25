/**
 * k6 baseline load test for the Adaptive Learning Platform backend.
 *
 * Run:
 *   k6 run --env TEST_TOKEN=<bearer_token> packages/backend/load-tests/baseline.js
 *
 * k6 is a standalone binary — not an npm package. Install from https://k6.io/docs/get-started/installation/
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 50,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const TEST_TOKEN = __ENV.TEST_TOKEN || '';

const authHeaders = {
  headers: {
    Authorization: `Bearer ${TEST_TOKEN}`,
    'Content-Type': 'application/json',
  },
};

export default function () {
  const roll = Math.random();

  if (roll < 0.70) {
    // 70%: GET /healthz
    const res = http.get(`${BASE_URL}/healthz`);
    check(res, { 'healthz 200': (r) => r.status === 200 });
  } else if (roll < 0.90) {
    // 20%: GET /api/v1/courses
    const res = http.get(`${BASE_URL}/api/v1/courses`, authHeaders);
    check(res, { 'courses 200': (r) => r.status === 200 });
  } else {
    // 10%: POST /api/v1/auth/login
    const res = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({
        email: __ENV.SEED_EMAIL || 'student@adaptivelearning.dev',
        password: __ENV.SEED_PASSWORD || 'adaptivelearning-dev-pass',
      }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    check(res, { 'login 200': (r) => r.status === 200 });
  }

  sleep(0.5);
}
