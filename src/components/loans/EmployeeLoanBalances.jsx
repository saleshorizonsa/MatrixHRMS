import React, { useState } from "react";
import { useTranslation } from "@/components/TranslationContext";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import LoanBalanceTab from "@/components/employees/LoanBalanceTab";

export default function EmployeeLoanBalances({ employees = [], isRTL }) {
  const { language } = useTranslation();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);
  const [employeeSearch, setEmployeeSearch] = useState("");

  const { data: currentUser } = useQuery({
    queryKey: ["current-user-loan-balances"],
    queryFn: () => base44.auth.me(),
  });
  const canManage =
    currentUser?.role === "admin" ||
    (Array.isArray(currentUser?.page_access) &&
      currentUser.page_access.includes("LoanManagement"));

  const filteredEmployees = employees.filter((emp) => {
    const s = employeeSearch.toLowerCase();
    return (
      emp.first_name?.toLowerCase().includes(s) ||
      emp.last_name?.toLowerCase().includes(s) ||
      emp.employee_id?.toLowerCase().includes(s) ||
      emp.email?.toLowerCase().includes(s) ||
      emp.department?.toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-4">
      <Card className="border-slate-200">
        <CardContent className="p-4 space-y-3">
          <div className={`flex items-center gap-2 ${isRTL ? "flex-row-reverse" : ""}`}>
            <Users className="w-5 h-5 text-emerald-600" />
            <h3 className="font-semibold text-slate-900">
              {language === "ar" ? "إدارة أرصدة القروض للموظف" : "Manage Employee Loan Balances"}
            </h3>
          </div>
          <p className="text-sm text-slate-600">
            {language === "ar"
              ? "اختر موظفاً لإدارة قروضه، بما في ذلك إضافة أرصدة افتتاحية للقروض المنقولة من نظام آخر."
              : "Select an employee to manage their loans, including opening balances for loans migrated from another system."}
          </p>
          <div className={`grid md:grid-cols-2 gap-3 ${isRTL ? "text-right" : ""}`}>
            <div className="relative">
              <Search className={`w-4 h-4 text-slate-400 absolute top-3 ${isRTL ? "left-3" : "left-3"}`} />
              <input
                type="text"
                placeholder={language === "ar" ? "ابحث بالاسم، الرقم، البريد أو القسم..." : "Search by name, ID, email, or department..."}
                value={employeeSearch}
                onChange={(e) => setEmployeeSearch(e.target.value)}
                className={`w-full pl-9 pr-3 py-2 border border-slate-300 rounded-md text-sm ${isRTL ? "text-right" : ""}`}
              />
            </div>
            <Select
              value={selectedEmployeeId || ""}
              onValueChange={(empId) => setSelectedEmployeeId(empId)}
              disabled={!canManage}
            >
              <SelectTrigger className={isRTL ? "text-right" : ""}>
                <SelectValue placeholder={language === "ar" ? "اختر موظفاً..." : "Select an employee..."} />
              </SelectTrigger>
              <SelectContent>
                {filteredEmployees.length === 0 ? (
                  <SelectItem value="no-results" disabled>
                    {language === "ar" ? "لم يتم العثور على موظفين" : "No employees found"}
                  </SelectItem>
                ) : (
                  filteredEmployees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.first_name} {emp.last_name} - {emp.employee_id}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {selectedEmployeeId && selectedEmployeeId !== "no-results" ? (
        <LoanBalanceTab employeeId={selectedEmployeeId} />
      ) : (
        <Card className="border-dashed border-2">
          <CardContent className="p-8 text-center">
            <Users className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p className="text-slate-500">
              {language === "ar"
                ? "اختر موظفاً من القائمة أعلاه لإدارة أرصدة قروضه."
                : "Select an employee from the list above to manage their loan balances."}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}