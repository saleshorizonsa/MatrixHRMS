import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { employee_id, months } = await req.json();

    if (!employee_id) {
      return Response.json({ error: 'employee_id is required' }, { status: 400 });
    }

    if (!months || months < 1) {
      return Response.json({ error: 'Valid months value is required (minimum 1)' }, { status: 400 });
    }

    // Fetch employee data
    const employee = await base44.entities.Employee.get(employee_id);
    if (!employee) {
      return Response.json({ error: 'Employee not found' }, { status: 404 });
    }

    // Check eligibility
    const eligibilityCheck = checkEligibility(employee);
    
    if (!eligibilityCheck.eligible) {
      return Response.json({
        eligible: false,
        employee_id: employee.id,
        employee_name: `${employee.first_name} ${employee.last_name}`,
        department: employee.department,
        reason: eligibilityCheck.reason,
        details: eligibilityCheck.details
      });
    }

    // Calculate housing allowance (25% of basic salary)
    const basicSalary = parseFloat(employee.basic_salary || 0);
    const monthlyHousingAllowance = basicSalary * 0.25;
    const settlementAmount = monthlyHousingAllowance * months;

    return Response.json({
      eligible: true,
      employee_id: employee.id,
      employee_name: `${employee.first_name} ${employee.last_name}`,
      department: employee.department,
      basic_salary: basicSalary,
      monthly_housing_allowance: monthlyHousingAllowance,
      months: months,
      settlement_amount: parseFloat(settlementAmount.toFixed(2))
    });

  } catch (error) {
    console.error('Error calculating housing allowance settlement:', error);
    return Response.json({ 
      error: 'Failed to calculate settlement',
      details: error.message 
    }, { status: 500 });
  }
});

/**
 * Check if employee is eligible for housing allowance settlement
 */
function checkEligibility(employee) {
  const details = [];
  
  // Check 1: Employee must be active
  if (employee.status !== 'active') {
    return {
      eligible: false,
      reason: 'Employee is not active',
      details: ['Employee status must be "active" to receive housing allowance']
    };
  }

  // Check 2: Employee must have a basic salary
  if (!employee.basic_salary || employee.basic_salary <= 0) {
    return {
      eligible: false,
      reason: 'No basic salary defined for employee',
      details: ['Employee must have a valid basic salary to calculate housing allowance']
    };
  }

  // Check 3: Employee should be a Saudi national or eligible expat
  // (Optional - add based on company policy)
  // For now, we'll assume all employees with basic salary are eligible

  // Check 4: Employment type check (optional - full-time employees typically get housing allowance)
  if (employee.employment_type === 'part_time') {
    details.push('Note: Part-time employees may have different housing allowance policies');
  }

  // Check 5: Ensure employee doesn't already have housing allowance in their salary structure
  // This is a settlement for back-payment or adjustment, not regular monthly allowance
  
  return {
    eligible: true,
    details: details.length > 0 ? details : null
  };
}