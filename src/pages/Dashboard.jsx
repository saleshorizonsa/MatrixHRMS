import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Users, Building2, Calendar, Clock, DollarSign, TrendingUp, AlertCircle, CheckCircle, Filter, FileText, Clock3, Settings, PlaneLanding, Zap } from "lucide-react";
import StatCard from "../components/hrms/StatCard";
import ReportExporter from "../components/reports/ReportExporter";
import DashboardCustomizer from "../components/dashboard/DashboardCustomizer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { toast } from "sonner";

export default function Dashboard() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const [selectedCompany, setSelectedCompany] = useState('all');
  const [showCustomizer, setShowCustomizer] = useState(false);
  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me()
  });

  // Sick-leave-only users (granted LeaveManagement page access but not admin/Dashboard) see a leave-focused dashboard
  const isSickLeaveOnlyUser = currentUser && currentUser.role !== 'admin' && currentUser.role !== 'hr_leave' &&
    Array.isArray(currentUser.page_access) && currentUser.page_access.includes('LeaveManagement') &&
    !(Array.isArray(currentUser.page_access) && currentUser.page_access.includes('Dashboard'));

  const { data: companies = [], isLoading: loadingCompanies } = useQuery({
    queryKey: ['companies'],
    queryFn: () => base44.entities.Company.list(),
  });

  const { data: allEmployees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees'],
    queryFn: () => base44.entities.Employee.list(),
  });

  const { data: leaveRequests = [], isLoading: loadingLeaves } = useQuery({
    queryKey: ['leaveRequests'],
    queryFn: () => base44.entities.LeaveRequest.list('-created_date', 10),
  });

  const { data: sickBalances = [] } = useQuery({
    queryKey: ['sick-leave-balances-dashboard'],
    queryFn: () => base44.entities.LeaveBalance.filter({ leave_type: 'sick' }),
    enabled: !!currentUser && isSickLeaveOnlyUser
  });

  const sickLeaveRequests = leaveRequests.filter(r => r.leave_type === 'sick');
  const pendingSickLeaves = sickLeaveRequests.filter(r => r.status === 'pending');
  const totalSickEntitled = sickBalances.reduce((s, b) => s + (b.total_entitled || 0), 0);
  const totalSickUsed = sickBalances.reduce((s, b) => s + (b.used || 0), 0);
  const totalSickRemaining = sickBalances.reduce((s, b) => s + (b.remaining || 0), 0);

  const { data: attendance = [], isLoading: loadingAttendance } = useQuery({
    queryKey: ['attendance'],
    queryFn: () => base44.entities.Attendance.list('-date', 5),
  });

  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts'],
    queryFn: () => base44.entities.Shift.list(),
  });

  const { data: shiftAssignments = [] } = useQuery({
    queryKey: ['shift-assignments'],
    queryFn: () => base44.entities.ShiftAssignment.list(),
  });

  const { data: dashboardLayouts = [] } = useQuery({
    queryKey: ['dashboard-layout', currentUser?.email],
    queryFn: () => base44.entities.DashboardLayout.filter({ user_email: currentUser.email }),
    enabled: !!currentUser?.email
  });

  const employees = selectedCompany === 'all' 
    ? allEmployees 
    : allEmployees.filter(e => e.company_id === selectedCompany);

  const activeEmployees = employees.filter(e => e.status === 'active').length;
  const pendingLeaves = leaveRequests.filter(l => l.status === 'pending').length;
  const selectedCompanyData = companies.find(c => c.id === selectedCompany);

  const activeShifts = shifts.filter(s => s.is_active).length;
  const employeesWithShifts = new Set(
    shiftAssignments.filter(a => a.status === 'active').map(a => a.employee_id)
  ).size;

  // Available dashboard cards
  const availableCards = [
    {
      id: 'employees',
      title: t('total_employees'),
      description: 'Active employees count',
      icon: Users,
      color: 'bg-gradient-to-br from-emerald-500 to-emerald-600',
      render: () => (
        <StatCard
          title={t('total_employees')}
          value={loadingEmployees ? "..." : activeEmployees}
          icon={Users}
          trend="up"
          trendValue="+12%"
          bgColor="from-emerald-500 to-emerald-600"
        />
      )
    },
    {
      id: 'companies-shifts',
      title: selectedCompany === 'all' ? t('total_companies') : t('active_shifts'),
      description: 'Companies or shifts overview',
      icon: selectedCompany === 'all' ? Building2 : Clock3,
      color: 'bg-gradient-to-br from-blue-500 to-blue-600',
      render: () => (
        <StatCard
          title={selectedCompany === 'all' ? t('total_companies') : t('active_shifts')}
          value={loadingCompanies ? "..." : selectedCompany === 'all' ? companies.length : activeShifts}
          icon={selectedCompany === 'all' ? Building2 : Clock3}
          bgColor="from-blue-500 to-blue-600"
        />
      )
    },
    {
      id: 'pending-leaves',
      title: t('pending_leaves'),
      description: 'Leave requests awaiting approval',
      icon: Calendar,
      color: 'bg-gradient-to-br from-amber-500 to-amber-600',
      render: () => (
        <StatCard
          title={t('pending_leaves')}
          value={loadingLeaves ? "..." : pendingLeaves}
          icon={Calendar}
          trend="down"
          trendValue="-5%"
          bgColor="from-amber-500 to-amber-600"
        />
      )
    },
    {
      id: 'attendance',
      title: t('attendance_today'),
      description: 'Today\'s attendance statistics',
      icon: Clock,
      color: 'bg-gradient-to-br from-purple-500 to-purple-600',
      render: () => (
        <StatCard
          title={t('attendance_today')}
          value={loadingAttendance ? "..." : attendance.filter(a => a.status === 'present').length}
          icon={Clock}
          trend="up"
          trendValue="+8%"
          bgColor="from-purple-500 to-purple-600"
        />
      )
    },
    {
      id: 'leave-requests',
      title: t('recent_leave_requests'),
      description: 'Recent leave request submissions',
      icon: Calendar,
      color: 'bg-gradient-to-br from-emerald-500 to-emerald-600',
      render: () => (
        <Card className="border-0 shadow-lg">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-white to-emerald-50/30">
            <CardTitle className={`flex items-center gap-2 text-slate-900 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <Calendar className="w-5 h-5 text-emerald-600" />
              {t('recent_leave_requests')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            {loadingLeaves ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : leaveRequests.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <Calendar className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                <p>{t('no_leave_requests_yet')}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {leaveRequests.slice(0, 5).map((leave) => {
                  const employee = employees.find(e => e.id === leave.employee_id);
                  return (
                    <div key={leave.id} className={`flex items-center justify-between p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-100 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
                        <p className="font-semibold text-slate-900 mb-1">
                          {employee ? `${employee.first_name} ${employee.last_name}` : `Employee #${leave.employee_id?.slice(0, 8)}`}
                        </p>
                        <p className="text-sm text-slate-500">
                          {leave.leave_type} • {leave.total_days} {t('days')}
                        </p>
                      </div>
                      <Badge 
                        className={
                          leave.status === 'pending' ? 'bg-amber-100 text-amber-700 border-amber-200' :
                          leave.status === 'approved' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
                          'bg-red-100 text-red-700 border-red-200'
                        }
                      >
                        {leave.status}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )
    },
    {
      id: 'hr-metrics',
      title: t('hr_metrics'),
      description: 'Key HR performance indicators',
      icon: TrendingUp,
      color: 'bg-gradient-to-br from-blue-500 to-blue-600',
      render: () => (
        <Card className="border-0 shadow-lg">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-white to-blue-50/30">
            <CardTitle className={`flex items-center gap-2 text-slate-900 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <TrendingUp className="w-5 h-5 text-blue-600" />
              {t('hr_metrics')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <div className="space-y-6">
              <div className={`flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-emerald-50 to-transparent border border-emerald-100 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <div className="p-2 rounded-lg bg-emerald-100">
                    <CheckCircle className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className={isRTL ? 'text-right' : ''}>
                    <p className="text-sm text-slate-500">{t('active_status')}</p>
                    <p className="text-lg font-bold text-slate-900">{activeEmployees} {t('employees')}</p>
                  </div>
                </div>
              </div>

              <div className={`flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-amber-50 to-transparent border border-amber-100 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <div className="p-2 rounded-lg bg-amber-100">
                    <AlertCircle className="w-5 h-5 text-amber-600" />
                  </div>
                  <div className={isRTL ? 'text-right' : ''}>
                    <p className="text-sm text-slate-500">{t('pending_actions')}</p>
                    <p className="text-lg font-bold text-slate-900">{pendingLeaves} {t('leave_approvals')}</p>
                  </div>
                </div>
              </div>

              <div className={`flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-blue-50 to-transparent border border-blue-100 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <div className="p-2 rounded-lg bg-blue-100">
                    <DollarSign className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className={isRTL ? 'text-right' : ''}>
                    <p className="text-sm text-slate-500">{t('payroll_status')}</p>
                    <p className="text-lg font-bold text-slate-900">{t('all_processed')}</p>
                  </div>
                </div>
              </div>

              <div className={`flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-purple-50 to-transparent border border-purple-100 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <div className="p-2 rounded-lg bg-purple-100">
                    <Clock3 className="w-5 h-5 text-purple-600" />
                  </div>
                  <div className={isRTL ? 'text-right' : ''}>
                    <p className="text-sm text-slate-500">{t('shift_coverage')}</p>
                    <p className="text-lg font-bold text-slate-900">{employeesWithShifts} {t('assigned')}</p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )
    },
    {
      id: 'departments',
      title: t('department_distribution'),
      description: 'Employee distribution by department',
      icon: Users,
      color: 'bg-gradient-to-br from-purple-500 to-purple-600',
      render: () => (
        <Card className="border-0 shadow-lg">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-white to-purple-50/30">
            <CardTitle className={`flex items-center gap-2 text-slate-900 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <Users className="w-5 h-5 text-purple-600" />
              {t('department_distribution')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            {loadingEmployees ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {['IT', 'HR', 'Finance', 'Operations'].map((dept, idx) => {
                  const count = employees.filter(e => e.department === dept).length;
                  const colors = [
                    'from-emerald-500 to-emerald-600',
                    'from-blue-500 to-blue-600',
                    'from-amber-500 to-amber-600',
                    'from-purple-500 to-purple-600'
                  ];
                  return (
                    <div key={dept} className="p-4 rounded-xl bg-white border border-slate-100 hover:shadow-md transition-shadow">
                      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colors[idx]} flex items-center justify-center mb-3 shadow-lg`}>
                        <Users className="w-6 h-6 text-white" />
                      </div>
                      <p className="text-2xl font-bold text-slate-900 mb-1">{count}</p>
                      <p className="text-sm text-slate-500">{dept}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )
    }
  ];

  const currentLayout = dashboardLayouts[0];
  
  const orderedCards = useMemo(() => {
    if (!currentLayout?.cards) {
      return availableCards.filter(c => ['employees', 'companies-shifts', 'pending-leaves', 'attendance'].includes(c.id));
    }
    
    return currentLayout.cards
      .filter(c => c.enabled)
      .sort((a, b) => a.order - b.order)
      .map(layoutCard => availableCards.find(c => c.id === layoutCard.id))
      .filter(Boolean);
  }, [currentLayout, availableCards]);

  const saveLayoutMutation = useMutation({
    mutationFn: async (cards) => {
      const layoutData = {
        user_email: currentUser.email,
        cards: cards,
        layout_name: 'default'
      };

      if (currentLayout) {
        return base44.entities.DashboardLayout.update(currentLayout.id, layoutData);
      } else {
        return base44.entities.DashboardLayout.create(layoutData);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['dashboard-layout']);
      setShowCustomizer(false);
      toast.success('Dashboard layout saved');
    },
    onError: () => {
      toast.error('Failed to save layout');
    }
  });

  const resetLayoutMutation = useMutation({
    mutationFn: async () => {
      if (currentLayout) {
        await base44.entities.DashboardLayout.delete(currentLayout.id);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['dashboard-layout']);
      toast.success('Dashboard reset to default');
    }
  });

  // Access control: only admin or users with Dashboard/LeaveManagement in page_access can view
  if (currentUser && currentUser.role !== 'admin') {
    const hasAccess = Array.isArray(currentUser.page_access) && (
      currentUser.page_access.includes('Dashboard') ||
      currentUser.page_access.includes('LeaveManagement')
    );
    if (!hasAccess) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-4">
            <AlertCircle className="w-10 h-10 text-red-500" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Access Denied</h2>
          <p className="text-slate-500 max-w-md">You don't have permission to view the Dashboard. Please contact your administrator.</p>
        </div>
      );
    }
  }

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className={`flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 ${isRTL ? 'lg:flex-row-reverse' : ''}`}>
        <div className={isRTL ? 'text-right' : ''}>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">{t('dashboard')}</h1>
          <p className="text-slate-600">{t('welcome_back')}</p>
        </div>
        <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
          <Button
            variant="outline"
            onClick={() => setShowCustomizer(true)}
            className="gap-2"
          >
            <Settings className="w-4 h-4" />
            Customize
          </Button>
          <ReportExporter
            reportType="employees"
            filters={selectedCompany !== 'all' ? { company_id: selectedCompany } : {}}
            buttonText={t('export_report')}
          />
          <div className="px-4 py-2 rounded-xl bg-white border border-emerald-100 shadow-sm">
            <span className="text-slate-500">{t('today')}: </span>
            <span className="font-semibold text-slate-900">{format(new Date(), 'dd MMM yyyy')}</span>
          </div>
          <div className={`flex items-center gap-2 min-w-[280px] ${isRTL ? 'flex-row-reverse' : ''}`}>
            <Filter className="w-5 h-5 text-slate-400" />
            <Select value={selectedCompany} onValueChange={setSelectedCompany}>
              <SelectTrigger className="bg-white">
                <SelectValue placeholder={t('select_company')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <Building2 className="w-4 h-4" />
                    <span>{t('all_companies')}</span>
                  </div>
                </SelectItem>
                {companies.map(company => (
                  <SelectItem key={company.id} value={company.id}>
                    <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <Building2 className="w-4 h-4" />
                      <span>{company.name_en}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      {currentUser?.role === 'admin' && (
        <Card className="border-0 shadow-lg bg-gradient-to-r from-white to-emerald-50/30">
          <CardContent className="p-5">
            <div className={`flex items-center gap-3 mb-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center">
                <Zap className="w-5 h-5 text-white" />
              </div>
              <div className={isRTL ? 'text-right' : ''}>
                <h3 className="font-bold text-slate-900">{language === 'ar' ? 'إجراءات سريعة' : 'Quick Actions'}</h3>
                <p className="text-sm text-slate-500">{language === 'ar' ? 'مهام شائعة' : 'Common tasks'}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/LeaveManagement?action=return-from-vacation">
                <Button className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 gap-2">
                  <PlaneLanding className="w-4 h-4" />
                  {language === 'ar' ? 'العودة من الإجازة' : 'Return from Vacation'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Selected Company Info */}
      {selectedCompanyData && (
        <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-white">
          <CardContent className="p-4">
            <div className={`flex items-center gap-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center">
                <Building2 className="w-6 h-6 text-white" />
              </div>
              <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
                <h3 className="font-bold text-slate-900">{selectedCompanyData.name_en}</h3>
                <p className="text-sm text-slate-600">
                  {selectedCompanyData.industry} • CR: {selectedCompanyData.cr_number}
                </p>
              </div>
              <div className={isRTL ? 'text-left' : 'text-right'}>
                <p className="text-sm text-slate-500">{t('total_employees')}</p>
                <p className="text-2xl font-bold text-blue-600">{employees.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sick Leave Dashboard for sick-leave-only users */}
      {isSickLeaveOnlyUser && (
        <div className="space-y-6">
          <Card className="border-2 border-red-200 bg-gradient-to-r from-red-50 to-white">
            <CardContent className="p-4">
              <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-600 to-red-700 flex items-center justify-center">
                  <Calendar className="w-6 h-6 text-white" />
                </div>
                <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
                  <h3 className="font-bold text-slate-900">{language === 'ar' ? 'لوحة الإجازات المرضية' : 'Sick Leave Dashboard'}</h3>
                  <p className="text-sm text-slate-600">{language === 'ar' ? 'إدارة إجازات المرض لجميع الموظفين' : 'Manage sick leave for all employees'}</p>
                </div>
                <Link to="/LeaveManagement">
                  <Button className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 gap-2">
                    {language === 'ar' ? 'إدارة الإجازات المرضية' : 'Manage Sick Leave'}
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <StatCard
              title={language === 'ar' ? 'إجازات مرضية معلقة' : 'Pending Sick Leaves'}
              value={loadingLeaves ? "..." : pendingSickLeaves.length}
              icon={AlertCircle}
              bgColor="from-amber-500 to-amber-600"
            />
            <StatCard
              title={language === 'ar' ? 'إجمالي المستحق' : 'Total Entitled'}
              value={totalSickEntitled}
              icon={CheckCircle}
              bgColor="from-blue-500 to-blue-600"
            />
            <StatCard
              title={language === 'ar' ? 'إجمالي المتبقي' : 'Total Remaining'}
              value={totalSickRemaining}
              icon={TrendingUp}
              bgColor="from-emerald-500 to-emerald-600"
            />
          </div>

          <Card className="border-0 shadow-lg">
            <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-white to-red-50/30">
              <CardTitle className={`flex items-center gap-2 text-slate-900 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <Calendar className="w-5 h-5 text-red-600" />
                {language === 'ar' ? 'أحدث طلبات الإجازة المرضية' : 'Recent Sick Leave Requests'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              {loadingLeaves ? (
                <div className="space-y-4">
                  {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : sickLeaveRequests.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Calendar className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p>{language === 'ar' ? 'لا توجد طلبات إجازة مرضية' : 'No sick leave requests'}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sickLeaveRequests.slice(0, 5).map((leave) => {
                    const employee = allEmployees.find(e => e.id === leave.employee_id);
                    return (
                      <div key={leave.id} className={`flex items-center justify-between p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-100 ${isRTL ? 'flex-row-reverse' : ''}`}>
                        <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
                          <p className="font-semibold text-slate-900 mb-1">
                            {employee ? `${employee.first_name} ${employee.last_name}` : `Employee #${leave.employee_id?.slice(0, 8)}`}
                          </p>
                          <p className="text-sm text-slate-500">
                            {language === 'ar' ? 'مرضي' : 'Sick'} • {leave.total_days} {t('days')}
                          </p>
                        </div>
                        <Badge
                          className={
                            leave.status === 'pending' ? 'bg-amber-100 text-amber-700 border-amber-200' :
                            leave.status === 'approved' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
                            'bg-red-100 text-red-700 border-red-200'
                          }
                        >
                          {leave.status}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Dynamic Cards */}
      {!isSickLeaveOnlyUser && (
      <div className="space-y-6">
        {/* Stat Cards Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {orderedCards
            .filter(card => ['employees', 'companies-shifts', 'pending-leaves', 'attendance'].includes(card.id))
            .map(card => (
              <div key={card.id}>
                {card.render()}
              </div>
            ))}
        </div>

        {/* Large Cards */}
        <div className="grid lg:grid-cols-2 gap-6">
          {orderedCards
            .filter(card => ['leave-requests', 'hr-metrics'].includes(card.id))
            .map(card => (
              <div key={card.id}>
                {card.render()}
              </div>
            ))}
        </div>

        {/* Full Width Cards */}
        {orderedCards
          .filter(card => card.id === 'departments')
          .map(card => (
            <div key={card.id}>
              {card.render()}
            </div>
          ))}
          </div>
          )}

          {/* Customizer Dialog */}
      <DashboardCustomizer
        availableCards={availableCards}
        currentLayout={currentLayout?.cards || availableCards.map((c, i) => ({ id: c.id, enabled: true, order: i }))}
        onSave={(cards) => saveLayoutMutation.mutate(cards)}
        onReset={() => resetLayoutMutation.mutate()}
        open={showCustomizer}
        onOpenChange={setShowCustomizer}
      />
    </div>
  );
}