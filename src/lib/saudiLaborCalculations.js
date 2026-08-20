export const DEFAULT_CONFIG = {
  daysPerMonth: 30,
  daysPerYear: 360,
  annualLeave: {
    standardDays: 21,
    afterFiveYearsDays: 30,
  },
};

// Terminations that carry the full Article 84 award.
//
// 'terminationForCause' is deliberately ABSENT: an Article 80 dismissal carries
// no end-of-service award at all. It was previously in this set, which paid a
// full award on dismissal for cause.
const FULL_AWARD_TYPES = new Set([
  'termination',
  'terminationWithoutCause',
  'contractEnd',
  'retirement',
  'death',
]);

// Article 80 grounds for dismissal without award, notice or indemnity.
//
// VERIFY AGAINST THE CURRENT STATUTE before relying on this list. It has not
// been checked against the published Arabic text, and Article 80 has been
// amended more than once. A nil award recorded against a ground that is not
// actually in the statute is an unlawful forfeiture.
export const ARTICLE_80_GROUNDS = [
  'assault_on_employer_or_manager',
  'failure_to_perform_essential_obligations',
  'dishonesty_or_bad_faith',
  'deliberate_material_loss',
  'forged_credentials',
  'probation_period_dismissal',
  'unexcused_absence_exceeding_limits',
  'exploiting_position_for_personal_gain',
  'disclosing_workplace_secrets',
];

function calculateService(hireDate, terminationDate) {
  const hire = new Date(hireDate);
  const termination = new Date(terminationDate);
  const totalDays = Math.max(0, Math.floor((termination - hire) / 86400000));
  const years = Math.floor(totalDays / 360);
  const remainingDays = totalDays % 360;
  const months = Math.floor(remainingDays / 30);
  const days = remainingDays % 30;

  return {
    years,
    months,
    days,
    fractionalYears: totalDays / 360,
  };
}

export function calculateAnnualLeaveEntitlement(employee, asOfDate = new Date(), config = DEFAULT_CONFIG) {
  const hireDate = new Date(employee?.hire_date);
  const asOf = new Date(asOfDate);
  const standardDays = config.annualLeave?.standardDays || 21;
  const afterFiveYearsDays = config.annualLeave?.afterFiveYearsDays || 30;

  if (Number.isNaN(hireDate.getTime()) || Number.isNaN(asOf.getTime()) || asOf < hireDate) {
    return { entitlementDays: 0, completedMonths: 0, continuousServiceYears: 0 };
  }

  const service = calculateService(hireDate, asOf);
  const anniversaryYears = asOf.getFullYear() - hireDate.getFullYear() - (
    asOf.getMonth() < hireDate.getMonth() ||
    (asOf.getMonth() === hireDate.getMonth() && asOf.getDate() < hireDate.getDate()) ? 1 : 0
  );
  const continuousServiceYears = Math.max(0, anniversaryYears);
  const annualEntitlement = anniversaryYears >= 5 ? afterFiveYearsDays : standardDays;
  const isFirstCalendarYear = hireDate.getFullYear() === asOf.getFullYear();
  const completedMonths = isFirstCalendarYear
    ? Math.max(0, (asOf.getMonth() - hireDate.getMonth()) - (asOf.getDate() < hireDate.getDate() ? 1 : 0))
    : 12;

  return {
    entitlementDays: isFirstCalendarYear
      ? Math.round((annualEntitlement / 12) * completedMonths)
      : annualEntitlement,
    completedMonths,
    continuousServiceYears,
  };
}

function getReduction(serviceYears, terminationType, article87 = {}, article80 = {}) {
  // Article 80 is checked FIRST and is not overridden by Article 87: a lawful
  // dismissal for cause forfeits the award outright.
  if (terminationType === 'terminationForCause') {
    if (!article80.grounds) {
      throw new Error(
        'Article 80 dismissal requires article80_grounds. A nil end-of-service ' +
        'award must never be produced without a recorded statutory ground.'
      );
    }
    if (!ARTICLE_80_GROUNDS.includes(article80.grounds)) {
      throw new Error(
        `Unrecognised Article 80 ground "${article80.grounds}". Expected one of: ` +
        ARTICLE_80_GROUNDS.join(', ')
      );
    }
    if (!String(article80.note || '').trim()) {
      throw new Error(
        'Article 80 dismissal requires a written note recording the circumstances.'
      );
    }
    return { fraction: 0, basis: `Article 80 dismissal for cause: ${article80.grounds}`, forfeited: true };
  }

  if (
    article87.forceMajeure ||
    article87.femaleMarriageWithinSixMonths ||
    article87.femaleChildbirthWithinThreeMonths
  ) {
    return { fraction: 1, basis: 'Article 87 exception: full award' };
  }

  if (FULL_AWARD_TYPES.has(terminationType)) {
    return { fraction: 1, basis: 'Full award termination' };
  }

  if (terminationType !== 'resignation') {
    return { fraction: 0, basis: 'Unrecognised termination type' };
  }

  if (serviceYears < 2) return { fraction: 0, basis: 'Article 85: less than 2 years' };
  if (serviceYears < 5) return { fraction: 1 / 3, basis: 'Article 85: 2 to less than 5 years' };
  if (serviceYears < 10) return { fraction: 2 / 3, basis: 'Article 85: 5 to less than 10 years' };
  return { fraction: 1, basis: 'Article 85: 10 years or more' };
}

