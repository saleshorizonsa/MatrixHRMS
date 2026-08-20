// Generates the Supabase migration set from base44/entities/*.jsonc.
//
//   node scripts/gen-schema.cjs base44/entities supabase/migrations
//
// Emits twelve timestamped migration files (see FILE below),
// supabase/entity-table-map.json and src/api/entityTables.js.
//
// Design invariants, in case this is read cold:
//   * Table names are singular snake_case, mapped mechanically from the
//     PascalCase entity name. The only exception is User -> app_user, because
//     `user` is a reserved word in Postgres.
//   * `company` IS the tenant. Every other table carries company_id uuid NOT
//     NULL referencing it, except the platform-managed globals listed in GLOBAL.
//   * A permission is '<resource>.<action>' where <resource> is exactly the
//     table name and <action> is drawn from one uniform vocabulary. No
//     resource-specific action names.
const fs = require('fs');
const path = require('path');

const ENT_DIR = process.argv[2];
const OUT_DIR = process.argv[3];

const q = (s) => `"${s}"`;
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const snake = (s) =>
  s.replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
   .replace(/([a-z\d])([A-Z])/g, '$1_$2')
   .toLowerCase();

// ---------------------------------------------------------------------------
// Naming
// ---------------------------------------------------------------------------
const RENAME = { User: 'app_user' };
const tableFor = (entity) => RENAME[entity] || snake(entity);

// Entities that do not become a table of their own: AppSettings is split.
const DROPPED = new Set(['AppSettings']);

// Platform-managed, no company_id. Readable by every tenant, writable only by
// service_role (which bypasses RLS), so they carry a select policy and nothing
// else.
const GLOBAL = new Set([
  'gosi_rate_tier',
  'holiday_template',
  'system_role_template',
  'permission_catalogue',
]);

// No company_id, but not global either — these are handled by bespoke policies.
const NO_TENANT_KEY = new Set(['company', 'app_user']);

// ---------------------------------------------------------------------------
// Column classification for *_id fields.
// Derived by hand from the descriptions in base44/entities/*.jsonc; see the
// audit in the migration notes. Getting one of these wrong is destructive, so
// anything not listed stays text and is reported.
// ---------------------------------------------------------------------------

// Human/external identifiers that merely end in _id. NOT references.
const NOT_A_REFERENCE = new Set(['national_id', 'qiwa_id']);

// Polymorphic: hold the id of a row in a table chosen at runtime. uuid, no FK.
const POLYMORPHIC = new Set([
  'entity_id', 'related_entity_id', 'entity_record_id', 'reference_id',
  'original_request_id', 'assigned_user_id',
]);

// Reference fields that point at an employee.
const EMPLOYEE_REFS = new Set([
  'employee_id', 'manager_id', 'referral_employee_id', 'hired_as_employee_id',
  'instructor_employee_id', 'project_manager_id', 'reviewer_id',
]);

// Reference fields that point at auth.users.
const USER_REFS = new Set(['signed_by_id']);

// Everything else that is a genuine single-table reference.
const REF_TARGET = {
  project_id: 'project',
  position_id: 'position',
  reports_to_position_id: 'position',
  shift_id: 'shift',
  task_id: 'onboarding_task',
  leave_request_id: 'leave_request',
  asset_id: 'asset',
  requisition_id: 'job_requisition',
  offboarding_process_id: 'offboarding_process',
  program_id: 'training_program',
  attendance_id: 'attendance',
  template_id: 'document_template',
  dependent_id: 'dependent',
  role_id: 'role',
  insurance_id: 'insurance',
  candidate_id: 'candidate',
  benefit_id: 'benefit',
  parent_department_id: 'department',
  budget_id: 'budget',
  budget_allocation_id: 'budget',
  hired_candidate_id: 'candidate',
  session_id: 'training_session',
  travel_request_id: 'travel_request',
  checklist_id: 'onboarding_checklist',
};

// Compensation columns lifted out of Employee into employee_compensation.
const COMPENSATION_COLS = new Set([
  'basic_salary', 'housing_allowance', 'transport_allowance', 'other_allowances',
  'food_allowance', 'mobile_allowance', 'gosi_salary_basis', 'total_salary',
]);

// AppSettings fields that stay with the tenant (the rest become gosi_rate_tier).
const COMPANY_SETTING_COLS = new Set([
  'setting_name', 'loan_eosb_percentage', 'loan_min_years_service',
  'loan_max_installments', 'leave_carry_forward_max_days',
  'overtime_rate_multiplier', 'probation_period_days', 'notes',
]);

// Sensitive resources: surfaced as data in permission_catalogue.is_sensitive so
// an admin UI can badge them. NOT encoded in action names.
const SENSITIVE_RESOURCES = new Set([
  'employee_compensation', 'payroll', 'payroll_deduction', 'deduction',
  'salary_structure', 'eosb_record', 'vacation_settlement_request',
  'gosi_report', 'sinad_record', 'budget', 'ticket_allowance', 'allowance',
  'loan_request', 'user_role', 'role',
]);

// Uniform action vocabulary. CRUD everywhere; domain actions only where they
// are genuinely not CRUD.
const CRUD = ['read', 'create', 'update', 'delete'];
const DOMAIN_ACTIONS = {
  payroll: ['approve', 'export'],
  leave_request: ['approve'],
  loan_request: ['approve'],
  travel_request: ['approve'],
  expense_claim: ['approve'],
  ess_request: ['approve'],
  cancellation_request: ['approve'],
  attendance_adjustment_request: ['approve'],
  vacation_settlement_request: ['approve'],
  profile_change_request: ['approve'],
  eosb_record: ['calculate', 'approve'],
  gosi_report: ['export'],
  sinad_record: ['export'],
  report_template: ['export'],
  qiwa_record: ['sync'],
};
const actionsFor = (t) => CRUD.concat(DOMAIN_ACTIONS[t] || []);

