import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { TranslationProvider, useTranslation } from '@/components/TranslationContext';
import {
  LayoutDashboard, Building2, Users, Clock, Calendar, UserPlus,
  FolderKanban, DollarSign, Gift, Plane, MessageSquare, Package,
  Shield, FileText, User, UserCheck, Network, Clock3, Menu, X, ChevronDown, Sparkles, TrendingUp, CheckCircle2, Flag, LogOut, UserX, BarChart3, Settings, ArrowLeft
} from "lucide-react";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SmartSearch from "@/components/search/SmartSearch";
import UATSignaturePanel from "@/components/uat/UATSignaturePanel";
import NotificationBell from "@/components/notifications/NotificationBell";
import PendingRequestsBadge, { usePendingRequestsCount } from "@/components/layout/PendingRequestsBadge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction
} from "@/components/ui/alert-dialog";
import NavigationGuardProvider, { useNavigationGuard } from "@/components/navigation/NavigationGuardProvider";
import { base44 } from "@/api/base44Client";
import { Toaster } from "sonner";

function LayoutContent({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [authFailed, setAuthFailed] = useState(false);
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const pendingCount = usePendingRequestsCount(currentUser);
  const { markClean } = useNavigationGuard();
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);

  useEffect(() => {
    const fetchUser = () => {
      base44.auth.me().then(user => {
        setCurrentUser(user);
        setAuthFailed(false);
        
        // Check for force logout flag
        if (user.force_logout) {
          base44.auth.logout();
          return;
        }
      }).catch(error => {
        console.error('[Layout] Failed to load authenticated user', {
          status: error?.status,
          message: error?.message,
          error,
        });
        setCurrentUser(null);
        setAuthFailed(true);
      });
    };
    
    fetchUser();
    
    // Re-fetch user data every 5 seconds to get updated page_access and check force_logout
    const interval = setInterval(fetchUser, 5000);
    
    return () => clearInterval(interval);
  }, []);

  // Track user activity and handle idle timeout
  useEffect(() => {
    let lastActivityTime = Date.now();
    let idleCheckInterval;
    let lastUpdateTime = Date.now();

    const updateActivity = () => {
      lastActivityTime = Date.now();
      const now = Date.now();
      
      // Only call the backend if at least 5 minutes have passed since last update
      if (now - lastUpdateTime >= 5 * 60 * 1000) {
        lastUpdateTime = now;
        base44.functions.invoke('updateUserActivity', {}).catch(() => {});
      }
    };

    const checkIdleTimeout = () => {
      if (!currentUser?.idle_timeout_minutes || currentUser.idle_timeout_minutes === 0) {
        return; // Idle timeout disabled
      }

      const idleTimeMs = Date.now() - lastActivityTime;
      const idleTimeoutMs = currentUser.idle_timeout_minutes * 60 * 1000;

      if (idleTimeMs >= idleTimeoutMs) {
        base44.auth.logout();
      }
    };

    // Update activity on load
    updateActivity();

    // Update activity every 10 minutes
    const activityInterval = setInterval(updateActivity, 10 * 60 * 1000);

    // Check idle timeout every 30 seconds
    idleCheckInterval = setInterval(checkIdleTimeout, 30 * 1000);

    // Debounced activity handler - only update activity, don't call backend on every interaction
    let activityTimeout;
    const handleActivity = () => {
      lastActivityTime = Date.now();
      clearTimeout(activityTimeout);
      activityTimeout = setTimeout(() => {
        // Only update backend if 5+ minutes since last update
        const now = Date.now();
        if (now - lastUpdateTime >= 5 * 60 * 1000) {
          lastUpdateTime = now;
          base44.functions.invoke('updateUserActivity', {}).catch(() => {});
        }
      }, 60 * 1000); // Wait 1 minute of inactivity before calling
    };
    
    window.addEventListener('click', handleActivity);
    window.addEventListener('keydown', handleActivity);

    return () => {
      clearInterval(activityInterval);
      clearInterval(idleCheckInterval);
      clearTimeout(activityTimeout);
      window.removeEventListener('click', handleActivity);
      window.removeEventListener('keydown', handleActivity);
    };
  }, [currentUser]);

  // TEMPORARY UNBLOCK — remove once the UserRole/Role permission model is wired up.
  //
  // The sidebar renders empty because nothing populates page_access any more:
  // Base44 supplied it, and its replacement (user_role -> role.permissions, via
  // has_permission()) does not exist yet. Until it does, this falls OPEN to the
  // full navigation rather than falling closed to nothing.
  //
  // This is deliberately permissive and is NOT an access control boundary — it
  // only decides which links are drawn. Restore a deny-by-default stance here
  // once has_permission() drives the menu.
  const filterNavigationByAccess = (sections) => {
    // Still loading, or the user fetch failed — show everything rather than
    // flashing an empty sidebar.
    if (!currentUser) {
      return sections;
    }

    // Admin sees everything.
    if (currentUser.role === 'admin') {
      return sections;
    }

    // No page_access set yet — see the TEMPORARY note above.
    if (!currentUser.page_access || currentUser.page_access.length === 0) {
      return sections;
    }

    // page_access IS populated, so apply the real filter.
    // Pages that are always accessible to all users
    const alwaysAllowed = ['AIAssistant'];

    // Filter sections and items based on page_access
    return sections.map(section => ({
      ...section,
      items: section.items.filter(item => {
        const pageName = item.page;
        return alwaysAllowed.includes(pageName) || currentUser.page_access.includes(pageName);
      })
    })).filter(section => section.items.length > 0);
  };

  const navigationSections = [
    {
      title: t('nav_main'),
      items: [
        { title: t('nav_dashboard'), url: createPageUrl("Dashboard"), icon: LayoutDashboard, page: "Dashboard" },
        { title: t('nav_ai_assistant'), url: createPageUrl("AIAssistant"), icon: Sparkles, page: "AIAssistant" },
        { title: language === 'ar' ? 'مولد المستندات' : 'Document Generator', url: createPageUrl("HRDocumentGenerator"), icon: FileText, page: "HRDocumentGenerator" },
        { title: language === 'ar' ? 'لوحة التحليلات' : 'Analytics Dashboard', url: createPageUrl("AnalyticsDashboard"), icon: BarChart3, page: "AnalyticsDashboard" }
      ]
    },
    {
      title: t('nav_organization'),
      items: [
        { title: t('nav_companies'), url: createPageUrl("Companies"), icon: Building2, page: "Companies" },
        { title: t('nav_org_structure'), url: createPageUrl("OrgStructure"), icon: Network, page: "OrgStructure" },
        { title: t('nav_departments'), url: createPageUrl("Departments"), icon: Users, page: "Departments" }
      ]
    },
    {
      title: t('nav_personal_administration'),
      items: [
        { title: t('nav_employee_management'), url: createPageUrl("Employees"), icon: Users, page: "Employees" },
        { title: language === 'ar' ? 'التوظيف' : 'Recruitment', url: createPageUrl("Recruitment"), icon: UserPlus, page: "Recruitment" },
        { title: t('nav_onboarding'), url: createPageUrl("Onboarding"), icon: UserCheck, page: "Onboarding" },
        { title: language === 'ar' ? 'إنهاء الخدمة' : 'Offboarding', url: createPageUrl("Offboarding"), icon: UserX, page: "Offboarding" },
        { title: t('nav_documents'), url: createPageUrl("Documents"), icon: FileText, page: "Documents" }
      ]
    },
    {
      title: t('nav_time_attendance'),
      items: [
        { title: t('nav_time_management'), url: createPageUrl("TimeManagement"), icon: Clock, page: "TimeManagement" },
        { title: t('nav_shift_management'), url: createPageUrl("Shifts"), icon: Clock3, page: "Shifts" },
        { title: t('nav_leave_management'), url: createPageUrl("LeaveManagement"), icon: Calendar, page: "LeaveManagement" },
        { title: language === 'ar' ? 'إعدادات الإجازات' : 'Leave Configuration', url: createPageUrl("LeaveConfiguration"), icon: Settings, page: "LeaveConfiguration" },
        { title: t('nav_leave_accrual'), url: createPageUrl("LeaveAccrualManagement"), icon: TrendingUp, page: "LeaveAccrualManagement" }
      ]
    },
    {
      title: t('nav_compensation'),
      items: [
        { title: t('nav_payroll_management'), url: createPageUrl("PayrollManagement"), icon: DollarSign, page: "PayrollManagement" },
        { title: language === 'ar' ? 'تسوية الإجازات' : 'Vacation Settlement', url: createPageUrl("VacationSettlement"), icon: Calendar, page: "VacationSettlement" },
        { title: language === 'ar' ? 'طلب بدل السكن' : 'Request for Housing Allowance', url: createPageUrl("HousingAllowanceSettlement"), icon: Building2, page: "HousingAllowanceSettlement" },
        { title: language === 'ar' ? 'بدلات التذاكر' : 'Ticket Allowances', url: createPageUrl("TicketAllowances"), icon: Plane, page: "TicketAllowances" },
        { title: t('nav_gosi_reporting'), url: createPageUrl("GOSIReporting"), icon: Shield, page: "GOSIReporting" },
        { title: language === 'ar' ? 'إدارة القروض' : 'Loan Management', url: createPageUrl("LoanManagement"), icon: DollarSign, page: "LoanManagement" },
        { title: t('nav_benefits_rewards'), url: createPageUrl("Benefits"), icon: Gift, page: "Benefits" },
        { title: language === 'ar' ? 'مكافأة نهاية الخدمة' : 'EOSB Management', url: createPageUrl("EOSBManagement"), icon: FileText, page: "EOSBManagement" },
        { title: language === 'ar' ? 'إدارة الميزانية' : 'Budget Management', url: createPageUrl("BudgetManagement"), icon: TrendingUp, page: "BudgetManagement" }
      ]
    },
    {
      title: t('nav_insurance_management'),
      items: [
        { title: t('nav_insurance_management'), url: createPageUrl("Insurance"), icon: Shield, page: "Insurance" }
      ]
    },
    {
      title: language === 'ar' ? 'التكامل والامتثال' : 'Integration & Compliance',
      items: [
        { title: language === 'ar' ? 'منصة قوى (QIWA)' : 'QIWA Platform', url: createPageUrl("QIWA"), icon: Flag, page: "QIWA" },
        { title: language === 'ar' ? 'نظام سند (SINAD)' : 'SINAD System', url: createPageUrl("SINAD"), icon: Shield, page: "SINAD" }
      ]
    },
    {
      title: t('nav_performance_projects'),
      items: [
        { title: t('nav_performance'), url: createPageUrl("PerformanceManagement"), icon: TrendingUp, page: "PerformanceManagement" },
        { title: language === 'ar' ? 'التدريب والتطوير' : 'Training', url: createPageUrl("Training"), icon: Flag, page: "Training" }
      ]
    },
    {
      title: t('nav_project_management'),
      items: [
        { title: t('nav_project_management'), url: createPageUrl("Projects"), icon: FolderKanban, page: "Projects" }
      ]
    },
    {
      title: t('nav_employee_services'),
      items: [
        { title: t('nav_ess_portal'), url: createPageUrl("ESS"), icon: User, page: "ESS" },
        { title: t('nav_manager_portal'), url: createPageUrl("MSS"), icon: UserCheck, page: "MSS" },
        { title: t('nav_approvals'), url: createPageUrl("Approvals"), icon: CheckCircle2, page: "Approvals" },
        { title: language === 'ar' ? 'طلبات الموارد البشرية' : 'HR Requests', url: createPageUrl("HRRequests"), icon: FileText, page: "HRRequests" },
        { title: t('nav_travel_expense'), url: createPageUrl("TravelExpense"), icon: Plane, page: "TravelExpense" }
      ]
    },
    {
      title: t('nav_resources'),
      items: [
        { title: t('nav_assets_facilities'), url: createPageUrl("Assets"), icon: Package, page: "Assets" },
        { title: t('nav_health_safety'), url: createPageUrl("HealthSafety"), icon: Shield, page: "HealthSafety" },
        { title: t('nav_employee_relations'), url: createPageUrl("EmployeeRelations"), icon: MessageSquare, page: "EmployeeRelations" }
      ]
    },
    {
      title: t('nav_administration'),
      items: [
        { title: t('nav_user_management'), url: createPageUrl("UserManagement"), icon: Shield, page: "UserManagement" },
        { title: t('nav_master_data'), url: createPageUrl("MasterData"), icon: FileText, page: "MasterData" },
        { title: t('nav_public_holidays'), url: createPageUrl("PublicHolidays"), icon: Calendar, page: "PublicHolidays" },
        { title: language === 'ar' ? 'إعدادات التطبيق' : 'App Settings', url: createPageUrl("AppSettings"), icon: Shield, page: "AppSettings" },
        { title: language === 'ar' ? 'مركز التقارير' : 'Reports Center', url: createPageUrl("Reports"), icon: BarChart3, page: "Reports" },
        { title: language === 'ar' ? 'منشئ التقارير' : 'Report Builder', url: createPageUrl("ReportBuilder"), icon: BarChart3, page: "ReportBuilder" },
        { title: language === 'ar' ? 'سجل التغييرات' : 'Change Log', url: createPageUrl("ChangeLog"), icon: FileText, page: "ChangeLog" },
        { title: language === 'ar' ? 'مركز اختبارات القبول' : 'UAT Control Center', url: createPageUrl("UATDashboard"), icon: Shield, page: "UATDashboard" }
      ]
    }
  ];

  const filteredNavigationSections = filterNavigationByAccess(navigationSections);

  // Build a lookup of every page → { group, page, label } for UAT sign-off injection
  const uatPageMap = {};
  navigationSections.forEach(section => {
    section.items.forEach(item => {
      uatPageMap[item.url] = { group: section.title, page: item.page, label: item.title };
    });
  });
  const currentUATPage = location.pathname === '/' ? uatPageMap[createPageUrl('Dashboard')] : uatPageMap[location.pathname];

  return (
    <div className="min-h-screen flex w-full bg-gradient-to-br from-slate-50 via-emerald-50/30 to-slate-50" style={{ direction: isRTL ? 'rtl' : 'ltr' }}>
      {/* Sidebar */}
      <aside 
        className={`
          fixed top-0 h-full w-72 bg-white/80 backdrop-blur-xl shadow-xl z-40
          transition-transform duration-300 ease-in-out
          border-emerald-100/50
          ${isRTL ? 'right-0 border-l' : 'left-0 border-r'}
          ${sidebarOpen ? 'translate-x-0' : (isRTL ? 'translate-x-full' : '-translate-x-full')}
          lg:translate-x-0
        `}
        style={{
          [isRTL ? 'right' : 'left']: 0
        }}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="border-b border-emerald-100/50 p-6">
            <div className="flex items-center justify-between gap-3">
              <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <div className="w-10 h-10 bg-gradient-to-br from-emerald-600 to-emerald-700 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
                  <Building2 className="w-6 h-6 text-white" />
                </div>
                <div className={isRTL ? 'text-right' : ''}>
                  <h2 className="font-bold text-lg text-slate-900">{t('app_name')}</h2>
                  <p className="text-xs text-emerald-700 font-medium">{t('app_tagline')}</p>
                </div>
              </div>
              <LanguageSwitcher />
            </div>
          </div>
          
          {/* Navigation */}
          <div className="flex-1 overflow-y-auto p-3">
            {/* TEMPORARY — pairs with the note on filterNavigationByAccess.
                The navigation renders unconditionally: an auth failure or a
                still-loading user annotates the sidebar instead of replacing it,
                so base44.auth.me() failing no longer leaves it blank. */}
            {authFailed && (
              <div className="m-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                Not signed in - check the browser console
              </div>
            )}
            {!currentUser && !authFailed && (
              <div className="p-3 text-sm text-slate-500">Loading modules...</div>
            )}
            {filteredNavigationSections.map((section, sectionIndex) => (
                <Collapsible
                  key={section.title}
                  defaultOpen={sectionIndex === 0 || sectionIndex === 1}
                  className="mb-2"
                >
                  <CollapsibleTrigger className={`flex items-center justify-between w-full px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider hover:text-emerald-700 transition-colors group ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <span>{section.title}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform group-data-[state=open]:rotate-180 ${isRTL ? 'rotate-180 group-data-[state=open]:rotate-0' : ''}`} />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="space-y-1 mt-1">
                      {section.items.map((item) => (
                        <Link
                          key={item.title}
                          to={item.url}
                          onClick={() => setSidebarOpen(false)}
                          className={`
                            flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200
                            ${isRTL ? 'flex-row-reverse' : ''}
                            ${location.pathname === item.url
                              ? 'bg-gradient-to-r from-emerald-600 to-emerald-700 text-white shadow-lg shadow-emerald-500/30 font-medium'
                              : 'hover:bg-emerald-50 text-slate-700 hover:text-emerald-700'
                            }
                          `}
                        >
                          <item.icon className="w-4 h-4 shrink-0" />
                          <span className="text-sm">{item.title}</span>
                          {item.page === 'Approvals' && (
                            <PendingRequestsBadge count={pendingCount} />
                          )}
                        </Link>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
            ))}
          </div>

          {/* Footer */}
          <div className="border-t border-emerald-100/50 p-4 space-y-3">
            <div className={`flex items-center gap-3 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-50 to-transparent ${isRTL ? 'flex-row-reverse' : ''}`}>
              <div className="w-9 h-9 bg-gradient-to-br from-emerald-600 to-emerald-700 rounded-lg flex items-center justify-center shadow-md shrink-0">
                <span className="text-white font-semibold text-sm">
                  {currentUser?.full_name ? currentUser.full_name.split(' ').map(n => n[0]).join('').substring(0,2).toUpperCase() : 'U'}
                </span>
              </div>
              <div className={`flex-1 min-w-0 ${isRTL ? 'text-right' : ''}`}>
                <p className="font-semibold text-slate-900 text-sm truncate">{currentUser?.full_name || 'User'}</p>
                <p className="text-xs text-slate-500 truncate">{currentUser?.email || ''}</p>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() => setShowLogoutDialog(true)}
              className={`w-full text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 ${isRTL ? 'flex-row-reverse' : ''}`}
            >
              <LogOut className="w-4 h-4 mr-2" />
              {t('logout') || 'Logout'}
            </Button>
          </div>
        </div>
      </aside>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className={`flex-1 flex flex-col min-w-0 ${isRTL ? 'lg:mr-72' : 'lg:ml-72'}`}>
        {/* Desktop Search Header */}
        <header className="hidden lg:flex bg-white/80 backdrop-blur-xl border-b border-emerald-100/50 px-6 py-3 sticky top-0 z-30 items-center gap-4">
          {location.pathname !== '/' && (
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} title={t('back') || 'Back'}>
              <ArrowLeft className={`w-5 h-5 ${isRTL ? 'rotate-180' : ''}`} />
            </Button>
          )}
          <div className="flex-1 max-w-2xl mx-auto">
            <SmartSearch isRTL={isRTL} />
          </div>
        </header>

        {/* Mobile Header */}
        <header className="bg-white/80 backdrop-blur-xl border-b border-emerald-100/50 px-6 py-4 lg:hidden sticky top-0 z-30">
          <div className={`flex items-center justify-between gap-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
            <div className={`flex items-center gap-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <button 
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="hover:bg-emerald-50 p-2 rounded-lg transition-colors"
              >
                {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
              {location.pathname !== '/' && (
                <button onClick={() => navigate(-1)} className="hover:bg-emerald-50 p-2 rounded-lg transition-colors" title={t('back') || 'Back'}>
                  <ArrowLeft className={`w-5 h-5 ${isRTL ? 'rotate-180' : ''}`} />
                </button>
              )}
              <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <div className="w-8 h-8 bg-gradient-to-br from-emerald-600 to-emerald-700 rounded-lg flex items-center justify-center">
                  <Building2 className="w-5 h-5 text-white" />
                </div>
                <div className={isRTL ? 'text-right' : ''}>
                  <h1 className="text-lg font-bold text-slate-900">{t('app_name')}</h1>
                  <p className="text-xs text-emerald-700">{t('app_tagline')}</p>
                </div>
              </div>
            </div>
            <LanguageSwitcher />
            {pendingCount > 0 && (
              <Link to="/Approvals" className="flex items-center gap-1.5 bg-amber-500 text-white text-xs font-bold rounded-full px-2.5 py-1">
                <span>{pendingCount}</span>
                <span className="hidden sm:inline">{language === 'ar' ? 'معلق' : 'Pending'}</span>
              </Link>
            )}
          </div>
          <div className="mt-3">
            <SmartSearch isRTL={isRTL} />
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-auto">
          {children}
          {currentUATPage && currentUATPage.page !== 'UATDashboard' && (
            <div className="px-6 lg:px-8 pb-8 pt-2">
              <UATSignaturePanel
                moduleGroup={currentUATPage.group}
                pageName={currentUATPage.page}
                pageLabel={currentUATPage.label}
              />
            </div>
          )}
        </div>
      </main>

      {/* Logout confirmation */}
      <AlertDialog open={showLogoutDialog} onOpenChange={setShowLogoutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{language === 'ar' ? 'تأكيد تسجيل الخروج' : 'Confirm Logout'}</AlertDialogTitle>
            <AlertDialogDescription>
              {language === 'ar' ? 'هل أنت متأكد أنك تريد تسجيل الخروج؟' : 'Are you sure you want to log out?'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className={isRTL ? 'flex-row-reverse sm:flex-row-reverse' : ''}>
            <AlertDialogCancel>{language === 'ar' ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { markClean(); base44.auth.logout(); }}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              <LogOut className="w-4 h-4 mr-2" />
              {t('logout') || 'Logout'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function Layout({ children }) {
  return (
    <TranslationProvider>
      <NavigationGuardProvider>
        <LayoutContent>{children}</LayoutContent>
      </NavigationGuardProvider>
      <Toaster position="top-right" richColors />
    </TranslationProvider>
  );
}