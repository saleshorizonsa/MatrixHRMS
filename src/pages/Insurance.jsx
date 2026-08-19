import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Plus, Shield, AlertCircle, Building2, Users, Upload, Search, RefreshCw, LayoutDashboard, List, AlertTriangle, FileText, ClipboardList, ShieldCheck } from 'lucide-react';
import { differenceInDays, parseISO } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { useTranslation } from '@/components/TranslationContext';
import InsuranceStatsBar from '@/components/insurance/InsuranceStatsBar';
import InsurancePolicyCard from '@/components/insurance/InsurancePolicyCard';
import InsuranceOverview from '@/components/insurance/InsuranceOverview';
import InsuranceAllPolicies from '@/components/insurance/InsuranceAllPolicies';
import InsuranceExpiryAlertsPanel from '@/components/insurance/InsuranceExpiryAlertsPanel';
import InsuranceReportGenerator from '@/components/insurance/InsuranceReportGenerator';
import InsuranceClaimsPanel from '@/components/insurance/InsuranceClaimsPanel';
import InsuranceCompliancePanel from '@/components/insurance/InsuranceCompliancePanel';

const INITIAL_FORM = {
  insurance_type: 'health',
  policy_number: '',
  provider_name: '',
  coverage_amount: 0,
  premium_amount: 0,
  start_date: '',
  expiry_date: '',
  status: 'active',
  beneficiaries: [],
  document_url: '',
  notes: ''
};

