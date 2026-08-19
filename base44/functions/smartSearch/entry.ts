import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { query } = await req.json();
    if (!query || query.trim().length < 2) {
      return Response.json({ results: [], intent: '' });
    }

    const q = query.trim();

    // Fetch compact data from all major entities in parallel
    const settled = await Promise.allSettled([
      base44.asServiceRole.entities.Employee.list('-updated_date', 200),
      base44.asServiceRole.entities.Department.list('-updated_date', 100),
      base44.asServiceRole.entities.Company.list('-updated_date', 50),
      base44.asServiceRole.entities.Position.list('-updated_date', 100),
      base44.asServiceRole.entities.Project.list('-updated_date', 100),
      base44.asServiceRole.entities.LeaveRequest.list('-updated_date', 100),
      base44.asServiceRole.entities.LoanRequest.list('-updated_date', 100),
      base44.asServiceRole.entities.TravelRequest.list('-updated_date', 100),
      base44.asServiceRole.entities.Asset.list('-updated_date', 100),
      base44.asServiceRole.entities.Candidate.list('-updated_date', 100),
      base44.asServiceRole.entities.JobRequisition.list('-updated_date', 100),
      base44.asServiceRole.entities.TrainingProgram.list('-updated_date', 50),
      base44.asServiceRole.entities.Budget.list('-updated_date', 50),
      base44.asServiceRole.entities.ExpenseClaim.list('-updated_date', 50),
      base44.asServiceRole.entities.Document.list('-updated_date', 50),
      base44.asServiceRole.entities.Insurance.list('-updated_date', 50),
      base44.asServiceRole.entities.PerformanceReview.list('-updated_date', 50),
    ]);

    const val = (idx, fallback = []) => settled[idx].status === 'fulfilled' ? settled[idx].value : fallback;

    const employees = val(0);
    const departments = val(1);
    const companies = val(2);
    const positions = val(3);
    const projects = val(4);
    const leaveRequests = val(5);
    const loanRequests = val(6);
    const travelRequests = val(7);
    const assets = val(8);
    const candidates = val(9);
    const requisitions = val(10);
    const trainingPrograms = val(11);
    const budgets = val(12);
    const expenseClaims = val(13);
    const documents = val(14);
    const insurances = val(15);
    const performanceReviews = val(16);

    // Build employee name lookup
    const empMap = {};
    employees.forEach(e => {
      empMap[e.id] = `${e.first_name || ''} ${e.last_name || ''}`.trim() || e.email || 'Employee';
    });

    // Build compact searchable index
    const index = [
      ...employees.map(e => ({
        type: 'employee', id: e.id, page: 'Employees',
        title: `${e.first_name || ''} ${e.last_name || ''}`.trim() || e.email || 'Unknown',
        subtitle: `${e.department || 'No dept'} | ID: ${e.employee_id || ''} | ${e.status || ''}`
      })),
      ...departments.map(d => ({
        type: 'department', id: d.id, page: 'Departments',
        title: d.name || 'Department',
        subtitle: `Code: ${d.code || ''} | ${d.location || ''} | ${d.status || ''}`
      })),
      ...companies.map(c => ({
        type: 'company', id: c.id, page: 'Companies',
        title: c.name_en || c.name_ar || 'Company',
        subtitle: `Code: ${c.company_code || ''} | ${c.industry || ''} | ${c.status || ''}`
      })),
      ...positions.map(p => ({
        type: 'position', id: p.id, page: 'OrgStructure',
        title: p.position_title || 'Position',
        subtitle: `${p.department || ''} | Code: ${p.position_code || ''} | ${p.status || ''}`
      })),
      ...projects.map(p => ({
        type: 'project', id: p.id, page: 'Projects',
        title: p.project_name || 'Project',
        subtitle: `Client: ${p.client_name || ''} | ${p.status || ''} | ${p.priority || ''} priority`
      })),
      ...leaveRequests.map(l => ({
        type: 'leave', id: l.id, page: 'LeaveManagement',
        title: `Leave: ${empMap[l.employee_id] || 'Employee'} - ${l.leave_type || ''}`,
        subtitle: `${l.start_date || ''} to ${l.end_date || ''} | ${l.status || ''}`
      })),
      ...loanRequests.map(l => ({
        type: 'loan', id: l.id, page: 'HRRequests',
        title: `Loan: ${empMap[l.employee_id] || 'Employee'} - ${l.loan_type || ''}`,
        subtitle: `Amount: ${l.amount_requested || 0} SAR | ${l.status || ''}`
      })),
      ...travelRequests.map(t => ({
        type: 'travel', id: t.id, page: 'TravelExpense',
        title: `Travel: ${empMap[t.employee_id] || 'Employee'}`,
        subtitle: `${t.destination || ''} | ${t.start_date || ''} to ${t.end_date || ''} | ${t.status || ''}`
      })),
      ...assets.map(a => ({
        type: 'asset', id: a.id, page: 'Assets',
        title: a.asset_name || 'Asset',
        subtitle: `Code: ${a.asset_code || ''} | ${a.category || ''} | ${a.status || ''}`
      })),
      ...candidates.map(c => ({
        type: 'candidate', id: c.id, page: 'Recruitment',
        title: `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.name || c.email || 'Candidate',
        subtitle: `${c.position || c.current_position || ''} | ${c.status || ''}`
      })),
      ...requisitions.map(r => ({
        type: 'requisition', id: r.id, page: 'Recruitment',
        title: `Hiring: ${r.job_title || 'Position'}`,
        subtitle: `${r.department || ''} | ${r.status || ''} | Openings: ${r.number_of_openings || 1}`
      })),
      ...trainingPrograms.map(t => ({
        type: 'training', id: t.id, page: 'Training',
        title: t.program_name || t.name || 'Training Program',
        subtitle: `${t.category || ''} | ${t.status || ''}`
      })),
      ...budgets.map(b => ({
        type: 'budget', id: b.id, page: 'BudgetManagement',
        title: `Budget: ${b.budget_period || ''}`,
        subtitle: `${b.department || ''} | ${b.budget_type || ''} | ${b.status || ''} | ${b.total_budgeted_cost || 0} SAR`
      })),
      ...expenseClaims.map(e => ({
        type: 'expense', id: e.id, page: 'TravelExpense',
        title: `Expense: ${empMap[e.employee_id] || 'Employee'}`,
        subtitle: `${e.category || e.expense_type || ''} | ${e.amount || 0} SAR | ${e.status || ''}`
      })),
      ...documents.map(d => ({
        type: 'document', id: d.id, page: 'Documents',
        title: d.title || d.name || d.file_name || 'Document',
        subtitle: `${d.document_type || d.category || ''} | ${d.status || ''}`
      })),
      ...insurances.map(i => ({
        type: 'insurance', id: i.id, page: 'Insurance',
        title: i.provider_name || i.policy_name || i.insurance_type || 'Insurance Policy',
        subtitle: `Policy: ${i.policy_number || ''} | ${i.status || ''}`
      })),
      ...performanceReviews.map(r => ({
        type: 'performance', id: r.id, page: 'PerformanceManagement',
        title: `Review: ${empMap[r.employee_id] || 'Employee'}`,
        subtitle: `${r.review_period || r.period || ''} | ${r.status || ''} | Score: ${r.overall_rating || r.score || 'N/A'}`
      })),
    ];

    // Limit index size for LLM context
    const indexSlice = index.slice(0, 500);

    const llmResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You are a smart search assistant for an HRMS (Human Resources Management System). A user searched for: "${q}"

Here is the data index of records in the system:
${JSON.stringify(indexSlice)}

Find the most relevant records matching the user's search. The query could be:
- A person's name (partial or full, English or Arabic)
- A department, company, or project name
- A status (e.g., "on leave", "active", "pending", "approved")
- A natural language question (e.g., "show me employees with loans", "who is absent", "pending approvals")
- An ID, code, or reference number
- An asset or equipment name

Return the top 15 most relevant results ranked by relevance. For each, include entity_type, entity_id (from the data), title, subtitle, page (from the data), and a brief match_reason.`,
      response_json_schema: {
        type: "object",
        properties: {
          results: {
            type: "array",
            items: {
              type: "object",
              properties: {
                entity_type: { type: "string" },
                entity_id: { type: "string" },
                title: { type: "string" },
                subtitle: { type: "string" },
                page: { type: "string" },
                match_reason: { type: "string" }
              }
            }
          },
          intent: { type: "string", description: "Brief interpretation of what the user is searching for" }
        }
      }
    });

    return Response.json(llmResponse);
  } catch (error) {
    return Response.json({ error: error.message, results: [], intent: '' }, { status: 500 });
  }
});