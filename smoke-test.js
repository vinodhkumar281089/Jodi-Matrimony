// Quick self-check of the API (no dependencies). Run: node smoke-test.js  (server must be running)
const BASE = process.env.BASE_URL || 'http://localhost:3000';
let pass = 0, fail = 0;

async function call(method, path, { body, token, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  const text = await res.text();
  let json; try { json = text ? JSON.parse(text) : undefined; } catch { json = text; }
  return { status: res.status, json, headers: res.headers };
}
function check(name, cond) { (cond ? pass++ : fail++); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`); }

(async () => {
  await call('POST', '/api/admin/reset');
  let r = await call('GET', '/api/health'); check('health 200', r.status === 200 && r.json.status === 'UP');
  r = await call('GET', '/api/profiles'); check('list profiles', r.status === 200 && r.json.meta.total === 13 && r.headers.get('x-total-count') === '13');
  r = await call('GET', '/api/profiles?gender=female&minAge=25&maxAge=28&sort=-age'); check('filter+sort', r.status === 200 && r.json.data.every((p) => p.gender === 'Female' && p.age >= 25 && p.age <= 28) && r.json.data[0].age >= r.json.data.at(-1).age);
  r = await call('GET', '/api/profiles?limit=5&page=3'); check('pagination page 3 has 3 items', r.json.data.length === 3 && r.json.meta.totalPages === 3);
  r = await call('GET', '/api/profiles?minAge=15&gender=x'); check('bad query → 400 with 2 details', r.status === 400 && r.json.error.details.length === 2);
  r = await call('GET', '/api/profiles/1'); check('get profile 1', r.status === 200 && r.json.data.name === 'Priya Sharma');
  r = await call('GET', '/api/profiles/9999'); check('get missing → 404', r.status === 404);
  r = await call('GET', '/api/profiles/abc'); check('get abc → 400', r.status === 400);
  r = await call('DELETE', '/api/profiles'); check('DELETE collection → 405 + Allow', r.status === 405 && /GET/.test(r.headers.get('allow')));
  r = await call('GET', '/api/nothing'); check('unknown route → 404', r.status === 404 && r.json.error.code === 'ROUTE_NOT_FOUND');

  const email = `t${Date.now()}@example.com`;
  r = await call('POST', '/api/auth/register', { body: { name: 'Test Student', email: 'bad', password: 'short' } }); check('register invalid → 400 (2 errors)', r.status === 400 && r.json.error.details.length === 2);
  r = await call('POST', '/api/auth/register', { body: { name: 'Test Student', email, password: 'Secret123' } }); check('register 201', r.status === 201 && r.json.data.email === email);
  r = await call('POST', '/api/auth/register', { body: { name: 'Test Student', email, password: 'Secret123' } }); check('register duplicate → 409', r.status === 409);
  r = await call('POST', '/api/auth/login', { body: { email, password: 'wrongpass1' } }); check('login wrong → 401', r.status === 401);
  r = await call('POST', '/api/auth/login', { body: { email, password: 'Secret123' } }); check('login 200 + token', r.status === 200 && r.json.data.token.length === 32);
  const token = r.json.data.token;
  r = await call('GET', '/api/auth/me', { token }); check('me → profileId null', r.status === 200 && r.json.data.profileId === null);
  r = await call('GET', '/api/auth/me'); check('me without token → 401', r.status === 401);
  r = await call('GET', '/api/auth/me', { token: 'deadbeef' }); check('me bad token → 401 INVALID_TOKEN', r.status === 401 && r.json.error.code === 'INVALID_TOKEN');

  const profile = { name: 'Test Student', age: 26, gender: 'Female', maritalStatus: 'Never Married', religion: 'Hindu', city: 'Chennai', education: 'B.Tech', profession: 'QA Engineer' };
  r = await call('POST', '/api/profiles', { body: profile }); check('create profile without token → 401', r.status === 401);
  r = await call('POST', '/api/profiles', { token, body: { ...profile, age: 15, gender: 'female', extra: 1 } }); check('create invalid → 400 (3 errors)', r.status === 400 && r.json.error.details.length === 3);
  r = await call('POST', '/api/profiles', { token, body: '{bad json', headers: {} }); check('malformed JSON → 400 INVALID_JSON', r.status === 400 && r.json.error.code === 'INVALID_JSON');
  r = await call('POST', '/api/profiles', { token, body: 'name=x', headers: { 'Content-Type': 'text/plain' } }); check('wrong content-type → 415', r.status === 415);
  r = await call('POST', '/api/profiles', { token, body: profile }); check('create profile 201 + Location', r.status === 201 && /\/api\/profiles\/\d+$/.test(r.headers.get('location')));
  const pid = r.json.data.id;
  r = await call('POST', '/api/profiles', { token, body: profile }); check('create second profile → 409', r.status === 409);
  r = await call('PATCH', `/api/profiles/${pid}`, { token, body: { city: 'Madurai' } }); check('PATCH city', r.status === 200 && r.json.data.city === 'Madurai' && r.json.data.name === 'Test Student');
  r = await call('PATCH', `/api/profiles/${pid}`, { token, body: {} }); check('PATCH empty → 400', r.status === 400);
  r = await call('PUT', `/api/profiles/${pid}`, { token, body: { ...profile, about: 'Hello' } }); check('PUT replace', r.status === 200 && r.json.data.about === 'Hello');
  r = await call('PUT', `/api/profiles/${pid}`, { token, body: { name: 'Only name' } }); check('PUT missing fields → 400', r.status === 400);
  r = await call('PUT', '/api/profiles/1', { token, body: profile }); check('PUT someone else → 403', r.status === 403);
  r = await call('DELETE', '/api/profiles/1', { token }); check('DELETE someone else → 403', r.status === 403);

  r = await call('POST', `/api/profiles/${pid}/interests`, { token }); check('interest to self → 422', r.status === 422);
  r = await call('POST', '/api/profiles/9999/interests', { token }); check('interest to missing → 404', r.status === 404);
  r = await call('POST', '/api/profiles/2/interests', { token, body: { message: 'Hi Arjun' } }); check('send interest 201', r.status === 201 && r.json.data.status === 'pending');
  const iid = r.json.data.id;
  r = await call('POST', '/api/profiles/2/interests', { token }); check('duplicate interest → 409', r.status === 409);
  r = await call('GET', '/api/interests?box=sent', { token }); check('sent box has 1', r.status === 200 && r.json.data.length === 1);
  r = await call('GET', '/api/interests?box=zzz', { token }); check('bad box → 400', r.status === 400);

  r = await call('POST', '/api/auth/login', { body: { email: 'arjun.menon@example.com', password: 'Test@1234' } });
  const arjun = r.json.data.token;
  r = await call('GET', '/api/interests', { token: arjun }); check('arjun received has new interest', r.json.data.some((i) => i.id === iid));
  r = await call('PUT', `/api/interests/${iid}`, { token, body: { status: 'accepted' } }); check('sender cannot accept → 403', r.status === 403);
  r = await call('PUT', `/api/interests/${iid}`, { token: arjun, body: { status: 'maybe' } }); check('bad status → 400', r.status === 400);
  r = await call('PUT', `/api/interests/${iid}`, { token: arjun, body: { status: 'accepted' } }); check('receiver accepts → 200', r.status === 200 && r.json.data.status === 'accepted');
  r = await call('PUT', `/api/interests/${iid}`, { token: arjun, body: { status: 'declined' } }); check('decide twice → 409', r.status === 409);
  r = await call('DELETE', `/api/interests/${iid}`, { token }); check('withdraw accepted → 409', r.status === 409);

  r = await call('DELETE', `/api/profiles/${pid}`, { token }); check('delete profile → 204', r.status === 204 && r.json === undefined);
  r = await call('GET', `/api/profiles/${pid}`); check('deleted profile → 404', r.status === 404);
  r = await call('POST', '/api/auth/logout', { token }); check('logout 204', r.status === 204);
  r = await call('GET', '/api/auth/me', { token }); check('token dead after logout → 401', r.status === 401);

  r = await call('GET', '/api/debug/status/418'); check('debug status 418', r.status === 418);
  r = await call('GET', '/api/debug/status/204'); check('debug status 204 no body', r.status === 204);
  const t0 = Date.now(); r = await call('GET', '/api/debug/delay/300'); check('debug delay ≥300ms', r.status === 200 && Date.now() - t0 >= 290);
  r = await call('GET', '/api'); check('catalogue lists endpoints', r.status === 200 && r.json.data.endpoints.length >= 18);
  r = await call('GET', '/api/logs'); check('log has records', r.json.data.length > 40 && r.json.data[0].request.headers && r.json.data[0].trace.length > 0);
  const pw = (await call('GET', '/api/logs')).json.data.find((l) => l.path === '/api/auth/login');
  check('password redacted in log', pw.request.body.password === '********');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
