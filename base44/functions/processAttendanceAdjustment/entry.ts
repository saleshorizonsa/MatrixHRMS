import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { requestId, action, reviewComments } = body;

    if (!requestId || !action) {
      return Response.json({ error: 'requestId and action are required' }, { status: 400 });
    }
    if (!['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'action must be approve or reject' }, { status: 400 });
    }

    // Only admin or manager can approve/reject
    if (!['admin', 'manager'].includes(user.role)) {
      return Response.json({ error: 'Forbidden: Only managers or admins can approve adjustments' }, { status: 403 });
    }

    const adjustmentRequest = await base44.asServiceRole.entities.AttendanceAdjustmentRequest.get(requestId);
    if (!adjustmentRequest) {
      return Response.json({ error: 'Adjustment request not found' }, { status: 404 });
    }
    if (adjustmentRequest.status !== 'pending') {
      return Response.json({ error: 'Request has already been reviewed' }, { status: 400 });
    }

    const today = new Date().toISOString().slice(0, 10);

    if (action === 'reject') {
      await base44.asServiceRole.entities.AttendanceAdjustmentRequest.update(requestId, {
        status: 'rejected',
        reviewed_by: user.email,
        review_date: today,
        review_comments: reviewComments || '',
      });
      return Response.json({ success: true, action: 'rejected' });
    }

    // Approve: update the actual attendance record
    const updateData = {};
    if (adjustmentRequest.requested_clock_in) updateData.clock_in = adjustmentRequest.requested_clock_in;
    if (adjustmentRequest.requested_clock_out) updateData.clock_out = adjustmentRequest.requested_clock_out;
    if (adjustmentRequest.requested_status) updateData.status = adjustmentRequest.requested_status;
    if (adjustmentRequest.requested_overtime_hours != null) updateData.overtime_hours = adjustmentRequest.requested_overtime_hours;
    updateData.is_approved = true;
    updateData.approved_by = user.email;
    updateData.notes = `Adjusted by ${user.email} on ${today}. Reason: ${adjustmentRequest.reason}`;

    // Calculate actual hours if both times provided
    if (updateData.clock_in && updateData.clock_out) {
      const [inH, inM] = updateData.clock_in.split(':').map(Number);
      const [outH, outM] = updateData.clock_out.split(':').map(Number);
      const totalMins = (outH * 60 + outM) - (inH * 60 + inM);
      if (totalMins > 0) {
        updateData.actual_hours = parseFloat((totalMins / 60).toFixed(2));
      }
    }

    if (adjustmentRequest.attendance_id) {
      await base44.asServiceRole.entities.Attendance.update(adjustmentRequest.attendance_id, updateData);
    } else {
      // Create new attendance record
      await base44.asServiceRole.entities.Attendance.create({
        employee_id: adjustmentRequest.employee_id,
        date: adjustmentRequest.date,
        ...updateData,
      });
    }

    await base44.asServiceRole.entities.AttendanceAdjustmentRequest.update(requestId, {
      status: 'approved',
      reviewed_by: user.email,
      review_date: today,
      review_comments: reviewComments || '',
    });

    return Response.json({ success: true, action: 'approved' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});