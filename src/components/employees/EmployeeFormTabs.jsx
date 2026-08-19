import React, { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from "@/api/base44Client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Save, ArrowLeft, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import EmployeeDetailsTab from './EmployeeDetailsTab';
import DependentDetailsTab from './DependentDetailsTab';
import IDDetailsTab from './IDDetailsTab';
import SalaryDetailsTab from './SalaryDetailsTab';
import BankDetailsTab from './BankDetailsTab';
// import InsuranceDetailsTab from './InsuranceDetailsTab'; // Moved to dedicated Insurance page
// import ShiftAssignmentTab from './ShiftAssignmentTab'; // Moved to Shift Management
import LeaveBalanceTab from './LeaveBalanceTab';
import LoanBalanceReadOnlyTab from './LoanBalanceReadOnlyTab';
import LoanBalanceTab from './LoanBalanceTab';
import BenefitsEnrollmentTab from './BenefitsEnrollmentTab';
import EOSBTab from './EOSBTab';
import SharedServiceTab from './SharedServiceTab';
import EmployeeRequestHistoryTab from './EmployeeRequestHistoryTab';

export default function EmployeeFormTabs({ employee, companies = [], positions = [], employees = [], departments = [], onSubmit, onCancel, onSaveDraft, refetchPositions, onFormChange }) {
  const [activeTab, setActiveTab] = useState('details');
  const scrollRef = useRef(null);

  // Reset dialog scroll to top whenever the active tab changes so the new tab's
  // content is visible (the dialog body scrolls independently of the page).
  useEffect(() => {
    scrollRef.current?.closest('[role="dialog"]')?.scrollTo({ top: 0 });
  }, [activeTab]);

  const { data: currentUser } = useQuery({
    queryKey: ['current-user-employee-tabs'],
    queryFn: () => base44.auth.me(),
  });
  const canManageLoans = currentUser?.role === 'admin' ||
    (Array.isArray(currentUser?.page_access) && currentUser.page_access.includes('LoanManagement'));
  const [formData, setFormData] = useState(employee || {
    employee_id: '',
    first_name: '',
    last_name: '',
    first_name_ar: '',
    last_name_ar: '',
    email: '',
    phone: '',
    nationality: '',
    date_of_birth: '',
    gender: 'male',
    marital_status: 'single',
    hire_date: '',
    company_id: '',
    position_id: '',
    job_title: '',
    department: '',
    manager_id: null,
    employment_type: 'full_time',
    status: 'active',
    national_id: '',
    national_id_expiry: '',
    passport_number: '',
    passport_expiry: '',
    basic_salary: 0,
    housing_allowance: 0,
    transport_allowance: 0,
    bank_name: '',
    bank_account: '',
    iban: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    gosi_applicable: true,
    gosi_number: '',
    gosi_registration_date: '',
    gosi_salary_basis: 0
  });

  const [dependents, setDependents] = useState([]);
  const [loadedDependents, setLoadedDependents] = useState(false);
  // const [insurance, setInsurance] = useState([]); // Moved to dedicated Insurance page
  // const [shiftAssignments, setShiftAssignments] = useState([]); // Moved to Shift Management

  // Track form changes
  const handleFormDataChange = (newData) => {
    setFormData(newData);
    if (onFormChange) onFormChange();
  };

  const handleDependentsChange = (newDependents) => {
    setDependents(newDependents);
    if (onFormChange) onFormChange();
  };

  // const handleInsuranceChange = (newInsurance) => {
  //   setInsurance(newInsurance);
  //   if (onFormChange) onFormChange();
  // }; // Moved to dedicated Insurance page

  // handleShiftAssignmentsChange - Moved to Shift Management

  // Load existing shift assignments - Moved to Shift Management

  // Load existing dependents when editing
  useEffect(() => {
    const loadDependents = async () => {
      if (employee && employee.id && !loadedDependents) {
        try {
          const existingDependents = await base44.entities.Dependent.filter({ employee_id: employee.id });
          setDependents(existingDependents);
          setLoadedDependents(true);
        } catch (error) {
          console.error('Error loading dependents:', error);
        }
      }
    };
    loadDependents();
  }, [employee, loadedDependents]);

  const tabs = [
    { value: 'details', label: 'Details', icon: '👤' },
    { value: 'dependents', label: 'Dependents', icon: '👨‍👩‍👧‍👦' },
    { value: 'ids', label: 'ID Docs', icon: '🆔' },
    { value: 'salary', label: 'Salary', icon: '💰' },
    { value: 'bank', label: 'Bank', icon: '🏦' },
    // { value: 'insurance', label: 'Insurance', icon: '🛡️' }, // Moved to dedicated Insurance page
    // { value: 'shifts', label: 'Shifts', icon: '🕐' }, // Moved to Shift Management
    { value: 'leave', label: 'Leave', icon: '📅', onlyEdit: true },
    { value: 'loans', label: 'Loans', icon: '💵', onlyEdit: true },
    { value: 'benefits', label: 'Benefits', icon: '🎁', onlyEdit: true },
    { value: 'eosb', label: 'EOSB', icon: '💼', onlyEdit: true },
    { value: 'shared-service', label: 'Shared Services', icon: '🏢', onlyEdit: true },
    { value: 'request-history', label: 'Request History', icon: '📋', onlyEdit: true }
  ];

  const availableTabs = employee ? tabs : tabs.filter(t => !t.onlyEdit);
  const currentTabIndex = availableTabs.findIndex(t => t.value === activeTab);

  const handleNext = () => {
    if (currentTabIndex < availableTabs.length - 1) {
      setActiveTab(availableTabs[currentTabIndex + 1].value);
    }
  };

  const handlePrevious = () => {
    if (currentTabIndex > 0) {
      setActiveTab(availableTabs[currentTabIndex - 1].value);
    }
  };

  const handleSubmit = async () => {
    // Check for duplicate employee (only when creating new employee)
    if (!employee) {
      // Check employee_id — authoritative server-side lookup
      if (formData.employee_id) {
        let existing = [];
        try {
          existing = await base44.entities.Employee.filter({ employee_id: formData.employee_id });
        } catch (err) {
          // Fallback to the locally-loaded list if the lookup fails
          existing = employees.filter(e =>
            e.employee_id?.toLowerCase() === formData.employee_id?.toLowerCase()
          );
        }
        const duplicateEmployeeId = Array.isArray(existing)
          ? existing.find(e => e.employee_id?.toLowerCase() === formData.employee_id?.toLowerCase())
          : null;
        if (duplicateEmployeeId) {
          toast.error(`❌ Employee ID "${formData.employee_id}" already exists! Please use a unique Employee ID.`, {
            duration: 6000
          });
          setActiveTab('details'); // Navigate to details tab
          return;
        }
      }

      // Check email
      if (formData.email) {
        const duplicateEmail = employees.find(e => 
          e.email?.toLowerCase() === formData.email?.toLowerCase()
        );
        if (duplicateEmail) {
          toast.error(`❌ Email "${formData.email}" is already registered to another employee! Please use a unique email.`, {
            duration: 6000
          });
          setActiveTab('details'); // Navigate to details tab
          return;
        }
      }

      // Check national_id
      if (formData.national_id) {
        const duplicateNationalId = employees.find(e => 
          e.national_id?.toLowerCase() === formData.national_id?.toLowerCase()
        );
        if (duplicateNationalId) {
          toast.error(`❌ National ID "${formData.national_id}" is already registered! An employee with this National ID already exists.`, {
            duration: 6000
          });
          setActiveTab('ids'); // Navigate to IDs tab
          return;
        }
      }
    }

    // Validate salary against position budget
    if (formData.position_id && formData.basic_salary) {
      const selectedPosition = positions.find(p => p.id === formData.position_id);
      
      if (selectedPosition) {
        const minSalary = parseFloat(selectedPosition.salary_range_min) || 0;
        const maxSalary = parseFloat(selectedPosition.salary_range_max) || 0;
        const basicSalary = parseFloat(formData.basic_salary);

        if (maxSalary > 0 && basicSalary > maxSalary) {
          toast.error(`❌ Cannot save! Salary ${basicSalary.toLocaleString()} SAR exceeds position budget. Maximum allowed: ${maxSalary.toLocaleString()} SAR`, {
            duration: 6000
          });
          return; // Block submission
        }

        if (minSalary > 0 && basicSalary < minSalary) {
          toast.error(`❌ Cannot save! Salary ${basicSalary.toLocaleString()} SAR is below position minimum. Minimum required: ${minSalary.toLocaleString()} SAR`, {
            duration: 6000
          });
          return; // Block submission
        }
      }
    }

    onSubmit({
      employee: formData,
      dependents
      // insurance - Moved to dedicated Insurance page
      // shiftAssignments - Moved to Shift Management
    });
  };

  const handleSaveDraft = () => {
    if (onSaveDraft) {
      onSaveDraft({
        employee: formData,
        dependents
        // insurance - Moved to dedicated Insurance page
        // shiftAssignments - Moved to Shift Management
      });
    }
  };

  return (
    <div className="space-y-6" ref={scrollRef}>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="w-full overflow-x-auto pb-2 -mx-2 px-2 sticky top-0 bg-background z-10 pt-1 shadow-sm">
          <TabsList className="inline-flex h-auto bg-slate-100 p-1.5 rounded-lg">
            {availableTabs.map(tab => (
              <TabsTrigger 
                key={tab.value} 
                value={tab.value}
                className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-xs whitespace-nowrap px-2.5 py-1.5 rounded-md flex items-center gap-1"
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="details" className="mt-6">
          <EmployeeDetailsTab 
            formData={formData} 
            setFormData={handleFormDataChange}
            companies={companies}
            positions={positions}
            employees={employees}
            departments={departments}
            refetchPositions={refetchPositions}
          />
        </TabsContent>

        <TabsContent value="dependents" className="mt-6">
          <DependentDetailsTab 
            dependents={dependents}
            setDependents={handleDependentsChange}
          />
        </TabsContent>

        <TabsContent value="ids" className="mt-6">
          <IDDetailsTab 
            formData={formData} 
            setFormData={handleFormDataChange} 
          />
        </TabsContent>

        <TabsContent value="salary" className="mt-6">
          <SalaryDetailsTab 
            formData={formData} 
            setFormData={handleFormDataChange}
            selectedPosition={positions.find(p => p.id === formData.position_id)}
          />
        </TabsContent>

        <TabsContent value="bank" className="mt-6">
          <BankDetailsTab 
            formData={formData} 
            setFormData={handleFormDataChange} 
          />
        </TabsContent>

        {/* Insurance Tab - Moved to dedicated Insurance Management page */}

        {/* ShiftAssignmentTab - Moved to Shift Management */}

        {employee && (
          <>
            <TabsContent value="leave" className="mt-6">
              <LeaveBalanceTab employeeId={employee.id} />
            </TabsContent>

            <TabsContent value="loans" className="mt-6">
              {canManageLoans ? (
                <LoanBalanceTab employeeId={employee.id} />
              ) : (
                <LoanBalanceReadOnlyTab employeeId={employee.id} />
              )}
            </TabsContent>

            <TabsContent value="benefits" className="mt-6">
              <BenefitsEnrollmentTab employeeId={employee.id} />
            </TabsContent>

            <TabsContent value="eosb" className="mt-6">
              <EOSBTab employeeId={employee.id} employee={employee} />
            </TabsContent>

            <TabsContent value="shared-service" className="mt-6">
              <SharedServiceTab employee={employee} />
            </TabsContent>

            <TabsContent value="request-history" className="mt-6">
              <EmployeeRequestHistoryTab employeeId={employee.id} />
            </TabsContent>
          </>
        )}
      </Tabs>

      {/* Navigation Buttons */}
      <div className="flex justify-between items-center pt-6 border-t">
        <Button
          variant="outline"
          onClick={onCancel}
        >
          Cancel
        </Button>

        <div className="flex gap-3">
          {onSaveDraft && !employee && (
            <Button
              variant="outline"
              onClick={handleSaveDraft}
              className="border-blue-300 text-blue-700 hover:bg-blue-50"
            >
              Save Draft
            </Button>
          )}

          {currentTabIndex > 0 && (
            <Button
              variant="outline"
              onClick={handlePrevious}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Previous
            </Button>
          )}
          
          {currentTabIndex < availableTabs.length - 1 ? (
            <>
              {employee && (
                <Button
                  onClick={handleSubmit}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  <Save className="w-4 h-4 mr-2" />
                  Save
                </Button>
              )}
              <Button
                onClick={handleNext}
                variant={employee ? "outline" : "default"}
                className={employee ? "" : "bg-emerald-600 hover:bg-emerald-700"}
              >
                Next
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </>
          ) : (
            <Button
              onClick={handleSubmit}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <Save className="w-4 h-4 mr-2" />
              Save Employee
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}