import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle, AlertCircle, Users, DollarSign, ClipboardCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";

function formatSAR(amount) {
  return `${(amount || 0).toLocaleString("en-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SAR`;
}

function computeNet(record) {
  const loanDed = record.loan_deduction_applied ? (record.raw_loan_deduction || record.loan_deduction || 0) : 0;
  const absenceDed = record.absence_deduction_applied ? (record.raw_absence_deduction || record.absence_deduction || 0) : 0;
  const fixed = (record.gosi_employee || 0) + (record.advance_deduction || 0) + (record.other_deductions || 0);
  return (record.gross_salary || 0) - fixed - loanDed - absenceDed;
}

export default function PayrollReviewPanel({ month, onConfirmed, companyId }) {
  const queryClient = useQueryClient();
  const [overrides, setOverrides] = useState({}); // { [payrollId]: { loan_deduction_applied, absence_deduction_applied } }
  const [confirmingAll, setConfirmingAll] = useState(false);

  const { data: currentUser } = useQuery({
    queryKey: ["current-user-payroll-review"],
    queryFn: () => base44.auth.me(),
  });

  const { data: allEmployees = [] } = useQuery({
    queryKey: ["all-employees-review"],
    queryFn: () => base44.entities.Employee.list(),
  });

  const employees = useMemo(
    () => companyId ? allEmployees.filter(e => e.company_id === companyId) : allEmployees,
    [allEmployees, companyId]
  );

  const { data: draftPayrolls = [], isLoading } = useQuery({
    queryKey: ["draft-payrolls", month],
    queryFn: () => base44.entities.Payroll.filter({ month, status: "draft" }),
    enabled: !!month,
  });

  const employeeMap = useMemo(() => {
    const map = {};
    employees.forEach(e => { map[e.id] = e; });
    return map;
  }, [employees]);

  const companyEmployeeIds = useMemo(() => {
    return new Set(employees.map(e => e.id));
  }, [employees]);

  // Filter draft payrolls by company and merge overrides with DB data
  const records = useMemo(() => draftPayrolls
    .filter(p => companyId ? companyEmployeeIds.has(p.employee_id) : true)
    .map(p => ({
    ...p,
    ...(overrides[p.id] || {}),
  })), [draftPayrolls, overrides, companyId, companyEmployeeIds]);

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Payroll.update(id, data),
  });

  const handleToggle = (payrollId, field, value) => {
    setOverrides(prev => ({
      ...prev,
      [payrollId]: { ...(prev[payrollId] || {}), [field]: value },
    }));
  };

  const handleConfirmAll = async () => {
    setConfirmingAll(true);
    try {
      const confirmedAt = new Date().toISOString();
      const confirmedBy = currentUser?.email || "HR";

      for (const record of records) {
        const loanApplied = record.loan_deduction_applied !== false;
        const absenceApplied = record.absence_deduction_applied !== false;
        const loanDed = loanApplied ? (record.raw_loan_deduction || record.loan_deduction || 0) : 0;
        const absenceDed = absenceApplied ? (record.raw_absence_deduction || record.absence_deduction || 0) : 0;
        const totalDeductions = (record.gosi_employee || 0) + loanDed + (record.advance_deduction || 0) + absenceDed + (record.other_deductions || 0);
        const netSalary = (record.gross_salary || 0) - totalDeductions;

        await updateMutation.mutateAsync({
          id: record.id,
          data: {
            loan_deduction_applied: loanApplied,
            loan_deduction: loanDed,
            absence_deduction_applied: absenceApplied,
            absence_deduction: absenceDed,
            total_deductions: totalDeductions,
            net_salary: netSalary,
            status: "calculated",
            confirmed_by: confirmedBy,
            confirmed_at: confirmedAt,
          },
        });
      }

      queryClient.invalidateQueries(["draft-payrolls", month]);
      queryClient.invalidateQueries(["payroll-records"]);
      queryClient.invalidateQueries(["payroll-stats"]);
      toast.success(`${records.length} payroll records confirmed successfully!`);
      if (onConfirmed) onConfirmed();
    } catch (err) {
      toast.error("Failed to confirm payroll: " + err.message);
    } finally {
      setConfirmingAll(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" />
        Loading draft payrolls...
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <Alert className="border-emerald-200 bg-emerald-50">
        <CheckCircle className="h-4 w-4 text-emerald-600" />
        <AlertDescription className="text-emerald-800">
          No draft payroll records found for <strong>{month}</strong>. All records may already be confirmed.
        </AlertDescription>
      </Alert>
    );
  }

  const totalNet = records.reduce((sum, r) => sum + computeNet(r), 0);
  const totalLoanDeds = records.reduce((sum, r) => sum + (r.loan_deduction_applied !== false ? (r.raw_loan_deduction || r.loan_deduction || 0) : 0), 0);
  const totalAbsenceDeds = records.reduce((sum, r) => sum + (r.absence_deduction_applied !== false ? (r.raw_absence_deduction || r.absence_deduction || 0) : 0), 0);

  return (
    <div className="space-y-5">
      {/* Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-50 rounded-xl p-4 text-center">
          <p className="text-xs text-slate-500 mb-1">Employees</p>
          <p className="text-xl font-bold text-slate-800">{records.length}</p>
        </div>
        <div className="bg-emerald-50 rounded-xl p-4 text-center">
          <p className="text-xs text-emerald-700 mb-1">Total Net Payable</p>
          <p className="text-lg font-bold text-emerald-800">{formatSAR(totalNet)}</p>
        </div>
        <div className="bg-purple-50 rounded-xl p-4 text-center">
          <p className="text-xs text-purple-700 mb-1">Loan Deductions</p>
          <p className="text-lg font-bold text-purple-800">{formatSAR(totalLoanDeds)}</p>
        </div>
        <div className="bg-amber-50 rounded-xl p-4 text-center">
          <p className="text-xs text-amber-700 mb-1">Absence Deductions</p>
          <p className="text-lg font-bold text-amber-800">{formatSAR(totalAbsenceDeds)}</p>
        </div>
      </div>

      <Alert className="border-amber-200 bg-amber-50">
        <AlertCircle className="h-4 w-4 text-amber-600" />
        <AlertDescription className="text-amber-800 text-sm">
          Review each employee's deductions below. Uncheck <strong>Loan Deduction</strong> or <strong>Absence Deduction</strong> to exclude them from net salary. Click <strong>Confirm All</strong> when ready to finalize.
        </AlertDescription>
      </Alert>

      {/* Employee Review Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
              <th className="text-left px-4 py-3 font-semibold">Employee</th>
              <th className="text-right px-4 py-3 font-semibold">Gross</th>
              <th className="text-center px-4 py-3 font-semibold">
                <div>Loan Deduction</div>
                <div className="text-slate-400 normal-case font-normal">(check to apply)</div>
              </th>
              <th className="text-center px-4 py-3 font-semibold">
                <div>Absence Deduction</div>
                <div className="text-slate-400 normal-case font-normal">(check to apply)</div>
              </th>
              <th className="text-right px-4 py-3 font-semibold">GOSI</th>
              <th className="text-right px-4 py-3 font-semibold">Net Salary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((record) => {
              const emp = employeeMap[record.employee_id];
              const empName = emp ? `${emp.first_name} ${emp.last_name}` : record.employee_id;
              const loanApplied = record.loan_deduction_applied !== false;
              const absenceApplied = record.absence_deduction_applied !== false;
              const rawLoan = record.raw_loan_deduction || record.loan_deduction || 0;
              const rawAbsence = record.raw_absence_deduction || record.absence_deduction || 0;
              const netSalary = computeNet(record);

              return (
                <tr key={record.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{empName}</div>
                    <div className="text-xs text-slate-400">{emp?.job_title || emp?.department || ""}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700 font-mono text-xs">
                    {formatSAR(record.gross_salary)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <Checkbox
                        checked={loanApplied}
                        onCheckedChange={(checked) => handleToggle(record.id, "loan_deduction_applied", !!checked)}
                        className="data-[state=checked]:bg-purple-600 data-[state=checked]:border-purple-600"
                      />
                      <span className={`text-xs font-mono ${rawLoan > 0 && loanApplied ? "text-purple-700" : rawLoan > 0 ? "text-slate-400 line-through" : "text-slate-300"}`}>
                        {formatSAR(rawLoan)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <Checkbox
                        checked={absenceApplied}
                        onCheckedChange={(checked) => handleToggle(record.id, "absence_deduction_applied", !!checked)}
                        className="data-[state=checked]:bg-amber-500 data-[state=checked]:border-amber-500"
                      />
                      <span className={`text-xs font-mono ${rawAbsence > 0 && absenceApplied ? "text-amber-700" : rawAbsence > 0 ? "text-slate-400 line-through" : "text-slate-300"}`}>
                        {formatSAR(rawAbsence)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-mono text-slate-500">
                    {formatSAR(record.gosi_employee)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="font-bold text-emerald-700 font-mono text-sm">
                      {formatSAR(netSalary)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Confirm Button */}
      <div className="flex justify-end pt-2">
        <Button
          onClick={handleConfirmAll}
          disabled={confirmingAll}
          size="lg"
          className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 px-8"
        >
          {confirmingAll ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Confirming...</>
          ) : (
            <><ClipboardCheck className="w-4 h-4 mr-2" />Confirm Payroll for {records.length} Employees</>
          )}
        </Button>
      </div>
    </div>
  );
}