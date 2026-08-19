import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Only admins can run this function
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Get all users and employees
    const users = await base44.asServiceRole.entities.User.list();
    const employees = await base44.asServiceRole.entities.Employee.list();

    const results = {
      total_users: users.length,
      total_employees: employees.length,
      linked: 0,
      already_linked: 0,
      no_match: 0,
      details: []
    };

    // Create a map of email to employee for quick lookup
    const employeeMap = new Map();
    employees.forEach(emp => {
      if (emp.email) {
        employeeMap.set(emp.email.toLowerCase(), emp);
      }
    });

    // Link users to employees based on email match
    for (const user of users) {
      if (!user.email) continue;

      const userEmail = user.email.toLowerCase();
      const matchingEmployee = employeeMap.get(userEmail);

      if (!matchingEmployee) {
        results.no_match++;
        results.details.push({
          email: user.email,
          status: 'no_match',
          message: 'No employee record found with matching email'
        });
        continue;
      }

      // Check if already linked
      if (user.employee_id === matchingEmployee.id) {
        results.already_linked++;
        results.details.push({
          email: user.email,
          status: 'already_linked',
          employee_id: matchingEmployee.employee_id,
          employee_name: `${matchingEmployee.first_name} ${matchingEmployee.last_name}`
        });
        continue;
      }

      // Link the user to the employee
      await base44.asServiceRole.entities.User.update(user.id, {
        employee_id: matchingEmployee.id
      });

      results.linked++;
      results.details.push({
        email: user.email,
        status: 'linked',
        employee_id: matchingEmployee.employee_id,
        employee_name: `${matchingEmployee.first_name} ${matchingEmployee.last_name}`
      });
    }

    return Response.json({
      success: true,
      message: `Linked ${results.linked} users to employees`,
      results
    });

  } catch (error) {
    console.error('Error linking users:', error);
    return Response.json({ 
      error: error.message,
      success: false 
    }, { status: 500 });
  }
});