export default function Insurance() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';

  const [mainTab, setMainTab] = useState('overview');
  const [showReport, setShowReport] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [selectedEmployeeForForm, setSelectedEmployeeForForm] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [searchPolicy, setSearchPolicy] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [employeeTab, setEmployeeTab] = useState('policies');

  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me()
  });

  const isAdmin = currentUser?.role === 'admin';
  const userCompanyAccess = currentUser?.company_access || [];
  const userDepartmentAccess = currentUser?.department_access || [];

  const { data: companies = [] } = useQuery({
    queryKey: ['companies'],
    queryFn: () => base44.entities.Company.list(),
    select: (data) => isAdmin ? data : data.filter(c => userCompanyAccess.includes(c.id))
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
    select: (data) => isAdmin ? data : data.filter(d => userDepartmentAccess.includes(d.name))
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', selectedCompanyId, selectedDepartmentId],
    queryFn: async () => {
      let query = {};
      if (selectedCompanyId && selectedCompanyId !== 'all') query.company_id = selectedCompanyId;
      if (selectedDepartmentId && selectedDepartmentId !== 'all') {
        const dept = departments.find(d => d.id === selectedDepartmentId);
        if (dept) query.department = dept.name;
      }
      const results = Object.keys(query).length > 0
        ? await base44.entities.Employee.filter(query)
        : await base44.entities.Employee.list();
      if (isAdmin) return results;
      return results.filter(emp => {
        const companyOk = userCompanyAccess.length === 0 || userCompanyAccess.includes(emp.company_id);
        const deptOk = userDepartmentAccess.length === 0 || userDepartmentAccess.includes(emp.department);
        return companyOk && deptOk;
      });
    },
    enabled: !!currentUser && departments.length > 0
  });

  const { data: dependents = [] } = useQuery({
    queryKey: ['dependents', selectedEmployeeForForm?.id],
    queryFn: () => base44.entities.Dependent.filter({ employee_id: selectedEmployeeForForm.id }),
    enabled: !!selectedEmployeeForForm?.id
  });

  const { data: policies = [], isLoading: loadingPolicies } = useQuery({
    queryKey: ['insurance', selectedEmployeeForForm?.id],
    queryFn: () => base44.entities.Insurance.filter({ employee_id: selectedEmployeeForForm.id }),
    enabled: !!selectedEmployeeForForm?.id
  });

  const { data: allPolicies = [] } = useQuery({
    queryKey: ['insurance-all'],
    queryFn: () => base44.entities.Insurance.list()
  });

  useEffect(() => {
    if (selectedEmployeeId) {
      const emp = employees.find(e => e.id === selectedEmployeeId);
      setSelectedEmployeeForForm(emp || null);
    } else {
      setSelectedEmployeeForForm(null);
    }
  }, [selectedEmployeeId, employees]);

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Insurance.create({ ...data, employee_id: selectedEmployeeForForm.id }),
    onSuccess: () => {
      queryClient.invalidateQueries(['insurance', selectedEmployeeForForm?.id]);
      queryClient.invalidateQueries(['insurance-all']);
      toast.success(t('insurance_added_success'));
      resetForm();
    },
    onError: () => toast.error(t('insurance_added_error'))
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Insurance.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['insurance', selectedEmployeeForForm?.id]);
      queryClient.invalidateQueries(['insurance-all']);
      toast.success(t('insurance_updated_success'));
      resetForm();
    },
    onError: () => toast.error(t('insurance_updated_error'))
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Insurance.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['insurance', selectedEmployeeForForm?.id]);
      queryClient.invalidateQueries(['insurance-all']);
      toast.success(t('insurance_deleted_success'));
    },
    onError: () => toast.error(t('insurance_deleted_error'))
  });

  const resetForm = () => {
    setShowForm(false);
    setEditingPolicy(null);
    setFormData(INITIAL_FORM);
  };

  const handleSubmit = () => {
    if (!formData.provider_name || !formData.policy_number) {
      toast.error(t('fill_required_fields'));
      return;
    }
    if (editingPolicy) {
      updateMutation.mutate({ id: editingPolicy.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleEdit = (policy) => {
    setFormData({ ...INITIAL_FORM, ...policy });
    setEditingPolicy(policy);
    setShowForm(true);
    setEmployeeTab('policies');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDocumentUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB');
      return;
    }
    setUploadingDoc(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    setFormData(prev => ({ ...prev, document_url: file_url }));
    setUploadingDoc(false);
    toast.success('Document uploaded successfully');
  };

  const filteredPolicies = policies.filter(p => {
    const matchSearch = !searchPolicy ||
      p.provider_name?.toLowerCase().includes(searchPolicy.toLowerCase()) ||
      p.policy_number?.toLowerCase().includes(searchPolicy.toLowerCase()) ||
      p.insurance_type?.toLowerCase().includes(searchPolicy.toLowerCase());
    const matchType = filterType === 'all' || p.insurance_type === filterType;
    const matchStatus = filterStatus === 'all' || p.status === filterStatus;
    return matchSearch && matchType && matchStatus;
  });

  const expiringCount = allPolicies.filter(p => {
    if (!p.expiry_date) return false;
    const days = differenceInDays(parseISO(p.expiry_date), new Date());
    return (p.status === 'active' && days <= 60) || p.status === 'expired';
  }).length;

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="p-6 lg:p-8 space-y-6" style={{ direction: isRTL ? 'rtl' : 'ltr' }}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 mb-1">{t('insurance_management')}</h1>
          <p className="text-slate-500 text-sm">{t('insurance_management_desc')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-blue-100 text-blue-700 text-xs px-3 py-1">
            {allPolicies.length} Total Policies
          </Badge>
          {expiringCount > 0 && (
            <Badge className="bg-amber-100 text-amber-700 text-xs px-3 py-1">
              <AlertTriangle className="w-3 h-3 mr-1" />
              {expiringCount} Need Attention
            </Badge>
          )}
          <Button onClick={() => setShowReport(true)} className="bg-blue-600 hover:bg-blue-700 text-white gap-2 text-sm">
            <FileText className="w-4 h-4" /> Generate Report
          </Button>
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs value={mainTab} onValueChange={setMainTab} className="space-y-6">
        <TabsList className="bg-white border border-slate-200 p-1 h-auto flex-wrap gap-1">
          <TabsTrigger value="overview" className="flex items-center gap-2 data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <LayoutDashboard className="w-4 h-4" /> Overview
          </TabsTrigger>
          <TabsTrigger value="all-policies" className="flex items-center gap-2 data-[state=active]:bg-blue-600 data-[state=active]:text-white">
            <List className="w-4 h-4" /> All Policies
            <span className="bg-white/20 text-xs px-1.5 rounded-full">{allPolicies.length}</span>
          </TabsTrigger>
          <TabsTrigger value="manage" className="flex items-center gap-2 data-[state=active]:bg-purple-600 data-[state=active]:text-white">
            <Shield className="w-4 h-4" /> Manage Employee
          </TabsTrigger>
          <TabsTrigger value="alerts" className="flex items-center gap-2 data-[state=active]:bg-amber-600 data-[state=active]:text-white">
            <AlertTriangle className="w-4 h-4" /> Expiry Alerts
            {expiringCount > 0 && <span className="bg-red-500 text-white text-xs px-1.5 rounded-full">{expiringCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="claims" className="flex items-center gap-2 data-[state=active]:bg-cyan-600 data-[state=active]:text-white">
            <ClipboardList className="w-4 h-4" /> Claims
          </TabsTrigger>
          <TabsTrigger value="compliance" className="flex items-center gap-2 data-[state=active]:bg-indigo-600 data-[state=active]:text-white">
            <ShieldCheck className="w-4 h-4" /> Compliance
          </TabsTrigger>
        </TabsList>

        {/* ─── OVERVIEW TAB ─── */}
        <TabsContent value="overview">
          <InsuranceOverview policies={allPolicies} employees={employees} />
        </TabsContent>

        {/* ─── ALL POLICIES TAB ─── */}
        <TabsContent value="all-policies">
          <InsuranceAllPolicies policies={allPolicies} employees={employees} />
        </TabsContent>

        {/* ─── MANAGE EMPLOYEE TAB ─── */}
        <TabsContent value="manage" className="space-y-5">
          {/* Employee Selector */}
          <Card className="border-0 shadow-md">
            <CardHeader className="bg-gradient-to-r from-emerald-50 to-white border-b py-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-600" />
                {t('select_employee_for_insurance')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="flex items-center gap-2 mb-1.5 text-xs font-semibold text-slate-600">
                    <Building2 className="w-3.5 h-3.5" /> Company
                  </Label>
                  <Select onValueChange={(val) => {
                    setSelectedCompanyId(val === 'all' ? '' : val);
                    setSelectedDepartmentId('');
                    setSelectedEmployeeId('');
                  }} value={selectedCompanyId || 'all'}>
                    <SelectTrigger><SelectValue placeholder="All Companies" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Companies</SelectItem>
                      {companies.map(comp => (
                        <SelectItem key={comp.id} value={comp.id}>{comp.name_en}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="flex items-center gap-2 mb-1.5 text-xs font-semibold text-slate-600">
                    <Users className="w-3.5 h-3.5" /> Department
                  </Label>
                  <Select onValueChange={(val) => {
                    setSelectedDepartmentId(val === 'all' ? '' : val);
                    setSelectedEmployeeId('');
                  }} value={selectedDepartmentId || 'all'}>
                    <SelectTrigger><SelectValue placeholder="All Departments" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Departments</SelectItem>
                      {departments.map(dept => (
                        <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 text-xs font-semibold text-slate-600 block">Employee</Label>
                  <Select onValueChange={setSelectedEmployeeId} value={selectedEmployeeId}>
                    <SelectTrigger><SelectValue placeholder={t('select_employee_placeholder')} /></SelectTrigger>
                    <SelectContent>
                      {employees.map(emp => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.first_name} {emp.last_name} ({emp.employee_id})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {!selectedEmployeeForForm ? (
            <Card className="border-dashed border-2 border-slate-200">
              <CardContent className="p-16 text-center">
                <Shield className="w-16 h-16 mx-auto mb-4 text-slate-300" />
                <p className="text-slate-500 font-medium">{t('select_employee_to_manage_insurance')}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-5">
              {/* Employee banner */}
              <div className="flex items-center justify-between bg-gradient-to-r from-emerald-600 to-emerald-700 text-white rounded-xl px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center font-bold text-lg">
                    {selectedEmployeeForForm.first_name?.[0]}{selectedEmployeeForForm.last_name?.[0]}
                  </div>
                  <div>
                    <p className="font-bold text-lg">{selectedEmployeeForForm.first_name} {selectedEmployeeForForm.last_name}</p>
                    <p className="text-emerald-100 text-sm">{selectedEmployeeForForm.job_title || selectedEmployeeForForm.department} · {selectedEmployeeForForm.employee_id}</p>
                  </div>
                </div>
                <Button onClick={() => { setShowForm(true); setEmployeeTab('policies'); }} className="bg-white text-emerald-700 hover:bg-emerald-50">
                  <Plus className="w-4 h-4 mr-2" /> {t('add_insurance')}
                </Button>
              </div>

              {/* Stats */}
              <InsuranceStatsBar policies={policies} />

              {/* Employee-Level Tabs */}
              <Tabs value={employeeTab} onValueChange={setEmployeeTab}>
                <TabsList className="bg-slate-100">
                  <TabsTrigger value="policies" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
                    <Shield className="w-4 h-4 mr-1" /> Policies ({policies.length})
                  </TabsTrigger>
                  <TabsTrigger value="dependents" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                    <Users className="w-4 h-4 mr-1" /> Dependents ({dependents.length})
                  </TabsTrigger>
                </TabsList>

                {/* POLICIES TAB */}
                <TabsContent value="policies" className="space-y-5 mt-4">
                  {showForm && (
                    <Card className="border-emerald-200 shadow-md">
                      <CardHeader className="bg-gradient-to-r from-emerald-50 to-white border-b">
                        <CardTitle className="flex items-center gap-2 text-base">
                          <Shield className="w-5 h-5 text-emerald-600" />
                          {editingPolicy ? t('edit_insurance') : t('add_new_insurance')}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-6 space-y-5">
                        <div className="grid md:grid-cols-2 gap-4">
                          <div>
                            <Label className="mb-1.5 block text-sm">{t('insurance_type')} *</Label>
                            <Select value={formData.insurance_type} onValueChange={(v) => setFormData({ ...formData, insurance_type: v })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="health">{t('health_insurance')}</SelectItem>
                                <SelectItem value="life">{t('life_insurance')}</SelectItem>
                                <SelectItem value="medical">{t('medical_insurance')}</SelectItem>
                                <SelectItem value="dental">{t('dental_insurance')}</SelectItem>
                                <SelectItem value="vision">{t('vision_insurance')}</SelectItem>
                                <SelectItem value="disability">{t('disability_insurance')}</SelectItem>
                                <SelectItem value="other">{t('other')}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-sm">{t('provider_name')} *</Label>
                            <Input value={formData.provider_name} onChange={(e) => setFormData({ ...formData, provider_name: e.target.value })} placeholder={t('provider_name_placeholder')} />
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-sm">{t('policy_number')} *</Label>
                            <Input value={formData.policy_number} onChange={(e) => setFormData({ ...formData, policy_number: e.target.value })} placeholder={t('policy_number_placeholder')} />
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-sm">{t('status')}</Label>
                            <Select value={formData.status} onValueChange={(v) => setFormData({ ...formData, status: v })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="active">{t('active')}</SelectItem>
                                <SelectItem value="pending">{t('pending')}</SelectItem>
                                <SelectItem value="expired">{t('expired')}</SelectItem>
                                <SelectItem value="cancelled">{t('cancelled')}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-sm">{t('coverage_amount')} (SAR)</Label>
                            <Input type="number" value={formData.coverage_amount} onChange={(e) => setFormData({ ...formData, coverage_amount: parseFloat(e.target.value) || 0 })} />
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-sm">Yearly Premium (SAR)</Label>
                            <Input type="number" value={formData.premium_amount} onChange={(e) => setFormData({ ...formData, premium_amount: parseFloat(e.target.value) || 0 })} />
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-sm">{t('start_date')}</Label>
                            <Input type="date" value={formData.start_date} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} />
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-sm">{t('expiry_date')}</Label>
                            <Input type="date" value={formData.expiry_date} onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })} />
                          </div>
                        </div>

                        <div>
                          <Label className="mb-1.5 block text-sm">Notes</Label>
                          <Input value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Any additional notes..." />
                        </div>

                        <div>
                          <Label className="mb-1.5 block text-sm">Policy Document</Label>
                          <div className="flex items-center gap-3">
                            <label className="flex items-center gap-2 cursor-pointer border border-dashed border-slate-300 rounded-lg px-4 py-2 hover:border-emerald-400 hover:bg-emerald-50 transition-all text-sm text-slate-600">
                              <Upload className="w-4 h-4" />
                              {uploadingDoc ? 'Uploading...' : (formData.document_url ? 'Replace Document' : 'Upload Policy Document')}
                              <input type="file" accept=".pdf,.jpg,.png,.doc,.docx" className="hidden" onChange={handleDocumentUpload} disabled={uploadingDoc} />
                            </label>
                            {formData.document_url && (
                              <a href={formData.document_url} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline">View uploaded</a>
                            )}
                          </div>
                        </div>

                        {dependents.length > 0 && (
                          <div>
                            <Label className="mb-2 block text-sm">{t('beneficiaries')}</Label>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                              {dependents.map((dep) => (
                                <div key={dep.id} className="flex items-center gap-2 p-3 border rounded-lg hover:bg-slate-50">
                                  <Checkbox
                                    checked={formData.beneficiaries?.includes(dep.full_name)}
                                    onCheckedChange={(checked) => {
                                      const beneficiaries = formData.beneficiaries || [];
                                      setFormData({
                                        ...formData,
                                        beneficiaries: checked
                                          ? [...beneficiaries, dep.full_name]
                                          : beneficiaries.filter(b => b !== dep.full_name)
                                      });
                                    }}
                                  />
                                  <label className="text-sm cursor-pointer">{dep.full_name} <span className="text-slate-400 text-xs">({dep.relationship})</span></label>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end gap-3 pt-2 border-t">
                          <Button variant="outline" onClick={resetForm}>{t('cancel')}</Button>
                          <Button onClick={handleSubmit} className="bg-emerald-600 hover:bg-emerald-700" disabled={isSaving}>
                            {isSaving && <RefreshCw className="w-4 h-4 mr-2 animate-spin" />}
                            {editingPolicy ? t('update_insurance') : t('add_insurance')}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {policies.length > 0 && (
                    <div className="flex flex-wrap gap-3 items-center">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <Input className="pl-9" placeholder="Search policies..." value={searchPolicy} onChange={(e) => setSearchPolicy(e.target.value)} />
                      </div>
                      <Select value={filterType} onValueChange={setFilterType}>
                        <SelectTrigger className="w-40"><SelectValue placeholder="All Types" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Types</SelectItem>
                          {['health','life','medical','dental','vision','disability','other'].map(t => (
                            <SelectItem key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={filterStatus} onValueChange={setFilterStatus}>
                        <SelectTrigger className="w-36"><SelectValue placeholder="All Status" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Status</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="expired">Expired</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {loadingPolicies ? (
                    <div className="text-center py-12 text-slate-400">Loading policies...</div>
                  ) : filteredPolicies.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredPolicies.map((policy) => (
                        <InsurancePolicyCard
                          key={policy.id}
                          policy={policy}
                          onEdit={handleEdit}
                          onDelete={(id) => deleteMutation.mutate(id)}
                        />
                      ))}
                    </div>
                  ) : !showForm && (
                    <Card className="border-dashed border-2 border-slate-200">
                      <CardContent className="p-16 text-center">
                        <Shield className="w-16 h-16 mx-auto mb-4 text-slate-300" />
                        <p className="text-slate-500 mb-4">{t('no_insurance_policies_added')}</p>
                        <Button onClick={() => setShowForm(true)} variant="outline" className="border-emerald-600 text-emerald-600">
                          <Plus className="w-4 h-4 mr-2" /> {t('add_first_insurance_policy')}
                        </Button>
                      </CardContent>
                    </Card>
                  )}

                  <Alert className="border-amber-200 bg-amber-50">
                    <AlertCircle className="h-4 w-4 text-amber-600" />
                    <AlertDescription className="text-xs text-amber-800">
                      <strong>Note:</strong> {t('health_insurance_mandatory')}
                    </AlertDescription>
                  </Alert>
                </TabsContent>

                {/* DEPENDENTS TAB */}
                <TabsContent value="dependents" className="mt-4">
                  {dependents.length === 0 ? (
                    <Card className="border-dashed border-2 border-slate-200">
                      <CardContent className="p-12 text-center">
                        <Users className="w-14 h-14 mx-auto mb-4 text-slate-300" />
                        <p className="text-slate-500">No dependents found for this employee.</p>
                        <p className="text-xs text-slate-400 mt-1">Add dependents in the Employee Management section.</p>
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {dependents.map((dep) => (
                        <Card key={dep.id} className="border hover:shadow-md transition-all">
                          <CardContent className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-700 font-bold">
                                {dep.full_name?.[0] || '?'}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-800">{dep.full_name}</p>
                                <p className="text-xs text-slate-500 capitalize">{dep.relationship} · {dep.gender || '—'}</p>
                              </div>
                            </div>
                            {dep.date_of_birth && <p className="mt-2 text-xs text-slate-500">DOB: {dep.date_of_birth}</p>}
                            {dep.national_id && <p className="text-xs text-slate-500">ID: {dep.national_id}</p>}
                            {policies.filter(p => p.beneficiaries?.includes(dep.full_name)).length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {policies.filter(p => p.beneficiaries?.includes(dep.full_name)).map((p, i) => (
                                  <span key={i} className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full capitalize">{p.insurance_type?.replace(/_/g, ' ')}</span>
                                ))}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          )}
        </TabsContent>

        {/* ─── EXPIRY ALERTS TAB ─── */}
        <TabsContent value="alerts">
          <InsuranceExpiryAlertsPanel policies={allPolicies} employees={employees} />
        </TabsContent>

        {/* ─── CLAIMS TAB ─── */}
        <TabsContent value="claims">
          <InsuranceClaimsPanel employees={employees} policies={allPolicies} />
        </TabsContent>

        {/* ─── COMPLIANCE TAB ─── */}
        <TabsContent value="compliance">
          <InsuranceCompliancePanel companies={companies} departments={departments} />
        </TabsContent>
      </Tabs>

      <InsuranceReportGenerator
        policies={allPolicies}
        employees={employees}
        open={showReport}
        onClose={() => setShowReport(false)}
      />
    </div>
  );
}