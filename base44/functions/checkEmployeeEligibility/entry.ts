import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Allow admins, finance users, and anyone granted LoanManagement page access
    const hasLoanAccess = user.role === 'admin' || user.role === 'finance_user' ||
      (Array.isArray(user.page_access) && user.page_access.includes('LoanManagement'));
    if (!hasLoanAccess) {
        return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { employee_id } = await req.json();

    if (!employee_id) {
      return Response.json({ error: 'employee_id is required' }, { status: 400 });
    }

    // Get employee details
    const employees = await base44.entities.Employee.filter({ id: employee_id });
    if (employees.length === 0) {
      return Response.json({ error: 'Employee not found' }, { status: 404 });
    }
    const employee = employees[0];

    // Get app settings
    const settings = await base44.entities.AppSettings.list();
    const appSettings = settings.length > 0 ? settings[0] : {
      loan_eosb_percentage: 80,
      loan_min_years_service: 5
    };

    // Calculate years of service
    const hireDate = employee.hire_date ? new Date(employee.hire_date) : null;
    const today = new Date();
    const yearsOfService = hireDate ? (today - hireDate) / (1000 * 60 * 60 * 24 * 365.25) : 0;

    // Get ongoing loans
    const ongoingLoans = await base44.entities.LoanRequest.filter({ 
      employee_id: employee_id,
      status: { $in: ['pending', 'approved', 'disbursed'] }
    });

    const totalOngoingLoanBalance = ongoingLoans.reduce((sum, loan) => {
      return sum + (loan.current_balance || loan.approved_amount || loan.amount_requested || 0);
    }, 0);

    // Check loan eligibility
    let loanEligibility = {
      eligible: false,
      reason: '',
      years_of_service: yearsOfService,
      projected_eosb: 0,
      ongoing_loans: ongoingLoans,
      total_ongoing_balance: totalOngoingLoanBalance,
      net_eosb: 0,
      max_amount: 0,
      percentage: appSettings.loan_eosb_percentage
    };

    if (!employee.hire_date) {
      loanEligibility.reason = 'No hire date defined for employee';
    } else if (!employee.basic_salary) {
      loanEligibility.reason = 'No basic salary defined for employee';
    } else if (yearsOfService < appSettings.loan_min_years_service) {
      loanEligibility.reason = `Minimum ${appSettings.loan_min_years_service} years of service required. Current: ${(yearsOfService || 0).toFixed(1)} years`;
    } else {
      // Calculate projected EOSB based on Saudi labor law (assuming resignation after 5 years)
      const basicSalary = employee.basic_salary;
      const housingAllowance = employee.housing_allowance || 0;
      const calculationBase = employee.include_housing_allowance ? basicSalary + housingAllowance : basicSalary;

      let projectedEOSB = 0;

      // For resignation: First 5 years = half month, after 5 = full month
      if (yearsOfService < 5) {
        projectedEOSB = yearsOfService * (calculationBase / 2);
      } else {
        const years0to5 = 5;
        projectedEOSB += years0to5 * (calculationBase / 2);

        if (yearsOfService > 5) {
          const yearsAfter5 = yearsOfService - 5;
          projectedEOSB += yearsAfter5 * calculationBase;
        }
      }

      loanEligibility.projected_eosb = Math.round(projectedEOSB);
      
      // Deduct ongoing loans from EOSB
      const netEOSB = Math.max(0, projectedEOSB - totalOngoingLoanBalance);
      loanEligibility.net_eosb = Math.round(netEOSB);
      
      // Calculate max loan amount based on net EOSB
      loanEligibility.max_amount = Math.round(netEOSB * (appSettings.loan_eosb_percentage / 100));
      
      if (loanEligibility.max_amount <= 0) {
        loanEligibility.eligible = false;
        loanEligibility.reason = `Ongoing loan balance (${totalOngoingLoanBalance.toLocaleString()} SAR) exceeds or equals projected EOSB. No additional loan eligibility available.`;
      } else {
        loanEligibility.eligible = true;
      }
    }

    // Get leave balances and aggregate across all years
    const rawLeaveBalances = await base44.entities.LeaveBalance.filter({ employee_id: employee_id });
    
    const aggregatedLeaveBalances = {};
    for (const balance of rawLeaveBalances) {
      if (!aggregatedLeaveBalances[balance.leave_type]) {
        aggregatedLeaveBalances[balance.leave_type] = {
          leave_type: balance.leave_type,
          balance: 0
        };
      }
      // Sum up the remaining days for each leave type across all years
      aggregatedLeaveBalances[balance.leave_type].balance += (balance.remaining || 0);
    }
    const leaveBalances = Object.values(aggregatedLeaveBalances);

    return Response.json({
      employee: {
        id: employee.id,
        name: `${employee.first_name} ${employee.last_name}`,
        basic_salary: employee.basic_salary,
        hire_date: employee.hire_date,
        department: employee.department,
        job_title: employee.job_title
      },
      loan: loanEligibility,
      leave: leaveBalances,
      settings: {
        loan_eosb_percentage: appSettings.loan_eosb_percentage,
        loan_min_years_service: appSettings.loan_min_years_service
      }
    });

  } catch (error) {
    console.error('Error checking eligibility:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});