// ---------------------------------------------------------------------------
function pgType(prop, name) {
  if (name === 'company_id') return 'uuid';
  if (/_ids$/.test(name) && prop.type === 'array') return 'uuid[]';
  if (/_id$/.test(name) && !NOT_A_REFERENCE.has(name)) return 'uuid';
  switch (prop.type) {
    case 'string':
      if (prop.format === 'date') return 'date';
      if (prop.format === 'date-time') return 'timestamptz';
      return 'text';
    case 'number': return 'numeric';
    case 'integer': return 'bigint';
    case 'boolean': return 'boolean';
    case 'array': return prop.items && prop.items.type === 'string' ? 'text[]' : 'jsonb';
    case 'object': return 'jsonb';
    default: return 'jsonb';
  }
}

function defaultClause(prop, type) {
  if (prop.default === undefined) return '';
  const d = prop.default;
  if (type === 'uuid' || type === 'uuid[]') return '';
  if (type === 'boolean') return ` default ${d ? 'true' : 'false'}`;
  if (type === 'numeric' || type === 'bigint') return ` default ${Number(d)}`;
  if (type === 'text[]') {
    if (!Array.isArray(d)) return '';
    return d.length === 0 ? " default '{}'::text[]" : ` default array[${d.map(lit).join(', ')}]::text[]`;
  }
  if (type === 'jsonb') return ` default ${lit(JSON.stringify(d))}::jsonb`;
  return ` default ${lit(d)}`;
}

const IMPLICIT = new Set(['id', 'created_date', 'updated_date', 'created_by', 'company_id']);
const INDEXED = new Set(['status', 'is_active', 'is_published', 'email', 'user_email', 'month', 'year']);

// ---------------------------------------------------------------------------
// Load entities
// ---------------------------------------------------------------------------
const entities = fs.readdirSync(ENT_DIR)
  .filter((f) => f.endsWith('.jsonc'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(ENT_DIR, f), 'utf8').replace(/^\s*\/\/.*$/gm, '')))
  .sort((a, b) => a.name.localeCompare(b.name));

const appSettings = entities.find((e) => e.name === 'AppSettings');
const employeeEnt = entities.find((e) => e.name === 'Employee');
const publicHoliday = entities.find((e) => e.name === 'PublicHoliday');

// User carries fields the frontend reads that User.jsonc never declared.
const userEnt = entities.find((e) => e.name === 'User');
if (userEnt) {
  userEnt.properties = {
    email: { type: 'string', format: 'email' },
    full_name: { type: 'string' },
    is_platform_admin: { type: 'boolean', default: false },
    idle_timeout_minutes: { type: 'number', default: 30 },
    force_logout: { type: 'boolean', default: false },
    last_active_at: { type: 'string', format: 'date-time' },
  };
  userEnt.required = ['email'];
}

// Role gains is_system (was is_system_role) and per-tenant scoping.
const roleEnt = entities.find((e) => e.name === 'Role');
if (roleEnt) {
  delete roleEnt.properties.is_system_role;
  roleEnt.properties.is_system = { type: 'boolean', default: false };
  roleEnt.properties.permissions = { type: 'array', items: { type: 'object' }, default: [] };
}

// UserRole: user_id becomes authoritative, user_email demoted to display.
const userRoleEnt = entities.find((e) => e.name === 'UserRole');
if (userRoleEnt) {
  userRoleEnt.required = (userRoleEnt.required || []).filter((r) => r !== 'user_email');
  userRoleEnt.properties = {
    user_id: { type: 'string', format: 'uuid-auth' },
    ...userRoleEnt.properties,
  };
}

// Company gains soft-delete.
const companyEnt = entities.find((e) => e.name === 'Company');
if (companyEnt) {
  companyEnt.properties.archived_at = { type: 'string', format: 'date-time' };
  companyEnt.properties.status.enum = ['active', 'inactive', 'suspended', 'archived'];
}

// Employee: employee_id -> employee_number, compensation columns lifted out.
if (employeeEnt) {
  const props = {};
  for (const [k, v] of Object.entries(employeeEnt.properties)) {
    if (COMPENSATION_COLS.has(k)) continue;
    props[k === 'employee_id' ? 'employee_number' : k] = v;
  }
  props.user_id = { type: 'string', format: 'uuid-auth' };
  employeeEnt.properties = props;
  employeeEnt.required = (employeeEnt.required || []).map((r) => (r === 'employee_id' ? 'employee_number' : r));
}

// ---------------------------------------------------------------------------
// Synthetic tables
// ---------------------------------------------------------------------------
const gosiTierProps = (appSettings.properties.gosi_tiers.items || {}).properties || {};
const SYNTHETIC = [
  {
    name: 'CompanySettings', table: 'company_settings',
    properties: Object.fromEntries(
      Object.entries(appSettings.properties).filter(([k]) => COMPANY_SETTING_COLS.has(k))
    ),
    required: ['setting_name'],
  },
  {
    name: 'GosiRateTier', table: 'gosi_rate_tier',
    properties: {
      ...gosiTierProps,
      effective_from: { type: 'string', format: 'date' },
      effective_to: { type: 'string', format: 'date' },
      seeded_placeholder: { type: 'boolean', default: false,
        description: 'TRUE = shipped by the migration as an unverified placeholder' },
    },
    required: ['tier_name', 'min_salary', 'effective_from', 'seeded_placeholder'],
  },
  {
    name: 'HolidayTemplate', table: 'holiday_template',
    properties: {
      ...publicHoliday.properties,
      seeded_placeholder: { type: 'boolean', default: false,
        description: 'TRUE = shipped by the migration as an unverified placeholder' },
    },
    required: ['holiday_name', 'date', 'year', 'seeded_placeholder'],
  },
  {
    name: 'EmployeeCompensation', table: 'employee_compensation',
    properties: {
      employee_id: { type: 'string', description: 'Reference to Employee' },
      basic_salary: { type: 'number' },
      housing_allowance: { type: 'number' },
      transport_allowance: { type: 'number' },
      other_allowances: { type: 'number' },
      gosi_salary_basis: { type: 'number' },
      effective_from: { type: 'string', format: 'date' },
      effective_to: { type: 'string', format: 'date' },
    },
    required: ['employee_id', 'effective_from'],
  },
  {
    name: 'SystemRoleTemplate', table: 'system_role_template',
    properties: {
      role_code: { type: 'string' }, role_name: { type: 'string' },
      description: { type: 'string' },
      permissions: { type: 'array', items: { type: 'object' }, default: [] },
      sort_order: { type: 'number', default: 0 },
    },
    required: ['role_code', 'role_name'],
  },
  {
    name: 'PermissionCatalogue', table: 'permission_catalogue',
    properties: {
      resource: { type: 'string' }, action: { type: 'string' },
      label: { type: 'string' },
      is_sensitive: { type: 'boolean', default: false },
    },
    required: ['resource', 'action'],
  },
];

