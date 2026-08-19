import React, { useState, useEffect } from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { User, Users, Plus, X, Calendar, AlertCircle } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTranslation } from '@/components/TranslationContext';

export default function AssignShiftToEmployeesForm({
  employees = [],
  currentAssignments = [],
  onSave,
  preSelectedShift = null
}) {
  const { t } = useTranslation();
  const [assignments, setAssignments] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkSelectedEmployees, setBulkSelectedEmployees] = useState([]);
  const [bulkStartDate, setBulkStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [bulkEndDate, setBulkEndDate] = useState('');
  const [bulkIsPermanent, setBulkIsPermanent] = useState(false);

  useEffect(() => {
    if (currentAssignments && currentAssignments.length > 0) {
      setAssignments(currentAssignments);
    }
  }, [currentAssignments]);

  const addAssignment = () => {
    if (!preSelectedShift) return;
    setAssignments([
      ...assignments,
      {
        employee_id: '',
        shift_id: preSelectedShift.id,
        start_date: new Date().toISOString().split('T')[0],
        end_date: '',
        is_permanent: false,
        status: 'active',
        notes: ''
      }
    ]);
  };

  const removeAssignment = (index) => {
    const newAssignments = assignments.filter((_, i) => i !== index);
    setAssignments(newAssignments);
  };

  const updateAssignment = (index, field, value) => {
    setAssignments(prev => prev.map((a, i) => i === index ? { ...a, [field]: value } : a));
  };

  const handleSave = () => {
    onSave(assignments);
  };

  const handleBulkAdd = () => {
    const newAssignments = bulkSelectedEmployees.map(empId => ({
      employee_id: empId,
      shift_id: preSelectedShift.id,
      start_date: bulkStartDate,
      end_date: bulkIsPermanent ? '' : bulkEndDate,
      is_permanent: bulkIsPermanent,
      status: 'active',
      notes: ''
    }));
    setAssignments([...assignments, ...newAssignments]);
    setShowBulkAdd(false);
    setBulkSelectedEmployees([]);
    setBulkStartDate(new Date().toISOString().split('T')[0]);
    setBulkEndDate('');
    setBulkIsPermanent(false);
  };

  const toggleEmployeeSelection = (empId) => {
    if (bulkSelectedEmployees.includes(empId)) {
      setBulkSelectedEmployees(bulkSelectedEmployees.filter(id => id !== empId));
    } else {
      setBulkSelectedEmployees([...bulkSelectedEmployees, empId]);
    }
  };

  const departments = ['all', ...new Set(employees.map(e => e.department).filter(Boolean))];
  const filteredEmployees = selectedDepartment === 'all' 
    ? employees 
    : employees.filter(e => e.department === selectedDepartment);

  const assignedEmployeeIds = assignments.map(a => a.employee_id);
  const availableEmployees = filteredEmployees.filter(e => !assignedEmployeeIds.includes(e.id));

  const shift = preSelectedShift;

  return (
    <div className="space-y-6">
      {shift && (
        <Alert className="bg-blue-50 border-blue-200">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-sm text-blue-900">
            <strong>{shift.shift_name}:</strong> {shift.start_time} - {shift.end_time}
            {shift.working_hours && <> • {shift.working_hours}h</>}
            {shift.break_duration && <> • {shift.break_duration}min break</>}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Assign Employees to Shift</h3>
          <p className="text-sm text-slate-600">Select employees and set assignment dates</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setShowBulkAdd(true)} size="sm" variant="outline" className="border-emerald-600 text-emerald-600">
            <Users className="w-4 h-4 mr-2" />
            Bulk Add
          </Button>
          <Button onClick={addAssignment} size="sm" className="bg-emerald-600 hover:bg-emerald-700">
            <Plus className="w-4 h-4 mr-2" />
            {t('add_employee')}
          </Button>
        </div>
      </div>

      {/* Bulk Add Dialog */}
      {showBulkAdd && (
        <Card className="border-2 border-emerald-200 bg-emerald-50/50">
          <CardContent className="p-6">
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-lg">Bulk Add Employees</h4>
              <Button variant="ghost" size="sm" onClick={() => setShowBulkAdd(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="grid md:grid-cols-2 gap-4 mb-4">
              <div>
                <Label>Filter by Department</Label>
                <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Departments</SelectItem>
                    {departments.filter(d => d !== 'all').map(dept => (
                      <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>{t('start_date')} *</Label>
                <Input
                  type="date"
                  value={bulkStartDate}
                  onChange={(e) => setBulkStartDate(e.target.value)}
                />
              </div>

              <div>
                <Label>{t('end_date')}</Label>
                <Input
                  type="date"
                  value={bulkEndDate}
                  onChange={(e) => setBulkEndDate(e.target.value)}
                  min={bulkStartDate}
                  disabled={bulkIsPermanent}
                />
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="bulk-permanent"
                  checked={bulkIsPermanent}
                  onCheckedChange={(checked) => {
                    setBulkIsPermanent(checked);
                    if (checked) setBulkEndDate('');
                  }}
                />
                <label htmlFor="bulk-permanent" className="text-sm font-medium">
                  Permanent assignment
                </label>
              </div>
            </div>

            <div className="mb-4">
              <div className="flex justify-between items-center mb-2">
                <Label>Select Employees ({bulkSelectedEmployees.length} selected)</Label>
                {availableEmployees.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (bulkSelectedEmployees.length === availableEmployees.length) {
                        setBulkSelectedEmployees([]);
                      } else {
                        setBulkSelectedEmployees(availableEmployees.map(e => e.id));
                      }
                    }}
                  >
                    {bulkSelectedEmployees.length === availableEmployees.length ? 'Deselect All' : 'Select All'}
                  </Button>
                )}
              </div>
              <div className="max-h-64 overflow-y-auto border rounded-lg p-3 bg-white space-y-2">
                {availableEmployees.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-4">
                    No available employees in this department
                  </p>
                ) : (
                  availableEmployees.map(emp => (
                    <div key={emp.id} className="flex items-center space-x-2 p-2 hover:bg-slate-50 rounded">
                      <Checkbox
                        id={`emp-${emp.id}`}
                        checked={bulkSelectedEmployees.includes(emp.id)}
                        onCheckedChange={() => toggleEmployeeSelection(emp.id)}
                      />
                      <label htmlFor={`emp-${emp.id}`} className="flex-1 text-sm cursor-pointer">
                        {emp.first_name} {emp.last_name} ({emp.employee_id})
                        {emp.department && <span className="text-slate-500 ml-2">- {emp.department}</span>}
                      </label>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowBulkAdd(false)}>
                {t('cancel')}
              </Button>
              <Button
                onClick={handleBulkAdd}
                disabled={bulkSelectedEmployees.length === 0}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Add {bulkSelectedEmployees.length} Employee{bulkSelectedEmployees.length !== 1 ? 's' : ''}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {assignments.length === 0 ? (
        <Card className="border-dashed border-2">
          <CardContent className="p-12 text-center">
            <User className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p className="text-slate-500 mb-4">No employees assigned to this shift yet</p>
            <Button onClick={addAssignment} variant="outline">
              <Plus className="w-4 h-4 mr-2" />
              Assign First Employee
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {assignments.map((assignment, index) => (
            <Card key={index} className="border-l-4" style={{ borderLeftColor: shift?.color_code || '#10b981' }}>
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <User className="w-5 h-5 text-emerald-600" />
                    <h4 className="font-semibold text-slate-900">
                      Employee Assignment {index + 1}
                    </h4>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeAssignment(index)}
                    className="text-red-500 hover:text-red-700"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <Label>{t('employee')} *</Label>
                    <Select
                      value={assignment.employee_id}
                      onValueChange={(val) => updateAssignment(index, 'employee_id', val)}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t('select_employee')} />
                      </SelectTrigger>
                      <SelectContent>
                        {employees.map(emp => (
                          <SelectItem key={emp.id} value={emp.id}>
                            {emp.first_name} {emp.last_name} ({emp.employee_id})
                            {emp.department && ` - ${emp.department}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>{t('start_date')} *</Label>
                    <Input
                      type="date"
                      value={assignment.start_date}
                      onChange={(e) => updateAssignment(index, 'start_date', e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <Label>{t('end_date')}</Label>
                    <Input
                      type="date"
                      value={assignment.end_date}
                      onChange={(e) => updateAssignment(index, 'end_date', e.target.value)}
                      min={assignment.start_date}
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      Leave empty for ongoing assignment
                    </p>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id={`permanent-${index}`}
                      checked={assignment.is_permanent}
                      onCheckedChange={(checked) => {
                        setAssignments(prev => prev.map((a, i) => i === index
                          ? { ...a, is_permanent: checked, end_date: checked ? '' : a.end_date }
                          : a));
                      }}
                    />
                    <label
                      htmlFor={`permanent-${index}`}
                      className="text-sm font-medium leading-none"
                    >
                      Permanent assignment
                    </label>
                  </div>

                  <div>
                    <Label>{t('status')}</Label>
                    <Select
                      value={assignment.status}
                      onValueChange={(val) => updateAssignment(index, 'status', val)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">{t('active')}</SelectItem>
                        <SelectItem value="inactive">{t('inactive')}</SelectItem>
                        <SelectItem value="completed">{t('completed')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="md:col-span-2">
                    <Label>{t('notes')}</Label>
                    <Input
                      value={assignment.notes || ''}
                      onChange={(e) => updateAssignment(index, 'notes', e.target.value)}
                      placeholder="Additional notes"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4">
        <Button onClick={handleSave} className="bg-emerald-600 hover:bg-emerald-700">
          {t('save')} Assignments
        </Button>
      </div>
    </div>
  );
}