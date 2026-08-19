import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { query } = await req.json();

    if (!query) {
      return Response.json({ error: 'Query is required' }, { status: 400 });
    }

    const availablePages = [
      { name: 'HR Requests', url: 'HRRequests', desc: 'Create leave, loan, or travel requests on behalf of employees' },
      { name: 'Employee Management', url: 'Employees', desc: 'Add, edit, or view employee profiles and details' },
      { name: 'Leave Management', url: 'LeaveManagement', desc: 'Request, approve, or reject employee leave applications' },
      { name: 'Onboarding', url: 'Onboarding', desc: 'Manage new hire onboarding checklists and tasks' },
      { name: 'Payroll Management', url: 'PayrollManagement', desc: 'Process payroll, generate payslips, and manage salaries' },
      { name: 'Documents', url: 'Documents', desc: 'Upload, view, and manage employee and company documents' },
      { name: 'Assets & Facilities', url: 'Assets', desc: 'Assign and track company assets like laptops and phones' },
      { name: 'Departments', url: 'Departments', desc: 'Manage organizational departments' },
      { name: 'Companies', url: 'Companies', desc: 'Manage company information' },
      { name: 'Org Structure', url: 'OrgStructure', desc: 'View and manage organizational hierarchy and positions' },
      { name: 'ESS Portal', url: 'ESS', desc: 'Employee self-service portal for personal requests and information' },
      { name: 'Time Management', url: 'TimeManagement', desc: 'Track attendance, timesheets, and overtime' },
      { name: 'Shifts', url: 'Shifts', desc: 'Manage employee work shifts and schedules' },
    ];

    const prompt = `You are an HR system assistant. Analyze the user's query and determine which HR page would be most helpful.

User Query: "${query}"

Available Pages:
${availablePages.map(p => `- ${p.name} (${p.url}): ${p.desc}`).join('\n')}

IMPORTANT: If the query matches any of the available pages, you MUST return the exact page_name and page_url from the list above. Do not return null if a match exists.

Examples:
- Query: "How to add new employee" → page_name: "Employee Management", page_url: "Employees"
- Query: "I want to request leave for employee" → page_name: "HR Requests", page_url: "HRRequests"
- Query: "What is the weather" → page_name: null, page_url: null

Return JSON with:
{
  "page_name": "Exact page name from list or null",
  "page_url": "Exact URL from list or null", 
  "guidance": "Friendly helpful message"
}`;

    const responseJsonSchema = {
      type: "object",
      properties: {
        page_name: { type: ["string", "null"] },
        page_url: { type: ["string", "null"] },
        guidance: { type: "string" }
      },
      required: ["guidance"]
    };

    const llmResponse = await base44.integrations.Core.InvokeLLM({
      prompt: prompt,
      response_json_schema: responseJsonSchema
    });
    
    return Response.json(llmResponse);

  } catch (error) {
    console.error('Error in AI data entry guide:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});