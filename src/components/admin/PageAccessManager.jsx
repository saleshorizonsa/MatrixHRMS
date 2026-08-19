import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Eye, Lock, Save, X } from "lucide-react";
import { toast } from "sonner";

// Available pages in the system — kept in sync with src/Layout.jsx navigationSections
export const AVAILABLE_PAGES = [
  { value: "Dashboard", label: "Dashboard", section: "Main" },
  { value: "AIAssistant", label: "AI Assistant", section: "Main" },
  { value: "HRDocumentGenerator", label: "Document Generator", section: "Main" },
  { value: "AnalyticsDashboard", label: "Analytics Dashboard", section: "Main" },

  { value: "Companies", label: "Companies", section: "Organization" },
  { value: "OrgStructure", label: "Org Structure", section: "Organization" },
  { value: "Departments", label: "Departments", section: "Organization" },

  { value: "Employees", label: "Employee Management", section: "Personal Administration" },
  { value: "Recruitment", label: "Recruitment", section: "Personal Administration" },
  { value: "Onboarding", label: "Onboarding", section: "Personal Administration" },
  { value: "Offboarding", label: "Offboarding", section: "Personal Administration" },
  { value: "Documents", label: "Documents", section: "Personal Administration" },

  { value: "TimeManagement", label: "Time Management", section: "Time & Attendance" },
  { value: "Shifts", label: "Shift Management", section: "Time & Attendance" },
  { value: "LeaveManagement", label: "Leave Management", section: "Time & Attendance" },
  { value: "LeaveAccrualManagement", label: "Leave Accrual", section: "Time & Attendance" },

  { value: "PayrollManagement", label: "Payroll Management", section: "Compensation" },
  { value: "VacationSettlement", label: "Vacation Settlement", section: "Compensation" },
  { value: "HousingAllowanceSettlement", label: "Housing Allowance Settlement", section: "Compensation" },
  { value: "TicketAllowances", label: "Ticket Allowances", section: "Compensation" },
  { value: "GOSIReporting", label: "GOSI Reporting", section: "Compensation" },
  { value: "LoanManagement", label: "Loan Management", section: "Compensation" },
  { value: "Benefits", label: "Benefits & Rewards", section: "Compensation" },
  { value: "EOSBManagement", label: "EOSB Management", section: "Compensation" },
  { value: "BudgetManagement", label: "Budget Management", section: "Compensation" },

  { value: "Insurance", label: "Insurance Management", section: "Insurance Management" },

  { value: "QIWA", label: "QIWA Platform", section: "Integration & Compliance" },
  { value: "SINAD", label: "SINAD System", section: "Integration & Compliance" },

  { value: "PerformanceManagement", label: "Performance Management", section: "Performance & Projects" },
  { value: "Training", label: "Training & Development", section: "Performance & Projects" },

  { value: "Projects", label: "Project Management", section: "Project Management" },

  { value: "ESS", label: "ESS Portal", section: "Employee Services" },
  { value: "MSS", label: "Manager Portal", section: "Employee Services" },
  { value: "Approvals", label: "Approvals", section: "Employee Services" },
  { value: "HRRequests", label: "HR Requests", section: "Employee Services" },
  { value: "TravelExpense", label: "Travel & Expense", section: "Employee Services" },

  { value: "Assets", label: "Assets & Facilities", section: "Resources" },
  { value: "HealthSafety", label: "Health & Safety", section: "Resources" },
  { value: "EmployeeRelations", label: "Employee Relations", section: "Resources" },

  { value: "UserManagement", label: "User Management", section: "Administration" },
  { value: "MasterData", label: "Master Data", section: "Administration" },
  { value: "PublicHolidays", label: "Public Holidays", section: "Administration" },
  { value: "AppSettings", label: "App Settings", section: "Administration" },
  { value: "Reports", label: "Reports Center", section: "Administration" },
  { value: "ReportBuilder", label: "Report Builder", section: "Administration" },
  { value: "ChangeLog", label: "Change Log", section: "Administration" },
  { value: "UATDashboard", label: "UAT Control Center", section: "Administration" },
];

