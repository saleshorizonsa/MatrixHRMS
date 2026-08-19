import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Home, DollarSign, Download, CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import { toast } from "sonner";
import StatCard from "@/components/hrms/StatCard";

export default function HousingAllowanceSettlementPage() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [calculatedSettlement, setCalculatedSettlement] = useState(null);
  const [settlementMonths, setSettlementMonths] = useState(1);
  const [employeeSearch, setEmployeeSearch] = useState('');
  
  const queryClient = useQueryClient();

  // Fetch employees
  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees-housing'],
    queryFn: () => base44.entities.Employee.filter({ status: 'active' }),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1
  });

  // Fetch recent settlements
  const { data: recentSettlements = [] } = useQuery({
    queryKey: ['recent-housing-settlements'],
    queryFn: async () => {
      const settlements = await base44.entities.Allowance.filter(
        { allowance_type: 'housing_settlement' },
        '-created_date',
        10
      );
      return settlements;
    },
    staleTime: 3 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1
  });

  // Calculate settlement
  const calculateMutation = useMutation({
    mutationFn: async (params) => {
      const response = await base44.functions.invoke('calculateHousingAllowanceSettlement', params);
      return response.data;
    },
    onSuccess: (data) => {
      setCalculatedSettlement(data);
      if (data.eligible) {
        toast.success('Settlement calculated successfully');
      } else {
        toast.error('Employee is not eligible for housing allowance');
      }
    },
    onError: (error) => {
      toast.error(error.response?.data?.error || 'Failed to calculate settlement');
    }
  });

  // Process settlement
  const processMutation = useMutation({
    mutationFn: async (settlementData) => {
      const currentMonth = new Date().toISOString().slice(0, 7);
      
      const allowance = await base44.entities.Allowance.create({
        employee_id: settlementData.employee_id,
        payroll_month: currentMonth,
        allowance_type: 'housing_settlement',
        amount: parseFloat(settlementData.settlement_amount),
        description: `Housing Allowance Settlement - ${settlementData.months} month(s)`,
        status: 'approved',
        approved_by: (await base44.auth.me()).email,
        approval_date: new Date().toISOString().split('T')[0]
      });

      return allowance;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['allowances']);
      queryClient.invalidateQueries(['recent-housing-settlements']);
      toast.success('Settlement processed and recorded successfully');
      resetForm();
    },
    onError: (error) => {
      toast.error('Failed to process settlement');
    }
  });

  const handleCalculate = () => {
    if (!selectedEmployee) {
      toast.error('Please select an employee');
      return;
    }

    if (!settlementMonths || settlementMonths < 1) {
      toast.error('Please enter valid number of months');
      return;
    }

    calculateMutation.mutate({
      employee_id: selectedEmployee,
      months: settlementMonths
    });
  };

  const handleProcess = () => {
    if (!calculatedSettlement || !calculatedSettlement.eligible) return;
    processMutation.mutate(calculatedSettlement);
  };

  const resetForm = () => {
    setSelectedEmployee(null);
    setCalculatedSettlement(null);
    setSettlementMonths(1);
    setEmployeeSearch('');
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
          {language === 'ar' ? 'طلب بدل السكن' : 'Request for Housing Allowance'}
        </h1>
        <p className="text-slate-600">
          {language === 'ar' 
            ? 'احسب وعالج تسويات بدل السكن للموظفين (25% من الراتب الأساسي)'
            : 'Calculate and process housing allowance settlements for employees (25% of basic salary)'}
        </p>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-3 gap-6">
        <StatCard
          title="Total Settlements"
          value={recentSettlements.length}
          icon={Home}
          bgColor="from-blue-500 to-blue-600"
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
          bgColor="from-purple-500 to-purple-600"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Calculator */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Home className="w-5 h-5" />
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

              {/* Employee Details */}
              {selectedEmployeeData && (
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <h3 className="font-semibold text-slate-900 mb-3">Employee Details</h3>
                  <div className="grid md:grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-slate-600">Name</p>
                      <p className="font-semibold">{selectedEmployeeData.first_name} {selectedEmployeeData.last_name}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">Employee ID</p>
                      <p className="font-semibold">{selectedEmployeeData.employee_id}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">Department</p>
                      <p className="font-semibold">{selectedEmployeeData.department || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">Position</p>
                      <p className="font-semibold">{selectedEmployeeData.job_title || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">Basic Salary</p>
                      <p className="font-semibold">{selectedEmployeeData.basic_salary?.toLocaleString() || 'N/A'} SAR</p>
                    </div>
                    <div>
                      <p className="text-slate-600">Current Housing Allowance</p>
                      <p className="font-semibold">{selectedEmployeeData.housing_allowance?.toLocaleString() || 'N/A'} SAR</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Settlement Period */}
              <div>
                <Label>Number of Months *</Label>
                <input 
                  type="number" 
                  min="1"
                  max="12"
                  value={settlementMonths} 
                  onChange={(e) => {
                    setSettlementMonths(Number(e.target.value));
                    setCalculatedSettlement(null);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  placeholder="Enter number of months (1-12)"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Settlement period (typically used for back-payments or adjustments)
                </p>
              </div>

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
                <div className={`border-2 rounded-xl p-6 space-y-4 ${
                  calculatedSettlement.eligible 
                    ? 'border-emerald-200 bg-emerald-50' 
                    : 'border-red-200 bg-red-50'
                }`}>
                  <div className="flex items-center gap-2 mb-4">
                    {calculatedSettlement.eligible ? (
                      <>
                        <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                        <h3 className="text-lg font-semibold text-slate-900">Settlement Result</h3>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-6 h-6 text-red-600" />
                        <h3 className="text-lg font-semibold text-slate-900">Not Eligible</h3>
                      </>
                    )}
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

                  {calculatedSettlement.eligible ? (
                    <>
                      {/* Settlement Breakdown */}
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-700">Settlement Breakdown</p>
                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span className="text-slate-600">Basic Salary:</span>
                            <span className="font-semibold">{calculatedSettlement.basic_salary.toFixed(2)} SAR</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Housing Allowance Rate:</span>
                            <span className="font-semibold">25%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Monthly Housing Allowance:</span>
                            <span className="font-semibold">{calculatedSettlement.monthly_housing_allowance.toFixed(2)} SAR</span>
                          </div>
                          <div className="flex justify-between pt-2 border-t border-emerald-300">
                            <span className="text-slate-600">Settlement Period:</span>
                            <span className="font-semibold">{calculatedSettlement.months} month(s)</span>
                          </div>
                        </div>
                      </div>

                      {/* Total Settlement */}
                      <div className="p-4 bg-gradient-to-r from-emerald-600 to-emerald-700 rounded-lg text-white">
                        <p className="text-sm opacity-90 mb-1">Total Settlement Amount</p>
                        <p className="text-3xl font-bold">{calculatedSettlement.settlement_amount} SAR</p>
                        <p className="text-xs opacity-75 mt-1">
                          {calculatedSettlement.monthly_housing_allowance.toFixed(2)} SAR × {calculatedSettlement.months} month(s)
                        </p>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-3 pt-4 border-t">
                        <Button 
                          onClick={handleProcess}
                          disabled={processMutation.isPending}
                          className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                        >
                          <DollarSign className="w-4 h-4 mr-2" />
                          {processMutation.isPending ? 'Processing...' : 'Process Settlement'}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="p-4 bg-red-100 rounded-lg border border-red-300">
                      <p className="text-sm text-red-800 font-semibold mb-2">Eligibility Check Failed</p>
                      <p className="text-sm text-red-700">{calculatedSettlement.reason}</p>
                      
                      {calculatedSettlement.details && (
                        <div className="mt-3 space-y-1 text-xs text-red-600">
                          {calculatedSettlement.details.map((detail, idx) => (
                            <p key={idx}>• {detail}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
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
                    <div key={settlement.id} className="p-3 border rounded-lg hover:border-blue-300 transition-colors">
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
                          <p className="font-bold text-blue-600">{settlement.amount} SAR</p>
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
    </div>
  );
}