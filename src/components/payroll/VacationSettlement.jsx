import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Calendar, DollarSign, FileText, Download, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

export default function VacationSettlement() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [settlementType, setSettlementType] = useState('unused');
  const [selectedLeaveRequest, setSelectedLeaveRequest] = useState(null);
  const [calculatedSettlement, setCalculatedSettlement] = useState(null);
  const queryClient = useQueryClient();

  // Fetch employees
  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees-settlement'],
    queryFn: () => base44.entities.Employee.filter({ status: 'active' })
  });

  // Fetch approved leave requests for selected employee
  const { data: leaveRequests = [], isLoading: loadingLeaves } = useQuery({
    queryKey: ['approved-leaves', selectedEmployee],
    queryFn: () => base44.entities.LeaveRequest.filter({
      employee_id: selectedEmployee,
      status: 'approved',
      leave_type: 'annual'
    }),
    enabled: !!selectedEmployee && settlementType === 'advance'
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
      toast.success('Settlement processed and recorded successfully');
      setIsOpen(false);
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

    calculateMutation.mutate({
      employee_id: selectedEmployee,
      settlement_type: settlementType,
      leave_request_id: selectedLeaveRequest,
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
  };

  const selectedEmployeeData = employees.find(e => e.id === selectedEmployee);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      setIsOpen(open);
      if (!open) resetForm();
    }}>
      <DialogTrigger asChild>
        <Button className="bg-purple-600 hover:bg-purple-700">
          <Calendar className="w-4 h-4 mr-2" />
          Vacation Settlement
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Vacation Settlement Calculator</DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Employee Selection */}
          <div>
            <Label>Select Employee *</Label>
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
                ) : (
                  employees.map(emp => (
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

          {/* Calculate Button */}
          <Button 
            onClick={handleCalculate} 
            disabled={calculateMutation.isPending || !selectedEmployee}
            className="w-full bg-blue-600 hover:bg-blue-700"
          >
            {calculateMutation.isPending ? 'Calculating...' : 'Calculate Settlement'}
          </Button>

          {/* Calculated Settlement Display */}
          {calculatedSettlement && (
            <Card className="border-emerald-200 bg-emerald-50">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                  Settlement Calculation Result
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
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

                {/* Salary Breakdown */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Salary Components (Monthly)</p>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Basic Salary:</span>
                      <span className="font-semibold">{parseFloat(calculatedSettlement.basic_salary).toFixed(2)} SAR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Housing Allowance:</span>
                      <span className="font-semibold">{parseFloat(calculatedSettlement.housing_allowance).toFixed(2)} SAR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Transport Allowance:</span>
                      <span className="font-semibold">{parseFloat(calculatedSettlement.transport_allowance).toFixed(2)} SAR</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-emerald-300">
                      <span className="text-slate-600">Daily Rate (÷ 30):</span>
                      <span className="font-semibold">{calculatedSettlement.daily_rate} SAR</span>
                    </div>
                  </div>
                </div>

                {/* Total Settlement */}
                <div className="p-4 bg-gradient-to-r from-emerald-600 to-emerald-700 rounded-lg text-white">
                  <p className="text-sm opacity-90 mb-1">Total Settlement Amount</p>
                  <p className="text-3xl font-bold">{calculatedSettlement.settlement_amount} SAR</p>
                  <p className="text-xs opacity-75 mt-1">
                    {calculatedSettlement.settlement_days} days × {calculatedSettlement.daily_rate} SAR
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
              </CardContent>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}