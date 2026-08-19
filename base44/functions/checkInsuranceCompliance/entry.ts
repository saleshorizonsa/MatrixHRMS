import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { company_filter, department_filter } = body;

    // Fetch all employees and their insurance policies (service role for full visibility)
    const employees = await base44.asServiceRole.entities.Employee.list();
    const allPolicies = await base44.asServiceRole.entities.Insurance.list();
    const dependents = await base44.asServiceRole.entities.Dependent.list();

    // Apply company/department filters if provided
    const filteredEmployees = employees.filter(emp => {
      if (company_filter && emp.company_id !== company_filter) return false;
      if (department_filter && emp.department !== department_filter) return false;
      return emp.status === 'active';
    });

    const today = new Date().toISOString().slice(0, 10);
    const MANDATORY_TYPES = ['health', 'medical'];

    const complianceResults = [];
    let compliantCount = 0;
    let nonCompliantCount = 0;
    let expiringCount = 0;

    for (const emp of filteredEmployees) {
      const empPolicies = allPolicies.filter(p => p.employee_id === emp.id);
      const empDependents = dependents.filter(d => d.employee_id === emp.id);

      // Check for mandatory health/medical insurance
      const hasHealth = empPolicies.some(p =>
        MANDATORY_TYPES.includes(p.insurance_type) &&
        p.status === 'active' &&
        (!p.expiry_date || p.expiry_date >= today)
      );

      // Check for expiring policies (within 60 days)
      const expiringPolicies = empPolicies.filter(p => {
        if (!p.expiry_date || p.status !== 'active') return false;
        const daysToExpiry = Math.ceil((new Date(p.expiry_date) - new Date(today)) / (1000 * 60 * 60 * 24));
        return daysToExpiry <= 60 && daysToExpiry >= 0;
      });

      // Check for dependents without coverage
      const dependentsWithCoverage = empDependents.filter(dep =>
        empPolicies.some(p => p.beneficiaries?.includes(dep.full_name))
      );
      const uncoveredDependents = empDependents.filter(dep =>
        !empPolicies.some(p => p.beneficiaries?.includes(dep.full_name))
      );

      const isCompliant = hasHealth && expiringPolicies.length === 0;

      if (isCompliant) {
        compliantCount++;
      } else {
        nonCompliantCount++;
      }

      if (expiringPolicies.length > 0) expiringCount++;

      // Only include non-compliant or at-risk employees in the detailed results
      if (!isCompliant || uncoveredDependents.length > 0) {
        const issues = [];
        if (!hasHealth) issues.push('missing_mandatory_health');
        if (expiringPolicies.length > 0) issues.push('policy_expiring');
        if (uncoveredDependents.length > 0) issues.push('uncovered_dependents');

        complianceResults.push({
          employee: {
            id: emp.id,
            employee_id: emp.employee_id,
            first_name: emp.first_name,
            last_name: emp.last_name,
            department: emp.department,
            job_title: emp.job_title,
            hire_date: emp.hire_date,
            company_id: emp.company_id
          },
          issues,
          active_policies: empPolicies.filter(p => p.status === 'active').length,
          total_policies: empPolicies.length,
          expiring_policies: expiringPolicies.map(p => ({
            id: p.id,
            type: p.insurance_type,
            provider: p.provider_name,
            expiry_date: p.expiry_date,
            days_to_expiry: p.expiry_date
              ? Math.ceil((new Date(p.expiry_date) - new Date(today)) / (1000 * 60 * 60 * 24))
              : null
          })),
          uncovered_dependents: uncoveredDependents.map(d => ({
            id: d.id,
            full_name: d.full_name,
            relationship: d.relationship
          })),
          dependent_count: empDependents.length,
          is_compliant: isCompliant && uncoveredDependents.length === 0
        });
      }
    }

    return Response.json({
      summary: {
        total_employees_checked: filteredEmployees.length,
        compliant: compliantCount,
        non_compliant: nonCompliantCount,
        expiring_soon: expiringCount,
        compliance_rate: filteredEmployees.length > 0
          ? Math.round((compliantCount / filteredEmployees.length) * 100)
          : 0
      },
      flagged_employees: complianceResults,
      checked_at: new Date().toISOString()
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});