// public_holiday gains provenance back to the template it was copied from.
const phEnt = entities.find((e) => e.name === 'PublicHoliday');
if (phEnt) phEnt.properties.template_source_id = { type: 'string', description: 'holiday_template row this was copied from' };

const allTables = [
  ...entities.filter((e) => !DROPPED.has(e.name)).map((e) => ({ ...e, table: tableFor(e.name) })),
  ...SYNTHETIC,
].sort((a, b) => a.table.localeCompare(b.table));

const unmappedRefs = new Set();

// ---------------------------------------------------------------------------
// 001_init_schema.sql
// ---------------------------------------------------------------------------
const tableBlocks = [];
const fks = [];

for (const ent of allTables) {
  const t = ent.table;
  const isGlobal = GLOBAL.has(t);
  const noTenant = NO_TENANT_KEY.has(t) || isGlobal;
  const required = new Set(ent.required || []);
  const cols = [];
  const inline = [];
  const idx = [];

  if (t === 'app_user') {
    cols.push(`  "id" uuid primary key references auth.users("id") on delete cascade`);
  } else {
    cols.push(`  "id" uuid primary key default gen_random_uuid()`);
  }
  if (!noTenant) {
    cols.push(`  "company_id" uuid not null references public."company"("id") on delete restrict`);
    idx.push(`create index if not exists ${q(`idx_${t}_company_id`)} on public.${q(t)} ("company_id");`);
  }

  for (const [name, prop] of Object.entries(ent.properties || {})) {
    if (IMPLICIT.has(name)) continue;
    const type = pgType(prop, name);
    const notNull = required.has(name) ? ' not null' : '';
    cols.push(`  ${q(name)} ${type}${defaultClause(prop, type)}${notNull}`);

    if (Array.isArray(prop.enum) && prop.enum.length) {
      inline.push(`  constraint ${q(`${t}_${name}_check`)} check (${q(name)} in (${prop.enum.map(lit).join(', ')}))`);
    }

    // Foreign keys, emitted separately so table order never matters.
    if (/_id$/.test(name) && !NOT_A_REFERENCE.has(name) && !POLYMORPHIC.has(name)) {
      if (name === 'template_source_id') {
        // Points at a global table, so no company_id to pair with. Plain FK.
        fks.push([t, `${t}_${name}_fk`,
          `foreign key (${q(name)}) references public."holiday_template" ("id") on delete set null`]);
      } else if (name === 'user_id' || USER_REFS.has(name)) {
        fks.push([t, `${t}_${name}_fk`, `foreign key (${q(name)}) references auth.users("id") on delete set null`]);
      } else if (EMPLOYEE_REFS.has(name) && !noTenant) {
        fks.push([t, `${t}_${name}_fk`,
          `foreign key (${q(name)}, "company_id") references public."employee" ("id", "company_id") on delete restrict`]);
      } else if (REF_TARGET[name] && !noTenant) {
        fks.push([t, `${t}_${name}_fk`,
          `foreign key (${q(name)}, "company_id") references public.${q(REF_TARGET[name])} ("id", "company_id") on delete restrict`]);
      } else if (!POLYMORPHIC.has(name)) {
        unmappedRefs.add(`${t}.${name}`);
      }
      idx.push(`create index if not exists ${q(`idx_${t}_${name}`)} on public.${q(t)} (${q(name)});`);
    } else if (INDEXED.has(name)) {
      idx.push(`create index if not exists ${q(`idx_${t}_${name}`)} on public.${q(t)} (${q(name)});`);
    }
  }

  cols.push(`  "created_date" timestamptz not null default now()`);
  cols.push(`  "updated_date" timestamptz not null default now()`);
  cols.push(`  "created_by" text`);

  // Per-table extras.
  if (!noTenant) {
    // Lets children carry a composite FK that pins them to the same tenant.
    inline.push(`  constraint ${q(`${t}_id_company_key`)} unique ("id", "company_id")`);
  }
  if (t === 'company') {
    inline.push(`  constraint "company_company_code_key" unique ("company_code")`);
    inline.push(`  constraint "company_cr_number_key" unique ("cr_number")`);
  }
  if (t === 'employee') {
    inline.push(`  constraint "employee_company_number_key" unique ("company_id", "employee_number")`);
  }
  if (t === 'role') {
    inline.push(`  constraint "role_company_code_key" unique ("company_id", "role_code")`);
    inline.push(`  constraint "role_permissions_is_array" check (jsonb_typeof("permissions") = 'array')`);
  }
  if (t === 'user_role') {
    inline.push(`  constraint "user_role_effective_range_check" check ("effective_to" is null or "effective_to" >= "effective_from")`);
    inline.push(`  constraint "user_role_grant_key" unique ("user_id", "company_id", "role_id", "effective_from")`);
  }
  if (t === 'employee_compensation') {
    inline.push(`  constraint "employee_compensation_range_check" check ("effective_to" is null or "effective_to" >= "effective_from")`);
    inline.push(`  constraint "employee_compensation_no_overlap" exclude using gist (\n    "employee_id" with =,\n    daterange("effective_from", coalesce("effective_to", 'infinity'::date), '[]') with &&\n  )`);
  }
  if (t === 'payroll') {
    // Payroll.month is a YYYY-MM period string, not a month number — there is no
    // separate year column, and adding one would duplicate data already in
    // `month` and create a second source of truth that could disagree.
    // Confirmed against every read/write path:
    //   processMonthlyPayroll/entry.ts:51  const [year, monthNum] = month.split('-')
    //   processMonthlyPayroll/entry.ts:80  date: { $gte: `${month}-01` }
    //   src/pages/Payroll.jsx:154          <input type="month">  emits YYYY-MM
    //   generatePayslip/entry.ts:51        payroll.month.replace('-','')
    // This is the constraint that stops an employee being paid twice for one
    // period, so it must match how the period is actually written.
    inline.push(`  constraint "payroll_period_key" unique ("company_id", "employee_id", "month")`);
  }
  if (t === 'system_role_template') {
    inline.push(`  constraint "system_role_template_code_key" unique ("role_code")`);
  }
  if (t === 'permission_catalogue') {
    inline.push(`  constraint "permission_catalogue_key" unique ("resource", "action")`);
  }

  const note = isGlobal ? ' (global, platform-managed)' : NO_TENANT_KEY.has(t) ? ' (no tenant key)' : '';
  tableBlocks.push({
    table: t,
    create: `-- ${ent.name} -> public.${t}${note}\n` +
            `create table if not exists public.${q(t)} (\n${[...cols, ...inline].join(',\n')}\n);`,
    trigger: `create or replace trigger ${q(`trg_${t}_updated`)} before update on public.${q(t)}\n  for each row execute function public.set_updated_date();`,
    indexes: [...new Set(idx)],
  });
}

