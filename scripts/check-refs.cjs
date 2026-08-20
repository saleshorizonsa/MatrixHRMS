// Resolves every column reference in the migration set against the columns
// actually defined by CREATE TABLE. Grammar validation proves the SQL parses;
// this proves the identifiers exist. Catches SQLSTATE 42703 before Postgres does.
const fs = require('fs');
const path = require('path');

const DIR = process.argv[2];
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(DIR, f), 'utf8')]));
const all = files.map((f) => src[f]).join('\n');

// ---- 1. table -> defined columns -------------------------------------------
const cols = {};
for (const m of all.matchAll(/create table if not exists public\."([a-z_0-9]+)" \(([\s\S]*?)\n\);/g)) {
  const set = new Set();
  for (const line of m[2].split('\n')) {
    // Exactly two spaces: column definitions are emitted at that indent, while
    // multi-line constraint bodies (notably `exclude using gist`, whose inner
    // line reads `"employee_id" with =,`) sit at four and are not columns.
    const c = /^ {2}"([a-z_0-9]+)"\s+[a-z]/.exec(line);
    if (c) set.add(c[1]);
  }
  cols[m[1]] = set;
}

const problems = [];
const report = (file, kind, table, col, detail) =>
  problems.push({ file, kind, table, col, detail });

const known = (t) => Object.prototype.hasOwnProperty.call(cols, t);
const has = (t, c) => known(t) && cols[t].has(c);

// ---- 2. inline table constraints -------------------------------------------
for (const f of files) {
  for (const m of src[f].matchAll(/create table if not exists public\."([a-z_0-9]+)" \(([\s\S]*?)\n\);/g)) {
    const t = m[1];
    for (const line of m[2].split('\n')) {
      if (!/^\s+constraint/.test(line)) continue;
      // Column names are the quoted identifiers; skip the constraint's own name.
      const quoted = [...line.matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]).slice(1);
      for (const c of quoted) if (!has(t, c)) report(f, 'constraint', t, c, line.trim().slice(0, 90));
    }
    // Multi-line exclusion constraints.
    const ex = /constraint "[a-z_0-9]+" exclude using gist \(([\s\S]*?)\n\s*\)/.exec(m[2]);
    if (ex) for (const c of [...ex[1].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(t, c)) report(f, 'exclude', t, c, ex[1].replace(/\s+/g, ' ').trim().slice(0, 90));
  }
}

// ---- 3. indexes -------------------------------------------------------------
for (const f of files) {
  for (const m of src[f].matchAll(/create index if not exists "([a-z_0-9]+)" on public\."([a-z_0-9]+)" \(([^)]*)\)/g)) {
    for (const c of [...m[3].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(m[2], c)) report(f, 'index', m[2], c, m[1]);
  }
}

// ---- 4. foreign keys, both sides -------------------------------------------
for (const f of files) {
  for (const m of src[f].matchAll(
    /alter table public\."([a-z_0-9]+)" add constraint "([a-z_0-9]+)" foreign key \(([^)]*)\) references (public\."([a-z_0-9]+)"|auth\.users) \(([^)]*)\)/g)) {
    const [, child, name, childCols, , parent, parentCols] = m;
    for (const c of [...childCols.matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(child, c)) report(f, 'fk-child', child, c, name);
    if (parent) for (const c of [...parentCols.matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(parent, c)) report(f, 'fk-parent', parent, c, name);
  }
}

// ---- 5. policies ------------------------------------------------------------
for (const f of files) {
  for (const m of src[f].matchAll(/create policy "([a-z_0-9]+)" on public\."([a-z_0-9]+)"\n([\s\S]*?);\n/g)) {
    const [, name, t, body] = m;
    // Strip single-quoted literals and schema-qualified function names, then
    // every remaining quoted identifier is a column of this table.
    const cleaned = body.replace(/'[^']*'/g, "''").replace(/public\.[a-z_0-9]+/g, 'fn');
    for (const c of [...cleaned.matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(t, c)) report(f, 'policy', t, c, name);
  }
}

// ---- 6. inserts (seed + function bodies) ------------------------------------
for (const f of files) {
  for (const m of src[f].matchAll(/insert into public\."([a-z_0-9]+)" \(([^)]*)\)/g)) {
    for (const c of [...m[2].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(m[1], c)) report(f, 'insert', m[1], c, '');
  }
}

// ---- 6b. on conflict targets and upsert SET lists ---------------------------
for (const f of files) {
  for (const m of src[f].matchAll(/insert into public\."([a-z_0-9]+)"[\s\S]{0,4000}?on conflict \(([^)]*)\)([\s\S]{0,600}?);/g)) {
    const t = m[1];
    for (const c of [...m[2].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(t, c)) report(f, 'on-conflict', t, c, '');
    for (const c of [...m[3].matchAll(/set "([a-z_0-9]+)"|,\s*"([a-z_0-9]+)" =/g)].map((x) => x[1] || x[2]))
      if (c && !has(t, c)) report(f, 'upsert-set', t, c, '');
    for (const c of [...m[3].matchAll(/excluded\."([a-z_0-9]+)"/g)].map((x) => x[1]))
      if (!has(t, c)) report(f, 'upsert-excluded', t, c, '');
  }
}

// ---- 7. select-list columns inside function bodies --------------------------
for (const f of files) {
  for (const m of src[f].matchAll(/from public\."([a-z_0-9]+)" ([a-z])\b/g)) {
    const [, t, alias] = m;
    const after = src[f].slice(m.index, m.index + 1200);
    for (const c of [...after.matchAll(new RegExp(`\\b${alias}\\."([a-z_0-9]+)"`, 'g'))].map((x) => x[1]))
      if (!has(t, c)) report(f, 'fn-select', t, c, `alias ${alias}`);
  }
}

// ---- 8. foreign key TYPE compatibility and referenced-key coverage ----------
// Column existence is not enough: a uuid child pointing at a text parent parses
// fine and fails at apply time, as does a composite FK whose referenced columns
// are not covered by a unique/primary key constraint.

// table -> { col: type }, plus its primary key and unique constraint column lists.
const colType = {};
const uniques = {};   // table -> [[col, ...], ...]  (PK first)
for (const m of all.matchAll(/create table if not exists public\."([a-z_0-9]+)" \(([\s\S]*?)\n\);/g)) {
  const t = m[1];
  colType[t] = {};
  uniques[t] = [];
  for (const line of m[2].split('\n')) {
    // Two-space indent only — see the note in section 1.
    const c = /^ {2}"([a-z_0-9]+)"\s+([a-z]+(?:\[\])?)/.exec(line);
    if (c) {
      colType[t][c[1]] = c[2];
      if (/\bprimary key\b/.test(line)) uniques[t].push([c[1]]);
      continue;
    }
    const u = /^\s+constraint "[a-z_0-9]+" unique \(([^)]*)\)/.exec(line);
    if (u) uniques[t].push([...u[1].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]));
  }
}
// auth.users is managed by Supabase and not defined in these files.
colType['auth.users'] = { id: 'uuid' };
uniques['auth.users'] = [['id']];

