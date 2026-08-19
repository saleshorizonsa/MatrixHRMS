import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Plus, Edit, Users, Briefcase, TrendingUp, Building, Building2, Trash2, Globe, Grid3x3, List } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import StatCard from "../components/hrms/StatCard";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

export default function Departments() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  
  const [showDialog, setShowDialog] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [selectedCompany, setSelectedCompany] = useState('all');
  const [viewMode, setViewMode] = useState('grid');
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    company_id: '',
    is_shared_service: false,
    description: '',
    manager_id: '',
    parent_department_id: '',
    cost_center: '',
    location: '',
    headcount_budget: 0,
    status: 'active'
  });

  const queryClient = useQueryClient();

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees'],
    queryFn: () => base44.entities.Employee.list(),
  });

  const { data: departmentEntities = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
  });

  const { data: companies = [] } = useQuery({
    queryKey: ['companies'],
    queryFn: () => base44.entities.Company.list(),
  });

  const createDepartmentMutation = useMutation({
    mutationFn: (data) => base44.entities.Department.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['departments']);
      setShowDialog(false);
      resetForm();
      toast.success(editingDepartment ? t('department') + ' ' + t('update') : t('department') + ' ' + t('create'));
    },
    onError: (error) => {
      toast.error('Failed to save department: ' + error.message);
    }
  });

  const updateDepartmentMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Department.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['departments']);
      setShowDialog(false);
      resetForm();
      toast.success(t('department') + ' ' + t('update') + 'd successfully');
    },
    onError: (error) => {
      toast.error('Failed to update department: ' + error.message);
    }
  });

  const deleteDepartmentMutation = useMutation({
    mutationFn: (id) => base44.entities.Department.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['departments']);
      toast.success(t('department') + ' deleted successfully');
    },
    onError: (error) => {
      toast.error('Failed to delete department: ' + error.message);
    }
  });

  const departments = useMemo(() => {
    const deptMap = new Map();
    
    // First, add all departments from the Department entity
    departmentEntities.forEach(dept => {
      const company = companies.find(c => c.id === dept.company_id);
      deptMap.set(dept.id || dept.name, {
        id: dept.id,
        name: dept.name,
        code: dept.code,
        company_id: dept.company_id,
        is_shared_service: dept.is_shared_service || false,
        company: company,
        description: dept.description,
        manager_id: dept.manager_id,
        parent_department_id: dept.parent_department_id,
        headcount_budget: dept.headcount_budget || 0,
        employees: [],
        manager: null,
        isEntity: true
      });
    });
    
    // Then add employees to their respective departments
    employees.forEach(emp => {
      if (emp.department) {
        // Find matching department entity by name
        let deptKey = null;
        for (const [key, dept] of deptMap.entries()) {
          if (dept.name === emp.department) {
            deptKey = key;
            break;
          }
        }
        
        if (!deptKey) {
          // Create department from employee data if not in entity
          deptKey = emp.department;
          const empCompany = companies.find(c => c.id === emp.company_id);
          deptMap.set(deptKey, {
            name: emp.department,
            company_id: emp.company_id,
            is_shared_service: false,
            company: empCompany,
            employees: [],
            manager: null,
            isEntity: false
          });
        }
        
        deptMap.get(deptKey).employees.push(emp);
        
        // Set manager from entity or find potential manager
        const dept = deptMap.get(deptKey);
        if (dept.manager_id && emp.id === dept.manager_id) {
          dept.manager = emp;
        } else if (!dept.manager) {
          const empSubordinates = employees.filter(e => e.manager_id === emp.id).length;
          if (empSubordinates > 0) {
            dept.manager = emp;
          }
        }
      }
    });

    return Array.from(deptMap.values());
  }, [employees, departmentEntities, companies]);

  const filteredDepartments = useMemo(() => {
    if (selectedCompany === 'all') return departments;
    // Show shared service departments in all company views
    return departments.filter(d => d.is_shared_service || d.company_id === selectedCompany);
  }, [departments, selectedCompany]);

  const handleEdit = (dept) => {
    setEditingDepartment(dept);
    setFormData({
      name: dept.name,
      code: dept.code || dept.name.substring(0, 3).toUpperCase(),
      company_id: dept.company_id || '',
      is_shared_service: dept.is_shared_service || false,
      description: dept.description || `${dept.name} ${t('department')}`,
      manager_id: dept.manager_id || dept.manager?.id || '',
      parent_department_id: dept.parent_department_id || '',
      cost_center: dept.cost_center || '',
      location: dept.location || '',
      headcount_budget: dept.headcount_budget || 0,
      status: 'active'
    });
    setShowDialog(true);
  };

  const resetForm = () => {
    setEditingDepartment(null);
    setFormData({
      name: '',
      code: '',
      company_id: '',
      is_shared_service: false,
      description: '',
      manager_id: '',
      parent_department_id: '',
      cost_center: '',
      location: '',
      headcount_budget: 0,
      status: 'active'
    });
  };

  const handleAdd = () => {
    resetForm();
    if (selectedCompany !== 'all') {
      setFormData(prev => ({ ...prev, company_id: selectedCompany }));
    }
    setShowDialog(true);
  };

  const handleDelete = (dept) => {
    if (!dept.isEntity || !dept.id) {
      toast.error('Cannot delete auto-created departments. Please remove employees from this department first.');
      return;
    }
    
    if (window.confirm(`Are you sure you want to delete ${dept.name}? This action cannot be undone.`)) {
      deleteDepartmentMutation.mutate(dept.id);
    }
  };

  const getDepartmentStats = (dept) => {
    const totalEmployees = dept.employees.length;
    const activeEmployees = dept.employees.filter(e => e.status === 'active').length;
    const avgSalary = dept.employees.reduce((sum, e) => sum + (e.basic_salary || 0), 0) / totalEmployees || 0;
    
    return {
      totalEmployees,
      activeEmployees,
      avgSalary: avgSalary.toFixed(0),
      manager: dept.manager
    };
  };

  const getEmployeesByJobTitle = (dept) => {
    const titleCounts = {};
    dept.employees.forEach(emp => {
      const title = emp.job_title || t('unspecified');
      titleCounts[title] = (titleCounts[title] || 0) + 1;
    });
    return Object.entries(titleCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);
  };

  const totalEmployees = filteredDepartments.reduce((sum, d) => sum + d.employees.length, 0);
  const activeDepartments = filteredDepartments.length;
  const avgDeptSize = totalEmployees / activeDepartments || 0;
  const departmentsWithManagers = filteredDepartments.filter(d => d.manager).length;
  const sharedServiceDepartments = filteredDepartments.filter(d => d.is_shared_service).length;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className={`flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 ${isRTL ? 'lg:flex-row-reverse' : ''}`}>
        <div className={isRTL ? 'text-right' : ''}>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">{t('department_management')}</h1>
          <p className="text-slate-600">{t('departments_desc')}</p>
        </div>
        <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
          <div className="flex border border-slate-200 rounded-lg overflow-hidden bg-white">
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3 py-2 text-sm transition-colors ${
                viewMode === 'grid' 
                  ? 'bg-emerald-600 text-white' 
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Grid3x3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-2 text-sm border-l transition-colors ${
                viewMode === 'table' 
                  ? 'bg-emerald-600 text-white' 
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <Select value={selectedCompany} onValueChange={setSelectedCompany}>
            <SelectTrigger className="w-48">
              <Building2 className="w-4 h-4 mr-2" />
              <SelectValue placeholder={t('all_companies')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('all_companies')}</SelectItem>
              {companies.map(company => (
                <SelectItem key={company.id} value={company.id}>
                  {company.name_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            onClick={handleAdd}
            className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 shadow-lg"
          >
            <Plus className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} /> {t('add_department')}
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-6">
        <StatCard
          title={t('total_departments')}
          value={activeDepartments}
          icon={Building}
          bgColor="from-emerald-500 to-emerald-600"
        />
        <StatCard
          title={t('total_employees')}
          value={totalEmployees}
          icon={Users}
          bgColor="from-blue-500 to-blue-600"
        />
        <StatCard
          title={t('avg_department_size')}
          value={avgDeptSize.toFixed(1)}
          icon={TrendingUp}
          bgColor="from-purple-500 to-purple-600"
        />
        <StatCard
          title={language === 'ar' ? 'خدمات مشتركة' : 'Shared Services'}
          value={sharedServiceDepartments}
          icon={Globe}
          bgColor="from-amber-500 to-amber-600"
        />
      </div>

      {/* Departments Grid */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-white">
          <CardTitle className={isRTL ? 'text-right' : ''}>{t('all_departments')}</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          {loadingEmployees ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-64" />)}
            </div>
          ) : filteredDepartments.length === 0 ? (
            <div className="text-center py-12">
              <Building className="w-16 h-16 mx-auto mb-4 text-slate-300" />
              <p className="text-slate-500 mb-4">{t('no_departments_found')}</p>
              <Button onClick={handleAdd} className="bg-emerald-600 hover:bg-emerald-700">
                <Plus className="w-4 h-4 mr-2" />
                {t('add_department')}
              </Button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredDepartments.map((dept) => {
                const stats = getDepartmentStats(dept);
                const topTitles = getEmployeesByJobTitle(dept);
                
                return (
                  <Card
                    key={dept.name}
                    className="border-2 border-slate-200 hover:shadow-xl transition-all hover:border-emerald-300 group"
                  >
                    <CardContent className="p-6">
                      <div className={`flex items-start justify-between mb-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
                        <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
                          <div className={`flex items-center gap-3 mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform ${
                              dept.is_shared_service 
                                ? 'bg-gradient-to-br from-amber-600 to-amber-700' 
                                : 'bg-gradient-to-br from-emerald-600 to-emerald-700'
                            }`}>
                              {dept.is_shared_service ? (
                                <Globe className="w-6 h-6 text-white" />
                              ) : (
                                <Building className="w-6 h-6 text-white" />
                              )}
                            </div>
                            <div className={isRTL ? 'text-right' : ''}>
                              <h3 className="font-bold text-lg text-slate-900">{dept.name}</h3>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
                                  {t('active')}
                                </Badge>
                                {dept.is_shared_service ? (
                                  <Badge className="bg-amber-100 text-amber-700 border-amber-200">
                                    <Globe className="w-3 h-3 mr-1" />
                                    {language === 'ar' ? 'خدمة مشتركة' : 'Shared Service'}
                                  </Badge>
                                ) : dept.company ? (
                                  <Badge variant="outline" className="text-blue-600 border-blue-200">
                                    {dept.company.name_en}
                                  </Badge>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(dept)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          {dept.isEntity && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(dept)}
                              className="opacity-0 group-hover:opacity-100 transition-opacity text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Manager */}
                      {stats.manager && (
                        <div className="mb-4 p-3 bg-gradient-to-r from-blue-50 to-transparent rounded-lg border border-blue-100">
                          <div className={`flex items-center gap-2 mb-1 ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <Briefcase className="w-4 h-4 text-blue-600" />
                            <span className="text-xs font-semibold text-blue-700">{t('department_head')}</span>
                          </div>
                          <p className={`text-sm font-semibold text-slate-900 ${isRTL ? 'text-right' : ''}`}>
                            {stats.manager.first_name} {stats.manager.last_name}
                          </p>
                          <p className={`text-xs text-slate-500 ${isRTL ? 'text-right' : ''}`}>{stats.manager.job_title}</p>
                        </div>
                      )}

                      {/* Stats */}
                      <div className="space-y-3 mb-4">
                        <div className={`flex items-center justify-between p-2 bg-slate-50 rounded-lg ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <Users className="w-4 h-4 text-slate-500" />
                            <span className="text-sm text-slate-600">{t('total_staff')}</span>
                          </div>
                          <span className="font-bold text-slate-900">{stats.totalEmployees}</span>
                        </div>

                        <div className={`flex items-center justify-between p-2 bg-emerald-50 rounded-lg ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <Users className="w-4 h-4 text-emerald-600" />
                            <span className="text-sm text-emerald-700">{t('active')}</span>
                          </div>
                          <span className="font-bold text-emerald-700">{stats.activeEmployees}</span>
                        </div>

                        <div className={`flex items-center justify-between p-2 bg-purple-50 rounded-lg ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <TrendingUp className="w-4 h-4 text-purple-600" />
                            <span className="text-sm text-purple-700">{t('avg_salary')}</span>
                          </div>
                          <span className="font-bold text-purple-700">{stats.avgSalary} SAR</span>
                        </div>

                        {dept.headcount_budget > 0 && (
                          <div className={`flex items-center justify-between p-2 bg-amber-50 rounded-lg ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                              <Users className="w-4 h-4 text-amber-600" />
                              <span className="text-sm text-amber-700">{language === 'ar' ? 'ميزانية العدد' : 'Headcount Budget'}</span>
                            </div>
                            <span className="font-bold text-amber-700">{stats.totalEmployees}/{dept.headcount_budget}</span>
                          </div>
                        )}
                        {dept.cost_center && (
                          <div className={`flex items-center justify-between p-2 bg-purple-50 rounded-lg ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <span className="text-sm text-purple-700">{language === 'ar' ? 'مركز التكلفة' : 'Cost Center'}</span>
                            <span className="font-bold text-purple-700">{dept.cost_center}</span>
                          </div>
                        )}
                      </div>

                      {/* Top Job Titles */}
                      {topTitles.length > 0 && (
                        <div className="border-t border-slate-100 pt-3">
                          <p className={`text-xs font-semibold text-slate-500 mb-2 ${isRTL ? 'text-right' : ''}`}>{t('top_roles')}</p>
                          <div className="space-y-1">
                            {topTitles.map(([title, count]) => (
                              <div key={title} className={`flex items-center justify-between text-xs ${isRTL ? 'flex-row-reverse' : ''}`}>
                                <span className={`text-slate-600 truncate flex-1 ${isRTL ? 'ml-2' : 'mr-2'}`}>{title}</span>
                                <Badge variant="outline" className="text-xs">{count}</Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b-2 border-slate-200">
                  <tr>
                    <th className="text-left p-4 text-sm font-semibold text-slate-700">{t('department_name')}</th>
                    <th className="text-left p-4 text-sm font-semibold text-slate-700">{language === 'ar' ? 'النوع' : 'Type'}</th>
                    <th className="text-left p-4 text-sm font-semibold text-slate-700">{language === 'ar' ? 'الشركة' : 'Company'}</th>
                    <th className="text-left p-4 text-sm font-semibold text-slate-700">{t('department_head')}</th>
                    <th className="text-center p-4 text-sm font-semibold text-slate-700">{t('total_staff')}</th>
                    <th className="text-center p-4 text-sm font-semibold text-slate-700">{t('active')}</th>
                    <th className="text-center p-4 text-sm font-semibold text-slate-700">{t('avg_salary')}</th>
                    <th className="text-left p-4 text-sm font-semibold text-slate-700">{language === 'ar' ? 'مركز التكلفة' : 'Cost Center'}</th>
                    <th className="text-right p-4 text-sm font-semibold text-slate-700">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDepartments.map((dept) => {
                    const stats = getDepartmentStats(dept);
                    return (
                      <tr key={dept.name} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                              dept.is_shared_service 
                                ? 'bg-amber-100' 
                                : 'bg-emerald-100'
                            }`}>
                              {dept.is_shared_service ? (
                                <Globe className="w-5 h-5 text-amber-600" />
                              ) : (
                                <Building className="w-5 h-5 text-emerald-600" />
                              )}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">{dept.name}</p>
                              {dept.code && <p className="text-xs text-slate-500">{dept.code}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          {dept.is_shared_service ? (
                            <Badge className="bg-amber-100 text-amber-700 border-amber-200">
                              {language === 'ar' ? 'خدمة مشتركة' : 'Shared'}
                            </Badge>
                          ) : (
                            <Badge variant="outline">{language === 'ar' ? 'عادي' : 'Regular'}</Badge>
                          )}
                        </td>
                        <td className="p-4">
                          {dept.company ? (
                            <span className="text-sm text-slate-700">{dept.company.name_en}</span>
                          ) : (
                            <span className="text-xs text-slate-400">{language === 'ar' ? 'الكل' : 'All'}</span>
                          )}
                        </td>
                        <td className="p-4">
                          {stats.manager ? (
                            <div>
                              <p className="text-sm font-medium text-slate-900">
                                {stats.manager.first_name} {stats.manager.last_name}
                              </p>
                              <p className="text-xs text-slate-500">{stats.manager.job_title}</p>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <span className="font-semibold text-slate-900">{stats.totalEmployees}</span>
                        </td>
                        <td className="p-4 text-center">
                          <Badge className="bg-emerald-100 text-emerald-700">{stats.activeEmployees}</Badge>
                        </td>
                        <td className="p-4 text-center">
                          <span className="text-sm text-slate-700">{stats.avgSalary} SAR</span>
                        </td>
                        <td className="p-4">
                          {dept.cost_center ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700">
                              {dept.cost_center}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEdit(dept)}
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                            {dept.isEntity && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDelete(dept)}
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader className={isRTL ? 'text-right' : ''}>
            <DialogTitle>
              {editingDepartment ? t('edit_department') : t('add_new_department')}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className={isRTL ? 'text-right' : ''}>
                <Label>{t('department_name')} *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder={t('dept_name_placeholder')}
                  className={isRTL ? 'text-right' : ''}
                />
              </div>
              <div className={isRTL ? 'text-right' : ''}>
                <Label>{t('department_code')}</Label>
                <Input
                  value={formData.code}
                  onChange={(e) => setFormData({...formData, code: e.target.value})}
                  placeholder={t('dept_code_placeholder')}
                  className={isRTL ? 'text-right' : ''}
                />
              </div>
            </div>

            <div className={`flex items-center space-x-2 p-3 bg-amber-50 border border-amber-200 rounded-lg ${isRTL ? 'space-x-reverse' : ''}`}>
              <Checkbox
                id="is_shared_service"
                checked={formData.is_shared_service}
                onCheckedChange={(checked) => setFormData({...formData, is_shared_service: checked, company_id: checked ? '' : formData.company_id})}
              />
              <div className={isRTL ? 'text-right' : ''}>
                <Label htmlFor="is_shared_service" className="cursor-pointer font-semibold text-amber-900">
                  {language === 'ar' ? 'خدمة مشتركة (للجميع الشركات)' : 'Shared Service (Serves All Companies)'}
                </Label>
                <p className="text-xs text-amber-700 mt-1">
                  {language === 'ar' ? 'مثل: تقنية المعلومات، الموارد البشرية، المالية' : 'e.g., IT, HR, Finance'}
                </p>
              </div>
            </div>

            {!formData.is_shared_service && (
              <div className={isRTL ? 'text-right' : ''}>
                <Label>{language === 'ar' ? 'الشركة' : 'Company'} *</Label>
                <Select
                  value={formData.company_id}
                  onValueChange={(val) => setFormData({...formData, company_id: val})}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={language === 'ar' ? 'اختر الشركة' : 'Select Company'} />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map(company => (
                      <SelectItem key={company.id} value={company.id}>
                        {company.name_en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className={isRTL ? 'text-right' : ''}>
              <Label>{t('description')}</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({...formData, description: e.target.value})}
                placeholder={t('dept_description_placeholder')}
                rows={3}
                className={isRTL ? 'text-right' : ''}
              />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className={isRTL ? 'text-right' : ''}>
                <Label>{t('department_head')}</Label>
                <Select
                  value={formData.manager_id}
                  onValueChange={(val) => setFormData({...formData, manager_id: val})}
                >
                  <SelectTrigger className={isRTL ? 'text-right' : ''}>
                    <SelectValue placeholder={t('select_manager_placeholder')} />
                  </SelectTrigger>
                  <SelectContent className={isRTL ? 'text-right' : ''}>
                    {employees.map(emp => (
                      <SelectItem key={emp.id} value={emp.id} className={isRTL ? 'text-right' : ''}>
                        {emp.first_name} {emp.last_name} - {emp.job_title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className={isRTL ? 'text-right' : ''}>
                <Label>{t('parent_department')}</Label>
                <Select
                  value={formData.parent_department_id}
                  onValueChange={(val) => setFormData({...formData, parent_department_id: val})}
                >
                  <SelectTrigger className={isRTL ? 'text-right' : ''}>
                    <SelectValue placeholder={t('none_top_level')} />
                  </SelectTrigger>
                  <SelectContent className={isRTL ? 'text-right' : ''}>
                    <SelectItem value={null} className={isRTL ? 'text-right' : ''}>{t('none_top_level')}</SelectItem>
                    {departmentEntities.filter(d => d.id !== editingDepartment?.id).map(dept => (
                      <SelectItem key={dept.id} value={dept.id} className={isRTL ? 'text-right' : ''}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div className={isRTL ? 'text-right' : ''}>
                <Label>{t('cost_center')}</Label>
                <Input
                  value={formData.cost_center}
                  onChange={(e) => setFormData({...formData, cost_center: e.target.value})}
                  placeholder={t('cost_center_placeholder')}
                  className={isRTL ? 'text-right' : ''}
                />
              </div>
              <div className={isRTL ? 'text-right' : ''}>
                <Label>{t('location')}</Label>
                <Input
                  value={formData.location}
                  onChange={(e) => setFormData({...formData, location: e.target.value})}
                  placeholder={t('location_placeholder')}
                  className={isRTL ? 'text-right' : ''}
                />
              </div>
              <div className={isRTL ? 'text-right' : ''}>
                <Label>{language === 'ar' ? 'ميزانية العدد' : 'Headcount Budget'}</Label>
                <Input
                  type="number"
                  value={formData.headcount_budget}
                  onChange={(e) => setFormData({...formData, headcount_budget: parseInt(e.target.value) || 0})}
                  placeholder="0"
                  className={isRTL ? 'text-right' : ''}
                />
              </div>
            </div>

            <div className={`flex justify-end gap-3 pt-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <Button variant="outline" onClick={() => setShowDialog(false)}>
                {t('cancel')}
              </Button>
              <Button 
                onClick={() => {
                  if (!formData.name) {
                    toast.error('Department name is required');
                    return;
                  }
                  
                  if (!formData.is_shared_service && !formData.company_id) {
                    toast.error('Company is required for non-shared departments');
                    return;
                  }
                  
                  if (editingDepartment?.id) {
                    updateDepartmentMutation.mutate({ id: editingDepartment.id, data: formData });
                  } else {
                    createDepartmentMutation.mutate(formData);
                  }
                }}
                disabled={createDepartmentMutation.isPending || updateDepartmentMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                {(createDepartmentMutation.isPending || updateDepartmentMutation.isPending) 
                  ? t('processing') 
                  : (editingDepartment ? t('update_department') : t('create_department'))
                }
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}