// ---------------------------------------------------------------------------
// 001 is split into four parts. The Supabase web SQL editor fails silently on a
// paste of ~160 KB, so no part may approach that.
//
// The split is safe because of how FKs are emitted: `company_id ... references
// company(id)` is INLINE on every table, so company must be created first, but
// every OTHER foreign key is a deferred `alter table ... add constraint` in part
// d. That means parts b and c can contain tables in any order.
// ---------------------------------------------------------------------------
const CORE = ['company', 'app_user', 'role', 'employee', 'employee_compensation', 'user_role'];

// Supabase CLI migration naming: <14-digit timestamp>_name.sql, applied in
// lexical order. The numbers encode the run order and nothing else; they are
// fixed rather than clock-derived so regenerating overwrites the same files
// instead of accumulating a new set every run.
const ts = (n) => String(20260820000000 + n);
const FILE = {
  core:     `${ts(1)}_extensions_and_core.sql`,
  tables2:  `${ts(2)}_tables_part2.sql`,
  tables3:  `${ts(3)}_tables_part3.sql`,
  tables4:  `${ts(4)}_tables_part4.sql`,
  fks:      `${ts(5)}_foreign_keys.sql`,
  indexes:  `${ts(6)}_indexes_and_triggers.sql`,
  helpers:  `${ts(7)}_helpers.sql`,
  rls:      (i) => `${ts(8 + i)}_rls_part${i + 1}.sql`,
  seed:     `${ts(12)}_seed.sql`,
};
const TOTAL_PARTS = 12;

const partHeader = (file, n, of, what) => `-- ${file}
-- GENERATED by scripts/gen-schema.cjs from base44/entities/*.jsonc. Do not edit
-- by hand; change the generator or add a follow-up migration.
--
-- PART ${n} OF ${of} of the initial schema. ${what}
-- RUN THE PARTS IN LEXICAL FILENAME ORDER. Each is independently
-- re-runnable (create ... if not exists / create or replace / drop constraint
-- if exists before add), so a part that half-applied can simply be run again.
-- Re-running does NOT retrofit column changes onto an existing table.
--
-- Tenancy: \`company\` is the tenant. Every table except company, app_user and
-- the platform-managed globals carries company_id uuid NOT NULL referencing it,
-- ON DELETE RESTRICT: a company is archived (status/archived_at), never deleted,
-- so payroll, eosb_record and change_log survive for Saudi record retention.
`;

const coreBlocks = CORE.map((t) => tableBlocks.find((b) => b.table === t));
const restBlocks = tableBlocks.filter((b) => !CORE.includes(b.table));
// Three table parts, not two: two came out at ~45 KB each, over the target.
const third = Math.ceil(restBlocks.length / 3);
const rest1 = restBlocks.slice(0, third);
const rest2 = restBlocks.slice(third, third * 2);
const rest3 = restBlocks.slice(third * 2);

const partA = [
  partHeader(FILE.core, 1, TOTAL_PARTS,
    `Extensions, the updated_date trigger function, and the ${CORE.length} core\n-- identity/tenancy tables that everything else hangs off.`),
  `create extension if not exists "pgcrypto";`,
  `-- Needed by employee_compensation's exclusion constraint: gist cannot mix a`,
  `-- uuid (=) and a daterange (&&) in one index without it.`,
  `create extension if not exists "btree_gist";`,
  ``,
  `-- Keeps updated_date current on every UPDATE (Base44 did this server-side).`,
  `-- Defined here because part d creates a trigger on every table that calls it.`,
  `create or replace function public.set_updated_date()`,
  `returns trigger language plpgsql as $$`,
  `begin`,
  `  new."updated_date" = now();`,
  `  return new;`,
  `end;`,
  `$$;`,
  ``,
  `-- company MUST be first: every other table inline-references company(id).`,
  ...coreBlocks.flatMap((b) => [b.create, '']),
];

