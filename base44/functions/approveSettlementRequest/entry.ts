import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { request_id, approver_role, action, comments } = await req.json();

    if (!request_id || !approver_role || !action) {
      return Response.json({ error: 'Missing required parameters' }, { status: 400 });
    }

    // Get the settlement request
    const requests = await base44.asServiceRole.entities.VacationSettlementRequest.filter({ id: request_id });
    if (!requests || requests.length === 0) {
      return Response.json({ error: 'Settlement request not found' }, { status: 404 });
    }

    const settlementRequest = requests[0];

    // Handle rejection
    if (action === 'reject') {
      await base44.asServiceRole.entities.VacationSettlementRequest.update(request_id, {
        status: 'rejected',
        rejected_by: user.email,
        rejection_date: new Date().toISOString().split('T')[0],
        rejection_reason: comments || 'No reason provided'
      });

      return Response.json({
        success: true,
        message: 'Settlement request rejected'
      });
    }

    // Handle approval based on role
    if (approver_role === 'supervisor' && settlementRequest.status === 'pending_supervisor') {
      await base44.asServiceRole.entities.VacationSettlementRequest.update(request_id, {
        status: 'pending_manager',
        supervisor_approved_by: user.email,
        supervisor_approval_date: new Date().toISOString().split('T')[0],
        supervisor_comments: comments || ''
      });

      // Notify HR Managers
      await base44.asServiceRole.functions.invoke('sendNotification', {
        recipient_role: 'hr_manager',
        title: 'Settlement Request Pending Manager Approval',
        message: `Settlement request for ${settlementRequest.calculation_result.employee_name} has been approved by supervisor and requires manager approval.`,
        link: `/Approvals?tab=settlements&id=${request_id}`
      });

      return Response.json({
        success: true,
        message: 'Approved by supervisor. Now pending manager approval.'
      });
    }

    if (approver_role === 'manager' && settlementRequest.status === 'pending_manager') {
      await base44.asServiceRole.entities.VacationSettlementRequest.update(request_id, {
        status: 'approved',
        manager_approved_by: user.email,
        manager_approval_date: new Date().toISOString().split('T')[0],
        manager_comments: comments || ''
      });

      // Generate PDF
      const pdfResponse = await base44.asServiceRole.functions.invoke('calculateVacationSettlement', {
        employee_id: settlementRequest.employee_id,
        settlement_type: settlementRequest.settlement_type,
        leave_request_id: settlementRequest.leave_request_id,
        termination_reason: settlementRequest.termination_reason,
        termination_date: settlementRequest.termination_date,
        vacation_start_date: settlementRequest.vacation_start_date,
        vacation_end_date: settlementRequest.vacation_end_date,
        vacation_days: settlementRequest.vacation_days,
        partial_month_days: settlementRequest.partial_month_days,
        overtime_hours: settlementRequest.overtime_hours,
        other_amount: settlementRequest.other_amount,
        other_description: settlementRequest.other_description,
        generate_pdf: true
      });

      // Upload PDF and store URL
      const pdfBlob = new Blob([pdfResponse.data], { type: 'application/pdf' });
      const pdfFile = new File([pdfBlob], `settlement_${request_id}.pdf`, { type: 'application/pdf' });
      
      const uploadResult = await base44.asServiceRole.integrations.Core.UploadFile({ file: pdfFile });

      await base44.asServiceRole.entities.VacationSettlementRequest.update(request_id, {
        pdf_url: uploadResult.file_url
      });

      // Notify requester
      await base44.asServiceRole.functions.invoke('sendNotification', {
        recipient_email: settlementRequest.requested_by,
        title: 'Settlement Request Approved',
        message: `Settlement request for ${settlementRequest.calculation_result.employee_name} has been fully approved. PDF is ready.`,
        link: `/Approvals?tab=settlements&id=${request_id}`
      });

      return Response.json({
        success: true,
        message: 'Settlement fully approved. PDF generated.',
        pdf_url: uploadResult.file_url
      });
    }

    return Response.json({ error: 'Invalid approval state or role' }, { status: 400 });

  } catch (error) {
    console.error('Error approving settlement request:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});