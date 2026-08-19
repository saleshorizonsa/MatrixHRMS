import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Clock, Calendar, TrendingUp, AlertCircle, CheckCircle, BarChart3, ClipboardEdit } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import ClockInOut from "../components/time/ClockInOut";
import OvertimeCalculator, { calculateOvertimePay } from "../components/time/OvertimeCalculator";
import TimesheetPDFGenerator from "../components/time/TimesheetPDFGenerator";
import TimeManagementReports from "../components/time/TimeManagementReports";
import AttendanceAdjustmentPanel from "../components/time/AttendanceAdjustmentPanel";
import StatCard from "../components/hrms/StatCard";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { useSmartSearchIntegration } from "@/hooks/useSmartSearchIntegration";

export default function TimeManagement() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setCurrentUser).catch(() => {});
  }, []);
  const [selectedMonth, setSelectedMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );

  const queryClient = useQueryClient();

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees'],
    queryFn: () => base44.entities.Employee.list(),
  });



  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts'],
    queryFn: () => base44.entities.Shift.list(),
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ['shift-assignments'],
    queryFn: () => base44.entities.ShiftAssignment.list(),
  });

  const { data: attendances = [], isLoading: loadingAttendance } = useQuery({
    queryKey: ['attendances', selectedMonth],
    queryFn: () => base44.entities.Attendance.list('-date'),
  });

  const { data: timesheets = [] } = useQuery({
    queryKey: ['timesheets'],
    queryFn: () => base44.entities.Timesheet.list('-period_start'),
  });

  const createAttendanceMutation = useMutation({
    mutationFn: (data) => base44.entities.Attendance.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['attendances']);
      toast.success(t('clocked_in_success'));
    }
  });

  const updateAttendanceMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Attendance.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['attendances']);
      toast.success(t('attendance_updated'));
    }
  });

  const createTimesheetMutation = useMutation({
    mutationFn: (data) => base44.entities.Timesheet.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['timesheets']);
      toast.success('Timesheet generated successfully');
    }
  });

  const getEmployeeShift = (employeeId) => {
    const assignment = assignments.find(
      a => a.employee_id === employeeId && a.status === 'active'
    );
    return shifts.find(s => s.id === assignment?.shift_id);
  };

  const getTodayAttendance = (employeeId) => {
    const today = format(new Date(), 'yyyy-MM-dd');
    return attendances.find(
      a => a.employee_id === employeeId && a.date === today
    );
  };

  const handleClockIn = (data) => {
    createAttendanceMutation.mutate(data);
  };

  const handleClockOut = (data) => {
    updateAttendanceMutation.mutate({ id: data.id, data });
  };

  const handleBreakStart = (data) => {
    updateAttendanceMutation.mutate({ id: data.id, data });
  };

  const handleBreakEnd = (data) => {
    updateAttendanceMutation.mutate({ id: data.id, data });
  };

  const generateTimesheet = (employeeId) => {
    const periodStart = startOfMonth(new Date(selectedMonth + '-01'));
    const periodEnd = endOfMonth(new Date(selectedMonth + '-01'));
    
    const monthAttendances = attendances.filter(
      a => a.employee_id === employeeId &&
           a.date >= format(periodStart, 'yyyy-MM-dd') &&
           a.date <= format(periodEnd, 'yyyy-MM-dd')
    );

    const totalWorkingDays = monthAttendances.length;
    const daysPresent = monthAttendances.filter(a => a.status === 'present').length;
    const daysAbsent = monthAttendances.filter(a => a.status === 'absent').length;
    const daysOnLeave = monthAttendances.filter(a => a.status === 'on_leave').length;
    const lateArrivals = monthAttendances.filter(a => a.late_by > 0).length;
    const earlyDepartures = monthAttendances.filter(a => a.early_departure > 0).length;
    
    const totalHours = monthAttendances.reduce((sum, a) => sum + (a.actual_hours || 0), 0);
    const overtimeHours = monthAttendances.reduce((sum, a) => sum + (a.overtime_hours || 0), 0);
    const regularHours = totalHours - overtimeHours;

    const employee = employees.find(e => e.id === employeeId);
    const overtimeCalc = calculateOvertimePay(employee?.basic_salary || 0, overtimeHours);

    const timesheetData = {
      employee_id: employeeId,
      period_start: format(periodStart, 'yyyy-MM-dd'),
      period_end: format(periodEnd, 'yyyy-MM-dd'),
      total_working_days: totalWorkingDays,
      days_present: daysPresent,
      days_absent: daysAbsent,
      days_on_leave: daysOnLeave,
      late_arrivals: lateArrivals,
      early_departures: earlyDepartures,
      total_hours_worked: parseFloat(totalHours.toFixed(2)),
      regular_hours: parseFloat(regularHours.toFixed(2)),
      overtime_hours: parseFloat(overtimeHours.toFixed(2)),
      overtime_amount: overtimeCalc.overtimePay,
      status: 'draft'
    };

    createTimesheetMutation.mutate(timesheetData);
  };

  const todayAttendances = attendances.filter(
    a => a.date === format(new Date(), 'yyyy-MM-dd')
  );
  const presentToday = todayAttendances.filter(a => a.status === 'present').length;
  const absentToday = employees.length - presentToday;
  const totalOvertimeHours = attendances.reduce((sum, a) => sum + (a.overtime_hours || 0), 0);
  const lateToday = todayAttendances.filter(a => a.late_by > 0).length;

  // Context-aware SmartSearch: selecting an employee from search stays on
  // this page and selects them, instead of redirecting to Employee Management.
  useSmartSearchIntegration((result, event) => {
    if (result?.entity_type === 'employee') {
      const emp = employees.find(e => e.id === result.entity_id);
      if (emp) {
        event.preventDefault();
        setSelectedEmployee(emp);
        toast.success(`${emp.first_name} ${emp.last_name} selected — ${emp.employee_id}`);
      }
    }
  });



  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className={isRTL ? 'text-right' : ''}>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">{t('time_management')}</h1>
        <p className="text-slate-600">{t('time_management_desc')}</p>
      </div>

      {/* Statistics */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title={t('present_today')}
          value={presentToday}
          icon={CheckCircle}
          bgColor="from-emerald-500 to-emerald-600"
        />
        <StatCard
          title={t('absent_today')}
          value={absentToday}
          icon={AlertCircle}
          bgColor="from-red-500 to-red-600"
        />
        <StatCard
          title={t('late_arrivals')}
          value={lateToday}
          icon={Clock}
          bgColor="from-amber-500 to-amber-600"
        />
        <StatCard
          title={t('total_overtime_month')}
          value={`${totalOvertimeHours.toFixed(1)}h`}
          icon={TrendingUp}
          bgColor="from-blue-500 to-blue-600"
        />
      </div>

      {/* Main Content */}
      <Tabs defaultValue="clock" className="space-y-6">
        <TabsList className="bg-white border border-slate-200 p-1">
          <TabsTrigger value="clock" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <Clock className="w-4 h-4 mr-2" />
            {t('clock_in_slash_out')}
          </TabsTrigger>
          <TabsTrigger value="attendance" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <Calendar className="w-4 h-4 mr-2" />
            {t('attendance_records')}
          </TabsTrigger>
          <TabsTrigger value="timesheets" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <TrendingUp className="w-4 h-4 mr-2" />
            {t('timesheets')}
          </TabsTrigger>
          <TabsTrigger value="reports" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <BarChart3 className="w-4 h-4 mr-2" />
            Reports
          </TabsTrigger>
          <TabsTrigger value="adjustments" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <ClipboardEdit className="w-4 h-4 mr-2" />
            Adjustments
          </TabsTrigger>
        </TabsList>

        {/* Clock In/Out Tab */}
        <TabsContent value="clock">
          <div className="grid lg:grid-cols-2 gap-6">
            <div>
              <Card className="border-0 shadow-lg mb-6">
                <CardHeader className="border-b">
                  <CardTitle className={isRTL ? 'text-right' : ''}>{t('select_employee')}</CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <Label>{t('employee')}</Label>
                  <Select
                    value={selectedEmployee?.id}
                    onValueChange={(id) => {
                      const emp = employees.find(e => e.id === id);
                      setSelectedEmployee(emp);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('choose_employee')} />
                    </SelectTrigger>
                    <SelectContent>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.first_name} {emp.last_name} ({emp.employee_id})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              {selectedEmployee && (
                <ClockInOut
                  employee={selectedEmployee}
                  todayAttendance={getTodayAttendance(selectedEmployee.id)}
                  shift={getEmployeeShift(selectedEmployee.id)}
                  onClockIn={handleClockIn}
                  onClockOut={handleClockOut}
                  onBreakStart={handleBreakStart}
                  onBreakEnd={handleBreakEnd}
                />
              )}
            </div>

            {selectedEmployee && (
              <OvertimeCalculator
                employee={selectedEmployee}
                overtimeHours={
                  attendances
                    .filter(a => a.employee_id === selectedEmployee.id)
                    .reduce((sum, a) => sum + (a.overtime_hours || 0), 0)
                }
                month={selectedMonth}
              />
            )}
          </div>
        </TabsContent>

        {/* Attendance Records Tab */}
        <TabsContent value="attendance">
          <Card className="border-0 shadow-lg">
            <CardHeader className="border-b bg-gradient-to-r from-emerald-50 to-white">
              <CardTitle className={isRTL ? 'text-right' : ''}>{t('attendance_records')}</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              {loadingAttendance ? (
                <div className="space-y-4">
                  {[1, 2, 3].map(i => <Skeleton key={i} className="h-20" />)}
                </div>
              ) : attendances.length === 0 ? (
                <div className="text-center py-12">
                  <Calendar className="w-16 h-16 mx-auto mb-4 text-slate-300" />
                  <p className="text-slate-500">{t('no_attendance_records')}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {attendances.slice(0, 20).map((attendance) => {
                    const employee = employees.find(e => e.id === attendance.employee_id);
                    return (
                      <Card key={attendance.id} className="border border-slate-200 hover:shadow-md transition-all">
                        <CardContent className="p-4">
                          <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${isRTL ? 'lg:flex-row-reverse' : ''}`}>
                            <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
                              <div className={`flex items-center gap-3 mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                                <h3 className="font-semibold text-slate-900">
                                  {employee?.first_name} {employee?.last_name} ({employee?.employee_id})
                                </h3>
                                <span className="text-sm text-slate-500">
                                  {format(new Date(attendance.date), 'MMM dd, yyyy')}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                                <div>
                                  <span className="text-slate-500">{t('clock_in')}:</span>
                                  <span className={`${isRTL ? 'mr-2' : 'ml-2'} font-semibold text-emerald-600`}>
                                    {attendance.clock_in || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">{t('clock_out')}:</span>
                                  <span className={`${isRTL ? 'mr-2' : 'ml-2'} font-semibold text-slate-600`}>
                                    {attendance.clock_out || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">{t('hours')}:</span>
                                  <span className={`${isRTL ? 'mr-2' : 'ml-2'} font-semibold text-blue-600`}>
                                    {attendance.actual_hours?.toFixed(2) || 0}h
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">{t('overtime')}:</span>
                                  <span className={`${isRTL ? 'mr-2' : 'ml-2'} font-semibold text-purple-600`}>
                                    {attendance.overtime_hours?.toFixed(2) || 0}h
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Timesheets Tab */}
        <TabsContent value="timesheets">
          <div className="space-y-6">
            {/* PDF Generator */}
            <TimesheetPDFGenerator allEmployees={employees} />

            {/* Generate Timesheet */}
            <Card className="border-0 shadow-lg">
              <CardHeader className="border-b bg-gradient-to-r from-blue-50 to-white">
                <CardTitle className={isRTL ? 'text-right' : ''}>{t('generate_timesheet')}</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <div className="grid md:grid-cols-3 gap-4">
                  <div>
                    <Label>{t('employee')}</Label>
                    <Select
                      value={selectedEmployee?.id}
                      onValueChange={(id) => {
                        const emp = employees.find(e => e.id === id);
                        setSelectedEmployee(emp);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t('choose_employee')} />
                      </SelectTrigger>
                      <SelectContent>
                        {employees.map((emp) => (
                          <SelectItem key={emp.id} value={emp.id}>
                            {emp.first_name} {emp.last_name} ({emp.employee_id})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{t('period')}</Label>
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      onClick={() => selectedEmployee && generateTimesheet(selectedEmployee.id)}
                      disabled={!selectedEmployee}
                      className="w-full bg-blue-600 hover:bg-blue-700"
                    >
                      {t('generate_timesheet')}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Reports Tab */}
        <TabsContent value="reports">
          <TimeManagementReports />
        </TabsContent>

        {/* Adjustments Tab */}
        <TabsContent value="adjustments">
          <AttendanceAdjustmentPanel currentUser={currentUser} />
        </TabsContent>
      </Tabs>
    </div>
  );
}