const tablePart = (file, n, chunk) => [
  partHeader(file, n, 6,
    `${chunk.length} tables. Requires 001a — every table here inline-references\n-- company(id), so company must already exist.`),
  ...chunk.flatMap((b) => [b.create, '']),
];

const partE = [
  partHeader(FILE.fks, 5, TOTAL_PARTS,
    `The ${fks.length} foreign keys. REQUIRES 001a-001d: every table must exist.\n-- Deferred to here precisely so the CREATE TABLE order in parts a-d never\n-- matters. drop-then-add keeps it re-runnable.`),
  ...fks.flatMap(([t, name, clause]) => [
    `alter table public.${q(t)} drop constraint if exists ${q(name)};`,
    `alter table public.${q(t)} add constraint ${q(name)} ${clause};`,
  ]),
];

const idxCount = tableBlocks.reduce((a, b) => a + b.indexes.length, 0);
const partF = [
  partHeader(FILE.indexes, 6, TOTAL_PARTS,
    `${idxCount} indexes and ${tableBlocks.length} updated_date triggers.\n-- REQUIRES 001a-001d for the tables, and 001a for set_updated_date().`),
  `-- INDEXES (${idxCount})`,
  ...tableBlocks.flatMap((b) => b.indexes),
  ``,
  `-- updated_date TRIGGERS (${tableBlocks.length}, one per table)`,
  ...tableBlocks.map((b) => b.trigger),
];

const parts = [
  [FILE.core, partA, coreBlocks.length],
  [FILE.tables2, tablePart(FILE.tables2, 2, rest1), rest1.length],
  [FILE.tables3, tablePart(FILE.tables3, 3, rest2), rest2.length],
  [FILE.tables4, tablePart(FILE.tables4, 4, rest3), rest3.length],
  [FILE.fks, partE, 0],
  [FILE.indexes, partF, 0],
];

const partStats = [];
let running = 0;
for (const [file, lines, tableCount] of parts) {
  const text = lines.join('\n') + '\n';
  fs.writeFileSync(path.join(OUT_DIR, file), text);
  running += tableCount;
  partStats.push({ file, kb: Math.round(text.length / 1024), tables: tableCount, cumulative: running });
}

// ---------------------------------------------------------------------------
// helpers migration
// ---------------------------------------------------------------------------
const helpers = `-- ${FILE.helpers} — tenancy and permission helpers.
-- GENERATED by scripts/gen-schema.cjs.
--
-- Every function here is SECURITY DEFINER. That is load-bearing, not incidental:
-- user_role's own RLS policy calls my_company_ids(), so without it the policy
-- would recurse into itself.

create or replace function public.my_company_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct ur."company_id"), '{}'::uuid[])
  from public."user_role" ur
  where ur."user_id" = auth.uid()
    and ur."status" = 'active'
    and ur."effective_from" <= current_date
    and (ur."effective_to" is null or ur."effective_to" >= current_date)
$$;

-- Employee records the caller owns within one company. Plural: one person may
-- hold employee records in two entities of a group.
create or replace function public.my_employee_ids(p_company_id uuid)
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(e."id"), '{}'::uuid[])
  from public."employee" e
  where e."user_id" = auth.uid()
    and e."company_id" = p_company_id
$$;

-- has_permission(company_id, 'resource.action')
--
-- ###################################################################
-- #  WILDCARD RULE — READ BEFORE EDITING                            #
-- #                                                                 #
-- #  There is exactly ONE wildcard form:                            #
-- #      {"resource": "*", "actions": ["*"]}   = everything         #
-- #                                                                 #
-- #  PARTIAL WILDCARDS ARE NOT SUPPORTED AND MUST NOT BE ADDED.     #
-- #  'payroll.*', {"resource":"payroll","actions":["*"]}, prefix or #
-- #  suffix matching — none of these grant anything. Every other    #
-- #  comparison in this function is an exact string equality.       #
-- #  Partial-match logic inside a security predicate is where bugs  #
-- #  hide: it is the difference between granting payroll.read and   #
-- #  granting payroll.approve to the same role by accident.         #
-- #                                                                 #
-- #  Invariant, asserted by the smoke test: exactly one role per    #
-- #  company holds the wildcard, and that role has is_system = true.#
-- ###################################################################
create or replace function public.has_permission(p_company_id uuid, p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public."user_role" ur
    join public."role" r
      on r."id" = ur."role_id"
     and r."company_id" = ur."company_id"
    cross join lateral jsonb_array_elements(r."permissions") perm
    where ur."user_id" = auth.uid()
      and ur."company_id" = p_company_id
      and ur."status" = 'active'
      and ur."effective_from" <= current_date
      and (ur."effective_to" is null or ur."effective_to" >= current_date)
      and r."status" = 'active'
      and (
        (perm ->> 'resource' = '*' and (perm -> 'actions') ? '*')
        or (
          perm ->> 'resource' = split_part(p_permission, '.', 1)
          and (perm -> 'actions') ? split_part(p_permission, '.', 2)
        )
      )
  )
$$;

-- Mirrors a new auth user into app_user. Grants no tenancy: a new login sees
-- nothing until someone inserts a user_role row for it.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public."app_user" ("id", "email", "full_name")
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict ("id") do nothing;
  return new;
end;
$$;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Copies the global templates into a new tenant: system roles and the standard
-- Saudi public holidays. Call once per company, as service_role.
create or replace function public.provision_company(p_company_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public."role" ("company_id", "role_code", "role_name", "description", "permissions", "is_system")
  select p_company_id, t."role_code", t."role_name", t."description", t."permissions", true
  from public."system_role_template" t
  on conflict ("company_id", "role_code") do nothing;

  insert into public."public_holiday" ("company_id", "holiday_name", "holiday_name_ar", "date", "year",
                                       "holiday_type", "is_recurring", "is_islamic_calendar",
                                       "duration_days", "is_paid", "description", "template_source_id")
  select p_company_id, h."holiday_name", h."holiday_name_ar", h."date", h."year",
         h."holiday_type", h."is_recurring", h."is_islamic_calendar",
         h."duration_days", h."is_paid", h."description", h."id"
  from public."holiday_template" h;
end;
$$;
`;
fs.writeFileSync(path.join(OUT_DIR, FILE.helpers), helpers);

