import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin-only function
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayDate = yesterday.toISOString().split('T')[0];

    // Get all attendance records from yesterday with clock_in but no clock_out
    const attendances = await base44.asServiceRole.entities.Attendance.list();
    const forgottenPunchOuts = attendances.filter(a => 
      a.date === yesterdayDate && 
      a.clock_in && 
      !a.clock_out &&
      a.status !== 'forgot_punch_out'
    );

    let processedCount = 0;

    for (const attendance of forgottenPunchOuts) {
      // Get the shift to determine when they should have clocked out
      const shifts = await base44.asServiceRole.entities.Shift.filter({ id: attendance.shift_id });
      
      if (shifts.length > 0) {
        const shift = shifts[0];
        const gracePeriodOut = shift.grace_period_out ?? 0;
        
        // Convert shift end time to minutes
        const [endHours, endMinutes] = shift.end_time.split(':').map(Number);
        const shiftEndMinutes = endHours * 60 + endMinutes + gracePeriodOut;
        
        // Check if enough time has passed (shift end time + grace period)
        const yesterdayShiftEnd = new Date(yesterday);
        yesterdayShiftEnd.setHours(Math.floor(shiftEndMinutes / 60), shiftEndMinutes % 60, 0, 0);
        
        // Only mark as forgot_punch_out if we're past the shift end + grace period
        if (now > yesterdayShiftEnd) {
          await base44.asServiceRole.entities.Attendance.update(attendance.id, {
            status: 'forgot_punch_out',
            actual_hours: 0,
            overtime_hours: 0,
            notes: `Auto-marked as forgot punch out on ${now.toISOString()}`
          });
          processedCount++;
        }
      }
    }

    return Response.json({ 
      success: true, 
      message: `Processed ${processedCount} forgotten punch-outs`,
      processedCount 
    });

  } catch (error) {
    console.error('Auto clock-out error:', error);
    return Response.json({ 
      error: error.message || 'Failed to process auto clock-out' 
    }, { status: 500 });
  }
});