// Run only against the local demonstration using k6 run benchmark/scenarios.js.
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [{ duration: '5m', target: 2000 }, { duration: '15m', target: 2000 }, { duration: '1m', target: 0 }],
  thresholds: { checks: ['rate>0.999'], http_req_failed: ['rate<0.001'] }
};

export default function () {
  const root = 'http://127.0.0.1:4200';
  const page = http.get(root + '/');
  check(page, { 'portada prerenderizada': r => r.status === 200 && r.body.includes('formulario-admision') });
  sleep(2);
  const levels = http.get(root + '/api/levels');
  check(levels, { 'niveles disponibles': r => r.status === 200 && r.json('data').length > 0 });
  sleep(6);
}
