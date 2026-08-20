// Saudi labour law calculation tests. Dependency-free (npm cannot install on
// this Google Drive mount), run with:  npm run test:labor
//
// The Article 84 cases exist because a five-year cap on the second band once
// made the award plateau at 7.5 months after ten years of service, under-paying
// every long-serving employee by up to 200,000 SAR. They must never pass again
// with a ceiling in place.
import {
  calculateEOSB,
  calculateAnnualLeaveEntitlement,
  calculateGOSI,
  ARTICLE_80_GROUNDS,
} from '../src/lib/saudiLaborCalculations.js';

const CONFIG = {
  daysPerMonth: 30,
  daysPerYear: 360,
  annualLeave: { standardDays: 21, afterFiveYearsDays: 30 },
  wageBase: { eosb: ['basic_salary'] },
  gosi: { salaryCap: 45000 },
};

let passed = 0, failed = 0;
const eq = (label, actual, expected, tol = 0.01) => {
  const ok = Math.abs(actual - expected) <= tol;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} — got ${actual}, expected ${expected}`);
  ok ? passed++ : failed++;
};
const is = (label, actual, expected) => {
  const ok = actual === expected;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  ok ? passed++ : failed++;
};
const throws = (label, fn, match) => {
  try {
    fn();
    console.log(`FAIL  ${label} — expected a throw, got none`);
    failed++;
  } catch (e) {
    const ok = e.message.includes(match);
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} — ${ok ? 'threw as expected' : `wrong message: ${e.message}`}`);
    ok ? passed++ : failed++;
  }
};

// 360-day service year, matching calculateService().
const employeeOf = (years, wage = 10000, extra = {}) => {
  const hire = new Date(Date.UTC(2000, 0, 1));
  const term = new Date(hire.getTime() + years * 360 * 86400000);
  return {
    employee: { hire_date: hire.toISOString().slice(0, 10), basic_salary: wage, ...extra },
    terminationDate: term.toISOString().slice(0, 10),
  };
};
const award = (years, opts = {}, wage = 10000) => {
  const { employee, terminationDate } = employeeOf(years, wage);
  return calculateEOSB(employee, { terminationDate, terminationType: 'termination', ...opts }, CONFIG);
};

console.log('--- Article 84: two bands, no ceiling (wage base 10,000 SAR) ---');
eq('1 year   = 0.5 months',   award(1).fullAward.total, 5000);
eq('5 years  = 2.5 months',   award(5).fullAward.total, 25000);
eq('10 years = 7.5 months',   award(10).fullAward.total, 75000);
// The regression cases that stop the plateau silently returning.
//   20 years = (5 x 0.5) + (15 x 1.0) = 2.5 + 15 = 17.5 months = 175,000
//   30 years = (5 x 0.5) + (25 x 1.0) = 2.5 + 25 = 27.5 months = 275,000
// (Review asked for 22.5 and 32.5 months; those totals are each 5 months above
// what the stated formula yields. The formula is right, the totals were not.)
eq('20 years = 17.5 months',  award(20).fullAward.total, 175000);
eq('30 years = 27.5 months',  award(30).fullAward.total, 275000);
eq('40 years = 37.5 months',  award(40).fullAward.total, 375000);
is('second band is not capped', award(30).fullAward.secondBandYears, 25);

console.log('\n--- Article 85: resignation reductions ---');
eq('resign <2y   = nil',      award(1,  { terminationType: 'resignation' }).grossAward, 0);
eq('resign 3y    = one third', award(3, { terminationType: 'resignation' }).grossAward, 15000 / 3);
eq('resign 7y    = two thirds', award(7, { terminationType: 'resignation' }).grossAward, 45000 * 2 / 3);
eq('resign 12y   = full',     award(12, { terminationType: 'resignation' }).grossAward, 95000);

