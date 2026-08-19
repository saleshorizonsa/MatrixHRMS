import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, ChevronRight } from "lucide-react";
import { MODULE_STRUCTURE, ACTIONS } from "./PermissionContext";

// Available pages in the system — kept in sync with PageAccessManager.jsx
const AVAILABLE_PAGES = [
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
  { value: "LeaveConfiguration", label: "Leave Configuration", section: "Time & Attendance" },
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
  { value: "ReportBuilder", label: "Report Builder", section: "Administration" },
  { value: "ChangeLog", label: "Change Log", section: "Administration" },
  { value: "UATDashboard", label: "UAT Control Center", section: "Administration" },
];

export default function RoleForm({ role, onSubmit, onCancel, open, onOpenChange }) {
  const [formData, setFormData] = useState({
    role_name: "",
    role_code: "",
    description: "",
    permissions: [],
    page_access: [],
    status: "active"
  });

  const [expandedModules, setExpandedModules] = useState({});

  useEffect(() => {
    if (role) {
      setFormData(role);
    }
  }, [role]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const toggleModule = (moduleKey) => {
    setExpandedModules(prev => ({ ...prev, [moduleKey]: !prev[moduleKey] }));
  };

  const hasPermission = (module, subModule, tab, action) => {
    return formData.permissions.some(p =>
      p.module === module &&
      p.sub_module === subModule &&
      (!tab || p.tab === tab) &&
      p.actions?.includes(action)
    );
  };

  const togglePermission = (module, subModule, tab, action) => {
    setFormData(prev => {
      const permissions = [...prev.permissions];
      const existingIndex = permissions.findIndex(p =>
        p.module === module && p.sub_module === subModule && p.tab === tab
      );

      if (existingIndex >= 0) {
        const existing = permissions[existingIndex];
        if (existing.actions?.includes(action)) {
          existing.actions = existing.actions.filter(a => a !== action);
          if (existing.actions.length === 0) {
            permissions.splice(existingIndex, 1);
          }
        } else {
          existing.actions = [...(existing.actions || []), action];
        }
      } else {
        permissions.push({ module, sub_module: subModule, tab, actions: [action] });
      }

      return { ...prev, permissions };
    });
  };

  const toggleAllForSubModule = (module, subModule, tabs) => {
    const allChecked = tabs.every(tab =>
      ACTIONS.every(action => hasPermission(module, subModule, tab, action))
    );

    setFormData(prev => {
      let permissions = prev.permissions.filter(p =>
        !(p.module === module && p.sub_module === subModule)
      );

      if (!allChecked) {
        tabs.forEach(tab => {
          permissions.push({ module, sub_module: subModule, tab, actions: [...ACTIONS] });
        });
      }

      return { ...prev, permissions };
    });
  };

  const togglePage = (pageValue) => {
    setFormData(prev => {
      const pageAccess = prev.page_access || [];
      if (pageAccess.includes(pageValue)) {
        return { ...prev, page_access: pageAccess.filter(p => p !== pageValue) };
      } else {
        return { ...prev, page_access: [...pageAccess, pageValue] };
      }
    });
  };

  const toggleAllPagesInSection = (section) => {
    const sectionPages = AVAILABLE_PAGES.filter(p => p.section === section).map(p => p.value);
    const pageAccess = formData.page_access || [];
    const allSelected = sectionPages.every(p => pageAccess.includes(p));
    
    if (allSelected) {
      setFormData(prev => ({ ...prev, page_access: pageAccess.filter(p => !sectionPages.includes(p)) }));
    } else {
      setFormData(prev => ({ ...prev, page_access: [...new Set([...pageAccess, ...sectionPages])] }));
    }
  };

  const groupedPages = AVAILABLE_PAGES.reduce((acc, page) => {
    if (!acc[page.section]) {
      acc[page.section] = [];
    }
    acc[page.section].push(page);
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{role ? 'Edit Role' : 'Create Role'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>Role Name *</Label>
              <Input
                value={formData.role_name}
                onChange={(e) => setFormData(prev => ({ ...prev, role_name: e.target.value }))}
                placeholder="e.g., HR Manager"
                required
              />
            </div>
            <div>
              <Label>Role Code *</Label>
              <Input
                value={formData.role_code}
                onChange={(e) => setFormData(prev => ({ ...prev, role_code: e.target.value.toLowerCase().replace(/\s/g, '_') }))}
                placeholder="e.g., hr_manager"
                required
              />
            </div>
          </div>

          <div>
            <Label>Description</Label>
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              rows={2}
            />
          </div>

          <div>
            <Label>Status</Label>
            <Select value={formData.status} onValueChange={(v) => setFormData(prev => ({ ...prev, status: v }))}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Page Access */}
          <div>
            <Label className="text-lg font-semibold mb-4 block">Page Access</Label>
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-900">
              Select which pages users with this role can access. Leave empty for default access based on granular permissions.
            </div>
            <div className="border rounded-lg divide-y max-h-96 overflow-y-auto">
              {Object.entries(groupedPages).map(([section, pages]) => {
                const sectionPages = pages.map(p => p.value);
                const pageAccess = formData.page_access || [];
                const allSelected = sectionPages.every(p => pageAccess.includes(p));
                const someSelected = sectionPages.some(p => pageAccess.includes(p));
                
                return (
                  <div key={section} className="p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm">{section}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleAllPagesInSection(section)}
                      >
                        {allSelected ? 'Deselect All' : 'Select All'}
                      </Button>
                    </div>
                    <div className="grid md:grid-cols-2 gap-2">
                      {pages.map(page => (
                        <label key={page.value} className="flex items-center gap-2 p-2 rounded hover:bg-slate-50 cursor-pointer">
                          <Checkbox
                            checked={pageAccess.includes(page.value)}
                            onCheckedChange={() => togglePage(page.value)}
                          />
                          <span className="text-sm">{page.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Permissions */}
          <div>
            <Label className="text-lg font-semibold mb-4 block">Granular Permissions</Label>
            <div className="border rounded-lg divide-y">
              {Object.entries(MODULE_STRUCTURE).map(([moduleKey, module]) => (
                <Collapsible key={moduleKey} open={expandedModules[moduleKey]}>
                  <CollapsibleTrigger
                    className="flex items-center justify-between w-full p-4 hover:bg-slate-50"
                    onClick={() => toggleModule(moduleKey)}
                  >
                    <span className="font-medium">{module.label}</span>
                    {expandedModules[moduleKey] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="px-4 pb-4 space-y-4">
                      {Object.entries(module.subModules).map(([subKey, subModule]) => (
                        <div key={subKey} className="border rounded-lg p-3 bg-slate-50">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-medium text-sm">{subModule.label}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => toggleAllForSubModule(moduleKey, subKey, subModule.tabs)}
                            >
                              Toggle All
                            </Button>
                          </div>
                          <div className="space-y-2">
                            {subModule.tabs.map(tab => (
                              <div key={tab} className="flex items-center gap-4 pl-4">
                                <span className="w-32 text-sm text-slate-600 capitalize">{tab.replace('_', ' ')}</span>
                                <div className="flex items-center gap-3">
                                  {ACTIONS.map(action => (
                                    <label key={action} className="flex items-center gap-1 text-xs">
                                      <Checkbox
                                        checked={hasPermission(moduleKey, subKey, tab, action)}
                                        onCheckedChange={() => togglePermission(moduleKey, subKey, tab, action)}
                                      />
                                      <span className="capitalize">{action}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
            <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
              {role ? 'Update Role' : 'Create Role'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}