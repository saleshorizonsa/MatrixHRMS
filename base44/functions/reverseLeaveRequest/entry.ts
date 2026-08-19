import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Only HR (admin) can reverse leave requests
    if (user.role !== 'admin') {
      return Response.json({ error: 'Only HR can reverse leave requests' }, { status: 403 });
    }

    const { leaveRequestId, reason } = await req.json();

    if (!leaveRequestId) {
      return Response.json({ error: 'leaveRequestId is required' }, { status: 400 });
    }

    if (!reason || !reason.trim()) {
      return Response.json({ error: 'Reversal reason is required' }, { status: 400 });
    }

    // Fetch the leave request
    const leaveRequests = await base44.asServiceRole.entities.LeaveRequest.filter({ id: leaveRequestId });
    if (leaveRequests.length === 0) {
      return Response.json({ error: 'Leave request not found' }, { status: 404 });
    }

    const leaveRequest = leaveRequests[0];

    // Only approved leaves can be reversed
    if (leaveRequest.status !== 'approved') {
      return Response.json({ error: 'Only approved leave requests can be reversed' }, { status: 400 });
    }

    const today = new Date().toISOString().split('T')[0];
    const oldStatus = leaveRequest.status;

    // 1. Update the leave request status to reversed
    await base44.asServiceRole.entities.LeaveRequest.update(leaveRequestId, {
      status: 'reversed',
      reversed_by: user.email,
      reversal_date: today,
      reversal_reason: reason.trim()
    });

    // 2. Restore leave balance — decrement used, increment remaining
    const balances = await base44.asServiceRole.entities.LeaveBalance.filter({
      employee_id: leaveRequest.employee_id,
      leave_type: leaveRequest.leave_type
    });

    let matchingBalances;
    if (leaveRequest.deduct_from_year && leaveRequest.deduct_from_year !== 'auto') {
      matchingBalances = balances.filter(b => b.year === parseInt(leaveRequest.deduct_from_year));
    } else {
      matchingBalances = balances.sort((a, b) => a.year - b.year);
    }

    let remainingDays = leaveRequest.total_days;
    for (const balance of matchingBalances) {
      if (remainingDays <= 0) break;

      const daysToRestore = Math.min(remainingDays, balance.used || 0);
      if (daysToRestore > 0) {
        await base44.asServiceRole.entities.LeaveBalance.update(balance.id, {
          used: (balance.used || 0) - daysToRestore,
          remaining: (balance.remaining || 0) + daysToRestore
        });
      }
      remainingDays -= daysToRestore;
    }

    // 3. Update attendance records marked as on_leave for the leave period
    const startDate = new Date(leaveRequest.start_date);
    const endDate = new Date(leaveRequest.end_date);

    const attendanceRecords = await base44.asServiceRole.entities.Attendance.filter({
      employee_id: leaveRequest.employee_id
    });

    const leaveAttendance = attendanceRecords.filter(a => {
      if (!a.date) return false;
      const recDate = new Date(a.date);
      return recDate >= startDate && recDate <= endDate && a.status === 'on_leave';
    });

    for (const attendance of leaveAttendance) {
      await base44.asServiceRole.entities.Attendance.update(attendance.id, {
        status: 'present',
        notes: `Reversed from on_leave — leave request ${leaveRequestId} reversed by HR on ${today}. Reason: ${reason.trim()}`
      });
    }

    // 4. Log to ChangeLog for audit trail
    await base44.asServiceRole.entities.ChangeLog.create({
      entity_name: 'LeaveRequest',
      entity_id: leaveRequestId,
      change_type: 'update',
      changed_by_email: user.email,
      changed_by_name: user.full_name || user.email,
      old_values: JSON.stringify({ status: oldStatus }),
      new_values: JSON.stringify({
        status: 'reversed',
        reversed_by: user.email,
        reversal_date: today,
        reversal_reason: reason.trim()
      }),
      summary: `Leave request reversed for employee ${leaveRequest.employee_id} (${leaveRequest.leave_type}, ${leaveRequest.total_days} days). Balance restored, ${leaveAttendance.length} attendance record(s) updated.`,
      notes: `Reversal reason: ${reason.trim()}`
    });

    // 5. Notify the employee
    const employees = await base44.asServiceRole.entities.Employee.filter({ id: leaveRequest.employee_id });
    const employee = employees[0];

    if (employee && employee.email) {
      try {
        await base44.integrations.Core.SendEmail({
          to: employee.email,
          subject: 'Leave Request Reversed',
          body: `Dear ${employee.first_name},\n\nYour leave request from ${leaveRequest.start_date} to ${leaveRequest.end_date} (${leaveRequest.total_days} days) has been reversed by HR.\n\nReason: ${reason.trim()}\n\nYour leave balance has been restored accordingly.\n\nRegards,\nHR Team`
        });
      } catch (e) {
        // Email failure should not block the reversal
      }
    }

    return Response.json({
      success: true,
      message: 'Leave request reversed successfully. Balance restored and attendance updated.',
      attendanceRecordsUpdated: leaveAttendance.length
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}