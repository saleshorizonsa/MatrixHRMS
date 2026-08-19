import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Calendar, DollarSign, Download, CheckCircle2, AlertCircle, Clock, FileText, User, ArrowRight, X, Check } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import StatCard from "@/components/hrms/StatCard";

export default function VacationSettlementPage() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [settlementType, setSettlementType] = useState('unused');
  const [selectedLeaveRequest, setSelectedLeaveRequest] = useState(null);
  const [calculatedSettlement, setCalculatedSettlement] = useState(null);
  const [terminationReason, setTerminationReason] = useState('resignation');
  const [terminationDate, setTerminationDate] = useState('');
  
  // New fields for detailed calculation
  const [vacationStartDate, setVacationStartDate] = useState('');
  const [vacationEndDate, setVacationEndDate] = useState('');
  const [vacationDays, setVacationDays] = useState(0);
  const [partialMonthDays, setPartialMonthDays] = useState(0);
  const [overtimeHours, setOvertimeHours] = useState(0);
  const [otherAmount, setOtherAmount] = useState(0);
  const [otherDescription, setOtherDescription] = useState('');
  const [deductions, setDeductions] = useState([{ amount: 0, description: '' }]);
  const [employeeSearch, setEmployeeSearch] = useState('');
  
  const [activeTab, setActiveTab] = useState('calculator');
  const [reviewRequest, setReviewRequest] = useState(null);
  const [reviewAction, setReviewAction] = useState(null);
  const [reviewComment, setReviewComment] = useState('');

  const queryClient = useQueryClient();

  // Fetch employees
  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees-settlement'],
    queryFn: () => base44.entities.Employee.filter({ status: 'active' }),
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
    retry: 1
  });

  // Fetch approved leave requests for selected employee
  const { data: leaveRequests = [], isLoading: loadingLeaves } = useQuery({
    queryKey: ['approved-leaves', selectedEmployee],
    queryFn: () => base44.entities.LeaveRequest.filter({
      employee_id: selectedEmployee,
      status: 'approved',
      leave_type: 'annual'
    }),
    enabled: !!selectedEmployee && settlementType === 'advance',
    staleTime: 2 * 60 * 1000, // 2 minutes
    refetchOnWindowFocus: false,
    retry: 1
  });

  // Fetch recent settlements (processed)
  const { data: recentSettlements = [] } = useQuery({
    queryKey: ['recent-settlements'],
    queryFn: async () => {
      const settlements = await base44.entities.Allowance.filter(
        { allowance_type: 'vacation_settlement' },
        '-created_date',
        10
      );
      return settlements;
    },
    staleTime: 3 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1
  });

  // Fetch pending vacation settlement requests (auto-created from HR Requests)
  const { data: pendingSettlementRequests = [], isLoading: loadingPending } = useQuery({
    queryKey: ['pending-settlement-requests'],
    queryFn: () => base44.entities.VacationSettlementRequest.list('-created_date', 50),
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1
  });

  // Fetch employees for lookup in pending requests
  const { data: allEmployees = [] } = useQuery({
    queryKey: ['all-employees-lookup'],
    queryFn: () => base44.entities.Employee.list(),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1
  });

  // Approve/Reject pending settlement requests
  const reviewMutation = useMutation({
    mutationFn: async ({ id, action, comment }) => {
      const user = await base44.auth.me();
      const today = new Date().toISOString().split('T')[0];
      if (action === 'approve') {
        return base44.entities.VacationSettlementRequest.update(id, {
          status: 'approved',
          supervisor_approved_by: user.email,
          supervisor_approval_date: today,
          supervisor_comments: comment
        });
      } else {
        return base44.entities.VacationSettlementRequest.update(id, {
          status: 'rejected',
          rejected_by: user.email,
          rejection_date: today,
          rejection_reason: comment
        });
      }
    },
    onSuccess: (_, { action }) => {
      queryClient.invalidateQueries(['pending-settlement-requests']);
      setReviewRequest(null);
      setReviewComment('');
      toast.success(action === 'approve' ? 'Request approved successfully' : 'Request rejected');
    },
    onError: () => toast.error('Failed to update request')
  });

  // Calculate settlement
  const calculateMutation = useMutation({
    mutationFn: async (params) => {
      const response = await base44.functions.invoke('calculateVacationSettlement', params);
      return response.data;
    },
    onSuccess: (data) => {
      setCalculatedSettlement(data);
      toast.success('Settlement calculated successfully');
    },
    onError: (error) => {
      toast.error(error.response?.data?.error || 'Failed to calculate settlement');
    }
  });

  // Process settlement (create allowance record)
  const processMutation = useMutation({
    mutationFn: async (settlementData) => {
      const currentMonth = new Date().toISOString().slice(0, 7);
      
      // Create allowance record
      const allowance = await base44.entities.Allowance.create({
        employee_id: settlementData.employee_id,
        payroll_month: currentMonth,
        allowance_type: 'vacation_settlement',
        amount: parseFloat(settlementData.settlement_amount),
        description: `${settlementData.settlement_details.type} - ${settlementData.settlement_days} days`,
        status: 'approved',
        approved_by: (await base44.auth.me()).email,
        approval_date: new Date().toISOString().split('T')[0]
      });

      // If unused vacation payout, reduce the leave balance
      if (settlementData.settlement_type === 'unused' && settlementData.settlement_details.balance_id) {
        await base44.entities.LeaveBalance.update(settlementData.settlement_details.balance_id, {
          remaining: 0,
          used: settlementData.settlement_days,
          notes: `Vacation settlement processed on ${new Date().toLocaleDateString()}`
        });
      }

      return allowance;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['allowances']);
      queryClient.invalidateQueries(['leave-balances']);
      queryClient.invalidateQueries(['recent-settlements']);
      toast.success('Settlement processed and recorded successfully');
      resetForm();
    },
    onError: (error) => {
      toast.error('Failed to process settlement');
    }
  });

  // Generate PDF
  const generatePDF = async () => {
    try {
      const params = {
        employee_id: selectedEmployee,
        settlement_type: settlementType,
        leave_request_id: selectedLeaveRequest,
        termination_reason: settlementType === 'eosb' ? terminationReason : null,
        termination_date: settlementType === 'eosb' ? terminationDate : null,
        generate_pdf: true
      };

      const response = await base44.functions.invoke('calculateVacationSettlement', params);
      
      // Create blob and download
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vacation_settlement_${selectedEmployee}_${Date.now()}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      
      toast.success('PDF generated successfully');
    } catch (error) {
      toast.error('Failed to generate PDF');
    }
  };

  const handleCalculate = () => {
    if (!selectedEmployee) {
      toast.error('Please select an employee');
      return;
    }

    if (settlementType === 'advance' && !selectedLeaveRequest) {
      toast.error('Please select an approved leave request');
      return;
    }

    if (settlementType === 'eosb' && (!terminationReason || !terminationDate)) {
      toast.error('Please provide termination reason and date for EOSB');
      return;
    }

    calculateMutation.mutate({
      employee_id: selectedEmployee,
      settlement_type: settlementType,
      leave_request_id: selectedLeaveRequest,
      termination_reason: settlementType === 'eosb' ? terminationReason : null,
      termination_date: settlementType === 'eosb' ? terminationDate : null,
      // New detailed fields
      vacation_start_date: vacationStartDate || null,
      vacation_end_date: vacationEndDate || null,
      vacation_days: vacationDays || 0,
      partial_month_days: partialMonthDays || 0,
      overtime_hours: overtimeHours || 0,
      other_amount: otherAmount || 0,
      other_description: otherDescription || '',
      deductions: deductions.filter(d => d.amount > 0),
      generate_pdf: false
    });
  };

  const handleProcess = () => {
    if (!calculatedSettlement) return;
    processMutation.mutate(calculatedSettlement);
  };

  const resetForm = () => {
    setSelectedEmployee(null);
    setSettlementType('unused');
    setSelectedLeaveRequest(null);
    setCalculatedSettlement(null);
    setTerminationReason('resignation');
    setTerminationDate('');
    setVacationStartDate('');
    setVacationEndDate('');
    setVacationDays(0);
    setPartialMonthDays(0);
    setOvertimeHours(0);
    setOtherAmount(0);
    setOtherDescription('');
    setDeductions([{ amount: 0, description: '' }]);
    };

  const selectedEmployeeData = employees.find(e => e.id === selectedEmployee);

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
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          {language === 'ar' ? 'تسوية الإجازات' : 'Vacation Settlement'}
        </h1>
        <p className="text-slate-600">
          {language === 'ar' 
            ? 'احسب وعالج تسويات الإجازات للموظفين المغادرين أو الإجازات المعتمدة'
            : 'Calculate and process vacation settlements for departing employees or approved leaves'}
        </p>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-3 gap-6">
        <StatCard
          title="Total Settlements"
          value={recentSettlements.length}
          icon={Calendar}
          bgColor="from-purple-500 to-purple-600"
        />
        <StatCard
          title="This Month"
          value={recentSettlements.filter(s => s.created_date?.startsWith(new Date().toISOString().slice(0, 7))).length}
          icon={CheckCircle2}
          bgColor="from-emerald-500 to-emerald-600"
        />
        <StatCard
          title="Total Amount"
          value={`${recentSettlements.reduce((sum, s) => sum + (s.amount || 0), 0).toLocaleString()} SAR`}
          icon={DollarSign}
          bgColor="from-blue-500 to-blue-600"
        />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-white border-2 border-slate-200 p-1">
          <TabsTrigger value="calculator" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
            <Calendar className="w-4 h-4 mr-2" />
            Settlement Calculator
          </TabsTrigger>
          <TabsTrigger value="pending" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white relative">
            <Clock className="w-4 h-4 mr-2" />
            Pending Requests
            {pendingSettlementRequests.filter(r => r.status === 'pending_supervisor').length > 0 && (
              <span className="ml-2 bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5 font-bold">
                {pendingSettlementRequests.filter(r => r.status === 'pending_supervisor').length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Calculator Tab */}
        <TabsContent value="calculator">
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Calculator */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                Settlement Calculator
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Employee Selection */}
              <div>
                <Label>Select Employee *</Label>
                <input
                  type="text"
                  placeholder="Search by name, ID, email, or department..."
                  value={employeeSearch}
                  onChange={(e) => setEmployeeSearch(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md mb-2 text-sm"
                />
                <Select value={selectedEmployee} onValueChange={(val) => {
                  setSelectedEmployee(val);
                  setCalculatedSettlement(null);
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose employee..." />
                  </SelectTrigger>
                  <SelectContent>
                    {loadingEmployees ? (
                      <SelectItem value="loading" disabled>Loading employees...</SelectItem>
                    ) : filteredEmployees.length === 0 ? (
                      <SelectItem value="none" disabled>No employees found</SelectItem>
                    ) : (
                      filteredEmployees.map(emp => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.first_name} {emp.last_name} - {emp.employee_id}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              {/* Settlement Type */}
              <div>
                <Label>Settlement Type *</Label>
                <Select value={settlementType} onValueChange={(val) => {
                  setSettlementType(val);
                  setSelectedLeaveRequest(null);
                  setCalculatedSettlement(null);
                }}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unused">Unused Vacation Payout</SelectItem>
                    <SelectItem value="advance">Approved Vacation Advance</SelectItem>
                    <SelectItem value="eosb">End of Service Benefit (EOSB)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-500 mt-1">
                  {settlementType === 'unused' 
                    ? 'Calculate payout for unused annual leave days (typically for leaving employees)'
                    : 'Calculate advance payment for approved upcoming vacation'}
                </p>
              </div>

              {/* Leave Request Selection (only for advance) */}
              {settlementType === 'advance' && (
                <div>
                  <Label>Select Approved Leave Request *</Label>
                  <Select value={selectedLeaveRequest} onValueChange={(val) => {
                    setSelectedLeaveRequest(val);
                    setCalculatedSettlement(null);
                    const leave = leaveRequests.find(lr => lr.id === val);
                    if (leave) {
                      setVacationDays(leave.total_days);
                    }
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose leave request..." />
                    </SelectTrigger>
                    <SelectContent>
                      {loadingLeaves ? (
                        <SelectItem value="loading" disabled>Loading leave requests...</SelectItem>
                      ) : leaveRequests.length === 0 ? (
                        <SelectItem value="none" disabled>No approved leave requests found</SelectItem>
                      ) : (
                        leaveRequests.map(leave => (
                          <SelectItem key={leave.id} value={leave.id}>
                            {leave.start_date} to {leave.end_date} ({leave.total_days} days)
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Detailed Settlement Components */}
              <div className="border-t pt-4 space-y-4">
                <h3 className="font-semibold text-slate-900">Detailed Settlement Components</h3>
                
                {/* Vacation Salary Period */}
                <div className="grid md:grid-cols-3 gap-4">
                  <div>
                    <Label>Vacation Start Date</Label>
                    <input 
                      type="date" 
                      value={vacationStartDate} 
                      onChange={(e) => setVacationStartDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <Label>Vacation End Date</Label>
                    <input 
                      type="date" 
                      value={vacationEndDate} 
                      onChange={(e) => setVacationEndDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <Label>Vacation Days</Label>
                    <input 
                      type="number" 
                      value={vacationDays} 
                      onChange={(e) => setVacationDays(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      placeholder="e.g., 21"
                    />
                  </div>
                </div>

                {/* Work Days & Overtime */}
                <div className="grid md:grid-cols-3 gap-4">
                  <div>
                    <Label>Work Days</Label>
                    <input 
                      type="number" 
                      value={partialMonthDays} 
                      onChange={(e) => setPartialMonthDays(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      placeholder="e.g., 21 days"
                    />
                  </div>
                  <div>
                    <Label>Overtime (hours)</Label>
                    <input 
                      type="number" 
                      step="0.5"
                      value={overtimeHours} 
                      onChange={(e) => setOvertimeHours(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      placeholder="e.g., 40"
                    />
                  </div>
                  <div>
                    <Label>Other Amount (SAR)</Label>
                    <input 
                      type="number" 
                      step="0.01"
                      value={otherAmount} 
                      onChange={(e) => setOtherAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md"
                      placeholder="e.g., 500"
                    />
                  </div>
                </div>

                <div>
                  <Label>Other Description</Label>
                  <input 
                    type="text" 
                    value={otherDescription} 
                    onChange={(e) => setOtherDescription(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                    placeholder="Description for other amount..."
                  />
                </div>

                {/* Deductions Section */}
                <div className="pt-4 border-t space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="font-semibold">Deductions</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeductions([...deductions, { amount: 0, description: '' }])}
                      className="text-xs"
                    >
                      + Add Deduction
                    </Button>
                  </div>
                  {deductions.map((deduction, index) => (
                    <div key={index} className="grid md:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border">
                      <div>
                        <Label className="text-xs">Amount (SAR)</Label>
                        <input 
                          type="number" 
                          step="0.01"
                          value={deduction.amount} 
                          onChange={(e) => {
                            const newDeductions = [...deductions];
                            newDeductions[index].amount = Number(e.target.value);
                            setDeductions(newDeductions);
                          }}
                          className="w-full px-3 py-2 border border-slate-300 rounded-md"
                          placeholder="0.00"
                        />
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <Label className="text-xs">Description</Label>
                          <input 
                            type="text" 
                            value={deduction.description} 
                            onChange={(e) => {
                              const newDeductions = [...deductions];
                              newDeductions[index].description = e.target.value;
                              setDeductions(newDeductions);
                            }}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md"
                            placeholder="Description..."
                          />
                        </div>
                        {deductions.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeductions(deductions.filter((_, i) => i !== index))}
                            className="mt-5 text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            ×
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* EOSB Options */}
              {settlementType === 'eosb' && (
                <>
                  <div>
                    <Label>Termination Reason *</Label>
                    <Select value={terminationReason} onValueChange={(val) => {
                      setTerminationReason(val);
                      setCalculatedSettlement(null);
                    }}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="resignation">Resignation</SelectItem>
                        <SelectItem value="termination_with_cause">Termination with Cause</SelectItem>
                        <SelectItem value="termination_without_cause">Termination without Cause</SelectItem>
                        <SelectItem value="contract_end">Contract End</SelectItem>
                        <SelectItem value="retirement">Retirement</SelectItem>
                        <SelectItem value="death">Death</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Termination Date *</Label>
                    <input 
                      type="date" 
                      value={terminationDate} 
                      onChange={(e) => {
                        setTerminationDate(e.target.value);
                        setCalculatedSettlement(null);
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md"
                    />
                  </div>
                </>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3">
                <Button 
                  onClick={handleCalculate} 
                  disabled={calculateMutation.isPending || !selectedEmployee}
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  {calculateMutation.isPending ? 'Calculating...' : 'Calculate Settlement'}
                </Button>
                <Button 
                  onClick={resetForm} 
                  variant="outline"
                  className="px-6"
                >
                  Reset
                </Button>
              </div>

              {/* Calculated Settlement Display */}
              {calculatedSettlement && (
                <div className="border-2 border-emerald-200 bg-emerald-50 rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2 mb-4">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                    <h3 className="text-lg font-semibold text-slate-900">Settlement Result</h3>
                  </div>

                  {/* Employee Info */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-slate-600">Employee</p>
                      <p className="font-semibold">{calculatedSettlement.employee_name}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">Department</p>
                      <p className="font-semibold">{calculatedSettlement.department || 'N/A'}</p>
                    </div>
                  </div>

                  {/* Settlement Details */}
                  <div className="p-3 bg-white rounded-lg border border-emerald-200">
                    <p className="text-xs text-slate-600 mb-2">Settlement Type</p>
                    <Badge className="bg-purple-100 text-purple-700">
                      {calculatedSettlement.settlement_details.type}
                    </Badge>
                    <div className="mt-2 text-sm">
                      <span className="text-slate-600">Days: </span>
                      <span className="font-bold">{calculatedSettlement.settlement_days}</span>
                    </div>
                  </div>

                  {/* Settlement Breakdown */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">Settlement Breakdown</p>
                    <div className="space-y-1 text-sm">
                      {calculatedSettlement.breakdown?.partial_month_salary > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-600">
                            Work Day Pay ({calculatedSettlement.breakdown.partial_month_days} days):
                          </span>
                          <span className="font-semibold">{calculatedSettlement.breakdown.partial_month_salary.toFixed(2)} SAR</span>
                        </div>
                      )}
                      {calculatedSettlement.breakdown?.vacation_salary > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-600">
                            Vacation Pay ({calculatedSettlement.breakdown.vacation_days || 0} days):
                          </span>
                          <span className="font-semibold">{calculatedSettlement.breakdown.vacation_salary.toFixed(2)} SAR</span>
                        </div>
                      )}
                      {calculatedSettlement.breakdown?.overtime_pay > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-600">
                            Overtime Pay ({calculatedSettlement.breakdown.overtime_hours} hrs):
                          </span>
                          <span className="font-semibold">{calculatedSettlement.breakdown.overtime_pay.toFixed(2)} SAR</span>
                        </div>
                      )}
                      {calculatedSettlement.breakdown?.other_amount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-600">
                            Other {calculatedSettlement.breakdown.other_description ? 
                              `(${calculatedSettlement.breakdown.other_description})` : ''}:
                          </span>
                          <span className="font-semibold">{calculatedSettlement.breakdown.other_amount.toFixed(2)} SAR</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t border-emerald-300">
                        <span className="text-slate-600">Gross Settlement:</span>
                        <span className="font-semibold">{calculatedSettlement.gross_settlement || calculatedSettlement.settlement_amount} SAR</span>
                      </div>
                      {calculatedSettlement.breakdown?.deductions && calculatedSettlement.breakdown.deductions.length > 0 && (
                        <div className="space-y-1 pt-2 border-t border-red-200">
                          <p className="text-xs font-semibold text-red-700">Deductions:</p>
                          {calculatedSettlement.breakdown.deductions.map((deduction, idx) => (
                            <div key={idx} className="flex justify-between text-red-600 text-sm">
                              <span>{deduction.description || `Deduction ${idx + 1}`}:</span>
                              <span className="font-semibold">-{deduction.amount.toFixed(2)} SAR</span>
                            </div>
                          ))}
                          <div className="flex justify-between text-red-700 font-bold border-t border-red-200 pt-1">
                            <span>Total Deductions:</span>
                            <span>-{calculatedSettlement.breakdown.deductions.reduce((sum, d) => sum + d.amount, 0).toFixed(2)} SAR</span>
                          </div>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t border-emerald-300">
                        <span className="text-slate-600">Daily Rate:</span>
                        <span className="font-semibold">{calculatedSettlement.daily_rate} SAR</span>
                      </div>
                    </div>
                  </div>

                  {/* EOSB Breakdown (if applicable) */}
                  {calculatedSettlement.eosb_breakdown && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700">EOSB Calculation Breakdown</p>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Years of Service:</span>
                          <span className="font-semibold">{calculatedSettlement.eosb_breakdown.years_of_service}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Calculation Base:</span>
                          <span className="font-semibold">{calculatedSettlement.eosb_breakdown.calculation_base} SAR</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Termination Reason:</span>
                          <span className="font-semibold capitalize">{calculatedSettlement.eosb_breakdown.termination_reason?.replace(/_/g, ' ')}</span>
                        </div>
                        {calculatedSettlement.eosb_breakdown.years_0_to_5 > 0 && (
                          <div className="flex justify-between pt-1 border-t border-slate-300">
                            <span className="text-slate-600">Years 0-5 ({calculatedSettlement.eosb_breakdown.years_0_to_5} yrs × 0.5 salary):</span>
                            <span className="font-semibold">{calculatedSettlement.eosb_breakdown.eosb_0_to_5} SAR</span>
                          </div>
                        )}
                        {calculatedSettlement.eosb_breakdown.years_5_to_10 > 0 && (
                          <div className="flex justify-between">
                            <span className="text-slate-600">Years 5-10 ({calculatedSettlement.eosb_breakdown.years_5_to_10} yrs × 1 salary):</span>
                            <span className="font-semibold">{calculatedSettlement.eosb_breakdown.eosb_5_to_10} SAR</span>
                          </div>
                        )}
                        {calculatedSettlement.eosb_breakdown.years_above_10 > 0 && (
                          <div className="flex justify-between">
                            <span className="text-slate-600">Years 10+ ({calculatedSettlement.eosb_breakdown.years_above_10} yrs × 1.5 salary):</span>
                            <span className="font-semibold">{calculatedSettlement.eosb_breakdown.eosb_above_10} SAR</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Total Settlement */}
                  <div className="p-4 bg-gradient-to-r from-emerald-600 to-emerald-700 rounded-lg text-white">
                    <p className="text-sm opacity-90 mb-1">Net Settlement Amount</p>
                    <p className="text-3xl font-bold">{calculatedSettlement.settlement_amount} SAR</p>
                    <p className="text-xs opacity-75 mt-1">
                      {calculatedSettlement.settlement_days ? `${calculatedSettlement.settlement_days} days × ${calculatedSettlement.daily_rate} SAR` : 'EOSB amount based on service years and termination reason'}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-4 border-t">
                    <Button 
                      onClick={generatePDF}
                      variant="outline"
                      className="flex-1"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Generate PDF
                    </Button>
                    <Button 
                      onClick={handleProcess}
                      disabled={processMutation.isPending}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                    >
                      <DollarSign className="w-4 h-4 mr-2" />
                      {processMutation.isPending ? 'Processing...' : 'Process Settlement'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Settlements */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Recent Settlements</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {recentSettlements.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <AlertCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p className="text-sm">No settlements processed yet</p>
                  </div>
                ) : (
                  recentSettlements.map((settlement) => (
                    <div key={settlement.id} className="p-3 border rounded-lg hover:border-emerald-300 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm text-slate-900 truncate">
                            Employee ID: {settlement.employee_id.substring(0, 8)}
                          </p>
                          <p className="text-xs text-slate-600 mt-1">{settlement.description}</p>
                          <p className="text-xs text-slate-500 mt-1">
                            {new Date(settlement.created_date).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-emerald-600">{settlement.amount} SAR</p>
                          <Badge variant="outline" className="mt-1 text-xs">
                            {settlement.status}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
        </TabsContent>

        {/* Pending Requests Tab */}
        <TabsContent value="pending">
          <Card>
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                Pending Settlement Requests
                <Badge className="bg-amber-100 text-amber-700 ml-2">
                  {pendingSettlementRequests.filter(r => r.status === 'pending_supervisor').length} pending
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {loadingPending ? (
                <p className="text-center text-slate-500 py-8">Loading requests...</p>
              ) : pendingSettlementRequests.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p>No settlement requests found</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingSettlementRequests.map((req) => {
                    const emp = allEmployees.find(e => e.id === req.employee_id);
                    const isPending = req.status === 'pending_supervisor';
                    const isApproved = req.status === 'approved';
                    const isRejected = req.status === 'rejected';

                    return (
                      <div key={req.id} className={`p-4 border-2 rounded-xl transition-all ${
                        isPending ? 'border-amber-200 bg-amber-50/40' :
                        isApproved ? 'border-emerald-200 bg-emerald-50/40' :
                        'border-red-200 bg-red-50/40'
                      }`}>
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <User className="w-4 h-4 text-slate-500" />
                              <p className="font-semibold text-slate-900">
                                {emp ? `${emp.first_name} ${emp.last_name}` : req.employee_id}
                              </p>
                              {emp && <span className="text-xs text-slate-500">({emp.employee_id})</span>}
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs text-slate-600 mt-1">
                              <span className="bg-slate-100 px-2 py-0.5 rounded capitalize font-medium">{req.settlement_type}</span>
                              {req.vacation_days > 0 && <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded">{req.vacation_days} days</span>}
                              {req.vacation_start_date && (
                                <span className="bg-purple-50 text-purple-700 px-2 py-0.5 rounded">
                                  {req.vacation_start_date} → {req.vacation_end_date}
                                </span>
                              )}
                              {emp?.department && <span className="bg-slate-100 px-2 py-0.5 rounded">{emp.department}</span>}
                            </div>
                            <p className="text-xs text-slate-400 mt-1.5">
                              Requested by: {req.requested_by} • {new Date(req.created_date).toLocaleDateString()}
                            </p>
                            {isRejected && req.rejection_reason && (
                              <p className="text-xs text-red-600 mt-1">Rejection reason: {req.rejection_reason}</p>
                            )}
                            {isApproved && req.supervisor_comments && (
                              <p className="text-xs text-emerald-700 mt-1">Note: {req.supervisor_comments}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge className={
                              isPending ? 'bg-amber-100 text-amber-700' :
                              isApproved ? 'bg-emerald-100 text-emerald-700' :
                              'bg-red-100 text-red-700'
                            }>
                              {isPending ? 'Pending Review' : isApproved ? 'Approved' : 'Rejected'}
                            </Badge>
                            {isPending && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-blue-600 border-blue-300 hover:bg-blue-50 text-xs"
                                  onClick={() => {
                                    setSelectedEmployee(req.employee_id);
                                    setSettlementType(req.settlement_type);
                                    if (req.vacation_days) setVacationDays(req.vacation_days);
                                    if (req.vacation_start_date) setVacationStartDate(req.vacation_start_date);
                                    if (req.vacation_end_date) setVacationEndDate(req.vacation_end_date);
                                    if (req.leave_request_id) setSelectedLeaveRequest(req.leave_request_id);
                                    setCalculatedSettlement(null);
                                    setActiveTab('calculator');
                                    toast.info('Employee loaded in calculator. Review and process.');
                                  }}
                                >
                                  <ArrowRight className="w-3 h-3 mr-1" />
                                  Process
                                </Button>
                                <Button
                                  size="sm"
                                  className="bg-emerald-600 hover:bg-emerald-700 text-xs"
                                  onClick={() => { setReviewRequest(req); setReviewAction('approve'); setReviewComment(''); }}
                                >
                                  <Check className="w-3 h-3 mr-1" />
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-red-600 border-red-300 hover:bg-red-50 text-xs"
                                  onClick={() => { setReviewRequest(req); setReviewAction('reject'); setReviewComment(''); }}
                                >
                                  <X className="w-3 h-3 mr-1" />
                                  Reject
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Review Dialog */}
      <Dialog open={!!reviewRequest} onOpenChange={() => setReviewRequest(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className={`flex items-center gap-2 ${reviewAction === 'approve' ? 'text-emerald-700' : 'text-red-700'}`}>
              {reviewAction === 'approve' ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
              {reviewAction === 'approve' ? 'Approve' : 'Reject'} Settlement Request
            </DialogTitle>
          </DialogHeader>
          {reviewRequest && (() => {
            const emp = allEmployees.find(e => e.id === reviewRequest.employee_id);
            return (
              <div className="space-y-4">
                <div className="p-3 bg-slate-50 rounded-lg text-sm space-y-1">
                  <p><span className="text-slate-500">Employee:</span> <span className="font-semibold">{emp ? `${emp.first_name} ${emp.last_name}` : reviewRequest.employee_id}</span></p>
                  <p><span className="text-slate-500">Type:</span> <span className="capitalize font-semibold">{reviewRequest.settlement_type}</span></p>
                  {reviewRequest.vacation_days > 0 && <p><span className="text-slate-500">Days:</span> <span className="font-semibold">{reviewRequest.vacation_days}</span></p>}
                </div>
                <div>
                  <Label className="mb-1 block">{reviewAction === 'reject' ? 'Rejection Reason *' : 'Comments (Optional)'}</Label>
                  <Textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={reviewAction === 'reject' ? 'Provide a reason for rejection...' : 'Add optional comments...'}
                    rows={3}
                  />
                </div>
              </div>
            );
          })()}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReviewRequest(null)}>Cancel</Button>
            <Button
              disabled={reviewAction === 'reject' && !reviewComment || reviewMutation.isPending}
              className={reviewAction === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}
              onClick={() => reviewMutation.mutate({ id: reviewRequest.id, action: reviewAction, comment: reviewComment })}
            >
              {reviewMutation.isPending ? 'Saving...' : reviewAction === 'approve' ? 'Confirm Approve' : 'Confirm Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}