console.log('\n--- Article 87: exceptions restore the full award on resignation ---');
eq('force majeure', award(3, { terminationType: 'resignation', article87: { forceMajeure: true } }).grossAward, 15000);
eq('marriage <6mo', award(3, { terminationType: 'resignation', article87: { femaleMarriageWithinSixMonths: true } }).grossAward, 15000);
eq('childbirth <3mo', award(3, { terminationType: 'resignation', article87: { femaleChildbirthWithinThreeMonths: true } }).grossAward, 15000);

console.log('\n--- Article 80: dismissal for cause forfeits the award ---');
const a80 = { grounds: ARTICLE_80_GROUNDS[0], note: 'Documented incident, witness statements on file.' };
const forCause = award(10, { terminationType: 'terminationForCause', article80: a80 });
eq('10y for cause pays nil', forCause.grossAward, 0);
eq('forfeited amount is surfaced', forCause.forfeitedAmount, 75000);
is('forfeited flag set', forCause.forfeited, true);
throws('nil award without grounds is refused',
  () => award(10, { terminationType: 'terminationForCause', article80: { note: 'x' } }),
  'requires article80_grounds');
throws('nil award without a note is refused',
  () => award(10, { terminationType: 'terminationForCause', article80: { grounds: ARTICLE_80_GROUNDS[0] } }),
  'requires a written note');
throws('unrecognised ground is refused',
  () => award(10, { terminationType: 'terminationForCause', article80: { grounds: 'made_up', note: 'x' } }),
  'Unrecognised Article 80 ground');
// Article 80 is not overridden by Article 87.
eq('Article 87 does not restore an Article 80 forfeiture',
  award(10, { terminationType: 'terminationForCause', article80: a80, article87: { forceMajeure: true } }).grossAward, 0);

console.log('\n--- Article 109: leave step-up measured from the hire date ---');
const leaveAt = (hire, asOf) =>
  calculateAnnualLeaveEntitlement({ hire_date: hire }, new Date(asOf), CONFIG).entitlementDays;
is('4y11m served = 21 days', leaveAt('2020-06-15', '2025-05-15'), 21);
is('5y served    = 30 days', leaveAt('2020-06-15', '2025-07-15'), 30);
// The old code compared calendar years, so this hit "5 years" a year early.
is('hired 31 Dec 2020, asOf 1 Jan 2025 = 21 days, not 30', leaveAt('2020-12-31', '2025-01-01'), 21);

console.log('\n--- GOSI ---');
const gosi = (emp) => calculateGOSI(emp, {}, CONFIG);
eq('Saudi employee share 10%', gosi({ gosi_eligibility: 'saudi', basic_salary: 10000, housing_allowance: 2500 }).employeeShare, 1250);
eq('Saudi employer share 12%', gosi({ gosi_eligibility: 'saudi', basic_salary: 10000, housing_allowance: 2500 }).employerShare, 1500);
eq('non-Saudi employee share nil', gosi({ gosi_eligibility: 'non_saudi', basic_salary: 10000, housing_allowance: 2500 }).employeeShare, 0);
eq('non-Saudi employer share 2%', gosi({ gosi_eligibility: 'non_saudi', basic_salary: 10000, housing_allowance: 2500 }).employerShare, 250);
// The cap previously applied only when the base was computed, not when
// gosi_salary_basis was supplied directly.
eq('explicit basis is capped at 45,000', gosi({ gosi_eligibility: 'saudi', gosi_salary_basis: 60000 }).base, 45000);
eq('capped Saudi employee share', gosi({ gosi_eligibility: 'saudi', gosi_salary_basis: 60000 }).employeeShare, 4500);
is('exempt employee contributes nothing', gosi({ gosi_eligibility: 'saudi', basic_salary: 10000, gosi_applicable: false }).employeeShare, 0);
// gosi_eligibility outranks nationality; the backend previously used a
// case-sensitive nationality match and disagreed with the UI.
is('gosi_eligibility overrides nationality', gosi({ gosi_eligibility: 'saudi', nationality: 'Egyptian', basic_salary: 10000 }).isSaudi, true);
is('lowercase nationality still resolves', gosi({ nationality: 'saudi', basic_salary: 10000 }).isSaudi, true);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
