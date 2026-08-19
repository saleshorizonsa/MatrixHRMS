import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Allow both scheduled (no user) and manual (admin user) invocations
    let user = null;
    try { user = await base44.auth.me(); } catch (_) {}
    if (user && user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    // targetDate: default to yesterday (Riyadh timezone offset UTC+3)
    const targetDateArg = body.targetDate;
    let targetDate;
    if (targetDateArg) {
      targetDate = targetDateArg;
    } else {
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000);
      targetDate = yesterday.toISOString().slice(0, 10);
    }

    const dayOfWeek = DAY_NAMES[new Date(targetDate + 'T00:00:00').getDay()];

    // Fetch all needed data
    const [employees, shifts, assignments, existingAttendances] = await Promise.all([
      base44.asServiceRole.entities.Employee.filter({ status: 'active' }),
      base44.asServiceRole.entities.Shift.list(),
      base44.asServiceRole.entities.ShiftAssignment.filter({ status: 'active' }),
      base44.asServiceRole.entities.Attendance.filter({ date: targetDate }),
    ]);

    const shiftMap = {};
    shifts.forEach(s => { shiftMap[s.id] = s; });

    const existingEmployeeIds = new Set(existingAttendances.map(a => a.employee_id));

    let created = 0;
    const skipped = [];

    for (const emp of employees) {
      // Already has an attendance record for this day
      if (existingEmployeeIds.has(emp.id)) continue;

      // Find active shift assignment for this employee
      const assignment = assignments.find(a => {
        if (a.employee_id !== emp.id) return false;
        if (a.start_date && a.start_date > targetDate) return false;
        if (a.end_date && a.end_date < targetDate) return false;
        return true;
      });

      if (!assignment) {
        skipped.push({ emp: emp.employee_id, reason: 'no shift assignment' });
        continue;
      }

      const shift = shiftMap[assignment.shift_id];
      if (!shift) {
        skipped.push({ emp: emp.employee_id, reason: 'shift not found' });
        continue;
      }

      // Check if this day is a working day for the shift
      const workingDays = shift.working_days || [];
      if (!workingDays.includes(dayOfWeek)) {
        // It's a weekend/day off — mark as weekend
        await base44.asServiceRole.entities.Attendance.create({
          employee_id: emp.id,
          shift_id: shift.id,
          date: targetDate,
          status: 'weekend',
          scheduled_hours: 0,
          actual_hours: 0,
          overtime_hours: 0,
          late_by: 0,
          early_departure: 0,
          is_approved: true,
          notes: 'Auto-marked: weekend/day off',
        });
        created++;
        continue;
      }

      // Working day but no punch — mark as absent
      await base44.asServiceRole.entities.Attendance.create({
        employee_id: emp.id,
        shift_id: shift.id,
        date: targetDate,
        status: 'absent',
        scheduled_hours: shift.working_hours || 8,
        actual_hours: 0,
        overtime_hours: 0,
        late_by: 0,
        early_departure: 0,
        is_approved: false,
        notes: 'Auto-marked: no clock-in recorded',
      });
      created++;
    }

    return Response.json({
      success: true,
      targetDate,
      dayOfWeek,
      totalEmployees: employees.length,
      alreadyHadRecord: existingEmployeeIds.size,
      created,
      skipped,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});