export function calculateEOSB(employee, options, config = DEFAULT_CONFIG) {
  const service = calculateService(employee.hire_date, options.terminationDate);
  const wageKeys = config.wageBase?.eosb || ['basic_salary'];
  const components = Object.fromEntries(
    wageKeys.map((key) => [key, Number(employee[key]) || 0])
  );
  const monthly = Object.values(components).reduce((sum, value) => sum + value, 0);
  // Article 84 has exactly TWO bands and no ceiling:
  //   half a month's wage for each of the first five years, and
  //   one month's wage for each year thereafter.
  //
  // The second band was previously capped with Math.min(..., 5), which made the
  // award plateau at 7.5 months after ten years of service and under-paid every
  // long-serving employee. Do not reintroduce a ceiling here.
  const firstBandYears = Math.min(service.fractionalYears, 5);
  const secondBandYears = Math.max(service.fractionalYears - 5, 0);
  const firstBandAmount = monthly * 0.5 * firstBandYears;
  const secondBandAmount = monthly * secondBandYears;
  const fullAwardTotal = firstBandAmount + secondBandAmount;
  const reduction = getReduction(
    service.fractionalYears,
    options.terminationType,
    options.article87,
    options.article80
  );
  const grossAward = fullAwardTotal * reduction.fraction;
  const deductions = Number(options.deductions) || 0;
  const netPayable = grossAward - deductions;

  return {
    service,
    wage: { monthly, components },
    fullAward: {
      total: fullAwardTotal,
      firstBandYears,
      secondBandYears,
      firstBandAmount,
      secondBandAmount,
    },
    reduction,
    grossAward,
    netPayable,
    // True when the award is nil. The UI must require an explicit confirmation
    // showing forfeitedAmount before a zero settlement can be recorded.
    forfeited: reduction.fraction === 0,
    forfeitedAmount: fullAwardTotal - grossAward,
    explanation: [
      `Wage base: ${monthly.toFixed(2)}`,
      `Full Article 84 award: ${fullAwardTotal.toFixed(2)}`,
      `Reduction applied: ${reduction.basis}`,
      `Gross EOSB: ${grossAward.toFixed(2)}`,
      `Deductions: ${deductions.toFixed(2)}`,
      `Net payable: ${netPayable.toFixed(2)}`,
      ...(reduction.fraction === 0
        ? [`FORFEITED: ${(fullAwardTotal - grossAward).toFixed(2)} not paid — ${reduction.basis}`]
        : []),
    ],
  };
}

export function calculateGOSI(employee = {}, options = {}, config = DEFAULT_CONFIG) {
  const eligibility = String(employee.gosi_eligibility || '').toLowerCase();
  const isSaudi = eligibility
    ? eligibility === 'saudi'
    : ['saudi', 'saudi arabia', 'ksa'].includes(String(employee.nationality || '').toLowerCase());
  const applicable = employee.gosi_applicable !== false;
  const salaryBasis = Number(employee.gosi_salary_basis) > 0
    ? Number(employee.gosi_salary_basis)
    : (Number(employee.basic_salary) || 0) + (Number(employee.housing_allowance) || 0);
  const cap = config.gosi?.salaryCap || 45000;
  const base = Math.min(salaryBasis, cap);
  const tier = (options.tiers || []).find((candidate) => {
    const aboveMin = base >= (Number(candidate.min_salary) || 0);
    const belowMax = !candidate.max_salary || base <= Number(candidate.max_salary);
    return aboveMin && belowMax;
  });
  const employeeRate = isSaudi ? Number(tier?.saudi_employee_rate ?? 0.10) : 0;
  const employerRate = isSaudi
    ? Number(tier?.saudi_employer_rate ?? 0.12)
    : Number(tier?.non_saudi_employer_rate ?? 0.02);
  const employeeShare = applicable ? base * employeeRate : 0;
  const employerShare = applicable ? base * employerRate : 0;

  return {
    applicable,
    base: Number(base.toFixed(2)),
    employeeRate,
    employerRate,
    employeeShare: Number(employeeShare.toFixed(2)),
    employerShare: Number(employerShare.toFixed(2)),
    total: Number((employeeShare + employerShare).toFixed(2)),
    isSaudi,
    tierApplied: tier?.name || tier?.label || null,
    warnings: salaryBasis > cap ? [`GOSI salary base capped at ${cap.toLocaleString()} SAR.`] : [],
  };
}