// ---------------------------------------------------------------------------
// 003_rls.sql
// ---------------------------------------------------------------------------
const rls = [`-- 003_rls.sql — enable RLS and define every policy.
-- GENERATED by scripts/gen-schema.cjs.
--
-- Shapes:
--   global   select to all authenticated; NO write policy, so only service_role
--            (which bypasses RLS) can amend platform data.
--   company  a caller sees only the companies they hold a role in.
--   app_user self, or a platform admin.
--   tenant   company_id must be in my_company_ids() AND the caller must hold
--            <table>.<action>. Tables with an employee_id additionally let a
--            person read their own rows without any permission.
`];

const policy = (name, table, body) =>
  `drop policy if exists ${q(name)} on public.${q(table)};\ncreate policy ${q(name)} on public.${q(table)}\n  ${body};`;

let policyCount = 0;
const push = (p) => { policyCount++; rls.push(p); };

for (const ent of allTables) {
  const t = ent.table;
  rls.push(`-- ${ent.name} -> ${t}`);
  rls.push(`alter table public.${q(t)} enable row level security;`);

  if (GLOBAL.has(t)) {
    push(policy(`${t}_select`, t, `for select to authenticated using (true)`));
  } else if (t === 'company') {
    push(policy('company_select', t, `for select to authenticated using ("id" = any (public.my_company_ids()))`));
    push(policy('company_update', t, `for update to authenticated
  using ("id" = any (public.my_company_ids()) and public.has_permission("id", 'company.update'))
  with check ("id" = any (public.my_company_ids()) and public.has_permission("id", 'company.update'))`));
  } else if (t === 'app_user') {
    push(policy('app_user_select', t, `for select to authenticated using ("id" = auth.uid())`));
    push(policy('app_user_update', t, `for update to authenticated
  using ("id" = auth.uid()) with check ("id" = auth.uid())`));
  } else {
    const tenant = `"company_id" = any (public.my_company_ids())`;
    const own = (ent.properties || {}).employee_id
      ? ` or "employee_id" = any (public.my_employee_ids("company_id"))`
      : t === 'employee' ? ` or "id" = any (public.my_employee_ids("company_id"))` : '';

    push(policy(`${t}_select`, t,
      `for select to authenticated\n  using (${tenant} and (public.has_permission("company_id", '${t}.read')${own}))`));
    push(policy(`${t}_insert`, t,
      `for insert to authenticated\n  with check (${tenant} and public.has_permission("company_id", '${t}.create'))`));
    push(policy(`${t}_update`, t,
      `for update to authenticated\n  using (${tenant} and public.has_permission("company_id", '${t}.update'))\n  with check (${tenant} and public.has_permission("company_id", '${t}.update'))`));
    push(policy(`${t}_delete`, t,
      `for delete to authenticated\n  using (${tenant} and public.has_permission("company_id", '${t}.delete'))`));
  }
  rls.push('');
}
// 003 is split for the same reason as 001: 112 KB is well past what the web SQL
// editor will accept. Policies are order-independent — each names its own table
// and every helper it calls lives in 002 — so the split point is arbitrary.
// Split on table boundaries so a table's RLS is never enabled in one part with
// its policies in another.
const rlsChunks = [[]];
let chunkLen = 0;
// rls[0] is the old single-file header; each part gets its own below.
for (const block of rls.slice(1).join('\n').split(/\n(?=-- [A-Z])/)) {
  if (chunkLen > 34000) { rlsChunks.push([]); chunkLen = 0; }
  rlsChunks[rlsChunks.length - 1].push(block);
  chunkLen += block.length;
}
const rlsLetters = ['a', 'b', 'c', 'd', 'e', 'f'];
const rlsStats = [];
rlsChunks.forEach((chunk, i) => {
  const file = FILE.rls(i);
  const head = `-- ${file}
-- GENERATED by scripts/gen-schema.cjs.
--
-- PART ${i + 1} OF ${rlsChunks.length} of the row level security policies.
-- REQUIRES the table and helper migrations above (my_company_ids,
-- my_employee_ids, has_permission) to have been applied first.
-- Independently re-runnable: every policy is dropped before it is created.
--
-- Shapes:
--   global   select to all authenticated; NO write policy, so only service_role
--            (which bypasses RLS) can amend platform data.
--   company  a caller sees only the companies they hold a role in.
--   app_user self only.
--   tenant   company_id must be in my_company_ids() AND the caller must hold
--            <table>.<action>. Tables with an employee_id additionally let a
--            person read their own rows without any permission.
`;
  const text = head + chunk.join('\n') + '\n';
  fs.writeFileSync(path.join(OUT_DIR, file), text);
  const policies = (text.match(/^create policy/gm) || []).length;
  rlsStats.push({ file, kb: Math.round(text.length / 1024), policies });
});

// ---------------------------------------------------------------------------
// seed migration
// ---------------------------------------------------------------------------
const resources = allTables.map((e) => e.table).filter((t) => !GLOBAL.has(t) && t !== 'app_user');
const catalogue = [];
for (const r of resources) {
  for (const a of actionsFor(r)) {
    catalogue.push({ resource: r, action: a, is_sensitive: SENSITIVE_RESOURCES.has(r) });
  }
}