export default function PageAccessManager({ userId, userEmail }) {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  
  const [selectedPages, setSelectedPages] = useState([]);
  const [isEditing, setIsEditing] = useState(false);

  // Fetch user data
  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users-page-access'],
    queryFn: async () => {
      const allUsers = await base44.entities.User.list();
      return allUsers;
    }
  });

  const currentUser = users.find(u => u.email === userEmail);

  // Initialize selected pages when user data is loaded
  React.useEffect(() => {
    if (currentUser?.page_access) {
      setSelectedPages(currentUser.page_access || []);
    }
  }, [currentUser]);

  // Update user mutation
  const updateUserMutation = useMutation({
    mutationFn: async (pageAccess) => {
      await base44.auth.updateMe({ page_access: pageAccess });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['users-page-access']);
      setIsEditing(false);
      toast.success('Page access updated successfully');
    },
    onError: () => {
      toast.error('Failed to update page access');
    }
  });

  const handleTogglePage = (pageValue) => {
    setSelectedPages(prev => {
      if (prev.includes(pageValue)) {
        return prev.filter(p => p !== pageValue);
      } else {
        return [...prev, pageValue];
      }
    });
  };

  const handleSelectAll = (section) => {
    const sectionPages = AVAILABLE_PAGES.filter(p => p.section === section).map(p => p.value);
    const allSelected = sectionPages.every(p => selectedPages.includes(p));
    
    if (allSelected) {
      setSelectedPages(prev => prev.filter(p => !sectionPages.includes(p)));
    } else {
      setSelectedPages(prev => [...new Set([...prev, ...sectionPages])]);
    }
  };

  const handleSave = () => {
    updateUserMutation.mutate(selectedPages);
  };

  const groupedPages = AVAILABLE_PAGES.reduce((acc, page) => {
    if (!acc[page.section]) {
      acc[page.section] = [];
    }
    acc[page.section].push(page);
    return acc;
  }, {});

  if (isLoading) {
    return <div>Loading...</div>;
  }

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="border-b bg-gradient-to-r from-purple-50 to-white">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Eye className="w-5 h-5 text-purple-600" />
            Page Access Control
          </CardTitle>
          {!isEditing ? (
            <Button onClick={() => setIsEditing(true)} variant="outline">
              <Lock className="w-4 h-4 mr-2" />
              Edit Access
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button onClick={() => { setIsEditing(false); setSelectedPages(currentUser?.page_access || []); }} variant="outline">
                <X className="w-4 h-4 mr-2" />
                Cancel
              </Button>
              <Button onClick={handleSave} className="bg-purple-600 hover:bg-purple-700" disabled={updateUserMutation.isPending}>
                <Save className="w-4 h-4 mr-2" />
                {updateUserMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-sm text-blue-900">
            <strong>Note:</strong> If no pages are selected, the user will have default access based on their role. 
            Selecting specific pages will restrict the user to only those pages.
          </p>
          <p className="text-sm text-blue-800 mt-2">
            <strong>Current Selection:</strong> {selectedPages.length === 0 ? 'Default (All pages based on role)' : `${selectedPages.length} pages`}
          </p>
        </div>

        <div className="space-y-6">
          {Object.entries(groupedPages).map(([section, pages]) => {
            const sectionPages = pages.map(p => p.value);
            const allSelected = sectionPages.every(p => selectedPages.includes(p));
            const someSelected = sectionPages.some(p => selectedPages.includes(p));
            
            return (
              <div key={section} className="border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                    {section}
                    {someSelected && (
                      <Badge variant="outline" className="text-xs">
                        {sectionPages.filter(p => selectedPages.includes(p)).length}/{sectionPages.length}
                      </Badge>
                    )}
                  </h3>
                  {isEditing && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSelectAll(section)}
                    >
                      {allSelected ? 'Deselect All' : 'Select All'}
                    </Button>
                  )}
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {pages.map(page => (
                    <div
                      key={page.value}
                      className={`flex items-center gap-2 p-3 rounded-lg border-2 transition-all ${
                        selectedPages.includes(page.value)
                          ? 'border-purple-500 bg-purple-50'
                          : 'border-slate-200 bg-white'
                      } ${isEditing ? 'cursor-pointer hover:border-purple-300' : ''}`}
                      onClick={() => isEditing && handleTogglePage(page.value)}
                    >
                      <Checkbox
                        checked={selectedPages.includes(page.value)}
                        onCheckedChange={() => isEditing && handleTogglePage(page.value)}
                        disabled={!isEditing}
                      />
                      <Label className={`text-sm ${isEditing ? 'cursor-pointer' : ''}`}>
                        {page.label}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}