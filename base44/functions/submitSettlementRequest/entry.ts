import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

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
      partial_month_days, overtime_hours, other_amount, other_description
    } = await req.json();

    if (!employee_id || !settlement_type) {
      return Response.json({ error: 'Missing required parameters' }, { status: 400 });
    }

    // Call calculate function to get the calculation result (without PDF)
    const calculationResponse = await base44.functions.invoke('calculateVacationSettlement', {
      employee_id, settlement_type, leave_request_id, termination_reason, termination_date,
      vacation_start_date, vacation_end_date, vacation_days,
      partial_month_days, overtime_hours, other_amount, other_description,
      generate_pdf: false
    });

    if (!calculationResponse.data) {
      return Response.json({ error: 'Failed to calculate settlement' }, { status: 500 });
    }

    // Create settlement request record
    const settlementRequest = await base44.asServiceRole.entities.VacationSettlementRequest.create({
      employee_id,
      requested_by: user.email,
      settlement_type,
      leave_request_id,
      termination_reason,
      termination_date,
      vacation_start_date,
      vacation_end_date,
      vacation_days: vacation_days || 0,
      partial_month_days: partial_month_days || 0,
      overtime_hours: overtime_hours || 0,
      other_amount: other_amount || 0,
      other_description,
      calculation_result: calculationResponse.data,
      status: 'pending_supervisor'
    });

    // Send notification to HR Supervisors
    await base44.asServiceRole.functions.invoke('sendNotification', {
      recipient_role: 'hr_supervisor',
      title: 'New Vacation Settlement Request',
      message: `A new vacation settlement request has been submitted for ${calculationResponse.data.employee_name}. Amount: ${calculationResponse.data.settlement_amount} SAR`,
      link: `/Approvals?tab=settlements&id=${settlementRequest.id}`
    });

    return Response.json({
      success: true,
      request_id: settlementRequest.id,
      message: 'Settlement request submitted for approval'
    });

  } catch (error) {
    console.error('Error submitting settlement request:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});