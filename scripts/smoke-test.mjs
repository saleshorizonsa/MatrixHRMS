// Supabase schema + tenant-isolation smoke test. Dependency-free (fetch only),
// because npm cannot install into this Google Drive mount.
//
//   node scripts/smoke-test.mjs
//
// Reads VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY from .env.
//
// The isolation suite additionally needs a service-role key, taken from the
// environment and NEVER from .env:
//
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/smoke-test.mjs
//
// Deliberately not VITE_-prefixed, so Vite can never inline it into a bundle.
// Without it the isolation cases SKIP rather than silently passing — a skipped
// isolation test must never read as a green one.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const env = {};
  for (const file of ['.env', '.env.local']) {
    let text;
    try { text = readFileSync(join(root, file), 'utf8'); } catch { continue; }
    for (const line of text.split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return env;
}

const env = loadEnv();
const URL_ = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!URL_ || !ANON) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env');
  process.exit(1);
}

let failed = 0, skipped = 0;
const emitted = [];   // every label that produced a line, for end-of-run accounting
const check = (label, ok, detail) => {
  emitted.push(label);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};
const skip = (label, why) => {
  emitted.push(label);
  skipped++;
  console.log(`SKIP  ${label} — ${why}`);
};

const req = async (path, { token = ANON, method = 'GET', body, prefer } = {}) => {
  const headers = { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(URL_ + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let parsed; try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
};

// ---------------------------------------------------------------- key + schema
const claims = JSON.parse(Buffer.from(ANON.split('.')[1], 'base64url').toString());
check('anon key role is "anon"', claims.role === 'anon', `role=${claims.role}`);
check('anon key matches project', URL_.includes(claims.ref), `ref=${claims.ref}`);
check('anon key not expired', claims.exp * 1000 > Date.now(),
  `expires ${new Date(claims.exp * 1000).toISOString().slice(0, 10)}`);

// Probe tables individually. The OpenAPI root (/rest/v1/) answers 401 for the
// anon key — "Only the service_role API key can be used for this endpoint" —
// which is trivially misread as an empty schema.
const { ENTITY_TABLES } = await import('../src/api/entityTables.js');
const expected = [...new Set(Object.values(ENTITY_TABLES))];
const probes = [];
for (let i = 0; i < expected.length; i += 8) {
  probes.push(...await Promise.all(expected.slice(i, i + 8).map(async (t) => {
    const r = await req(`/rest/v1/${t}?select=*&limit=1`);
    return { t, exists: !(r.status === 404 && r.body?.code === 'PGRST205'), status: r.status, body: r.body };
  })));
}
const missing = probes.filter((p) => !p.exists).map((p) => p.t);
check('schema applied', missing.length === 0,
  missing.length ? `missing ${missing.length}/${expected.length}: ${missing.slice(0, 6).join(', ')}…`
                 : `all ${expected.length} tables present`);

// Anonymous callers must see nothing anywhere. Only meaningful once the tables
// exist — "no table leaked" is vacuously true against an empty schema.
const present = probes.filter((p) => p.exists);
if (present.length === 0) {
  skip('anonymous read denied on every table', 'schema not applied yet');
} else {
  const anonLeaks = present.filter((p) => Array.isArray(p.body) && p.body.length > 0);
  check('anonymous read denied on every table', anonLeaks.length === 0,
    anonLeaks.length ? `LEAKED: ${anonLeaks.map((p) => p.t).join(', ')}` : `${present.length} tables return 0 rows`);
}

// ---------------------------------------------------------------- isolation
const TAG = 'smoketest';
const cleanup = [];

async function adminCreateUser(email, password) {
  const r = await req('/auth/v1/admin/users', {
    token: SERVICE, method: 'POST',
    body: { email, password, email_confirm: true },
  });
  if (r.status >= 300) throw new Error(`create user ${email}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
  cleanup.push(() => req(`/auth/v1/admin/users/${r.body.id}`, { token: SERVICE, method: 'DELETE' }));
  return r.body.id;
}

async function signIn(email, password) {
  const r = await req('/auth/v1/token?grant_type=password', {
    method: 'POST', body: { email, password },
  });
  if (r.status >= 300) throw new Error(`sign in ${email}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
  return r.body.access_token;
}

async function svcInsert(table, row) {
  const r = await req(`/rest/v1/${table}`, {
    token: SERVICE, method: 'POST', body: row, prefer: 'return=representation',
  });
  if (r.status >= 300) throw new Error(`insert ${table}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  return Array.isArray(r.body) ? r.body[0] : r.body;
}

// The five isolation cases, named up front so a skip can enumerate them.
// Printing nothing must never be a possible outcome here: an omitted isolation
// case looks exactly like a passing one.
const ISOLATION_CASES = [
  'case 1: two-user cross-tenant denial',
  'case 2: multi-tenant user sees both tenants, not a third',
  'case 3: wildcard role invariant',
  'case 4: partial wildcard grants nothing',
  'case 5: employee_compensation gate',
];
const skipAllIsolation = (why) => {
  console.log(`SKIP: isolation cases — ${why}`);
  for (const c of ISOLATION_CASES) skip(c, why);
};

console.log('\n--- tenant isolation suite ---');
// Report what was detected without ever printing the key itself.
if (SERVICE) {
  let claim = 'unparseable';
  try { claim = JSON.parse(Buffer.from(SERVICE.split('.')[1], 'base64url').toString()).role; } catch { /* not a JWT */ }
  console.log(`      SUPABASE_SERVICE_ROLE_KEY detected (${SERVICE.length} chars, role claim: ${claim})`);
  if (claim !== 'service_role') {
    console.log(`      WARNING: role claim is "${claim}", not "service_role" — setup calls will be denied by RLS`);
  }
} else {
  const near = Object.keys(process.env).filter((k) => /SUPABASE|SERVICE_ROLE/i.test(k));
  console.log(`      SUPABASE_SERVICE_ROLE_KEY not present in the environment`);
  console.log(`      related vars visible to this process: ${near.length ? near.join(', ') : '(none)'}`);
}

if (!SERVICE) {
  skipAllIsolation('SUPABASE_SERVICE_ROLE_KEY not set');
} else if (missing.length) {
  skipAllIsolation('schema not applied yet');
} else {
  try {
    const pw = `Sm0ke!${Math.abs(claims.iat % 100000)}xQ`;
    const stamp = claims.iat; // deterministic; no Date.now() so reruns are idempotent-ish

    // Three tenants. C exists only to prove the both-tenants user cannot see it.
    const companies = {};
    for (const k of ['a', 'b', 'c']) {
      companies[k] = await svcInsert('company', {
        company_code: `${TAG}-${k}-${stamp}`,
        name_en: `Smoke ${k.toUpperCase()}`,
        cr_number: `${TAG}-cr-${k}-${stamp}`,
      });
      await req('/rest/v1/rpc/provision_company', {
        token: SERVICE, method: 'POST', body: { p_company_id: companies[k].id },
      });
    }
    cleanup.push(async () => {
      // Order matters: FKs are ON DELETE RESTRICT, so children go first.
      for (const t of ['payroll', 'employee_compensation', 'employee', 'user_role', 'role', 'public_holiday']) {
        for (const k of ['a', 'b', 'c']) {
          await req(`/rest/v1/${t}?company_id=eq.${companies[k].id}`, { token: SERVICE, method: 'DELETE' });
        }
      }
      for (const k of ['a', 'b', 'c']) {
        await req(`/rest/v1/company?id=eq.${companies[k].id}`, { token: SERVICE, method: 'DELETE' });
      }
    });

    // One employee + one payroll row per tenant.
    const emps = {}, pays = {};
    for (const k of ['a', 'b', 'c']) {
      emps[k] = await svcInsert('employee', {
        company_id: companies[k].id, employee_number: `EMP-001`, first_name: `Emp${k}`,
      });
      // payroll.month is a YYYY-MM period string; there is no year column.
      pays[k] = await svcInsert('payroll', {
        company_id: companies[k].id, employee_id: emps[k].id, month: '2026-01', net_salary: 1000,
      });
    }

    // Roles: grab each tenant's provisioned admin role.
    const roleFor = async (companyId) => {
      const r = await req(`/rest/v1/role?company_id=eq.${companyId}&role_code=eq.admin&select=id`, { token: SERVICE });
      return r.body[0].id;
    };

    // userA -> company A. userB -> company B. userAB -> A and B, never C.
    const userA = await adminCreateUser(`${TAG}-a-${stamp}@example.invalid`, pw);
    const userB = await adminCreateUser(`${TAG}-b-${stamp}@example.invalid`, pw);
    const userAB = await adminCreateUser(`${TAG}-ab-${stamp}@example.invalid`, pw);

    await svcInsert('user_role', { company_id: companies.a.id, user_id: userA, role_id: await roleFor(companies.a.id) });
    await svcInsert('user_role', { company_id: companies.b.id, user_id: userB, role_id: await roleFor(companies.b.id) });
    await svcInsert('user_role', { company_id: companies.a.id, user_id: userAB, role_id: await roleFor(companies.a.id) });
    await svcInsert('user_role', { company_id: companies.b.id, user_id: userAB, role_id: await roleFor(companies.b.id) });

    const tokA = await signIn(`${TAG}-a-${stamp}@example.invalid`, pw);
    const tokB = await signIn(`${TAG}-b-${stamp}@example.invalid`, pw);
    const tokAB = await signIn(`${TAG}-ab-${stamp}@example.invalid`, pw);

    const seenPayrollIds = async (token) => {
      const r = await req('/rest/v1/payroll?select=id,company_id', { token });
      return new Set((Array.isArray(r.body) ? r.body : []).map((x) => x.company_id));
    };

    // Case 1 — two-user cross-tenant denial.
    const aSees = await seenPayrollIds(tokA);
    const bSees = await seenPayrollIds(tokB);
    check('case 1: user A sees only company A payroll',
      aSees.size === 1 && aSees.has(companies.a.id),
      `saw ${aSees.size} tenant(s)`);
    check('case 1: user B sees only company B payroll',
      bSees.size === 1 && bSees.has(companies.b.id),
      `saw ${bSees.size} tenant(s)`);
    check('case 1: user A denied company B rows', !aSees.has(companies.b.id));
    check('case 1: user B denied company A rows', !bSees.has(companies.a.id));

    // Case 2 — multi-tenant user. A scalar tenancy implementation passes case 1
    // and fails this: it would return exactly one company, not two.
    const abSees = await seenPayrollIds(tokAB);
    check('case 2: multi-tenant user sees BOTH A and B',
      abSees.size === 2 && abSees.has(companies.a.id) && abSees.has(companies.b.id),
      `saw ${abSees.size} tenant(s) — a scalar company_id would report 1`);
    check('case 2: multi-tenant user denied company C',
      !abSees.has(companies.c.id));

    // Case 3 — wildcard invariant.
    const roles = await req('/rest/v1/role?select=company_id,role_code,is_system,permissions', { token: SERVICE });
    const byCompany = {};
    for (const r of (Array.isArray(roles.body) ? roles.body : [])) {
      const wild = (r.permissions || []).some(
        (p) => p.resource === '*' && Array.isArray(p.actions) && p.actions.includes('*'));
      if (wild) (byCompany[r.company_id] ||= []).push(r);
    }
    const companyIds = [companies.a.id, companies.b.id, companies.c.id];
    const wrongCount = companyIds.filter((c) => (byCompany[c] || []).length !== 1);
    check('case 3: exactly one wildcard role per company', wrongCount.length === 0,
      wrongCount.length ? `${wrongCount.length} company(ies) with != 1` : '3/3 companies');
    const notSystem = companyIds.flatMap((c) => byCompany[c] || []).filter((r) => r.is_system !== true);
    check('case 3: every wildcard role has is_system = true', notSystem.length === 0,
      notSystem.length ? `${notSystem.length} wildcard role(s) not is_system` : 'all system');

    // Case 4 — a PARTIAL wildcard must grant nothing. Company C gets a role
    // holding {"resource":"payroll","actions":["*"]}, which looks like it should
    // grant payroll.read and deliberately does not.
    const partialRole = await svcInsert('role', {
      company_id: companies.c.id, role_code: 'partial_wildcard', role_name: 'Partial',
      permissions: [{ resource: 'payroll', actions: ['*'] }], is_system: false,
    });
    const userC = await adminCreateUser(`${TAG}-c-${stamp}@example.invalid`, pw);
    await svcInsert('user_role', { company_id: companies.c.id, user_id: userC, role_id: partialRole.id });
    const tokC = await signIn(`${TAG}-c-${stamp}@example.invalid`, pw);

    const partial = await req('/rest/v1/rpc/has_permission', {
      token: tokC, method: 'POST',
      body: { p_company_id: companies.c.id, p_permission: 'payroll.read' },
    });
    check('case 4: partial wildcard "payroll.*" grants nothing',
      partial.status === 200 && partial.body === false,
      `has_permission returned ${JSON.stringify(partial.body)}`);

    const cSees = await seenPayrollIds(tokC);
    check('case 4: partial-wildcard user reads no payroll rows',
      cSees.size === 0, `saw ${cSees.size} tenant(s)`);

    // Case 5 — the employee_compensation gate. This is the entire reason
    // compensation was split out of employee: RLS is row-level and cannot hide a
    // salary COLUMN from someone entitled to read the employee row. A reader
    // holding employee.read and NOT employee_compensation.read must see the
    // person and none of their pay.
    await svcInsert('employee_compensation', {
      company_id: companies.a.id, employee_id: emps.a.id,
      basic_salary: 25000, effective_from: '2026-01-01',
    });

    const readerRole = await svcInsert('role', {
      company_id: companies.a.id, role_code: 'employee_reader', role_name: 'Employee Reader',
      permissions: [{ resource: 'employee', actions: ['read'] }], is_system: false,
    });
    const userR = await adminCreateUser(`${TAG}-r-${stamp}@example.invalid`, pw);
    await svcInsert('user_role', { company_id: companies.a.id, user_id: userR, role_id: readerRole.id });
    const tokR = await signIn(`${TAG}-r-${stamp}@example.invalid`, pw);

    const empRows = await req('/rest/v1/employee?select=id,employee_number', { token: tokR });
    check('case 5: reader with employee.read SEES the employee row',
      empRows.status === 200 && Array.isArray(empRows.body) && empRows.body.length > 0,
      `HTTP ${empRows.status}, ${Array.isArray(empRows.body) ? empRows.body.length : '?'} row(s)`);

    const compRows = await req('/rest/v1/employee_compensation?select=id,basic_salary', { token: tokR });
    const compCount = Array.isArray(compRows.body) ? compRows.body.length : null;
    check('case 5: same reader gets ZERO compensation rows',
      compRows.status === 403 || compCount === 0,
      compCount === null ? `HTTP ${compRows.status}` : `${compCount} row(s) — any > 0 is a salary leak`);

    // And the finance role, which does hold it, must still see the salary —
    // otherwise case 5 could pass simply because the table is unreadable.
    const finRoleId = (await req(
      `/rest/v1/role?company_id=eq.${companies.a.id}&role_code=eq.finance&select=id`, { token: SERVICE })).body[0].id;
    const userF = await adminCreateUser(`${TAG}-f-${stamp}@example.invalid`, pw);
    await svcInsert('user_role', { company_id: companies.a.id, user_id: userF, role_id: finRoleId });
    const tokF = await signIn(`${TAG}-f-${stamp}@example.invalid`, pw);

    const finComp = await req('/rest/v1/employee_compensation?select=id,basic_salary', { token: tokF });
    check('case 5: finance role DOES read compensation (gate is not just a blanket deny)',
      finComp.status === 200 && Array.isArray(finComp.body) && finComp.body.length > 0,
      `HTTP ${finComp.status}, ${Array.isArray(finComp.body) ? finComp.body.length : '?'} row(s)`);
  } catch (e) {
    check('tenant isolation suite ran', false, e.message);
  } finally {
    for (const fn of cleanup.reverse()) { try { await fn(); } catch { /* best effort */ } }
  }
}

// ---------------------------------------------------------------- auth config
const settings = await req('/auth/v1/settings');
if (settings.status === 200) {
  const providers = Object.entries(settings.body.external || {}).filter(([, v]) => v).map(([k]) => k);
  check('auth reachable', true, `providers: ${providers.join(', ') || 'none'}`);
} else {
  check('auth reachable', false, `HTTP ${settings.status}`);
}

// Accounting. A case that neither passed, failed nor skipped — because the
// suite threw partway through — is treated as a failure, not as silence.
const unaccounted = ISOLATION_CASES.filter((c) => !emitted.some((e) => e.startsWith(c.split(':')[0])));
if (unaccounted.length) {
  console.log(`\n${unaccounted.length} isolation case(s) produced NO RESULT — treat as failed, not passed:`);
  for (const c of unaccounted) console.log(`  MISSING  ${c}`);
  failed += unaccounted.length;
}

console.log(
  failed ? `\n${failed} check(s) FAILED${skipped ? `, ${skipped} skipped` : ''}`
         : `\nall checks passed${skipped ? `, ${skipped} skipped` : ''}`);
console.log(`(${emitted.length} checks emitted; ${ISOLATION_CASES.length} isolation cases accounted for)`);
process.exit(failed ? 1 : 0);
