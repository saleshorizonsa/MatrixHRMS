import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from '@/lib/utils';
import { Calculator, FileText, CheckCircle2, CalendarIcon } from "lucide-react";
import { toast } from "sonner";

export default function EOSBCalculator({ employee, onCalculationComplete }) {
  const [formData, setFormData] = useState({
    termination_type: 'resignation',
    termination_date: new Date().toISOString().split('T')[0],
    last_basic_salary: employee?.basic_salary || 0,
    last_working_day: '',
    vacation_start_year: '',
    vacation_end_year: '',
    vacation_days_total: 0,
    overtime_hours: 0,
    other_benefits_description: '',
    other_benefits_amount: 0,
    deductions: [{ amount: 0, description: '' }]
  });

  const [result, setResult] = useState(null);

  const calculateEOSB = () => {
    if (!employee?.hire_date) {
      toast.error('Hire date is required');
      return;
    }

    const hireDate = new Date(employee.hire_date);
    const terminationDate = new Date(formData.termination_date);
    
    // Calculate service duration
    const diffTime = terminationDate - hireDate;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const years = Math.floor(diffDays / 365);
    const remainingDays = diffDays % 365;
    const months = Math.floor(remainingDays / 30);
    const days = remainingDays % 30;

    // Calculation base — standard: Basic + Housing (HRA) + Transport from employee salary data
    const basicSalaryForBase = parseFloat(formData.last_basic_salary) || 0;
    const housingAmount = employee.housing_allowance || 0;
    const transportAmount = employee.transport_allowance || 0;
    let calculationBase = basicSalaryForBase + housingAmount + transportAmount;

    // Build base breakdown string
    const baseBreakdown = `Basic (${basicSalaryForBase.toLocaleString()}) + Housing (${housingAmount.toLocaleString()}) + Transport (${transportAmount.toLocaleString()}) = ${calculationBase.toLocaleString()}`;

    // Calculate additional settlement components
    const dailySalary = calculationBase / 30;
    const vacationSalaryAmount = dailySalary * (parseFloat(formData.vacation_days_total) || 0);
    // Overtime uses ONLY basic salary (not calculation base with housing/transport)
    const basicSalary = parseFloat(formData.last_basic_salary);
    const overtimeAmount = (basicSalary / 240) * 1.5 * (parseFloat(formData.overtime_hours) || 0); // Basic salary only, 240 hours/month, 1.5x rate
    const otherBenefitsAmount = parseFloat(formData.other_benefits_amount) || 0;
    
    // Calculate total deductions
    const totalDeductions = formData.deductions.reduce((sum, d) => sum + (parseFloat(d.amount) || 0), 0);
    
    // Calculate working days pay
    let workingDaysSalary = 0;
    let workingDaysAmount = 0;
    if (formData.last_working_day) {
      const lastWorkingDate = new Date(formData.last_working_day);
      const firstDayOfMonth = new Date(lastWorkingDate.getFullYear(), lastWorkingDate.getMonth(), 1);
      const daysDiff = Math.floor((lastWorkingDate - firstDayOfMonth) / (1000 * 60 * 60 * 24)) + 1;
      workingDaysSalary = daysDiff;
      workingDaysAmount = dailySalary * daysDiff;
    }

    // Saudi Labor Law (Articles 84 & 85) calculation
    // fractionalYears is derived directly from total days so the partial year is captured
    // accurately and consistently with the `years` floor (years = Math.floor(fractionalYears)).
    // `months` and `days` above are kept only for display (years_of_service, etc.).
    const fractionalYears = diffDays / 365;
    const isResignation = formData.termination_type === 'resignation';

    // Article 84 base award: half month/year for first 5 years, full month/year thereafter
    let baseAward = 0;
    let years_0_to_5 = 0;
    let years_5_to_10 = 0;
    let years_above_10 = 0;
    let eosb_0_to_5 = 0;
    let eosb_5_to_10 = 0;
    let eosb_above_10 = 0;

    if (fractionalYears <= 5) {
      years_0_to_5 = fractionalYears;
      eosb_0_to_5 = fractionalYears * (calculationBase / 2);
      baseAward = eosb_0_to_5;
    } else if (fractionalYears <= 10) {
      years_0_to_5 = 5;
      years_5_to_10 = fractionalYears - 5;
      eosb_0_to_5 = 5 * (calculationBase / 2);
      eosb_5_to_10 = (fractionalYears - 5) * calculationBase;
      baseAward = eosb_0_to_5 + eosb_5_to_10;
    } else {
      years_0_to_5 = 5;
      years_5_to_10 = 5;
      years_above_10 = fractionalYears - 10;
      eosb_0_to_5 = 5 * (calculationBase / 2);
      eosb_5_to_10 = 5 * calculationBase;
      eosb_above_10 = (fractionalYears - 10) * calculationBase;
      baseAward = eosb_0_to_5 + eosb_5_to_10 + eosb_above_10;
    }

    // Article 85 resignation reduction (applied on top of the base award)
    let resignationMultiplier = 1;
    if (isResignation) {
      if (fractionalYears < 2) {
        resignationMultiplier = 0;
      } else if (fractionalYears < 5) {
        resignationMultiplier = 1 / 3;
      } else if (fractionalYears < 10) {
        resignationMultiplier = 2 / 3;
      } else {
        resignationMultiplier = 1;
      }
    }

    const eosbAmount = baseAward * resignationMultiplier;

    let calculationDetails = `Base: ${baseBreakdown}\n`;
    calculationDetails += `Service: ${years}y ${months}m ${days}d (${fractionalYears.toFixed(2)} years)\n`;
    calculationDetails += `Article 84 base award: ${baseAward.toLocaleString(undefined, { maximumFractionDigits: 2 })} SAR\n`;
    if (isResignation) {
      if (resignationMultiplier === 0) {
        calculationDetails += `Article 85: No EOSB — resignation before 2 years of service`;
      } else {
        const fractionLabel = resignationMultiplier === 1 ? 'full' : resignationMultiplier === 2 / 3 ? '2/3' : '1/3';
        calculationDetails += `Article 85 resignation reduction: × ${fractionLabel} = ${(baseAward * resignationMultiplier).toLocaleString(undefined, { maximumFractionDigits: 2 })} SAR`;
      }
    } else {
      calculationDetails += `Non-resignation termination: full base award applies`;
    }

    const totalSettlement = eosbAmount + vacationSalaryAmount + workingDaysAmount + overtimeAmount + otherBenefitsAmount;
    const netAmount = totalSettlement - totalDeductions;

    const calculationResult = {
      employee_id: employee.id,
      calculation_date: new Date().toISOString().split('T')[0],
      termination_type: formData.termination_type,
      hire_date: employee.hire_date,
      termination_date: formData.termination_date,
      years_of_service: years,
      months_of_service: months,
      days_of_service: days,
      last_basic_salary: parseFloat(formData.last_basic_salary),
      housing_allowance: employee.housing_allowance || 0,
      transport_allowance: employee.transport_allowance || 0,
      calculation_base: calculationBase,
      vacation_start_year: formData.vacation_start_year,
      vacation_end_year: formData.vacation_end_year,
      vacation_days_total: parseFloat(formData.vacation_days_total) || 0,
      vacation_salary_amount: vacationSalaryAmount,
      working_days_salary: workingDaysSalary,
      working_days_amount: workingDaysAmount,
      overtime_hours: parseFloat(formData.overtime_hours) || 0,
      overtime_amount: overtimeAmount,
      other_benefits_description: formData.other_benefits_description,
      other_benefits_amount: otherBenefitsAmount,
      years_0_to_5,
      years_5_to_10,
      years_above_10,
      eosb_amount_0_to_5: eosb_0_to_5,
      eosb_amount_5_to_10: eosb_5_to_10,
      eosb_amount_above_10: eosb_above_10,
      total_eosb_amount: eosbAmount,
      deductions: formData.deductions.filter(d => d.amount > 0),
      total_deductions: totalDeductions,
      net_eosb_amount: netAmount,
      calculation_details: calculationDetails,
      status: 'calculated'
    };

    setResult(calculationResult);
    toast.success('EOSB calculated successfully');
  };

  const handleSave = () => {
    if (onCalculationComplete) {
      onCalculationComplete({ ...result, status: 'calculated' });
    }
  };

  const handleSaveDraft = () => {
    if (onCalculationComplete) {
      onCalculationComplete({ ...result, status: 'draft' });
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="w-5 h-5" />
            Calculate End of Service Benefits
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>Employee</Label>
              <Input 
                value={`${employee?.first_name} ${employee?.last_name} (${employee?.employee_id})`}
                disabled
              />
            </div>
            <div>
              <Label>Hire Date</Label>
              <Input value={employee?.hire_date} disabled />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>Termination Type *</Label>
              <Select 
                value={formData.termination_type}
                onValueChange={(value) => setFormData({...formData, termination_type: value})}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="resignation">Resignation</SelectItem>
                  <SelectItem value="termination_with_cause">Termination (With Cause)</SelectItem>
                  <SelectItem value="termination_without_cause">Termination (Without Cause)</SelectItem>
                  <SelectItem value="contract_end">Contract End</SelectItem>
                  <SelectItem value="retirement">Retirement</SelectItem>
                  <SelectItem value="death">Death</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Termination Date *</Label>
              <Input 
                type="date"
                value={formData.termination_date}
                onChange={(e) => setFormData({...formData, termination_date: e.target.value})}
              />
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <Label>Basic Salary (SAR) *</Label>
              <Input 
                type="number"
                value={formData.last_basic_salary}
                onChange={(e) => setFormData({...formData, last_basic_salary: e.target.value})}
              />
            </div>
            <div>
              <Label>Last Working Day</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant={"outline"}
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !formData.last_working_day && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {formData.last_working_day ? new Date(formData.last_working_day).toLocaleDateString() : <span>Pick a date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={formData.last_working_day ? new Date(formData.last_working_day) : undefined}
                    onSelect={(date) => setFormData({...formData, last_working_day: date ? date.toISOString().split('T')[0] : ''})}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="col-span-2">
              <div className="flex items-center justify-between mb-2">
                <Label>Deductions</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFormData({
                    ...formData, 
                    deductions: [...formData.deductions, { amount: 0, description: '' }]
                  })}
                  className="text-xs"
                >
                  + Add Deduction
                </Button>
              </div>
              <div className="space-y-2">
                {formData.deductions.map((deduction, index) => (
                  <div key={index} className="grid md:grid-cols-2 gap-2 p-2 bg-slate-50 rounded-lg border">
                    <Input 
                      type="number"
                      placeholder="Amount (SAR)"
                      value={deduction.amount}
                      onChange={(e) => {
                        const newDeductions = [...formData.deductions];
                        newDeductions[index].amount = e.target.value;
                        setFormData({...formData, deductions: newDeductions});
                      }}
                    />
                    <div className="flex gap-2">
                      <Input 
                        type="text"
                        placeholder="Description"
                        value={deduction.description}
                        onChange={(e) => {
                          const newDeductions = [...formData.deductions];
                          newDeductions[index].description = e.target.value;
                          setFormData({...formData, deductions: newDeductions});
                        }}
                      />
                      {formData.deductions.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setFormData({
                            ...formData,
                            deductions: formData.deductions.filter((_, i) => i !== index)
                          })}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          ×
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm">
            <p className="font-medium text-blue-900 mb-1">Standard Calculation Base</p>
            <p className="text-blue-700">
              Basic Salary + Housing (HRA) + Transport Allowance (auto-fetched from employee salary data)
            </p>
            <div className="mt-2 text-xs text-blue-600 space-y-0.5">
              <div>Basic Salary: {(employee?.basic_salary || 0).toLocaleString()} SAR</div>
              <div>Housing Allowance: {(employee?.housing_allowance || 0).toLocaleString()} SAR</div>
              <div>Transport Allowance: {(employee?.transport_allowance || 0).toLocaleString()} SAR</div>
              <div className="font-semibold pt-1 border-t border-blue-200 mt-1">
                Total Base: {((parseFloat(formData.last_basic_salary) || 0) + (employee?.housing_allowance || 0) + (employee?.transport_allowance || 0)).toLocaleString()} SAR
              </div>
            </div>
          </div>

          <div className="border-t pt-4 mt-4">
            <h3 className="font-semibold mb-3 text-slate-900">Additional Settlement Components</h3>
            
            <div className="space-y-4">
              <div className="grid md:grid-cols-3 gap-4">
                <div>
                  <Label>Vacation Start Year</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant={"outline"}
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !formData.vacation_start_year && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.vacation_start_year ? formData.vacation_start_year : <span>Select year</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={formData.vacation_start_year ? new Date(formData.vacation_start_year, 0, 1) : undefined}
                        onSelect={(date) => setFormData({...formData, vacation_start_year: date ? date.getFullYear() : ''})}
                        captionLayout="dropdown-buttons"
                        fromYear={1900}
                        toYear={new Date().getFullYear() + 10}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <Label>Vacation End Year</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant={"outline"}
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !formData.vacation_end_year && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.vacation_end_year ? formData.vacation_end_year : <span>Select year</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={formData.vacation_end_year ? new Date(formData.vacation_end_year, 0, 1) : undefined}
                        onSelect={(date) => setFormData({...formData, vacation_end_year: date ? date.getFullYear() : ''})}
                        captionLayout="dropdown-buttons"
                        fromYear={1900}
                        toYear={new Date().getFullYear() + 10}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <Label>Total Vacation Days</Label>
                  <Input 
                    type="number"
                    placeholder="e.g., 60"
                    value={formData.vacation_days_total}
                    onChange={(e) => setFormData({...formData, vacation_days_total: e.target.value})}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label>Overtime Hours</Label>
                  <Input 
                    type="number"
                    placeholder="Total overtime hours"
                    value={formData.overtime_hours}
                    onChange={(e) => setFormData({...formData, overtime_hours: e.target.value})}
                  />
                </div>
                <div>
                  <Label>Other Benefits Amount (SAR)</Label>
                  <Input 
                    type="number"
                    placeholder="0"
                    value={formData.other_benefits_amount}
                    onChange={(e) => setFormData({...formData, other_benefits_amount: e.target.value})}
                  />
                </div>
              </div>

              <div>
                <Label>Other Benefits Description</Label>
                <Input 
                  placeholder="e.g., Annual bonus, allowances, etc."
                  value={formData.other_benefits_description}
                  onChange={(e) => setFormData({...formData, other_benefits_description: e.target.value})}
                />
              </div>
            </div>
          </div>

          <Button onClick={calculateEOSB} className="w-full bg-blue-600 hover:bg-blue-700">
            <Calculator className="w-4 h-4 mr-2" />
            Calculate EOSB
          </Button>
        </CardContent>
      </Card>

      {result && (
        <Card className="border-emerald-200 bg-emerald-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-900">
              <CheckCircle2 className="w-5 h-5" />
              Calculation Result
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-slate-600">Years of Service</p>
                <p className="text-2xl font-bold text-slate-900">
                  {result.years_of_service}y {result.months_of_service}m {result.days_of_service}d
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-600">Calculation Base</p>
                <p className="text-2xl font-bold text-slate-900">{result.calculation_base.toLocaleString()} SAR</p>
              </div>
              <div>
                <p className="text-sm text-slate-600">Termination Type</p>
                <Badge className="mt-1">{result.termination_type}</Badge>
              </div>
            </div>

            <div className="border-t pt-4">
              <p className="text-sm text-slate-600 mb-2">EOSB Calculation Breakdown:</p>
              <pre className="bg-white p-3 rounded-lg text-sm whitespace-pre-wrap border">
                {result.calculation_details}
              </pre>
            </div>

            <div className="border-t pt-4 space-y-3">
              <p className="text-sm font-semibold text-slate-700">Settlement Components:</p>
              <div className="grid md:grid-cols-2 gap-3">
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-slate-600">EOSB Amount</p>
                  <p className="text-lg font-bold text-slate-900">
                    {result.total_eosb_amount.toLocaleString()} SAR
                  </p>
                </div>
                {result.vacation_days_total > 0 && (
                  <div className="bg-white p-3 rounded-lg border">
                    <p className="text-xs text-slate-600">
                      Vacation Salary ({result.vacation_start_year} - {result.vacation_end_year}, {result.vacation_days_total}d)
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      {result.vacation_salary_amount.toLocaleString()} SAR
                    </p>
                  </div>
                )}
                {result.working_days_salary > 0 && (
                  <div className="bg-white p-3 rounded-lg border">
                    <p className="text-xs text-slate-600">Working Days Pay ({result.working_days_salary} days)</p>
                    <p className="text-lg font-bold text-slate-900">
                      {result.working_days_amount.toLocaleString()} SAR
                    </p>
                  </div>
                )}
                {result.overtime_hours > 0 && (
                  <div className="bg-white p-3 rounded-lg border">
                    <p className="text-xs text-slate-600">Overtime ({result.overtime_hours} hrs)</p>
                    <p className="text-lg font-bold text-slate-900">
                      {result.overtime_amount.toLocaleString()} SAR
                    </p>
                  </div>
                )}
                {result.other_benefits_amount > 0 && (
                  <div className="bg-white p-3 rounded-lg border">
                    <p className="text-xs text-slate-600">
                      Other Benefits {result.other_benefits_description && `(${result.other_benefits_description})`}
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      {result.other_benefits_amount.toLocaleString()} SAR
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4 pt-4 border-t">
              <div>
                <p className="text-sm text-slate-600">Total Settlement</p>
                <p className="text-xl font-bold text-emerald-600">
                  {(result.total_eosb_amount + result.vacation_salary_amount + result.working_days_amount + result.overtime_amount + result.other_benefits_amount).toLocaleString()} SAR
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-600">Deductions</p>
                {result.deductions && result.deductions.length > 0 ? (
                  <div>
                    <div className="space-y-1 mb-2">
                      {result.deductions.map((d, idx) => (
                        <div key={idx} className="text-xs text-red-600">
                          {d.description}: -{d.amount.toLocaleString()} SAR
                        </div>
                      ))}
                    </div>
                    <p className="text-xl font-bold text-red-600">
                      -{result.total_deductions.toLocaleString()} SAR
                    </p>
                  </div>
                ) : (
                  <p className="text-xl font-bold text-red-600">0 SAR</p>
                )}
              </div>
              <div>
                <p className="text-sm text-slate-600">Net Payable</p>
                <p className="text-2xl font-bold text-emerald-700">
                  {result.net_eosb_amount.toLocaleString()} SAR
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <Button onClick={handleSaveDraft} variant="outline" className="flex-1 border-amber-300 text-amber-700 hover:bg-amber-50">
                <FileText className="w-4 h-4 mr-2" />
                Save as Draft
              </Button>
              <Button onClick={handleSave} className="flex-1 bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 className="w-4 h-4 mr-2" />
                Save & Confirm
              </Button>
            </div>
            <p className="text-xs text-slate-500 text-center">
              Draft saves the full calculation for review. Confirm proceeds to the approval workflow.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}