import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { candidate_id } = await req.json();
    if (!candidate_id) return Response.json({ error: 'candidate_id is required' }, { status: 400 });

    // Fetch candidate
    const candidate = await base44.asServiceRole.entities.Candidate.get(candidate_id);
    if (!candidate) return Response.json({ error: 'Candidate not found' }, { status: 404 });

    // Fetch requisition for job title / department
    let requisition = null;
    if (candidate.requisition_id) {
      try {
        requisition = await base44.asServiceRole.entities.JobRequisition.get(candidate.requisition_id);
      } catch (_) {}
    }

    const joinDate = candidate.expected_join_date || requisition?.target_start_date || 'TBD';
    const jobTitle = requisition?.job_title || candidate.current_job_title || 'N/A';
    const department = requisition?.department || 'N/A';

    // Build welcome note text
    const noteLines = [
      'Welcome New Employee Joining Notification',
      '========================================',
      '',
      `Employee Name: ${candidate.first_name} ${candidate.last_name}`,
      `Job Title: ${jobTitle}`,
      `Department: ${department}`,
      `Joining Date: ${joinDate}`,
      `Employment Type: ${requisition?.employment_type || 'Full-time'}`,
      `Contact Email: ${candidate.email}`,
      `Contact Phone: ${candidate.phone || 'N/A'}`,
      `Nationality: ${candidate.nationality || 'N/A'}`,
      '',
      'Dear Department Heads,',
      '',
      'Please be informed that the above-named employee will be joining our organization on the stated joining date.',
      'You are kindly requested to make the necessary arrangements and preparations for their onboarding,',
      'including workspace setup, system access, equipment, and any department-specific orientation.',
      '',
      'Please ensure all arrangements are completed before the joining date.',
      '',
      'Thank you for your cooperation.',
      '',
      `Issued by: ${user.full_name || user.email}`,
      `Date: ${new Date().toISOString().split('T')[0]}`,
    ];
    const welcomeNote = noteLines.join('\n');

    // Fetch all departments to notify
    const departments = await base44.asServiceRole.entities.Department.list();
    const notifiedDepartments = [];

    await Promise.all(
      departments.map(async (dept) => {
        let managerEmail = null;
        if (dept.manager_id) {
          try {
            const manager = await base44.asServiceRole.entities.Employee.get(dept.manager_id);
            managerEmail = manager?.email;
          } catch (_) {}
        }
        notifiedDepartments.push({
          department: dept.name,
          manager_email: managerEmail,
        });

        // Send email to department manager if available, else just record
        if (managerEmail) {
          try {
            await base44.asServiceRole.integrations.Core.SendEmail({
              to: managerEmail,
              subject: `New Employee Joining - ${candidate.first_name} ${candidate.last_name}`,
              body: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(to right, #059669, #047857); padding: 20px; text-align: center;">
                  <h1 style="color: white; margin: 0;">New Employee Joining Notification</h1>
                </div>
                <div style="padding: 30px; background: #f9fafb;">
                  <h2 style="color: #1f2937;">${candidate.first_name} ${candidate.last_name}</h2>
                  <p style="color: #4b5563; line-height: 1.6;">
                    <strong>Job Title:</strong> ${jobTitle}<br>
                    <strong>Department:</strong> ${department}<br>
                    <strong>Joining Date:</strong> ${joinDate}<br>
                    <strong>Contact:</strong> ${candidate.email}${candidate.phone ? ' / ' + candidate.phone : ''}
                  </p>
                  <p style="color: #4b5563; line-height: 1.6;">
                    Dear ${dept.name} Team, please make the necessary arrangements for the new employee's onboarding,
                    including workspace, system access, and equipment. Ensure all preparations are completed before the joining date.
                  </p>
                </div>
              </div>`,
            });
          } catch (_) {}
        }
      })
    );

    return Response.json({
      success: true,
      welcome_note: welcomeNote,
      candidate_name: `${candidate.first_name} ${candidate.last_name}`,
      job_title: jobTitle,
      department,
      joining_date: joinDate,
      notified_departments: notifiedDepartments,
      notified_count: notifiedDepartments.length,
    });
  } catch (error) {
    console.error('Error in generateWelcomeNote:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});