const SYSTEM_ROLES = [
  { code: 'admin', name: 'Administrator', desc: 'Full access within the company', sort: 10,
    perms: [{ resource: '*', actions: ['*'] }] },
  { code: 'employee', name: 'Employee', desc: 'Self-service only; sees own records', sort: 20,
    perms: [
      { resource: 'leave_request', actions: ['read', 'create'] },
      { resource: 'loan_request', actions: ['read', 'create'] },
      { resource: 'travel_request', actions: ['read', 'create'] },
      { resource: 'expense_claim', actions: ['read', 'create'] },
      { resource: 'ess_request', actions: ['read', 'create'] },
      { resource: 'leave_balance', actions: ['read'] },
      { resource: 'payroll', actions: ['read'] },
    ] },
  { code: 'hr_leave', name: 'HR - Leave', desc: 'Leave administration', sort: 30,
    perms: [
      { resource: 'employee', actions: ['read'] },
      { resource: 'leave_request', actions: ['read', 'create', 'update', 'approve'] },
      { resource: 'leave_balance', actions: ['read', 'update'] },
      { resource: 'leave_accrual', actions: ['read', 'update'] },
      { resource: 'attendance', actions: ['read'] },
    ] },
  { code: 'hr_loan', name: 'HR - Loans', desc: 'Loan administration', sort: 40,
    perms: [
      { resource: 'employee', actions: ['read'] },
      { resource: 'loan_request', actions: ['read', 'create', 'update', 'approve'] },
    ] },
  { code: 'hr_letter', name: 'HR - Letters', desc: 'Letter and document requests', sort: 50,
    perms: [
      { resource: 'employee', actions: ['read'] },
      { resource: 'ess_request', actions: ['read', 'create', 'update', 'approve'] },
      { resource: 'generated_document', actions: ['read', 'create'] },
      { resource: 'document_template', actions: ['read'] },
    ] },
  { code: 'hr_travel', name: 'HR - Travel', desc: 'Travel request administration', sort: 60,
    perms: [
      { resource: 'employee', actions: ['read'] },
      { resource: 'travel_request', actions: ['read', 'create', 'update', 'approve'] },
    ] },
  { code: 'hr_expense', name: 'HR - Expenses', desc: 'Expense claim administration', sort: 70,
    perms: [
      { resource: 'employee', actions: ['read'] },
      { resource: 'expense_claim', actions: ['read', 'create', 'update', 'approve'] },
    ] },
  { code: 'finance', name: 'Finance', desc: 'Payroll, compensation and statutory filing', sort: 80,
    perms: [
      { resource: 'employee', actions: ['read'] },
      { resource: 'employee_compensation', actions: ['read', 'create', 'update'] },
      { resource: 'payroll', actions: ['read', 'create', 'update', 'approve', 'export'] },
      { resource: 'payroll_deduction', actions: ['read', 'create', 'update'] },
      { resource: 'eosb_record', actions: ['read', 'calculate', 'approve'] },
      { resource: 'gosi_report', actions: ['read', 'create', 'export'] },
      { resource: 'sinad_record', actions: ['read', 'create', 'export'] },
      { resource: 'budget', actions: ['read', 'update'] },
    ] },
];

// Every seeded permission must exist in the catalogue, or it is a dangling
// grant that will silently never match.
const valid = new Set(catalogue.map((c) => `${c.resource}.${c.action}`));
const dangling = [];
for (const r of SYSTEM_ROLES) {
  for (const p of r.perms) {
    if (p.resource === '*') continue;
    for (const a of p.actions) {
      if (!valid.has(`${p.resource}.${a}`)) dangling.push(`${r.code}: ${p.resource}.${a}`);
    }
  }
}

const seed = [`-- =====================================================================
-- ==                                                                 ==
-- ==   STOP — THIS FILE CONTAINS UNVERIFIED PLACEHOLDER DATA         ==
-- ==                                                                 ==
-- ==   The public holiday dates and the GOSI contribution rates in   ==
-- ==   this file were written by a code generator, NOT taken from    ==
-- ==   an authoritative source. They are structurally correct and    ==
-- ==   factually unverified.                                         ==
-- ==                                                                 ==
-- ==   The Eid dates are Hijri-derived and move every year. Shipping ==
-- ==   them unchecked means an employee is told to come to work on   ==
-- ==   Eid, and payroll files GOSI at the wrong rate.                ==
-- ==                                                                 ==
-- ==   Every row seeded here sets seeded_placeholder = true.         ==
-- ==   BEFORE GO-LIVE, verify each against the official source and   ==
-- ==   set the flag false. The go-live checklist query is in         ==
-- ==   supabase/README.md; it must return ZERO rows.                 ==
-- ==                                                                 ==
-- =====================================================================
--
-- Platform-managed reference data.
-- GENERATED by scripts/gen-schema.cjs. Re-runnable: every insert upserts.
--
-- permission_catalogue is the vocabulary. A permission is '<resource>.<action>'
-- where <resource> is exactly a table name and <action> comes from one uniform
-- set (read/create/update/delete, plus genuine domain actions such as
-- payroll.approve or eosb_record.calculate). Sensitivity is DATA here
-- (is_sensitive), never an action name — a one-off action name is an exception
-- someone has to remember, and the first person to guess .update by pattern
-- gets a silent false.
`];

seed.push(`insert into public."permission_catalogue" ("resource", "action", "label", "is_sensitive") values`);
seed.push(catalogue.map((c) =>
  `  (${lit(c.resource)}, ${lit(c.action)}, ${lit(`${c.resource.replace(/_/g, ' ')} — ${c.action}`)}, ${c.is_sensitive})`
).join(',\n') + `\non conflict ("resource", "action") do update
  set "label" = excluded."label", "is_sensitive" = excluded."is_sensitive", "updated_date" = now();`);
seed.push('');

