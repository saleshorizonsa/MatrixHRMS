import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend } from "recharts";
import { Building2, FolderKanban, TrendingUp, TrendingDown, DollarSign, AlertTriangle } from "lucide-react";

const COLORS = ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b", "#ef4444", "#06b6d4", "#ec4899", "#84cc16"];

function formatSAR(n) {
  if (!n) return "0 SAR";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M SAR`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K SAR`;
  return `${n.toLocaleString()} SAR`;
}

export default function CostCenterDashboard() {
  const [selectedCostCenter, setSelectedCostCenter] = useState("all");

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: () => base44.entities.Department.list(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => base44.entities.Project.list(),
  });

  const { data: budgets = [] } = useQuery({
    queryKey: ["budgets"],
    queryFn: () => base44.entities.Budget.list(),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list(),
  });

  // Collect all unique cost centers from departments, projects, budgets
  const allCostCenters = useMemo(() => {
    const set = new Set();
    departments.forEach(d => d.cost_center && set.add(d.cost_center));
    projects.forEach(p => p.cost_center && set.add(p.cost_center));
    budgets.forEach(b => b.cost_center && set.add(b.cost_center));
    return [...set].sort();
  }, [departments, projects, budgets]);

  // Build summary grouped by cost center
  const costCenterSummaries = useMemo(() => {
    return allCostCenters.map((cc) => {
      const ccDepts = departments.filter(d => d.cost_center === cc);
      const ccProjects = projects.filter(p => p.cost_center === cc);
      const ccBudgets = budgets.filter(b => b.cost_center === cc);

      // Department expense: sum of salary costs from employees in those departments
      const deptNames = ccDepts.map(d => d.name);
      const ccEmployees = employees.filter(e => deptNames.includes(e.department));
      const deptSalaryCost = ccEmployees.reduce((sum, e) => sum + (e.basic_salary || 0) + (e.housing_allowance || 0) + (e.transport_allowance || 0), 0);

      // Project expense
      const projectBudgeted = ccProjects.reduce((sum, p) => sum + (p.budget || 0), 0);
      const projectActual = ccProjects.reduce((sum, p) => sum + (p.actual_cost || 0), 0);

      // Budget allocations
      const budgeted = ccBudgets.reduce((sum, b) => sum + (b.total_budgeted_cost || 0), 0);
      const actualFromBudgets = ccBudgets.reduce((sum, b) => sum + (b.total_actual_cost || 0), 0);

      const totalBudgeted = budgeted + projectBudgeted;
      const totalActual = actualFromBudgets + projectActual + deptSalaryCost;
      const variance = totalBudgeted - totalActual;

      return {
        cost_center: cc,
        departments: ccDepts,
        projects: ccProjects,
        employees: ccEmployees,
        deptSalaryCost,
        projectBudgeted,
        projectActual,
        totalBudgeted,
        totalActual,
        variance,
        overBudget: totalActual > totalBudgeted && totalBudgeted > 0,
      };
    });
  }, [allCostCenters, departments, projects, budgets, employees]);

  const filtered = selectedCostCenter === "all"
    ? costCenterSummaries
    : costCenterSummaries.filter(s => s.cost_center === selectedCostCenter);

  const grandTotals = useMemo(() => ({
    budgeted: filtered.reduce((s, c) => s + c.totalBudgeted, 0),
    actual: filtered.reduce((s, c) => s + c.totalActual, 0),
    projects: filtered.reduce((s, c) => s + c.projects.length, 0),
    employees: filtered.reduce((s, c) => s + c.employees.length, 0),
  }), [filtered]);

  const barData = filtered.map(c => ({
    name: c.cost_center,
    Budgeted: c.totalBudgeted,
    Actual: c.totalActual,
  }));

  const pieData = filtered
    .filter(c => c.totalActual > 0)
    .map((c, i) => ({ name: c.cost_center, value: c.totalActual, color: COLORS[i % COLORS.length] }));

  if (allCostCenters.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <DollarSign className="w-16 h-16 text-slate-300 mb-4" />
        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Cost Centers Found</h3>
        <p className="text-slate-500 max-w-sm">
          Assign cost center codes to your Departments, Projects, or Budgets to see grouped financial tracking here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter */}
      <div className="flex items-center gap-3">
        <Select value={selectedCostCenter} onValueChange={setSelectedCostCenter}>
          <SelectTrigger className="w-56">
            <SelectValue placeholder="All Cost Centers" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Cost Centers</SelectItem>
            {allCostCenters.map(cc => (
              <SelectItem key={cc} value={cc}>{cc}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-slate-500">{filtered.length} cost center{filtered.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Budgeted", value: formatSAR(grandTotals.budgeted), icon: DollarSign, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Total Actual", value: formatSAR(grandTotals.actual), icon: TrendingUp, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Total Projects", value: grandTotals.projects, icon: FolderKanban, color: "text-purple-600", bg: "bg-purple-50" },
          { label: "Total Employees", value: grandTotals.employees, icon: Building2, color: "text-amber-600", bg: "bg-amber-50" },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <Card key={label} className="border border-slate-200 shadow-sm">
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg ${bg} flex items-center justify-center`}>
                <Icon className={`w-5 h-5 ${color}`} />
              </div>
              <div>
                <p className="text-xs text-slate-500">{label}</p>
                <p className="text-lg font-bold text-slate-900">{value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      {filtered.length > 1 && (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="border border-slate-200 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Budget vs Actual by Cost Center</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={barData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => v >= 1000 ? `${(v/1000).toFixed(0)}K` : v} />
                  <Tooltip formatter={v => formatSAR(v)} />
                  <Bar dataKey="Budgeted" fill="#3b82f6" radius={[4,4,0,0]} />
                  <Bar dataKey="Actual" fill="#10b981" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="border border-slate-200 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Actual Spend Distribution</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {pieData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={v => formatSAR(v)} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Per Cost Center Detail Cards */}
      <div className="space-y-4">
        {filtered.map((cc) => (
          <Card key={cc.cost_center} className={`border-2 shadow-sm ${cc.overBudget ? 'border-red-200' : 'border-slate-200'}`}>
            <CardContent className="p-5">
              {/* Header */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center">
                    <DollarSign className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg">{cc.cost_center}</h3>
                    <p className="text-xs text-slate-500">{cc.departments.length} dept{cc.departments.length !== 1 ? 's' : ''} · {cc.projects.length} project{cc.projects.length !== 1 ? 's' : ''} · {cc.employees.length} employees</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {cc.overBudget && (
                    <Badge className="bg-red-100 text-red-700 border-red-200">
                      <AlertTriangle className="w-3 h-3 mr-1" /> Over Budget
                    </Badge>
                  )}
                  <Badge className={cc.variance >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}>
                    {cc.variance >= 0 ? <TrendingDown className="w-3 h-3 mr-1" /> : <TrendingUp className="w-3 h-3 mr-1" />}
                    {cc.variance >= 0 ? "Under" : "Over"} by {formatSAR(Math.abs(cc.variance))}
                  </Badge>
                </div>
              </div>

              {/* Financials Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                {[
                  { label: "Total Budgeted", value: formatSAR(cc.totalBudgeted), color: "bg-blue-50 text-blue-700" },
                  { label: "Total Actual", value: formatSAR(cc.totalActual), color: "bg-slate-50 text-slate-700" },
                  { label: "Project Expenses", value: formatSAR(cc.projectActual), color: "bg-purple-50 text-purple-700" },
                  { label: "Dept Salary Cost", value: formatSAR(cc.deptSalaryCost), color: "bg-amber-50 text-amber-700" },
                ].map(({ label, value, color }) => (
                  <div key={label} className={`rounded-lg p-3 ${color}`}>
                    <p className="text-xs opacity-70 mb-1">{label}</p>
                    <p className="font-bold text-sm">{value}</p>
                  </div>
                ))}
              </div>

              {/* Departments & Projects */}
              <div className="grid lg:grid-cols-2 gap-4">
                {cc.departments.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                      <Building2 className="w-3 h-3" /> Departments
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {cc.departments.map(d => (
                        <span key={d.id} className="inline-flex items-center px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-medium">
                          {d.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {cc.projects.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                      <FolderKanban className="w-3 h-3" /> Projects
                    </p>
                    <div className="space-y-1">
                      {cc.projects.map(p => (
                        <div key={p.id} className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 font-medium truncate flex-1 mr-2">{p.project_name}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-slate-500">{formatSAR(p.actual_cost)} / {formatSAR(p.budget)}</span>
                            <Badge variant="outline" className="text-xs px-1.5 py-0">
                              {p.status?.replace('_', ' ')}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}