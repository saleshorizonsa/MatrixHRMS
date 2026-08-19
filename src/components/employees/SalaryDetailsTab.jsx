import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { DollarSign, TrendingUp, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function SalaryDetailsTab({ formData, setFormData, selectedPosition }) {
  const [autoCalculate, setAutoCalculate] = useState(true);
  const [salaryWarning, setSalaryWarning] = useState(null);

  // Check salary against position budget
  useEffect(() => {
    if (selectedPosition && formData.basic_salary > 0) {
      const minSalary = parseFloat(selectedPosition.salary_range_min) || 0;
      const maxSalary = parseFloat(selectedPosition.salary_range_max) || 0;
      const basicSalary = parseFloat(formData.basic_salary);

      if (maxSalary > 0 && basicSalary > maxSalary) {
        setSalaryWarning({
          type: 'error',
          message: `⚠️ Salary ${basicSalary.toLocaleString()} SAR exceeds position budget! Maximum allowed: ${maxSalary.toLocaleString()} SAR`
        });
      } else if (minSalary > 0 && basicSalary < minSalary) {
        setSalaryWarning({
          type: 'warning',
          message: `⚠️ Salary ${basicSalary.toLocaleString()} SAR is below position minimum. Minimum: ${minSalary.toLocaleString()} SAR`
        });
      } else {
        setSalaryWarning(null);
      }
    } else {
      setSalaryWarning(null);
    }
  }, [formData.basic_salary, selectedPosition]);

  // Auto-calculate housing and transport allowances
  useEffect(() => {
    if (autoCalculate && formData.basic_salary > 0) {
      const housing = formData.basic_salary * 0.25; // 25% of basic
      const transport = formData.basic_salary * 0.10; // 10% of basic
      
      setFormData({
        ...formData,
        housing_allowance: parseFloat(housing.toFixed(2)),
        transport_allowance: parseFloat(transport.toFixed(2))
      });
    }
  }, [formData.basic_salary, autoCalculate]);

  const totalSalary = 
    parseFloat(formData.basic_salary || 0) + 
    parseFloat(formData.housing_allowance || 0) + 
    parseFloat(formData.transport_allowance || 0) + 
    parseFloat(formData.food_allowance || 0) + 
    parseFloat(formData.other_allowances || 0);

  return (
    <div className="space-y-6">
      {/* Salary Budget Warning */}
      {salaryWarning && (
        <Alert className={salaryWarning.type === 'error' ? 'bg-red-50 border-red-300' : 'bg-amber-50 border-amber-300'}>
          <AlertCircle className={`h-5 w-5 ${salaryWarning.type === 'error' ? 'text-red-600' : 'text-amber-600'}`} />
          <AlertDescription className={`text-sm font-semibold ${salaryWarning.type === 'error' ? 'text-red-900' : 'text-amber-900'}`}>
            {salaryWarning.message}
          </AlertDescription>
        </Alert>
      )}
      
      {/* Basic Salary */}
      <Card className="border-emerald-200">
        <CardHeader className="bg-gradient-to-r from-emerald-50 to-white border-b">
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-600" />
            Basic Salary
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="space-y-4">
            <div>
              <Label>Basic Salary (SAR) *</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.basic_salary || ''}
                onChange={(e) => setFormData({ ...formData, basic_salary: parseFloat(e.target.value) || 0 })}
                placeholder="0.00"
                required
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="auto-calculate"
                checked={autoCalculate}
                onCheckedChange={setAutoCalculate}
              />
              <label
                htmlFor="auto-calculate"
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
              >
                Auto-calculate housing (25%) and transport (10%) allowances
              </label>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Allowances */}
      <Card className="border-blue-200">
        <CardHeader className="bg-gradient-to-r from-blue-50 to-white border-b">
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            Allowances
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>Housing Allowance (SAR)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.housing_allowance || ''}
                onChange={(e) => setFormData({ ...formData, housing_allowance: parseFloat(e.target.value) || 0 })}
                placeholder="0.00"
                disabled={autoCalculate}
              />
              {autoCalculate && formData.basic_salary > 0 && (
                <p className="text-xs text-slate-500 mt-1">
                  Calculated: 25% of basic salary
                </p>
              )}
            </div>

            <div>
              <Label>Transport Allowance (SAR)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.transport_allowance || ''}
                onChange={(e) => setFormData({ ...formData, transport_allowance: parseFloat(e.target.value) || 0 })}
                placeholder="0.00"
                disabled={autoCalculate}
              />
              {autoCalculate && formData.basic_salary > 0 && (
                <p className="text-xs text-slate-500 mt-1">
                  Calculated: 10% of basic salary
                </p>
              )}
            </div>

            <div>
              <Label>Food Allowance (SAR)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.food_allowance || ''}
                onChange={(e) => setFormData({ ...formData, food_allowance: parseFloat(e.target.value) || 0 })}
                placeholder="0.00"
              />
            </div>

            <div>
              <Label>Other Allowances (SAR)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.other_allowances || ''}
                onChange={(e) => setFormData({ ...formData, other_allowances: parseFloat(e.target.value) || 0 })}
                placeholder="0.00"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Total Package Summary */}
      <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50">
        <CardHeader className="border-b border-purple-200">
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-purple-600" />
            Salary Package Summary
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="space-y-3">
            <div className="flex justify-between items-center py-2 border-b border-purple-100">
              <span className="text-slate-600">Basic Salary</span>
              <span className="font-semibold text-slate-900">
                {parseFloat(formData.basic_salary || 0).toLocaleString()} SAR
              </span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-purple-100">
              <span className="text-slate-600">Housing Allowance</span>
              <span className="font-semibold text-slate-900">
                {parseFloat(formData.housing_allowance || 0).toLocaleString()} SAR
              </span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-purple-100">
              <span className="text-slate-600">Transport Allowance</span>
              <span className="font-semibold text-slate-900">
                {parseFloat(formData.transport_allowance || 0).toLocaleString()} SAR
              </span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-purple-100">
              <span className="text-slate-600">Food Allowance</span>
              <span className="font-semibold text-slate-900">
                {parseFloat(formData.food_allowance || 0).toLocaleString()} SAR
              </span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-purple-100">
              <span className="text-slate-600">Other Allowances</span>
              <span className="font-semibold text-slate-900">
                {parseFloat(formData.other_allowances || 0).toLocaleString()} SAR
              </span>
            </div>
            <div className="flex justify-between items-center py-3 bg-white rounded-lg px-3 mt-3">
              <span className="font-bold text-slate-900 text-lg">
                Total Gross Salary
              </span>
              <span className="font-bold text-2xl text-purple-600">
                {totalSalary.toLocaleString()} SAR
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}