const fkeys = [];
// Inline single-column FKs on the column definition line.
for (const m of all.matchAll(/create table if not exists public\."([a-z_0-9]+)" \(([\s\S]*?)\n\);/g)) {
  const t = m[1];
  for (const line of m[2].split('\n')) {
    const r = /^ {2}"([a-z_0-9]+)"\s+([a-z]+(?:\[\])?)[^,]*?references\s+(?:public\."([a-z_0-9]+)"|(auth\.users))\s*\("([a-z_0-9]+)"\)/.exec(line);
    if (r) fkeys.push({ name: `${t}.${r[1]} (inline)`, child: t, childCols: [r[1]],
                        parent: r[3] || 'auth.users', parentCols: [r[5]] });
  }
}
// Deferred composite FKs.
for (const m of all.matchAll(
  /alter table public\."([a-z_0-9]+)" add constraint "([a-z_0-9]+)" foreign key \(([^)]*)\) references (?:public\."([a-z_0-9]+)"|(auth\.users)) \(([^)]*)\)/g)) {
  fkeys.push({
    name: m[2], child: m[1],
    childCols: [...m[3].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]),
    parent: m[4] || 'auth.users',
    parentCols: [...m[6].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]),
  });
}

let fkFailed = false;
const fkProblems = [];
for (const fk of fkeys) {
  const ct = colType[fk.child] || {};
  const pt = colType[fk.parent] || {};
  if (fk.childCols.length !== fk.parentCols.length) {
    fkProblems.push(`${fk.name}: ${fk.childCols.length} child column(s) vs ${fk.parentCols.length} parent`);
    continue;
  }
  fk.childCols.forEach((c, i) => {
    const p = fk.parentCols[i];
    const a = ct[c], b = pt[p];
    if (!a) fkProblems.push(`${fk.name}: child column ${fk.child}."${c}" has no declared type`);
    else if (!b) fkProblems.push(`${fk.name}: parent column ${fk.parent}."${p}" has no declared type`);
    else if (a !== b) fkProblems.push(`${fk.name}: TYPE MISMATCH ${fk.child}."${c}" ${a} -> ${fk.parent}."${p}" ${b}`);
  });
  // The referenced columns must be covered by a unique or primary key.
  const keys = uniques[fk.parent] || [];
  const exact = keys.find((k) => k.length === fk.parentCols.length && k.every((x) => fk.parentCols.includes(x)));
  if (!exact) {
    fkProblems.push(`${fk.name}: referenced (${fk.parentCols.join(', ')}) on ${fk.parent} is not covered by any unique/primary key` +
      (keys.length ? ` — available: ${keys.map((k) => '(' + k.join(', ') + ')').join(' ')}` : ' — none defined'));
  } else if (exact.join() !== fk.parentCols.join()) {
    // Postgres matches on the column set, so this applies cleanly; still worth
    // surfacing, because a reader comparing the two by eye will trip on it.
    fkProblems.push(`${fk.name}: NOTE column order differs — references (${fk.parentCols.join(', ')}), key declared (${exact.join(', ')})`);
  }
}

console.log(`foreign keys type-checked: ${fkeys.length}`);
if (fkProblems.length) {
  console.log(`${fkProblems.length} FK problem(s):`);
  for (const p of fkProblems) console.log(`    ${p}`);
  fkFailed = true;
} else {
  console.log('  0 mismatches — every child column type equals its parent, and every');
  console.log('  referenced column list is covered by a unique or primary key.');
}
console.log();

// ---- report -----------------------------------------------------------------
console.log(`tables parsed: ${Object.keys(cols).length}`);
console.log(`files scanned: ${files.length}\n`);
if (!problems.length) {
  console.log('NO unresolved column references.');
} else {
  console.log(`${problems.length} UNRESOLVED COLUMN REFERENCE(S):\n`);
  const seen = new Set();
  for (const p of problems) {
    const key = `${p.file}|${p.kind}|${p.table}|${p.col}|${p.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(`  ${p.file}`);
    console.log(`    ${p.kind}: public.${p.table} references "${p.col}" — not a column of that table`);
    if (p.detail) console.log(`      ${p.detail}`);
  }
}
process.exit(problems.length || fkFailed ? 1 : 0);
