import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DollarSign, Users, FileText, Gift, Shield, Building2 } from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import PayrollProcessor from "../components/payroll/PayrollProcessor";
import PayrollList from "../components/payroll/PayrollList";
import BenefitsManagement from "../components/benefits/BenefitsManagement";
import StatCard from "../components/hrms/StatCard";

export default function PayrollManagement() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const [selectedCompanyId, setSelectedCompanyId] = useState('all');

  const { data: user } = useQuery({
    queryKey: ['current-user-payroll'],
    queryFn: () => base44.auth.me()
  });

  const { data: companies = [] } = useQuery({
    queryKey: ['companies-payroll'],
    queryFn: () => base44.entities.Company.list()
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-for-payroll-filter'],
    queryFn: () => base44.entities.Employee.list()
  });

  const companyEmployeeIds = useMemo(() => {
    if (selectedCompanyId === 'all') return null;
    return new Set(employees.filter(e => e.company_id === selectedCompanyId).map(e => e.id));
  }, [employees, selectedCompanyId]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  
  const { data: payrollStats } = useQuery({
    queryKey: ['payroll-stats', currentMonth, selectedCompanyId],
    queryFn: async () => {
      const records = await base44.entities.Payroll.filter({ month: currentMonth });
      
      const filteredRecords = companyEmployeeIds
        ? records.filter(r => companyEmployeeIds.has(r.employee_id))
        : records;
      
      return {
        total_employees: filteredRecords.length,
        total_gross: filteredRecords.reduce((sum, r) => sum + (r.gross_salary || 0), 0),
        total_net: filteredRecords.reduce((sum, r) => sum + (r.net_salary || 0), 0),
        total_gosi: filteredRecords.reduce((sum, r) => sum + (r.gosi_employer || 0), 0),
        pending_approval: filteredRecords.filter(r => r.status === 'calculated').length,
        processed: filteredRecords.filter(r => r.status === 'paid').length
      };
    },
    initialData: {
      total_employees: 0,
      total_gross: 0,
      total_net: 0,
      total_gosi: 0,
      pending_approval: 0,
      processed: 0
    }
  });

  const companyIdForChildren = selectedCompanyId === 'all' ? null : selectedCompanyId;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className={`flex items-start justify-between gap-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
        <div className={isRTL ? 'text-right' : ''}>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">{t('payroll_benefits_management')}</h1>
          <p className="text-slate-600">{t('payroll_benefits_desc')}</p>
        </div>
        <div className="w-64 shrink-0">
          <label className="text-sm font-medium mb-2 block text-slate-700">
            <Building2 className="w-4 h-4 inline mr-1" />
            {t('select_company')}
          </label>
          <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('all_companies')}</SelectItem>
              {companies.map(c => (
                <SelectItem key={c.id} value={c.id}>
                  {isRTL ? (c.name_ar || c.name_en) : (c.name_en || c.name_ar)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title={t('employees')}
          value={payrollStats.total_employees}
          icon={Users}
          bgColor="from-blue-500 to-blue-600"
        />
        <StatCard
          title={t('total_gross_month')}
          value={`${payrollStats.total_gross.toLocaleString()} SAR`}
          icon={DollarSign}
          bgColor="from-emerald-500 to-emerald-600"
        />
        <StatCard
          title={t('total_net_month')}
          value={`${payrollStats.total_net.toLocaleString()} SAR`}
          icon={DollarSign}
          bgColor="from-purple-500 to-purple-600"
        />
        <StatCard
          title={t('employer_gosi')}
          value={`${payrollStats.total_gosi.toLocaleString()} SAR`}
          icon={Shield}
          bgColor="from-amber-500 to-amber-600"
        />
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="process" className="space-y-6">
        <TabsList className="bg-white border border-slate-200 p-1">
          <TabsTrigger value="process" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <FileText className="w-4 h-4 mr-2" />
            {t('process_payroll')}
          </TabsTrigger>
          <TabsTrigger value="records" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
            <DollarSign className="w-4 h-4 mr-2" />
            {t('payroll_records')}
          </TabsTrigger>
          <TabsTrigger value="benefits" className="data-[state=active]:bg-purple-600 data-[state=active]:text-white">
            <Gift className="w-4 h-4 mr-2" />
            {t('benefits')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="process">
          <PayrollProcessor companyId={companyIdForChildren} />
        </TabsContent>

        <TabsContent value="records">
          <PayrollList companyId={companyIdForChildren} />
        </TabsContent>

        <TabsContent value="benefits">
          <BenefitsManagement companyId={companyIdForChildren} />
        </TabsContent>
      </Tabs>
    </div>
  );
}