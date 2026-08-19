import React, { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from "@/components/TranslationContext";
import { DollarSign, Clock, Plus, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import LoanStats from "@/components/loans/LoanStats";
import LoanList from "@/components/loans/LoanList";
import EmployeeLoanBalances from "@/components/loans/EmployeeLoanBalances";
import LoanRequestForm from "@/components/hr-requests/LoanRequestForm";
import EmployeeEligibilityCard from "@/components/hr-requests/EmployeeEligibilityCard";
import LoanApprovalsPanel from "@/components/approvals/LoanApprovalsPanel";
import { toast } from "sonner";
import { useNavigationGuard } from "@/components/navigation/NavigationGuardProvider";

export default function LoanManagement() {
  const { t, language } = useTranslation();
  const isRTL = language === "ar";

  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const { confirmLeave } = useNavigationGuard();
  const closingRef = useRef(false);

  const { data: currentUser } = useQuery({
    queryKey: ["current-user-loan-mgmt"],
    queryFn: () => base44.auth.me(),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["employees-loan-mgmt"],
    queryFn: () => base44.entities.Employee.list(),
  });

  const { data: loans = [], isLoading } = useQuery({
    queryKey: ["loan-requests-all"],
    queryFn: () => base44.entities.LoanRequest.list("-created_date"),
  });

  const pendingLoans = loans.filter((l) => l.status === "pending");
  const pendingClosureLoans = loans.filter((l) => l.status === "pending_closure");
  const hasPageAccess = (currentUser?.role === "admin") || (Array.isArray(currentUser?.page_access) && currentUser.page_access.includes("LoanManagement"));
  const canManageLoans = hasPageAccess;

  const handleRequestComplete = () => {
    setNewRequestOpen(false);
    setSelectedEmployee(null);
    setEmployeeSearch("");
  };

  // Guarded close: prompts "Stay / Leave & Discard" when the loan form has unsaved changes
  const requestClose = () => {
    confirmLeave(() => {
      closingRef.current = true;
      handleRequestComplete();
    });
  };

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
    <div className="p-6 lg:p-8 space-y-6" style={{ direction: isRTL ? "rtl" : "ltr" }}>
      {/* Header */}
      <div className={`flex items-center justify-between ${isRTL ? "flex-row-reverse" : ""}`}>
        <div className={isRTL ? "text-right" : ""}>
          <div className={`flex items-center gap-3 mb-2 ${isRTL ? "flex-row-reverse" : ""}`}>
            <DollarSign className="w-8 h-8 text-emerald-600" />
            <h1 className="text-3xl font-bold text-slate-900">
              {language === "ar" ? "إدارة القروض" : "Loan Management"}
            </h1>
          </div>
          <p className="text-slate-600">
            {language === "ar"
              ? "إدارة ومتابعة طلبات القروض والسلف للموظفين"
              : "Manage and track employee loan and advance requests"}
          </p>
        </div>
        {canManageLoans && (
          <Button
            onClick={() => setNewRequestOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            <Plus className="w-4 h-4 mr-2" />
            {language === "ar" ? "طلب قرض جديد" : "New Loan Request"}
          </Button>
        )}
      </div>

      {/* Stats */}
      <LoanStats loans={loans} />

      {/* Tabs */}
      <Tabs defaultValue="all" className="space-y-6">
        <TabsList className="bg-white border border-slate-200 p-1">
          <TabsTrigger value="all" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <DollarSign className="w-4 h-4 mr-2" />
            {language === "ar" ? "جميع القروض" : "All Loans"} ({loans.length})
          </TabsTrigger>
          <TabsTrigger value="pending" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white">
            <Clock className="w-4 h-4 mr-2" />
            {language === "ar" ? "الموافقات المعلقة" : "Pending Approvals"} ({pendingLoans.length})
          </TabsTrigger>
          {pendingClosureLoans.length > 0 && (
            <TabsTrigger value="closure" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white">
              <Clock className="w-4 h-4 mr-2" />
              {language === "ar" ? "إغلاق معلق" : "Pending Closure"} ({pendingClosureLoans.length})
            </TabsTrigger>
          )}
          {canManageLoans && (
            <TabsTrigger value="balances" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              <Wallet className="w-4 h-4 mr-2" />
              {language === "ar" ? "أرصدة القروض" : "Loan Balances"}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="all">
          {isLoading ? (
            <div className="text-center py-12 text-slate-500">Loading...</div>
          ) : (
            <LoanList loans={loans} employees={employees} userRole={currentUser?.role} />
          )}
        </TabsContent>

        <TabsContent value="pending">
          {pendingLoans.length === 0 ? (
            <Card className="border-0 shadow-lg">
              <CardContent className="p-12 text-center">
                <Clock className="w-12 h-12 mx-auto mb-3 text-emerald-400" />
                <p className="text-slate-600 font-medium">
                  {language === "ar" ? "لا توجد موافقات معلقة" : "No pending approvals"}
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  {language === "ar" ? "كل طلبات القروض تمت معالجتها" : "All loan requests have been processed"}
                </p>
              </CardContent>
            </Card>
          ) : (
            <LoanApprovalsPanel pendingLoans={pendingLoans} userRole={currentUser?.role} />
          )}
        </TabsContent>

        {pendingClosureLoans.length > 0 && (
          <TabsContent value="closure">
            <LoanList loans={pendingClosureLoans} employees={employees} userRole={currentUser?.role} />
          </TabsContent>
        )}

        {canManageLoans && (
          <TabsContent value="balances">
            <EmployeeLoanBalances employees={employees} isRTL={isRTL} />
          </TabsContent>
        )}
      </Tabs>

      {/* New Loan Request Modal */}
      <Dialog open={newRequestOpen} onOpenChange={(open) => {
        if (open) { setNewRequestOpen(true); return; }
        if (closingRef.current) { closingRef.current = false; return; }
        requestClose();
      }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className={isRTL ? "text-right" : ""}>
            <DialogTitle className={isRTL ? "text-right" : ""}>
              {language === "ar" ? "طلب قرض جديد" : "New Loan Request"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-6">
            <div className={isRTL ? "text-right" : ""}>
              <Label className="text-base font-semibold">
                {language === "ar" ? "اختر الموظف" : "Select Employee"} *
              </Label>
              <input
                type="text"
                placeholder={language === "ar" ? "ابحث بالاسم، الرقم، البريد أو القسم..." : "Search by name, ID, email, or department..."}
                value={employeeSearch}
                onChange={(e) => setEmployeeSearch(e.target.value)}
                className={`w-full px-3 py-2 border border-slate-300 rounded-md mt-2 text-sm ${isRTL ? "text-right" : ""}`}
              />
              <Select
                value={selectedEmployee?.id || ""}
                onValueChange={(empId) => {
                  const emp = employees.find((e) => e.id === empId);
                  setSelectedEmployee(emp);
                  setEmployeeSearch("");
                }}
              >
                <SelectTrigger className={`mt-2 ${isRTL ? "text-right" : ""}`}>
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

            {selectedEmployee && (
              <>
                <EmployeeEligibilityCard employee={selectedEmployee} />

                <Card className="border-emerald-200 bg-emerald-50/50">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">
                      {language === "ar" ? "تفاصيل طلب القرض" : "Loan Request Details"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <LoanRequestForm
                      employee={selectedEmployee}
                      onSuccess={requestClose}
                      onCancel={requestClose}
                    />
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}