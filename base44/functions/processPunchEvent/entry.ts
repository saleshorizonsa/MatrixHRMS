import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { punch_type, location, notes } = await req.json();

    // Get employee record
    const employees = await base44.entities.Employee.filter({ email: user.email });
    if (!employees.length) {
      return Response.json({ error: 'Employee record not found' }, { status: 404 });
    }
    const employee = employees[0];

    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const currentTime = now.toTimeString().split(' ')[0]; // HH:MM:SS

    // Get today's shift assignment
    const shiftAssignments = await base44.entities.ShiftAssignment.filter({
      employee_id: employee.id,
      status: 'active'
    });

    let assignedShift = null;
    for (const assignment of shiftAssignments) {
      const startDate = new Date(assignment.start_date);
      const endDate = assignment.end_date ? new Date(assignment.end_date) : null;
      const todayDate = new Date(today);
      
      if (todayDate >= startDate && (!endDate || todayDate <= endDate)) {
        const shifts = await base44.entities.Shift.filter({ id: assignment.shift_id });
        if (shifts.length) {
          assignedShift = shifts[0];
          break;
        }
      }
    }

    if (!assignedShift) {
      return Response.json({ 
        error: 'No active shift assigned for today',
        canPunch: false 
      }, { status: 400 });
    }

    // Validate punch time is within shift hours (with grace periods)
    const shiftStart = assignedShift.start_time; // HH:MM format
    const shiftEnd = assignedShift.end_time;
    const gracePeriodIn = assignedShift.grace_period_in ?? 0; // minutes
    const gracePeriodOut = assignedShift.grace_period_out ?? 0;

    // Convert to minutes for comparison
    const timeToMinutes = (time) => {
      const [hours, minutes] = time.split(':').map(Number);
      return hours * 60 + minutes;
    };

    const currentMinutes = timeToMinutes(currentTime);
    const shiftStartMinutes = timeToMinutes(shiftStart);
    const shiftEndMinutes = timeToMinutes(shiftEnd);

    // Allow punching from (shift_start - grace_in) to (shift_end + grace_out)
    const allowedStartMinutes = shiftStartMinutes - gracePeriodIn;
    const allowedEndMinutes = shiftEndMinutes + gracePeriodOut;

    // Only validate that clock_in is not too early and clock_out is not too late
    // Breaks can happen anytime during the shift
    if (punch_type === 'clock_in' && currentMinutes < allowedStartMinutes) {
      return Response.json({ 
        error: `Cannot clock in before ${shiftStart} (${gracePeriodIn} min grace period)`,
        canPunch: false,
        shift: {
          name: assignedShift.shift_name,
          start_time: assignedShift.start_time,
          end_time: assignedShift.end_time
        }
      }, { status: 400 });
    }

    if (punch_type === 'clock_out' && currentMinutes > allowedEndMinutes) {
      return Response.json({ 
        error: `Cannot clock out after ${shiftEnd} (${gracePeriodOut} min grace period)`,
        canPunch: false,
        shift: {
          name: assignedShift.shift_name,
          start_time: assignedShift.start_time,
          end_time: assignedShift.end_time
        }
      }, { status: 400 });
    }

    // Get today's punch events
    const todayPunches = await base44.entities.PunchEvent.filter({
      employee_id: employee.id,
      date: today
    });

    // Determine current state based on punch counts for sequence validation
    const clockInCount = todayPunches.filter(p => p.punch_type === 'clock_in').length;
    const clockOutCount = todayPunches.filter(p => p.punch_type === 'clock_out').length;
    const breakStartCount = todayPunches.filter(p => p.punch_type === 'break_start').length;
    const breakEndCount = todayPunches.filter(p => p.punch_type === 'break_end').length;

    const isCurrentlyClockedIn = clockInCount > clockOutCount;
    const isCurrentlyOnBreak = breakStartCount > breakEndCount && isCurrentlyClockedIn;

    // Validate punch sequence
    if (punch_type === 'clock_in' && isCurrentlyClockedIn) {
      return Response.json({ error: 'Already clocked in. Clock out first to clock in again.' }, { status: 400 });
    }
    if (punch_type === 'clock_out' && !isCurrentlyClockedIn) {
      return Response.json({ error: 'Cannot clock out without clocking in first.' }, { status: 400 });
    }
    if (punch_type === 'break_start' && (!isCurrentlyClockedIn || isCurrentlyOnBreak)) {
      return Response.json({ error: 'Must be clocked in and not on break to start a break.' }, { status: 400 });
    }
    if (punch_type === 'break_end' && !isCurrentlyOnBreak) {
      return Response.json({ error: 'Cannot end break if not currently on one.' }, { status: 400 });
    }

    // Create punch event
    const punchEvent = await base44.entities.PunchEvent.create({
      employee_id: employee.id,
      date: today,
      timestamp: now.toISOString(),
      punch_type,
      shift_id: assignedShift.id,
      location: location || null,
      ip_address: req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown',
      notes: notes || null
    });

    // Update or create attendance record
    let attendance = await base44.entities.Attendance.filter({
      employee_id: employee.id,
      date: today
    });

    if (attendance.length === 0) {
      // Create new attendance record
      await base44.asServiceRole.entities.Attendance.create({
        employee_id: employee.id,
        shift_id: assignedShift.id,
        date: today,
        clock_in: punch_type === 'clock_in' ? currentTime : null,
        scheduled_hours: assignedShift.working_hours || 8,
        status: 'present'
      });
    } else {
      // Update existing attendance
      const attendanceRecord = attendance[0];
      const updates = {};

      if (punch_type === 'clock_in' && !attendanceRecord.clock_in) {
        updates.clock_in = currentTime;
      }
      if (punch_type === 'clock_out') {
        updates.clock_out = currentTime;
        
        // Calculate total worked hours from all punch events
        const allPunches = [...todayPunches, punchEvent].sort((a, b) => 
          new Date(a.timestamp) - new Date(b.timestamp)
        );
        
        let totalWorkedMinutes = 0;
        let currentClockIn = null;
        let totalBreakMinutes = 0;
        let currentBreakStart = null;
        
        for (const punch of allPunches) {
          const punchMinutes = timeToMinutes(new Date(punch.timestamp).toTimeString().split(' ')[0]);
          
          if (punch.punch_type === 'clock_in') {
            currentClockIn = punchMinutes;
          } else if (punch.punch_type === 'clock_out' && currentClockIn !== null) {
            totalWorkedMinutes += (punchMinutes - currentClockIn);
            currentClockIn = null;
          } else if (punch.punch_type === 'break_start') {
            currentBreakStart = punchMinutes;
          } else if (punch.punch_type === 'break_end' && currentBreakStart !== null) {
            totalBreakMinutes += (punchMinutes - currentBreakStart);
            currentBreakStart = null;
          }
        }
        
        // Subtract break time from worked time
        const netWorkedMinutes = totalWorkedMinutes - totalBreakMinutes;
        updates.actual_hours = (netWorkedMinutes / 60).toFixed(2);
        updates.actual_break_duration = totalBreakMinutes;
      }

      if (Object.keys(updates).length > 0) {
        await base44.asServiceRole.entities.Attendance.update(attendanceRecord.id, updates);
      }
    }

    return Response.json({ 
      success: true, 
      punchEvent,
      shift: {
        name: assignedShift.shift_name,
        start_time: assignedShift.start_time,
        end_time: assignedShift.end_time
      }
    });

  } catch (error) {
    console.error('Punch event error:', error);
    return Response.json({ 
      error: error.message || 'Failed to process punch event' 
    }, { status: 500 });
  }
});