import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.1';
import { calculateEOSB } from '../_shared/saudiLaborCalculations.js';
import { MATRIX_CONFIG } from '../_shared/matrixConfig.js';

const TERMINATION_TYPE_MAP = {
  resignation: 'resignation',
  termination: 'termination',
  // Article 80 dismissal: NO end-of-service award. Previously mapped to
  // 'terminationWithCause', which the engine treated as a full award.
  termination_with_cause: 'terminationForCause',
  termination_without_cause: 'terminationWithoutCause',
  contract_end: 'contractEnd',
  retirement: 'retirement',
  death: 'death',
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { 
      employee_id, settlement_type, leave_request_id, termination_reason, termination_date, 
      vacation_start_date, vacation_end_date, vacation_days,
      partial_month_days, overtime_hours, other_amount, other_description,
      deductions,
      // Article 87 exceptions - restore the full award on resignation
      force_majeure, female_marriage_exception, female_childbirth_exception,
      // Article 80 dismissal - required whenever termination_reason is
      // termination_with_cause. The engine refuses to produce a nil award
      // without both of these.
      article80_grounds, article80_note,
      generate_pdf
    } = await req.json();

    if (!employee_id || !settlement_type) {
      return Response.json({ error: 'Missing required parameters' }, { status: 400 });
    }

    // Validate required parameters based on settlement type
    if (settlement_type === 'advance' && !leave_request_id) {
      return Response.json({ error: 'leave_request_id is required for advance settlement' }, { status: 400 });
    }
    if (settlement_type === 'eosb' && (!termination_reason || !termination_date)) {
      return Response.json({ error: 'termination_reason and termination_date are required for EOSB' }, { status: 400 });
    }

    // Fetch employee details
    const employees = await base44.entities.Employee.filter({ id: employee_id });
    if (!employees || employees.length === 0) {
      return Response.json({ error: 'Employee not found' }, { status: 404 });
    }
    const employee = employees[0];

    // Fetch current salary structure
    const salaryStructures = await base44.asServiceRole.entities.SalaryStructure.filter(
      { employee_id, status: 'active' },
      '-effective_from',
      1
    );

    let basic_salary = employee.basic_salary || 0;
    let housing_allowance = employee.housing_allowance || 0;
    let transport_allowance = employee.transport_allowance || 0;

    if (salaryStructures && salaryStructures.length > 0) {
      const salaryStructure = salaryStructures[0];
      basic_salary = salaryStructure.basic_salary || basic_salary;
      housing_allowance = salaryStructure.housing_allowance || housing_allowance;
      transport_allowance = salaryStructure.transport_allowance || transport_allowance;
    }

    // Calculate daily rate (based on 30-day month)
    const daily_rate = (basic_salary + housing_allowance + transport_allowance) / 30;
    // Overtime calculation uses ONLY basic salary (Saudi Labor Law)
    const overtime_hourly_rate = (basic_salary / 30) / 8; // Basic salary only, 8-hour workday
    const overtime_rate = overtime_hourly_rate * 1.5; // 1.5x for overtime

    // Initialize result object
    let result = {
      employee_id,
      employee_name: `${employee.first_name} ${employee.last_name}`,
      employee_number: employee.employee_id,
      department: employee.department,
      settlement_type,
      basic_salary,
      housing_allowance,
      transport_allowance,
      daily_rate: daily_rate.toFixed(2),
      settlement_amount: 0,
      settlement_details: {},
      calculated_date: new Date().toISOString(),
      breakdown: {
        vacation_salary: 0,
        vacation_days: 0,
        vacation_period: '',
        partial_month_salary: 0,
        partial_month_days: 0,
        overtime_pay: 0,
        overtime_hours: 0,
        other_amount: 0,
        other_description: '',
        deductions_amount: 0,
        deductions_description: ''
      }
    };

    // Calculate detailed components
    let totalAmount = 0;

    // Vacation salary calculation
    if (vacation_days > 0) {
      result.breakdown.vacation_salary = vacation_days * daily_rate;
      result.breakdown.vacation_days = vacation_days;
      if (vacation_start_date && vacation_end_date) {
        result.breakdown.vacation_period = `${vacation_start_date} to ${vacation_end_date}`;
      }
      totalAmount += result.breakdown.vacation_salary;
    }

    // Partial month salary calculation
    if (partial_month_days > 0) {
      result.breakdown.partial_month_salary = partial_month_days * daily_rate;
      result.breakdown.partial_month_days = partial_month_days;
      totalAmount += result.breakdown.partial_month_salary;
    }

    // Overtime calculation
    if (overtime_hours > 0) {
      result.breakdown.overtime_pay = overtime_hours * overtime_rate;
      result.breakdown.overtime_hours = overtime_hours;
      totalAmount += result.breakdown.overtime_pay;
    }

    // Other amount
    if (other_amount > 0) {
      result.breakdown.other_amount = other_amount;
      result.breakdown.other_description = other_description || 'Additional payment';
      totalAmount += other_amount;
    }

    // Deductions
    const deductionsArray = deductions || [];
    const totalDeductions = deductionsArray.reduce((sum, d) => sum + (parseFloat(d.amount) || 0), 0);
    if (totalDeductions > 0) {
      result.breakdown.deductions = deductionsArray.map(d => ({
        amount: parseFloat(d.amount) || 0,
        description: d.description || 'Deduction'
      }));
    }

    if (settlement_type === 'unused') {
      // Calculate unused vacation payout (fallback if no detailed components)
      if (totalAmount === 0) {
        const currentYear = new Date().getFullYear();
        const leaveBalances = await base44.asServiceRole.entities.LeaveBalance.filter({
          employee_id,
          leave_type: 'annual',
          year: currentYear
        });

        if (leaveBalances && leaveBalances.length > 0) {
          result.settlement_days = leaveBalances[0].remaining || 0;
          result.settlement_details = {
            type: 'Unused Vacation Payout',
            year: currentYear,
            balance_id: leaveBalances[0].id
          };
          result.breakdown.vacation_days = result.settlement_days;
          result.breakdown.vacation_salary = result.settlement_days * daily_rate;
          totalAmount = result.breakdown.vacation_salary;
        }
      } else {
        result.settlement_days = vacation_days;
        result.settlement_details = {
          type: 'Detailed Vacation Settlement',
          components: 'vacation, partial month, overtime, others'
        };
      }
      result.gross_settlement = totalAmount.toFixed(2);
      result.settlement_amount = (totalAmount - totalDeductions).toFixed(2);
    } else if (settlement_type === 'advance' && leave_request_id) {
      // Calculate advance for approved leave
      const leaveRequests = await base44.asServiceRole.entities.LeaveRequest.filter({
        id: leave_request_id,
        employee_id,
        status: 'approved'
      });

      if (leaveRequests && leaveRequests.length > 0) {
        const leaveRequest = leaveRequests[0];
        result.settlement_days = leaveRequest.total_days || 0;
        result.settlement_details = {
          type: 'Vacation Advance',
          leave_request_id,
          start_date: leaveRequest.start_date,
          end_date: leaveRequest.end_date
        };
        // Always ensure vacation days from leave request are in breakdown
        if (result.breakdown.vacation_days === 0) {
          result.breakdown.vacation_days = result.settlement_days;
          result.breakdown.vacation_salary = result.settlement_days * daily_rate;
          totalAmount += result.breakdown.vacation_salary;
        }
        result.gross_settlement = totalAmount.toFixed(2);
        result.settlement_amount = (totalAmount - totalDeductions).toFixed(2);
      } else {
        return Response.json({ error: 'Approved leave request not found' }, { status: 404 });
      }
    } else if (settlement_type === 'eosb') {
      const terminationType = TERMINATION_TYPE_MAP[termination_reason];
      if (!terminationType) {
        return Response.json({
          error: `Unrecognised termination_reason "${termination_reason}". ` +
                 `Expected one of: ${Object.keys(TERMINATION_TYPE_MAP).join(', ')}`
        }, { status: 400 });
      }

      // The engine throws rather than silently returning nil when an Article 80
      // dismissal arrives without recorded grounds and a note. Surface that as a
      // 400 the caller can act on, not a 500.
      let eosb;
      try {
        eosb = calculateEOSB(
        {
          ...employee,
          basic_salary,
          housing_allowance,
          transport_allowance,
        },
        {
          terminationDate: termination_date,
          terminationType,
          deductions: totalDeductions,
          article87: {
            forceMajeure: !!force_majeure,
            femaleMarriageWithinSixMonths: !!female_marriage_exception,
            femaleChildbirthWithinThreeMonths: !!female_childbirth_exception,
          },
          article80: {
            grounds: article80_grounds,
            note: article80_note,
          },
        },
        MATRIX_CONFIG
        );
      } catch (eosbError) {
        return Response.json({
          error: eosbError.message,
          code: 'ARTICLE_80_GROUNDS_REQUIRED',
        }, { status: 400 });
      }

      result.settlement_days = null;
      result.settlement_details = {
        type: 'End of Service Benefit',
        termination_reason,
        termination_date,
        hire_date: employee.hire_date,
        years_of_service: eosb.service.years,
        months_of_service: eosb.service.months,
        days_of_service: eosb.service.days,
        fractional_years: eosb.service.fractionalYears,
        calculation_base: eosb.wage.monthly.toFixed(2),
        wage_components: eosb.wage.components,
        full_award: eosb.fullAward.total.toFixed(2),
        reduction_factor: eosb.reduction.fraction,
        reduction_basis: eosb.reduction.basis,
        eosb_0_to_5: eosb.fullAward.firstBandAmount.toFixed(2),
        eosb_5_to_10: eosb.fullAward.secondBandAmount.toFixed(2),
        eosb_above_10: '0.00',
        explanation: eosb.explanation,
      };
      result.gross_settlement = eosb.grossAward.toFixed(2);
      result.settlement_amount = eosb.netPayable.toFixed(2);

      await base44.asServiceRole.entities.EOSBRecord.create({
        employee_id,
        calculation_date: new Date().toISOString().split('T')[0],
        termination_type: termination_reason,
        hire_date: employee.hire_date,
        termination_date,
        years_of_service: eosb.service.years,
        months_of_service: eosb.service.months,
        days_of_service: eosb.service.days,
        last_basic_salary: basic_salary,
        include_housing_allowance: true,
        calculation_base: eosb.wage.monthly,
        years_0_to_5: eosb.fullAward.firstBandYears,
        years_5_to_10: Math.min(eosb.fullAward.secondBandYears, 5),
        years_above_10: Math.max(eosb.fullAward.secondBandYears - 5, 0),
        eosb_amount_0_to_5: eosb.fullAward.firstBandAmount,
        eosb_amount_5_to_10: eosb.fullAward.secondBandAmount,
        eosb_amount_above_10: 0,
        total_eosb_amount: eosb.grossAward,
        net_eosb_amount: eosb.netPayable,
        status: 'calculated',
        notes: eosb.explanation.join('\n'),
      });

    } else {
      return Response.json({ error: 'Invalid settlement type' }, { status: 400 });
    }

    // Generate PDF if requested
    if (generate_pdf) {
      const doc = new jsPDF();
      
      // Header
      doc.setFontSize(20);
      doc.setFont(undefined, 'bold');
      doc.text('Vacation Settlement', 105, 20, { align: 'center' });
      
      doc.setFontSize(10);
      doc.setFont(undefined, 'normal');
      doc.text(`Generated: ${new Date().toLocaleDateString()}`, 105, 28, { align: 'center' });

      // Employee Information
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text('Employee Information', 20, 45);
      
      doc.setFontSize(10);
      doc.setFont(undefined, 'normal');
      doc.text(`Name: ${result.employee_name}`, 20, 55);
      doc.text(`Employee ID: ${result.employee_number}`, 20, 62);
      doc.text(`Department: ${result.department || 'N/A'}`, 20, 69);

      // Settlement Details
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text('Settlement Details', 20, 85);
      
      doc.setFontSize(10);
      doc.setFont(undefined, 'normal');
      doc.text(`Settlement Type: ${result.settlement_details.type}`, 20, 95);
      
      if (result.settlement_type !== 'eosb') {
        doc.text(`Number of Days: ${result.settlement_days !== null ? result.settlement_days : 'N/A'}`, 20, 102);
        if (result.settlement_details.start_date) {
          doc.text(`Leave Period: ${result.settlement_details.start_date} to ${result.settlement_details.end_date}`, 20, 109);
        } else if (result.settlement_details.year) {
          doc.text(`Year: ${result.settlement_details.year}`, 20, 109);
        }
      } else {
        doc.text(`Termination Reason: ${result.settlement_details.termination_reason}`, 20, 102);
        doc.text(`Hire Date: ${result.settlement_details.hire_date}`, 20, 109);
        doc.text(`Termination Date: ${result.settlement_details.termination_date}`, 20, 116);
        doc.text(`Service Period: ${result.settlement_details.years_of_service} Years, ${result.settlement_details.months_of_service} Months, ${result.settlement_details.days_of_service} Days`, 20, 123);
      }

      // Salary Breakdown
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text('Salary Components', 20, 125);
      
      doc.setFontSize(10);
      doc.setFont(undefined, 'normal');
      doc.text(`Basic Salary:`, 20, 135);
      doc.text(`${basic_salary.toFixed(2)} SAR`, 150, 135, { align: 'right' });
      
      doc.text(`Housing Allowance (HRA):`, 20, 142);
      doc.text(`${housing_allowance.toFixed(2)} SAR`, 150, 142, { align: 'right' });
      
      doc.text(`Transport Allowance:`, 20, 149);
      doc.text(`${transport_allowance.toFixed(2)} SAR`, 150, 149, { align: 'right' });
      
      doc.line(20, 153, 150, 153);
      
      doc.setFont(undefined, 'bold');
      doc.text(`Total Monthly:`, 20, 160);
      doc.text(`${(basic_salary + housing_allowance + transport_allowance).toFixed(2)} SAR`, 150, 160, { align: 'right' });

      // Calculation
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text('Calculation', 20, 176);
      
      doc.setFontSize(10);
      doc.setFont(undefined, 'normal');
      doc.text(`Daily Rate (Total Monthly / 30):`, 20, 186);
      doc.text(`${daily_rate.toFixed(2)} SAR`, 150, 186, { align: 'right' });
      
      let yPos = 193;
      
      // Detailed breakdown
      if (result.breakdown.partial_month_salary > 0) {
        doc.text(`Work Day Pay (${result.breakdown.partial_month_days} days):`, 20, yPos);
        doc.text(`${result.breakdown.partial_month_salary.toFixed(2)} SAR`, 150, yPos, { align: 'right' });
        yPos += 7;
      }
      
      if (result.breakdown.vacation_salary > 0) {
        doc.text(`Vacation Pay (${result.breakdown.vacation_days} days):`, 20, yPos);
        doc.text(`${result.breakdown.vacation_salary.toFixed(2)} SAR`, 150, yPos, { align: 'right' });
        yPos += 7;
      }
      
      if (result.breakdown.overtime_pay > 0) {
        doc.text(`Overtime Pay (${result.breakdown.overtime_hours} hrs):`, 20, yPos);
        doc.text(`${result.breakdown.overtime_pay.toFixed(2)} SAR`, 150, yPos, { align: 'right' });
        yPos += 7;
      }
      
      if (result.breakdown.other_amount > 0) {
        doc.text(`Other (${result.breakdown.other_description}):`, 20, yPos);
        doc.text(`${result.breakdown.other_amount.toFixed(2)} SAR`, 150, yPos, { align: 'right' });
        yPos += 7;
      }
      
      doc.line(20, yPos, 150, yPos);
      yPos += 7;
      
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text(`Gross Settlement:`, 20, yPos);
      doc.text(`${result.gross_settlement} SAR`, 150, yPos, { align: 'right' });
      yPos += 10;

      if (result.breakdown.deductions && result.breakdown.deductions.length > 0) {
        doc.setFontSize(10);
        doc.setFont(undefined, 'bold');
        doc.text('Deductions:', 20, yPos);
        yPos += 7;

        doc.setFont(undefined, 'normal');
        result.breakdown.deductions.forEach(deduction => {
          doc.text(`${deduction.description}:`, 25, yPos);
          doc.text(`-${deduction.amount.toFixed(2)} SAR`, 150, yPos, { align: 'right' });
          yPos += 7;
        });

        const totalDeductionsForPDF = result.breakdown.deductions.reduce((sum, d) => sum + d.amount, 0);
        doc.line(20, yPos, 150, yPos);
        yPos += 7;
        doc.setFont(undefined, 'bold');
        doc.text('Total Deductions:', 20, yPos);
        doc.text(`-${totalDeductionsForPDF.toFixed(2)} SAR`, 150, yPos, { align: 'right' });
        yPos += 10;
        doc.setFont(undefined, 'normal');
      }
      
      doc.line(20, yPos, 150, yPos);
      yPos += 10;
      
      doc.setFontSize(14);
      doc.setFont(undefined, 'bold');
      doc.text(`Net Settlement Amount:`, 20, yPos);
      doc.text(`${result.settlement_amount} SAR`, 150, yPos, { align: 'right' });

      // Footer
      doc.setFontSize(8);
      doc.setFont(undefined, 'italic');
      doc.text('This document is computer generated and requires authorized approval.', 105, 280, { align: 'center' });

      const pdfBytes = doc.output('arraybuffer');

      return new Response(pdfBytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename=vacation_settlement_${employee.employee_id}_${Date.now()}.pdf`
        }
      });
    }

    return Response.json(result);

  } catch (error) {
    console.error('Error calculating vacation settlement:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});