import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Plane, Upload, FileText, DollarSign, Users, Calendar, CheckCircle, XCircle, Clock, User } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import StatCard from "@/components/hrms/StatCard";

export default function TicketAllowancesPage() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();

  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [claimFor, setClaimFor] = useState('employee');
  const [claimMode, setClaimMode] = useState('single'); // 'single' or 'bulk'
  const [selectedDependent, setSelectedDependent] = useState(null);
  const [selectedDependents, setSelectedDependents] = useState([]);
  const [bulkTravelMode, setBulkTravelMode] = useState('same'); // 'same' or 'individual'
  const [pdfMode, setPdfMode] = useState('combined'); // 'combined' or 'separate'
  const [travelDestination, setTravelDestination] = useState('');
  const [travelDateStart, setTravelDateStart] = useState('');
  const [travelDateEnd, setTravelDateEnd] = useState('');
  const [ticketAmount, setTicketAmount] = useState('');
  const [includeEmployee, setIncludeEmployee] = useState(false);
  const [employeeTravelData, setEmployeeTravelData] = useState({
    destination: '',
    dateStart: '',
    dateEnd: '',
    amount: ''
  });
  const [dependentTravelData, setDependentTravelData] = useState({});
  const [notes, setNotes] = useState('');
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState('');

  // Fetch current user
  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me()
  });

  // Fetch employees
  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees-ticket'],
    queryFn: () => base44.entities.Employee.filter({ status: 'active' })
  });

  // Fetch selected employee's dependents
  const { data: dependents = [], isLoading: loadingDependents } = useQuery({
    queryKey: ['dependents', selectedEmployee],
    queryFn: () => base44.entities.Dependent.filter({ employee_id: selectedEmployee }),
    enabled: !!selectedEmployee && (claimFor === 'dependent' || claimMode === 'bulk')
  });

  // Fetch selected employee's salary structure
  const { data: salaryStructures = [] } = useQuery({
    queryKey: ['salary-structure', selectedEmployee],
    queryFn: () => base44.entities.SalaryStructure.filter({ 
      employee_id: selectedEmployee, 
      status: 'active' 
    }, '-effective_from', 1),
    enabled: !!selectedEmployee
  });

  // Fetch ticket allowance claims
  const { data: claims = [] } = useQuery({
    queryKey: ['ticket-claims'],
    queryFn: () => base44.entities.TicketAllowance.list('-created_date', 50)
  });

  // Upload file mutation
  const uploadFile = async (file) => {
    setUploading(true);
    try {
      const response = await base44.integrations.Core.UploadFile({ file });
      setUploadedFile(response.file_url);
      toast.success('File uploaded successfully');
    } catch (error) {
      toast.error('Failed to upload file');
    } finally {
      setUploading(false);
    }
  };

  // Create claim mutation
  const createClaimMutation = useMutation({
    mutationFn: async (claimData) => {
      return await base44.entities.TicketAllowance.create(claimData);
    },
    onSuccess: async (newClaim) => {
      queryClient.invalidateQueries(['ticket-claims']);
      toast.success('Ticket allowance claim submitted successfully');
      
      // Generate and download PDF
      try {
        const employeeData = employees.find(e => e.id === selectedEmployee);
        const dependentData = selectedDependent ? dependents.find(d => d.id === selectedDependent) : null;
        
        const response = await base44.functions.invoke('generateTicketAllowancePDF', {
          claimData: newClaim,
          employeeData,
          dependentData
        });
        
        const blob = new Blob([response.data], { type: 'application/pdf' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ticket-allowance-${newClaim.id}.pdf`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
        
        toast.success('PDF downloaded successfully');
      } catch (error) {
        console.error('Error generating PDF:', error);
        toast.error('Claim saved but PDF generation failed');
      }
      
      resetForm();
    },
    onError: (error) => {
      toast.error('Failed to submit claim');
    }
  });

  // Bulk create claims mutation
  const createBulkClaimsMutation = useMutation({
    mutationFn: async (claims) => {
      return await base44.entities.TicketAllowance.bulkCreate(claims);
    },
    onSuccess: async (newClaims) => {
      queryClient.invalidateQueries(['ticket-claims']);
      toast.success(`${newClaims.length} claims submitted successfully`);
      
      // Generate PDFs based on mode
      try {
        const employeeData = employees.find(e => e.id === selectedEmployee);
        
        if (pdfMode === 'combined') {
          // Generate single combined PDF
          const response = await base44.functions.invoke('generateBulkTicketAllowancePDF', {
            claims: newClaims,
            employeeData,
            dependents: dependents.filter(d => newClaims.some(c => c.dependent_id === d.id))
          });
          
          const blob = new Blob([response.data], { type: 'application/pdf' });
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `ticket-allowances-bulk-${Date.now()}.pdf`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          a.remove();
          
          toast.success('Combined PDF downloaded');
        } else {
          // Generate separate PDFs
          for (const claim of newClaims) {
            const dependentData = claim.dependent_id ? dependents.find(d => d.id === claim.dependent_id) : null;
            
            const response = await base44.functions.invoke('generateTicketAllowancePDF', {
              claimData: claim,
              employeeData,
              dependentData
            });
            
            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `ticket-allowance-${claim.id}.pdf`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();
          }
          
          toast.success(`${newClaims.length} PDFs downloaded`);
        }
      } catch (error) {
        console.error('Error generating PDFs:', error);
        toast.error('Claims saved but PDF generation failed');
      }
      
      resetForm();
    },
    onError: (error) => {
      toast.error('Failed to submit bulk claims');
    }
  });

  const handleSubmitClaim = () => {
    if (claimMode === 'single') {
      // Single claim validation
      if (!selectedEmployee || !travelDestination || !travelDateStart || !travelDateEnd || !ticketAmount) {
        toast.error('Please fill in all required fields');
        return;
      }

      if (claimFor === 'dependent' && !selectedDependent) {
        toast.error('Please select a dependent');
        return;
      }

      const selectedDependentData = dependents.find(d => d.id === selectedDependent);

      createClaimMutation.mutate({
        employee_id: selectedEmployee,
        claim_for: claimFor,
        dependent_id: claimFor === 'dependent' ? selectedDependent : null,
        dependent_name: claimFor === 'dependent' && selectedDependentData ? selectedDependentData.full_name : null,
        travel_destination: travelDestination,
        travel_date_start: travelDateStart,
        travel_date_end: travelDateEnd,
        ticket_amount: parseFloat(ticketAmount),
        attachment_url: uploadedFile || '',
        notes: notes,
        status: 'pending'
      });
    } else {
      // Bulk claims validation
      if (!selectedEmployee) {
        toast.error('Please select an employee');
        return;
      }

      if (selectedDependents.length === 0 && !includeEmployee) {
        toast.error('Please select at least one dependent or include employee');
        return;
      }

      const claims = [];

      // Add employee claim if included
      if (includeEmployee) {
        if (bulkTravelMode === 'same') {
          if (!travelDestination || !travelDateStart || !travelDateEnd || !ticketAmount) {
            toast.error('Please fill in travel details');
            return;
          }
          claims.push({
            employee_id: selectedEmployee,
            claim_for: 'employee',
            dependent_id: null,
            dependent_name: null,
            travel_destination: travelDestination,
            travel_date_start: travelDateStart,
            travel_date_end: travelDateEnd,
            ticket_amount: parseFloat(ticketAmount),
            attachment_url: uploadedFile || '',
            notes: notes,
            status: 'pending'
          });
        } else {
          if (!employeeTravelData.destination || !employeeTravelData.dateStart || 
              !employeeTravelData.dateEnd || !employeeTravelData.amount) {
            toast.error('Please fill in employee travel details');
            return;
          }
          claims.push({
            employee_id: selectedEmployee,
            claim_for: 'employee',
            dependent_id: null,
            dependent_name: null,
            travel_destination: employeeTravelData.destination,
            travel_date_start: employeeTravelData.dateStart,
            travel_date_end: employeeTravelData.dateEnd,
            ticket_amount: parseFloat(employeeTravelData.amount),
            attachment_url: uploadedFile || '',
            notes: notes,
            status: 'pending'
          });
        }
      }

      // Add dependent claims
      for (const depId of selectedDependents) {
        const dep = dependents.find(d => d.id === depId);
        if (bulkTravelMode === 'same') {
          if (!travelDestination || !travelDateStart || !travelDateEnd || !ticketAmount) {
            toast.error('Please fill in travel details');
            return;
          }
          claims.push({
            employee_id: selectedEmployee,
            claim_for: 'dependent',
            dependent_id: depId,
            dependent_name: dep.full_name,
            travel_destination: travelDestination,
            travel_date_start: travelDateStart,
            travel_date_end: travelDateEnd,
            ticket_amount: parseFloat(ticketAmount),
            attachment_url: uploadedFile || '',
            notes: notes,
            status: 'pending'
          });
        } else {
          const depData = dependentTravelData[depId];
          if (!depData || !depData.destination || !depData.dateStart || 
              !depData.dateEnd || !depData.amount) {
            toast.error(`Please fill in travel details for ${dep.full_name}`);
            return;
          }
          claims.push({
            employee_id: selectedEmployee,
            claim_for: 'dependent',
            dependent_id: depId,
            dependent_name: dep.full_name,
            travel_destination: depData.destination,
            travel_date_start: depData.dateStart,
            travel_date_end: depData.dateEnd,
            ticket_amount: parseFloat(depData.amount),
            attachment_url: uploadedFile || '',
            notes: notes,
            status: 'pending'
          });
        }
      }

      createBulkClaimsMutation.mutate(claims);
    }
  };

  const resetForm = () => {
    setClaimFor('employee');
    setClaimMode('single');
    setSelectedDependent(null);
    setSelectedDependents([]);
    setIncludeEmployee(false);
    setBulkTravelMode('same');
    setPdfMode('combined');
    setTravelDestination('');
    setTravelDateStart('');
    setTravelDateEnd('');
    setTicketAmount('');
    setEmployeeTravelData({ destination: '', dateStart: '', dateEnd: '', amount: '' });
    setDependentTravelData({});
    setNotes('');
    setUploadedFile(null);
  };

  // Filter employees based on search
  const filteredEmployees = employees.filter(emp => {
    const searchLower = employeeSearchQuery.toLowerCase();
    return (
      emp.first_name?.toLowerCase().includes(searchLower) ||
      emp.last_name?.toLowerCase().includes(searchLower) ||
      emp.employee_id?.toLowerCase().includes(searchLower)
    );
  });

  const selectedEmployeeData = employees.find(e => e.id === selectedEmployee);
  const salaryStructure = salaryStructures[0];

  const basicSalary = salaryStructure?.basic_salary || selectedEmployeeData?.basic_salary || 0;
  const housingAllowance = salaryStructure?.housing_allowance || selectedEmployeeData?.housing_allowance || 0;
  const transportAllowance = salaryStructure?.transport_allowance || selectedEmployeeData?.transport_allowance || 0;
  const otherAllowances = salaryStructure?.other_allowances || 0;
  const totalSalary = basicSalary + housingAllowance + transportAllowance + otherAllowances;

  // Filter claims by search
  const filteredClaims = claims.filter(claim => {
    if (!searchQuery) return true;
    const employee = employees.find(e => e.id === claim.employee_id);
    const employeeName = employee ? `${employee.first_name} ${employee.last_name}`.toLowerCase() : '';
    const destination = claim.travel_destination?.toLowerCase() || '';
    const dependentName = claim.dependent_name?.toLowerCase() || '';
    const search = searchQuery.toLowerCase();
    return employeeName.includes(search) || destination.includes(search) || dependentName.includes(search);
  });

  // Statistics
  const pendingClaims = claims.filter(c => c.status === 'pending').length;
  const approvedClaims = claims.filter(c => c.status === 'approved').length;
  const totalAmount = claims.reduce((sum, c) => sum + (c.ticket_amount || 0), 0);

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className={isRTL ? 'text-right' : ''}>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          {language === 'ar' ? 'بدلات التذاكر' : 'Ticket Allowances'}
        </h1>
        <p className="text-slate-600">
          {language === 'ar' 
            ? 'تقديم ومراجعة مطالبات بدلات التذاكر للموظفين والمعالين'
            : 'Submit and review ticket allowance claims for employees and dependents'}
        </p>
      </div>

      {/* Statistics */}
      <div className="grid md:grid-cols-4 gap-6">
        <StatCard
          title="Total Claims"
          value={claims.length}
          icon={FileText}
          bgColor="from-blue-500 to-blue-600"
        />
        <StatCard
          title="Pending"
          value={pendingClaims}
          icon={Clock}
          bgColor="from-yellow-500 to-yellow-600"
        />
        <StatCard
          title="Approved"
          value={approvedClaims}
          icon={CheckCircle}
          bgColor="from-green-500 to-green-600"
        />
        <StatCard
          title="Total Amount"
          value={`${totalAmount.toLocaleString()} SAR`}
          icon={DollarSign}
          bgColor="from-purple-500 to-purple-600"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Claim Form */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plane className="w-5 h-5" />
                {language === 'ar' ? 'تقديم مطالبة بدل تذكرة' : 'Submit Ticket Allowance Claim'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Employee Selection */}
              <div>
                <Label>{language === 'ar' ? 'اختر الموظف' : 'Select Employee'} *</Label>
                <Select value={selectedEmployee} onValueChange={(val) => {
                  setSelectedEmployee(val);
                  setClaimFor('employee');
                  setSelectedDependent(null);
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder={language === 'ar' ? 'اختر موظفاً...' : 'Choose employee...'} />
                  </SelectTrigger>
                  <SelectContent position="popper" className="max-h-[300px]">
                    <div className="sticky top-0 bg-white z-10 p-2 border-b">
                      <Input
                        placeholder={language === 'ar' ? 'بحث...' : 'Search...'}
                        value={employeeSearchQuery}
                        onChange={(e) => setEmployeeSearchQuery(e.target.value)}
                        className="h-8"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                    <div className="overflow-y-auto max-h-[240px]">
                      {loadingEmployees ? (
                        <SelectItem value="loading" disabled>Loading...</SelectItem>
                      ) : filteredEmployees.length === 0 ? (
                        <SelectItem value="no-results" disabled>{language === 'ar' ? 'لا توجد نتائج' : 'No results found'}</SelectItem>
                      ) : (
                        filteredEmployees.map(emp => (
                          <SelectItem key={emp.id} value={emp.id}>
                            {emp.first_name} {emp.last_name} - {emp.employee_id}
                          </SelectItem>
                        ))
                      )}
                    </div>
                  </SelectContent>
                </Select>
              </div>

              {/* Employee & Salary Information */}
              {selectedEmployeeData && (
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <h3 className="font-semibold text-slate-900 mb-3">
                    {language === 'ar' ? 'معلومات الموظف والراتب' : 'Employee & Salary Information'}
                  </h3>
                  <div className="grid md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-slate-600">{language === 'ar' ? 'الاسم' : 'Name'}</p>
                      <p className="font-semibold">{selectedEmployeeData.first_name} {selectedEmployeeData.last_name}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">{language === 'ar' ? 'القسم' : 'Department'}</p>
                      <p className="font-semibold">{selectedEmployeeData.department || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">{language === 'ar' ? 'الراتب الأساسي' : 'Basic Salary'}</p>
                      <p className="font-semibold">{basicSalary.toLocaleString()} SAR</p>
                    </div>
                    <div>
                      <p className="text-slate-600">{language === 'ar' ? 'بدل السكن' : 'Housing Allowance'}</p>
                      <p className="font-semibold">{housingAllowance.toLocaleString()} SAR</p>
                    </div>
                    <div>
                      <p className="text-slate-600">{language === 'ar' ? 'بدل المواصلات' : 'Transport Allowance'}</p>
                      <p className="font-semibold">{transportAllowance.toLocaleString()} SAR</p>
                    </div>
                    <div>
                      <p className="text-slate-600">{language === 'ar' ? 'بدلات أخرى' : 'Other Allowances'}</p>
                      <p className="font-semibold">{otherAllowances.toLocaleString()} SAR</p>
                    </div>
                    <div className="md:col-span-2 pt-2 border-t border-slate-300">
                      <p className="text-slate-600">{language === 'ar' ? 'إجمالي الراتب' : 'Total Salary'}</p>
                      <p className="font-bold text-lg text-emerald-600">{totalSalary.toLocaleString()} SAR</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Claim Mode */}
              <div>
                <Label>{language === 'ar' ? 'نوع المطالبة' : 'Claim Mode'} *</Label>
                <Select value={claimMode} onValueChange={(val) => {
                  setClaimMode(val);
                  setClaimFor('employee');
                  setSelectedDependent(null);
                  setSelectedDependents([]);
                }}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="single">
                      {language === 'ar' ? 'مطالبة واحدة' : 'Single Claim'}
                    </SelectItem>
                    <SelectItem value="bulk">
                      {language === 'ar' ? 'مطالبات متعددة (الموظف + معالين)' : 'Bulk Claims (Employee + Dependents)'}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {claimMode === 'single' && (
                <div>
                  <Label>{language === 'ar' ? 'المطالبة لـ' : 'Claim For'} *</Label>
                  <Select value={claimFor} onValueChange={(val) => {
                    setClaimFor(val);
                    setSelectedDependent(null);
                  }}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="employee">
                        {language === 'ar' ? 'الموظف' : 'Employee'}
                      </SelectItem>
                      <SelectItem value="dependent">
                        {language === 'ar' ? 'معال' : 'Dependent'}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Single Dependent Selection */}
              {claimMode === 'single' && claimFor === 'dependent' && selectedEmployee && (
                <>
                  <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                    <p className="text-sm text-blue-900">
                      <span className="font-semibold">{language === 'ar' ? 'عدد المعالين:' : 'Number of Dependents:'}</span> {dependents.length}
                    </p>
                  </div>
                  <div>
                    <Label>{language === 'ar' ? 'اختر المعال' : 'Select Dependent'} *</Label>
                    <Select value={selectedDependent} onValueChange={setSelectedDependent}>
                    <SelectTrigger>
                      <SelectValue placeholder={language === 'ar' ? 'اختر معالاً...' : 'Choose dependent...'} />
                    </SelectTrigger>
                    <SelectContent position="popper" className="max-h-[300px]">
                      {loadingDependents ? (
                        <SelectItem value="loading" disabled>Loading...</SelectItem>
                      ) : dependents.length === 0 ? (
                        <SelectItem value="none" disabled>{language === 'ar' ? 'لا يوجد معالون' : 'No dependents found'}</SelectItem>
                      ) : (
                        dependents.map(dep => (
                          <SelectItem key={dep.id} value={dep.id}>
                            {dep.full_name} - {dep.relationship}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                </>
              )}

              {/* Bulk Claim Selection */}
              {claimMode === 'bulk' && selectedEmployee && (
                <>
                  <div className="space-y-4 p-4 bg-slate-50 rounded-lg border">
                    <div>
                      <Label className="text-base font-semibold">{language === 'ar' ? 'اختر من تشمل المطالبة' : 'Select Who to Include'}</Label>
                    </div>

                    {/* Include Employee Checkbox */}
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="include-employee"
                        checked={includeEmployee}
                        onCheckedChange={setIncludeEmployee}
                      />
                      <Label htmlFor="include-employee" className="flex items-center gap-2 cursor-pointer">
                        <User className="w-4 h-4" />
                        {language === 'ar' ? 'تضمين الموظف' : 'Include Employee'}
                      </Label>
                    </div>

                    {/* Multiple Dependents Selection */}
                    <div>
                      <Label className="mb-2 block">{language === 'ar' ? 'اختر المعالين' : 'Select Dependents'}</Label>
                      {loadingDependents ? (
                        <p className="text-sm text-slate-500">Loading...</p>
                      ) : dependents.length === 0 ? (
                        <p className="text-sm text-slate-500">{language === 'ar' ? 'لا يوجد معالون' : 'No dependents found'}</p>
                      ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {dependents.map(dep => (
                            <div key={dep.id} className="flex items-center space-x-2">
                              <Checkbox 
                                id={`dep-${dep.id}`}
                                checked={selectedDependents.includes(dep.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedDependents([...selectedDependents, dep.id]);
                                  } else {
                                    setSelectedDependents(selectedDependents.filter(id => id !== dep.id));
                                  }
                                }}
                              />
                              <Label htmlFor={`dep-${dep.id}`} className="cursor-pointer">
                                {dep.full_name} - {dep.relationship}
                              </Label>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t">
                      <p className="text-sm text-slate-600">
                        <span className="font-semibold">{language === 'ar' ? 'المجموع المحدد:' : 'Total Selected:'}</span>{' '}
                        {(includeEmployee ? 1 : 0) + selectedDependents.length}
                      </p>
                    </div>
                  </div>

                  {/* Bulk Travel Details Mode */}
                  {(selectedDependents.length > 0 || includeEmployee) && (
                    <>
                      <div>
                        <Label>{language === 'ar' ? 'تفاصيل السفر' : 'Travel Details'} *</Label>
                        <Select value={bulkTravelMode} onValueChange={setBulkTravelMode}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="same">
                              {language === 'ar' ? 'نفس التفاصيل للجميع' : 'Same for Everyone'}
                            </SelectItem>
                            <SelectItem value="individual">
                              {language === 'ar' ? 'تفاصيل مختلفة لكل فرد' : 'Individual Details'}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label>{language === 'ar' ? 'إنشاء ملف PDF' : 'PDF Generation'}</Label>
                        <Select value={pdfMode} onValueChange={setPdfMode}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="combined">
                              {language === 'ar' ? 'ملف واحد لجميع المطالبات' : 'Single Combined PDF'}
                            </SelectItem>
                            <SelectItem value="separate">
                              {language === 'ar' ? 'ملف منفصل لكل مطالبة' : 'Separate PDF per Claim'}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  )}
                </>
              )}

              {/* Travel Details - Common or Individual */}
              {(claimMode === 'single' || (claimMode === 'bulk' && bulkTravelMode === 'same')) && (
                <>
                  <div>
                    <Label>{language === 'ar' ? 'وجهة السفر' : 'Travel Destination'} *</Label>
                    <Input 
                      placeholder={language === 'ar' ? 'مثال: JED - IND - JED' : 'e.g., JED - IND - JED'}
                      value={travelDestination}
                      onChange={(e) => setTravelDestination(e.target.value)}
                    />
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <Label>{language === 'ar' ? 'تاريخ بدء السفر' : 'Travel Start Date'} *</Label>
                      <Input 
                        type="date"
                        value={travelDateStart}
                        onChange={(e) => setTravelDateStart(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>{language === 'ar' ? 'تاريخ انتهاء السفر' : 'Travel End Date'} *</Label>
                      <Input 
                        type="date"
                        value={travelDateEnd}
                        onChange={(e) => setTravelDateEnd(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <Label>{language === 'ar' ? 'تكلفة التذكرة (ريال سعودي)' : 'Ticket Amount (SAR)'} *</Label>
                    <Input 
                      type="number"
                      step="0.01"
                      placeholder={language === 'ar' ? 'أدخل المبلغ' : 'Enter amount'}
                      value={ticketAmount}
                      onChange={(e) => setTicketAmount(e.target.value)}
                    />
                  </div>
                </>
              )}

              {/* Individual Travel Details for Bulk Mode */}
              {claimMode === 'bulk' && bulkTravelMode === 'individual' && (
                <div className="space-y-6">
                  {includeEmployee && (
                    <div className="p-4 border rounded-lg bg-blue-50">
                      <h4 className="font-semibold mb-3 flex items-center gap-2">
                        <User className="w-4 h-4" />
                        {language === 'ar' ? 'تفاصيل سفر الموظف' : 'Employee Travel Details'}
                      </h4>
                      <div className="space-y-3">
                        <Input 
                          placeholder={language === 'ar' ? 'الوجهة' : 'Destination'}
                          value={employeeTravelData.destination}
                          onChange={(e) => setEmployeeTravelData({...employeeTravelData, destination: e.target.value})}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <Input 
                            type="date"
                            value={employeeTravelData.dateStart}
                            onChange={(e) => setEmployeeTravelData({...employeeTravelData, dateStart: e.target.value})}
                          />
                          <Input 
                            type="date"
                            value={employeeTravelData.dateEnd}
                            onChange={(e) => setEmployeeTravelData({...employeeTravelData, dateEnd: e.target.value})}
                          />
                        </div>
                        <Input 
                          type="number"
                          step="0.01"
                          placeholder={language === 'ar' ? 'المبلغ (ريال)' : 'Amount (SAR)'}
                          value={employeeTravelData.amount}
                          onChange={(e) => setEmployeeTravelData({...employeeTravelData, amount: e.target.value})}
                        />
                      </div>
                    </div>
                  )}

                  {selectedDependents.map(depId => {
                    const dep = dependents.find(d => d.id === depId);
                    const depData = dependentTravelData[depId] || { destination: '', dateStart: '', dateEnd: '', amount: '' };
                    return (
                      <div key={depId} className="p-4 border rounded-lg bg-emerald-50">
                        <h4 className="font-semibold mb-3 flex items-center gap-2">
                          <Users className="w-4 h-4" />
                          {dep?.full_name} - {dep?.relationship}
                        </h4>
                        <div className="space-y-3">
                          <Input 
                            placeholder={language === 'ar' ? 'الوجهة' : 'Destination'}
                            value={depData.destination}
                            onChange={(e) => setDependentTravelData({
                              ...dependentTravelData,
                              [depId]: {...depData, destination: e.target.value}
                            })}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <Input 
                              type="date"
                              value={depData.dateStart}
                              onChange={(e) => setDependentTravelData({
                                ...dependentTravelData,
                                [depId]: {...depData, dateStart: e.target.value}
                              })}
                            />
                            <Input 
                              type="date"
                              value={depData.dateEnd}
                              onChange={(e) => setDependentTravelData({
                                ...dependentTravelData,
                                [depId]: {...depData, dateEnd: e.target.value}
                              })}
                            />
                          </div>
                          <Input 
                            type="number"
                            step="0.01"
                            placeholder={language === 'ar' ? 'المبلغ (ريال)' : 'Amount (SAR)'}
                            value={depData.amount}
                            onChange={(e) => setDependentTravelData({
                              ...dependentTravelData,
                              [depId]: {...depData, amount: e.target.value}
                            })}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Upload Attachment */}
              <div>
                <Label>{language === 'ar' ? 'إرفاق التذكرة/الإيصال' : 'Attach Ticket/Receipt'}</Label>
                <div className="mt-2">
                  <input
                    type="file"
                    onChange={(e) => uploadFile(e.target.files[0])}
                    className="hidden"
                    id="file-upload"
                    accept=".pdf,.jpg,.jpeg,.png"
                  />
                  <label htmlFor="file-upload">
                    <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center cursor-pointer hover:border-emerald-500 transition-colors">
                      <Upload className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                      <p className="text-sm text-slate-600">
                        {uploading ? 'Uploading...' : uploadedFile ? 'File uploaded ✓' : 'Click to upload'}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">PDF, JPG, PNG (max 5MB)</p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Notes */}
              <div>
                <Label>{language === 'ar' ? 'ملاحظات' : 'Notes'}</Label>
                <Textarea 
                  placeholder={language === 'ar' ? 'أي ملاحظات إضافية...' : 'Any additional notes...'}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
              </div>

              {/* Submit Button */}
              <Button 
                onClick={handleSubmitClaim}
                disabled={createClaimMutation.isPending || createBulkClaimsMutation.isPending}
                className="w-full bg-emerald-600 hover:bg-emerald-700"
              >
                {(createClaimMutation.isPending || createBulkClaimsMutation.isPending) 
                  ? 'Submitting...' 
                  : claimMode === 'bulk'
                    ? (language === 'ar' ? 'تقديم المطالبات' : 'Submit Claims')
                    : (language === 'ar' ? 'تقديم المطالبة' : 'Submit Claim')
                }
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Recent Claims */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{language === 'ar' ? 'المطالبات الأخيرة' : 'Recent Claims'}</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Search Box */}
              <div className="mb-4">
                <Input 
                  placeholder={language === 'ar' ? 'بحث حسب الموظف، المعال، أو الوجهة...' : 'Search by employee, dependent, or destination...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full"
                />
              </div>

              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {filteredClaims.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p className="text-sm">{searchQuery ? (language === 'ar' ? 'لا توجد نتائج' : 'No results found') : (language === 'ar' ? 'لا توجد مطالبات بعد' : 'No claims yet')}</p>
                  </div>
                ) : (
                  filteredClaims.map((claim) => {
                    const employee = employees.find(e => e.id === claim.employee_id);
                    return (
                      <div key={claim.id} className="p-3 border rounded-lg hover:border-emerald-300 transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm text-slate-900 truncate">
                              {employee ? `${employee.first_name} ${employee.last_name}` : 'Unknown'}
                            </p>
                            <p className="text-xs text-slate-600 mt-1">
                              {claim.claim_for === 'dependent' && claim.dependent_name ? (
                                <span className="flex items-center gap-1">
                                  <Users className="w-3 h-3" />
                                  {claim.dependent_name}
                                </span>
                              ) : (
                                <span>{claim.travel_destination}</span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {new Date(claim.travel_date_start).toLocaleDateString()} - {new Date(claim.travel_date_end).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-emerald-600 text-sm">{claim.ticket_amount} SAR</p>
                            <Badge 
                              variant="outline" 
                              className={`mt-1 text-xs ${
                                claim.status === 'approved' ? 'border-green-300 text-green-700' :
                                claim.status === 'rejected' ? 'border-red-300 text-red-700' :
                                claim.status === 'paid' ? 'border-blue-300 text-blue-700' :
                                'border-yellow-300 text-yellow-700'
                              }`}
                            >
                              {claim.status}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}