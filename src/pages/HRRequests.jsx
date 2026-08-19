import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { FileText, AlertCircle, Users, Calendar, DollarSign, Plane, Plus, Clock, Mail, UserCog, Receipt, FileCheck, XCircle, Calculator } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import EmployeeEligibilityCard from "../components/hr-requests/EmployeeEligibilityCard";
import LeaveRequestForm from "../components/leave/LeaveRequestForm";
import LoanRequestForm from "../components/hr-requests/LoanRequestForm";
import TravelRequestForm from "../components/travel/TravelRequestForm";
import LetterRequestForm from "../components/hr-requests/LetterRequestForm";
import ProfileChangeRequestForm from "../components/hr-requests/ProfileChangeRequestForm";
import ExpenseClaimForm from "../components/hr-requests/ExpenseClaimForm";
import PayslipRequestForm from "../components/hr-requests/PayslipRequestForm";
import EOSBRequestForm from "../components/hr-requests/EOSBRequestForm";
import HRPendingRequestsTab from "../components/hr-requests/HRPendingRequestsTab";
import CancellationApprovalsPanel from "../components/hr-requests/CancellationApprovalsPanel";
import { toast } from "sonner";

export default function HRRequestsPage() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [requestType, setRequestType] = useState('');
  const [selectedEmployeeBalances, setSelectedEmployeeBalances] = useState([]);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState('');

  const { data: user } = useQuery({
    queryKey: ['current-user-hr-requests'],
    queryFn: () => base44.auth.me()
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: () => base44.entities.Employee.list()
  });

  // Fetch leave balances when employee is selected
  useEffect(() => {
    const fetchBalances = async () => {
      if (!selectedEmployee) {
        setSelectedEmployeeBalances([]);
        return;
      }

      setLoadingBalances(true);
      try {
        const balances = await base44.entities.LeaveBalance.filter({ 
          employee_id: selectedEmployee.id 
        });
        setSelectedEmployeeBalances(balances.sort((a, b) => a.year - b.year));
      } catch (error) {
        toast.error(language === 'ar' ? 'فشل تحميل أرصدة الإجازات' : 'Failed to load leave balances');
        setSelectedEmployeeBalances([]);
      } finally {
        setLoadingBalances(false);
      }
    };

    fetchBalances();
  }, [selectedEmployee]);

  // Leave request mutation
  const createLeaveMutation = useMutation({
    mutationFn: (data) => base44.entities.LeaveRequest.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['leave-requests']);
      toast.success(language === 'ar' ? 'تم تقديم طلب الإجازة بنجاح' : 'Leave request submitted successfully');
      handleRequestComplete();
    },
    onError: () => {
      toast.error(language === 'ar' ? 'فشل تقديم طلب الإجازة' : 'Failed to submit leave request');
    }
  });

  // Role-to-request-type mapping (mirrors tab access in HRPendingRequestsTab)
  const ROLE_REQUEST_ACCESS = {
    hr_leave: ['leave'],
    hr_loan: ['loan'],
    hr_letter: ['letter'],
    hr_travel: ['travel'],
    hr_expense: ['expense'],
  };

  const allRequestTypes = [
    { value: 'leave', label: language === 'ar' ? 'طلب إجازة' : 'Leave Request', icon: Calendar },
    { value: 'loan', label: language === 'ar' ? 'طلب قرض' : 'Loan Request', icon: DollarSign },
    { value: 'travel', label: language === 'ar' ? 'طلب سفر' : 'Travel Request', icon: Plane },
    { value: 'letter', label: language === 'ar' ? 'طلب خطاب' : 'Letter Request', icon: Mail },
    { value: 'expense', label: language === 'ar' ? 'طلب مصروفات' : 'Expense Claim', icon: Receipt },
    { value: 'profile_change', label: language === 'ar' ? 'تغيير بيانات شخصية' : 'Profile Change Request', icon: UserCog },
    { value: 'payslip', label: language === 'ar' ? 'طلب كشف راتب' : 'Payslip Request', icon: FileCheck },
    { value: 'eosb', label: language === 'ar' ? 'مكافأة نهاية الخدمة' : 'EOSB Request', icon: Calculator },
  ];

  const allowedRequestValues = user?.role && ROLE_REQUEST_ACCESS[user.role]
    ? ROLE_REQUEST_ACCESS[user.role]
    : null; // null means all are allowed

  const requestTypes = allowedRequestValues
    ? allRequestTypes.filter(t => allowedRequestValues.includes(t.value))
    : allRequestTypes;

  const handleRequestComplete = () => {
    setSelectedEmployee(null);
    setRequestType('');
    setSelectedEmployeeBalances([]);
    setEmployeeSearch('');
  };

  // Filter employees based on search
  const filteredEmployees = employees.filter(emp => {
    const searchLower = employeeSearch.toLowerCase();
    return (
      emp.first_name?.toLowerCase().includes(searchLower) ||
      emp.last_name?.toLowerCase().includes(searchLower) ||
      emp.employee_id?.toLowerCase().includes(searchLower) ||
      emp.email?.toLowerCase().includes(searchLower) ||
      emp.department?.toLowerCase().includes(searchLower)
    );
  });

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className={isRTL ? 'text-right' : ''}>
        <div className={`flex items-center gap-3 mb-2 ${isRTL ? 'flex-row-reverse justify-end' : ''}`}>
          <FileText className="w-8 h-8 text-emerald-600" />
          <h1 className="text-3xl font-bold text-slate-900">
            {language === 'ar' ? 'طلبات الموارد البشرية' : 'HR Requests'}
          </h1>
        </div>
        <p className="text-slate-600">
          {language === 'ar' 
            ? 'إنشاء وإدارة الطلبات نيابة عن الموظفين'
            : 'Create and manage requests on behalf of employees'}
        </p>
      </div>

      <Tabs defaultValue="pending" className="space-y-6">
        <TabsList className="bg-white border border-slate-200 p-1">
          <TabsTrigger value="pending" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white">
            <Clock className="w-4 h-4 mr-2" />
            {language === 'ar' ? 'الطلبات المعلقة' : 'Pending Requests'}
          </TabsTrigger>
          <TabsTrigger value="cancellations" className="data-[state=active]:bg-red-600 data-[state=active]:text-white">
            <XCircle className="w-4 h-4 mr-2" />
            {language === 'ar' ? 'طلبات الإلغاء' : 'Cancellation Requests'}
          </TabsTrigger>
          <TabsTrigger value="new" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <Plus className="w-4 h-4 mr-2" />
            {language === 'ar' ? 'طلب جديد' : 'New Request'}
          </TabsTrigger>
        </TabsList>

        {/* Pending Requests Tab */}
        <TabsContent value="pending">
          <HRPendingRequestsTab allEmployees={employees} />
        </TabsContent>

        {/* Cancellation Requests Tab */}
        <TabsContent value="cancellations">
          <Card className="border-0 shadow-lg">
            <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-red-50 to-white">
              <CardTitle className="flex items-center gap-2 text-red-700">
                <XCircle className="w-5 h-5" />
                {language === 'ar' ? 'طلبات الإلغاء المعلقة' : 'Pending Cancellation Requests'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <CancellationApprovalsPanel employees={employees} />
            </CardContent>
          </Card>
        </TabsContent>

        {/* New Request Tab */}
        <TabsContent value="new" className="space-y-6">
          {/* Employee Selection */}
          <Card className="border-0 shadow-lg">
            <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-white">
              <CardTitle className={isRTL ? 'text-right' : ''}>
                {language === 'ar' ? 'اختر الموظف' : 'Select Employee'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className={isRTL ? 'text-right' : ''}>
                  <Label className="text-base font-semibold">
                    {language === 'ar' ? 'الموظف' : 'Employee'} *
                  </Label>
                  <input
                    type="text"
                    placeholder={language === 'ar' ? 'ابحث بالاسم، الرقم، البريد أو القسم...' : 'Search by name, ID, email, or department...'}
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    className={`w-full px-3 py-2 border border-slate-300 rounded-md mt-2 text-sm ${isRTL ? 'text-right' : ''}`}
                  />
                  <Select
                    value={selectedEmployee?.id || ''}
                    onValueChange={(empId) => {
                      const emp = employees.find(e => e.id === empId);
                      setSelectedEmployee(emp);
                      setRequestType('');
                      setEmployeeSearch('');
                    }}
                  >
                    <SelectTrigger className={`mt-2 ${isRTL ? 'text-right' : ''}`}>
                      <SelectValue placeholder={language === 'ar' ? 'اختر موظفاً...' : 'Select an employee...'} />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredEmployees.length === 0 ? (
                        <SelectItem value="no-results" disabled>
                          {language === 'ar' ? 'لم يتم العثور على موظفين' : 'No employees found'}
                        </SelectItem>
                      ) : (
                        filteredEmployees.map(emp => (
                          <SelectItem key={emp.id} value={emp.id}>
                            {emp.first_name} {emp.last_name} - {emp.employee_id}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {loadingBalances && selectedEmployee && (
                    <p className="text-sm text-blue-600 mt-2">
                      {language === 'ar' ? 'جاري تحميل أرصدة الإجازات...' : 'Loading leave balances...'}
                    </p>
                  )}
                </div>

                {selectedEmployee && (
                  <div className={isRTL ? 'text-right' : ''}>
                    <Label className="text-base font-semibold">
                      {language === 'ar' ? 'نوع الطلب' : 'Request Type'} *
                    </Label>
                    <Select
                      value={requestType}
                      onValueChange={setRequestType}
                    >
                      <SelectTrigger className={`mt-2 ${isRTL ? 'text-right' : ''}`}>
                        <SelectValue placeholder={language === 'ar' ? 'اختر نوع الطلب...' : 'Select request type...'} />
                      </SelectTrigger>
                      <SelectContent>
                        {requestTypes.map(type => (
                          <SelectItem key={type.value} value={type.value}>
                            <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                              <type.icon className="w-4 h-4" />
                              <span>{type.label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {selectedEmployee && (
                <Alert className="bg-blue-50 border-blue-200">
                  <Users className="h-4 w-4 text-blue-600" />
                  <AlertDescription className="text-blue-800">
                    {language === 'ar'
                      ? `إنشاء طلب نيابة عن: ${selectedEmployee.first_name} ${selectedEmployee.last_name} (${selectedEmployee.job_title})`
                      : `Creating request on behalf of: ${selectedEmployee.first_name} ${selectedEmployee.last_name} (${selectedEmployee.job_title})`}
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* Employee Eligibility Information */}
          {selectedEmployee && (
            <EmployeeEligibilityCard employee={selectedEmployee} />
          )}

          {/* Request Form */}
          {selectedEmployee && requestType && (
            <Card className="border-0 shadow-lg">
              <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-blue-50 to-white">
                <CardTitle className={isRTL ? 'text-right' : ''}>
                  {requestTypes.find(t => t.value === requestType)?.label}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                {requestType === 'leave' && (
                  <LeaveRequestForm
                    employee={selectedEmployee}
                    leaveBalances={selectedEmployeeBalances}
                    onSubmit={(data) => createLeaveMutation.mutate(data)}
                    onCancel={() => setRequestType('')}
                    isHRMode={true}
                    allEmployees={employees}
                  />
                )}
                {requestType === 'loan' && (
                  <LoanRequestForm
                    employee={selectedEmployee}
                    onSuccess={handleRequestComplete}
                    onCancel={() => setRequestType('')}
                  />
                )}
                {requestType === 'travel' && (
                  <TravelRequestForm
                    preSelectedEmployee={selectedEmployee}
                    onSuccess={handleRequestComplete}
                    onCancel={() => setRequestType('')}
                    isHRMode={true}
                  />
                )}
                {requestType === 'letter' && (
                  <LetterRequestForm
                    employee={selectedEmployee}
                    onSuccess={handleRequestComplete}
                    onCancel={() => setRequestType('')}
                  />
                )}
                {requestType === 'expense' && (
                  <ExpenseClaimForm
                    employee={selectedEmployee}
                    onSuccess={handleRequestComplete}
                    onCancel={() => setRequestType('')}
                  />
                )}
                {requestType === 'profile_change' && (
                  <ProfileChangeRequestForm
                    employee={selectedEmployee}
                    onSuccess={handleRequestComplete}
                    onCancel={() => setRequestType('')}
                  />
                )}
                {requestType === 'payslip' && (
                  <PayslipRequestForm
                    employee={selectedEmployee}
                    onSuccess={handleRequestComplete}
                    onCancel={() => setRequestType('')}
                  />
                )}
                {requestType === 'eosb' && (
                  <EOSBRequestForm
                    employee={selectedEmployee}
                    onSuccess={handleRequestComplete}
                    onCancel={() => setRequestType('')}
                  />
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}