import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// This function is triggered by an entity automation when a LeaveRequest is created
// It automatically creates a VacationSettlementRequest for annual leave requests

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();

    const { event, data } = body;

    // Only process create events for annual leave requests
    const leaveRequest = data;

    if (!leaveRequest || leaveRequest.leave_type !== 'annual') {
      return Response.json({ message: 'Not an annual leave request, skipping.' });
    }

    // Check if a VacationSettlementRequest already exists for this leave request
    const existing = await base44.asServiceRole.entities.VacationSettlementRequest.filter({
      leave_request_id: leaveRequest.id
    });

    if (existing && existing.length > 0) {
      return Response.json({ message: 'VacationSettlementRequest already exists for this leave request.' });
    }

    // Determine settlement type based on leave request status
    // 'advance' = employee is going on leave and needs advance pay
    // 'unused' = payout instead of taking the leave
    const settlementType = 'advance';

    // Create a VacationSettlementRequest linked to this leave request
    const settlementRequest = await base44.asServiceRole.entities.VacationSettlementRequest.create({
      employee_id: leaveRequest.employee_id,
      requested_by: leaveRequest.created_by || 'system',
      settlement_type: settlementType,
      leave_request_id: leaveRequest.id,
      vacation_start_date: leaveRequest.start_date,
      vacation_end_date: leaveRequest.end_date,
      vacation_days: leaveRequest.total_days || 0,
      status: 'pending_supervisor',
      deductions: []
    });

    return Response.json({
      message: 'VacationSettlementRequest created automatically.',
      settlement_id: settlementRequest.id
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});