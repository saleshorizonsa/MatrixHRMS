import React, { useState, useEffect } from 'react';
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarIcon, FileText, Loader, Search, Users } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { format, isAfter, isBefore, isEqual } from "date-fns";
import { toast } from "sonner";

export default function TimesheetPDFGenerator({ allEmployees: propEmployees = [] }) {
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEmployeePopoverOpen, setIsEmployeePopoverOpen] = useState(false);

  const uniqueDepartments = [...new Set(propEmployees.map(emp => emp.department).filter(Boolean))];
  const departmentFiltered = selectedDepartment === 'all'
    ? propEmployees
    : propEmployees.filter(emp => emp.department === selectedDepartment);
  
  const filteredEmployees = departmentFiltered.filter(emp => {
    const searchLower = searchQuery.toLowerCase();
    return (
      emp.first_name?.toLowerCase().includes(searchLower) ||
      emp.last_name?.toLowerCase().includes(searchLower) ||
      emp.employee_id?.toLowerCase().includes(searchLower) ||
      `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(searchLower)
    );
  });

  // Reset selected employees when department changes
  useEffect(() => {
    setSelectedEmployeeIds([]);
  }, [selectedDepartment]);

  const { data: attendances = [] } = useQuery({
    queryKey: ['attendances-pdf', selectedEmployeeIds, startDate, endDate],
    queryFn: () => base44.entities.Attendance.list('-date'),
    enabled: selectedEmployeeIds.length > 0 && !!startDate && !!endDate,
  });

  const handleToggleEmployee = (employeeId) => {
    setSelectedEmployeeIds(prev => {
      if (prev.includes(employeeId)) {
        return prev.filter(id => id !== employeeId);
      } else {
        return [...prev, employeeId];
      }
    });
  };

  const handleSelectAll = () => {
    if (selectedEmployeeIds.length === filteredEmployees.length) {
      setSelectedEmployeeIds([]);
    } else {
      setSelectedEmployeeIds(filteredEmployees.map(emp => emp.id));
    }
  };

  const generatePDF = async () => {
    if (!startDate || !endDate) {
      toast.error('Please select both start and end dates');
      return;
    }

    if (selectedEmployeeIds.length === 0) {
      toast.error('Please select at least one employee.');
      return;
    }

    if (isAfter(startDate, endDate)) {
      toast.error('End date must be after start date');
      return;
    }

    setIsGenerating(true);
    try {
      const response = await base44.functions.invoke('generateTimesheetPDF', {
        employee_ids: selectedEmployeeIds,
        start_date: format(startDate, 'yyyy-MM-dd'),
        end_date: format(endDate, 'yyyy-MM-dd')
      });

      // Create blob from response and download
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const filenameSuffix = selectedEmployeeIds.length === 1 
        ? (propEmployees.find(e => e.id === selectedEmployeeIds[0])?.first_name || 'Employee')
        : `${selectedEmployeeIds.length}Employees`;
      a.download = `Timesheet_${filenameSuffix}_${format(startDate, 'yyyy-MM-dd')}_to_${format(endDate, 'yyyy-MM-dd')}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      
      toast.success('Timesheet PDF generated successfully');
    } catch (error) {
      toast.error('Failed to generate PDF: ' + (error?.message || 'Unknown error'));
    } finally {
      setIsGenerating(false);
    }
  };

  const relevantAttendances = attendances.filter(
    a => selectedEmployeeIds.includes(a.employee_id) &&
         startDate && endDate &&
         (isBefore(new Date(a.date), endDate) || isEqual(new Date(a.date), endDate)) &&
         (isAfter(new Date(a.date), startDate) || isEqual(new Date(a.date), startDate))
  );

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="border-b bg-gradient-to-r from-purple-50 to-white">
        <CardTitle className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-purple-600" />
          Generate Timesheet PDF
        </CardTitle>
      </CardHeader>
      <CardContent className="p-6 space-y-6">
        <div className="grid md:grid-cols-4 gap-4">
          {/* Department Selection */}
          <div>
            <Label className="mb-2 block">Department</Label>
            <Select
              value={selectedDepartment}
              onValueChange={(value) => {
                setSelectedDepartment(value);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {uniqueDepartments.map((dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Employee Multi-Selection */}
          <div>
            <Label className="mb-2 block">Select Employee(s)</Label>
            <Popover open={isEmployeePopoverOpen} onOpenChange={setIsEmployeePopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left font-normal">
                  <Users className="w-4 h-4 mr-2" />
                  {selectedEmployeeIds.length === 0 
                    ? 'Select employees...'
                    : `${selectedEmployeeIds.length} employee${selectedEmployeeIds.length > 1 ? 's' : ''} selected`
                  }
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0" align="start">
                <div className="p-3 border-b">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder="Search employees..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8"
                    />
                  </div>
                </div>
                <div className="p-2 border-b">
                  <div className="flex items-center space-x-2 px-2 py-2 hover:bg-slate-100 rounded cursor-pointer" onClick={handleSelectAll}>
                    <Checkbox
                      checked={selectedEmployeeIds.length === filteredEmployees.length && filteredEmployees.length > 0}
                      onCheckedChange={handleSelectAll}
                    />
                    <label className="text-sm font-medium cursor-pointer">
                      Select All ({filteredEmployees.length})
                    </label>
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto p-2">
                  {filteredEmployees.length === 0 ? (
                    <div className="text-center py-6 text-sm text-slate-500">
                      No employees found
                    </div>
                  ) : (
                    filteredEmployees.map((emp) => (
                      <div
                        key={emp.id}
                        className="flex items-center space-x-2 px-2 py-2 hover:bg-slate-100 rounded cursor-pointer"
                        onClick={() => handleToggleEmployee(emp.id)}
                      >
                        <Checkbox
                          checked={selectedEmployeeIds.includes(emp.id)}
                          onCheckedChange={() => handleToggleEmployee(emp.id)}
                        />
                        <label className="text-sm cursor-pointer flex-1">
                          {emp.first_name} {emp.last_name} ({emp.employee_id})
                        </label>
                      </div>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Start Date Calendar */}
          <div>
            <Label className="mb-2 block">Start Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left">
                  <CalendarIcon className="w-4 h-4 mr-2" />
                  {startDate ? format(startDate, 'MMM dd, yyyy') : 'Select start date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={startDate}
                  onSelect={setStartDate}
                  disabled={(date) => date > new Date()}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* End Date Calendar */}
          <div>
            <Label className="mb-2 block">End Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left">
                  <CalendarIcon className="w-4 h-4 mr-2" />
                  {endDate ? format(endDate, 'MMM dd, yyyy') : 'Select end date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={endDate}
                  onSelect={setEndDate}
                  disabled={(date) => date > new Date() || (startDate && isBefore(date, startDate))}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Selected Days Preview */}
        {startDate && endDate && selectedEmployeeIds.length > 0 && (
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
            <p className="text-sm text-slate-600 mb-2">
              <strong>Selected Period:</strong> {format(startDate, 'MMM dd')} - {format(endDate, 'MMM dd, yyyy')} ({relevantAttendances.length} days with attendance)
            </p>
            {relevantAttendances.length === 0 && (
              <p className="text-sm text-amber-600">No attendance records found for selected period</p>
            )}
          </div>
        )}

        {/* Generate Button */}
        <Button
          onClick={generatePDF}
          disabled={!startDate || !endDate || isGenerating || selectedEmployeeIds.length === 0}
          className="w-full bg-purple-600 hover:bg-purple-700"
        >
          {isGenerating ? (
            <>
              <Loader className="w-4 h-4 mr-2 animate-spin" />
              Generating PDF...
            </>
          ) : (
            <>
              <FileText className="w-4 h-4 mr-2" />
              Generate & Download PDF
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}