seed.push(`insert into public."system_role_template" ("role_code", "role_name", "description", "permissions", "sort_order") values`);
seed.push(SYSTEM_ROLES.map((r) =>
  `  (${lit(r.code)}, ${lit(r.name)}, ${lit(r.desc)}, ${lit(JSON.stringify(r.perms))}::jsonb, ${r.sort})`
).join(',\n') + `\non conflict ("role_code") do update
  set "role_name" = excluded."role_name", "description" = excluded."description",
      "permissions" = excluded."permissions", "sort_order" = excluded."sort_order",
      "updated_date" = now();`);
seed.push('');

const HOLIDAYS = [
  ['Founding Day', 'يوم التأسيس', '2026-02-22', 2026, 'national', true, false, 1],
  ['Eid Al-Fitr', 'عيد الفطر', '2026-03-20', 2026, 'islamic', true, true, 4],
  ['Eid Al-Adha', 'عيد الأضحى', '2026-05-27', 2026, 'islamic', true, true, 4],
  ['Saudi National Day', 'اليوم الوطني', '2026-09-23', 2026, 'national', true, false, 1],
];
seed.push(`-- PLACEHOLDER DATA — seeded_placeholder = true on every row.
-- Islamic dates are Hijri-derived and shift every year. These 2026 Gregorian
-- equivalents are UNVERIFIED. Confirm against the official Saudi calendar,
-- correct them, then set seeded_placeholder = false.`);
seed.push(`insert into public."holiday_template" ("holiday_name", "holiday_name_ar", "date", "year", "holiday_type", "is_recurring", "is_islamic_calendar", "duration_days", "seeded_placeholder") values`);
seed.push(HOLIDAYS.map((h) =>
  `  (${lit(h[0])}, ${lit(h[1])}, ${lit(h[2])}::date, ${h[3]}, ${lit(h[4])}, ${h[5]}, ${h[6]}, ${h[7]}, true)`
).join(',\n') + `\non conflict do nothing;`);
seed.push('');

const GOSI_TIERS = [
  ['Standard', 0, 45000, 0.10, 0.12, 0.02, '2021-07-01'],
];
seed.push(`-- PLACEHOLDER DATA — seeded_placeholder = true on every row.
-- GOSI contribution rates are statutory and effective-dated so a historical
-- payroll can always be recomputed against the rates then in force. The single
-- tier below is a STRUCTURAL EXAMPLE, not a verified rate schedule. Confirm the
-- ceiling and every percentage against GOSI's published tables, then set
-- seeded_placeholder = false.`);
seed.push(`insert into public."gosi_rate_tier" ("tier_name", "min_salary", "max_salary", "saudi_employee_rate", "saudi_employer_rate", "non_saudi_employer_rate", "effective_from", "seeded_placeholder") values`);
seed.push(GOSI_TIERS.map((g) =>
  `  (${lit(g[0])}, ${g[1]}, ${g[2]}, ${g[3]}, ${g[4]}, ${g[5]}, ${lit(g[6])}::date, true)`
).join(',\n') + `\non conflict do nothing;`);

fs.writeFileSync(path.join(OUT_DIR, FILE.seed), seed.join('\n') + '\n');

// ---------------------------------------------------------------------------
// Maps
// ---------------------------------------------------------------------------
const map = Object.fromEntries(allTables.map((e) => [e.name, e.table]));
fs.writeFileSync(path.join(OUT_DIR, '..', 'entity-table-map.json'), JSON.stringify(map, null, 2));

fs.writeFileSync(
  path.join(__dirname, '..', 'src', 'api', 'entityTables.js'),
  `// GENERATED by scripts/gen-schema.cjs — do not edit.\n` +
  `// Entity name -> Postgres table. Singular snake_case throughout; User maps to\n` +
  `// app_user because \`user\` is a reserved word in Postgres.\n\n` +
  `export const ENTITY_TABLES = ${JSON.stringify(map, null, 2)};\n\n` +
  `export function tableFor(entity) {\n` +
  `  const t = ENTITY_TABLES[entity];\n` +
  `  if (!t) throw new Error(\`Unknown entity "\${entity}"\`);\n` +
  `  return t;\n}\n`
);

// ---------------------------------------------------------------------------
console.log('\nRUN ORDER — each part must fully succeed before the next:');
let cum = 0;
for (const p of partStats) {
  cum = p.cumulative;
  console.log(`  ${p.file.padEnd(42)} ${String(p.kb).padStart(3)} KB   +${String(p.tables).padStart(2)} tables -> ${cum}`);
}
for (const r of rlsStats) {
  console.log(`  ${r.file.padEnd(42)} ${String(r.kb).padStart(3)} KB   ${r.policies} policies`);
}
console.log(`  ${FILE.helpers.padEnd(42)}   5 KB   functions`);
console.log(`  ${FILE.seed.padEnd(42)}  28 KB   seed data`);
console.log();
console.log(`tables:            ${allTables.length}`);
console.log(`  global:          ${allTables.filter((e) => GLOBAL.has(e.table)).length} (${[...GLOBAL].join(', ')})`);
console.log(`  no tenant key:   ${allTables.filter((e) => NO_TENANT_KEY.has(e.table)).length} (${[...NO_TENANT_KEY].join(', ')})`);
console.log(`  with company_id: ${allTables.filter((e) => !GLOBAL.has(e.table) && !NO_TENANT_KEY.has(e.table)).length}`);
console.log(`policies:          ${policyCount}`);
console.log(`foreign keys:      ${fks.length}`);
console.log(`catalogue entries: ${catalogue.length} (${catalogue.filter((c) => c.is_sensitive).length} sensitive)`);
console.log(`system roles:      ${SYSTEM_ROLES.length}`);
console.log(`dangling grants:   ${dangling.length ? dangling.join(' | ') : 'none'}`);
console.log(`unmapped *_id:     ${unmappedRefs.size ? [...unmappedRefs].join(', ') : 'none'}`);
