import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Settings, Save, AlertCircle, CheckCircle2 } from "lucide-react";
import GOSITiersEditor from "@/components/settings/GOSITiersEditor";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";

export default function AppSettingsPage() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  
  const [formData, setFormData] = useState({
    loan_eosb_percentage: 80,
    loan_min_years_service: 5,
    loan_max_installments: 24,
    leave_carry_forward_max_days: 5,
    overtime_rate_multiplier: 1.5,
    probation_period_days: 90,
    notes: '',
    gosi_tiers: []
  });

  const { data: user } = useQuery({
    queryKey: ['current-user-settings'],
    queryFn: () => base44.auth.me()
  });

  const { data: settings, isLoading } = useQuery({
    queryKey: ['app-settings'],
    queryFn: async () => {
      const allSettings = await base44.entities.AppSettings.list();
      return allSettings.length > 0 ? allSettings[0] : null;
    }
  });

  useEffect(() => {
    if (settings) {
      setFormData({
        loan_eosb_percentage: settings.loan_eosb_percentage || 80,
        loan_min_years_service: settings.loan_min_years_service || 5,
        loan_max_installments: settings.loan_max_installments || 24,
        leave_carry_forward_max_days: settings.leave_carry_forward_max_days || 5,
        overtime_rate_multiplier: settings.overtime_rate_multiplier || 1.5,
        probation_period_days: settings.probation_period_days || 90,
        notes: settings.notes || '',
        gosi_tiers: settings.gosi_tiers || []
      });
    }
  }, [settings]);

  const createSettingsMutation = useMutation({
    mutationFn: (data) => base44.entities.AppSettings.create({ setting_name: 'global_config', ...data }),
    onSuccess: () => {
      queryClient.invalidateQueries(['app-settings']);
      toast.success('Settings created successfully');
    },
    onError: () => {
      toast.error('Failed to create settings');
    }
  });

  const updateSettingsMutation = useMutation({
    mutationFn: (data) => base44.entities.AppSettings.update(settings.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['app-settings']);
      toast.success('Settings updated successfully');
    },
    onError: () => {
      toast.error('Failed to update settings');
    }
  });

  const handleSave = () => {
    if (settings) {
      updateSettingsMutation.mutate(formData);
    } else {
      createSettingsMutation.mutate(formData);
    }
  };

  if (user?.role !== 'admin') {
    return (
      <div className="p-6 lg:p-8">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {language === 'ar' 
              ? 'الوصول مرفوض. يمكن للمسؤولين فقط الوصول إلى إعدادات التطبيق.'
              : 'Access Denied. Only administrators can access application settings.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className={isRTL ? 'text-right' : ''}>
        <div className={`flex items-center gap-3 mb-2 ${isRTL ? 'flex-row-reverse justify-end' : ''}`}>
          <Settings className="w-8 h-8 text-emerald-600" />
          <h1 className="text-3xl font-bold text-slate-900">
            {language === 'ar' ? 'إعدادات التطبيق' : 'Application Settings'}
          </h1>
        </div>
        <p className="text-slate-600">
          {language === 'ar' 
            ? 'إدارة الإعدادات العامة التي تنطبق على النظام بأكمله'
            : 'Manage global settings that apply across the entire system'}
        </p>
      </div>

      <Alert>
        <CheckCircle2 className="h-4 w-4" />
        <AlertDescription>
          {language === 'ar'
            ? 'هذه الإعدادات تؤثر على جميع الشركات والموظفين في النظام. قم بالتغييرات بحذر.'
            : 'These settings affect all companies and employees in the system. Make changes carefully.'}
        </AlertDescription>
      </Alert>

      {/* Loan Settings */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-white">
          <CardTitle className={isRTL ? 'text-right' : ''}>
            {language === 'ar' ? 'إعدادات القروض' : 'Loan Settings'}
          </CardTitle>
          <CardDescription className={isRTL ? 'text-right' : ''}>
            {language === 'ar' 
              ? 'تكوين معايير أهلية القرض بناءً على مكافأة نهاية الخدمة'
              : 'Configure loan eligibility criteria based on End of Service Benefits'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <div className={isRTL ? 'text-right' : ''}>
              <Label className="text-base font-semibold">
                {language === 'ar' ? 'نسبة القرض من مكافأة نهاية الخدمة (%)' : 'Loan Percentage of EOSB (%)'}
              </Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={formData.loan_eosb_percentage}
                onChange={(e) => setFormData({...formData, loan_eosb_percentage: parseFloat(e.target.value) || 0})}
                className={`mt-2 text-lg ${isRTL ? 'text-right' : ''}`}
              />
              <p className="text-sm text-slate-500 mt-2">
                {language === 'ar'
                  ? 'النسبة المئوية من مكافأة نهاية الخدمة المتوقعة التي يمكن للموظف اقتراضها'
                  : 'Percentage of projected EOSB that an employee can borrow'}
              </p>
            </div>

            <div className={isRTL ? 'text-right' : ''}>
              <Label className="text-base font-semibold">
                {language === 'ar' ? 'الحد الأدنى لسنوات الخدمة' : 'Minimum Years of Service'}
              </Label>
              <Input
                type="number"
                min="0"
                value={formData.loan_min_years_service}
                onChange={(e) => setFormData({...formData, loan_min_years_service: parseFloat(e.target.value) || 0})}
                className={`mt-2 text-lg ${isRTL ? 'text-right' : ''}`}
              />
              <p className="text-sm text-slate-500 mt-2">
                {language === 'ar'
                  ? 'الحد الأدنى من سنوات الخدمة المطلوبة للأهلية للحصول على قرض'
                  : 'Minimum years of service required for loan eligibility'}
              </p>
            </div>

            <div className={isRTL ? 'text-right' : ''}>
              <Label className="text-base font-semibold">
                {language === 'ar' ? 'الحد الأقصى للأقساط' : 'Maximum Installments'}
              </Label>
              <Input
                type="number"
                min="1"
                value={formData.loan_max_installments}
                onChange={(e) => setFormData({...formData, loan_max_installments: parseInt(e.target.value) || 24})}
                className={`mt-2 text-lg ${isRTL ? 'text-right' : ''}`}
              />
              <p className="text-sm text-slate-500 mt-2">
                {language === 'ar'
                  ? 'الحد الأقصى لعدد الأقساط لسداد القرض'
                  : 'Maximum number of installments for loan repayment'}
              </p>
            </div>
          </div>

          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-800">
              <strong>{language === 'ar' ? 'كيف يعمل:' : 'How it works:'}</strong>{' '}
              {language === 'ar'
                ? `النظام يحسب مكافأة نهاية الخدمة المتوقعة بناءً على الراتب الأساسي الحالي وسنوات الخدمة، ثم يسمح للموظف باقتراض ${formData.loan_eosb_percentage}% من هذا المبلغ إذا كان لديه ${formData.loan_min_years_service} سنوات خدمة على الأقل.`
                : `The system calculates projected EOSB based on current basic salary and years of service, then allows the employee to borrow ${formData.loan_eosb_percentage}% of that amount if they have at least ${formData.loan_min_years_service} years of service.`}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Other Settings */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-blue-50 to-white">
          <CardTitle className={isRTL ? 'text-right' : ''}>
            {language === 'ar' ? 'إعدادات أخرى' : 'Other Settings'}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <div className={isRTL ? 'text-right' : ''}>
              <Label className="text-base font-semibold">
                {language === 'ar' ? 'الحد الأقصى لترحيل أيام الإجازة' : 'Max Leave Carry Forward Days'}
              </Label>
              <Input
                type="number"
                min="0"
                value={formData.leave_carry_forward_max_days}
                onChange={(e) => setFormData({...formData, leave_carry_forward_max_days: parseInt(e.target.value) || 0})}
                className={`mt-2 ${isRTL ? 'text-right' : ''}`}
              />
              <p className="text-sm text-slate-500 mt-2">
                {language === 'ar'
                  ? 'الحد الأقصى لأيام الإجازة التي يمكن ترحيلها إلى السنة التالية'
                  : 'Maximum leave days that can be carried forward to next year'}
              </p>
            </div>

            <div className={isRTL ? 'text-right' : ''}>
              <Label className="text-base font-semibold">
                {language === 'ar' ? 'معامل معدل العمل الإضافي' : 'Overtime Rate Multiplier'}
              </Label>
              <Input
                type="number"
                step="0.1"
                min="1"
                value={formData.overtime_rate_multiplier}
                onChange={(e) => setFormData({...formData, overtime_rate_multiplier: parseFloat(e.target.value) || 1.5})}
                className={`mt-2 ${isRTL ? 'text-right' : ''}`}
              />
              <p className="text-sm text-slate-500 mt-2">
                {language === 'ar'
                  ? 'معامل معدل العمل الإضافي (مثلاً: 1.5 يعني 150%)'
                  : 'Overtime rate multiplier (e.g., 1.5 for 150%)'}
              </p>
            </div>

            <div className={isRTL ? 'text-right' : ''}>
              <Label className="text-base font-semibold">
                {language === 'ar' ? 'فترة التجربة (أيام)' : 'Probation Period (Days)'}
              </Label>
              <Input
                type="number"
                min="0"
                value={formData.probation_period_days}
                onChange={(e) => setFormData({...formData, probation_period_days: parseInt(e.target.value) || 90})}
                className={`mt-2 ${isRTL ? 'text-right' : ''}`}
              />
              <p className="text-sm text-slate-500 mt-2">
                {language === 'ar'
                  ? 'فترة التجربة القياسية بالأيام'
                  : 'Standard probation period in days'}
              </p>
            </div>
          </div>

          <div className={isRTL ? 'text-right' : ''}>
            <Label className="text-base font-semibold">
              {language === 'ar' ? 'ملاحظات' : 'Notes'}
            </Label>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData({...formData, notes: e.target.value})}
              placeholder={language === 'ar' ? 'ملاحظات إضافية أو تفاصيل التكوين...' : 'Additional notes or configuration details...'}
              rows={4}
              className={`mt-2 ${isRTL ? 'text-right' : ''}`}
            />
          </div>
        </CardContent>
      </Card>

      {/* GOSI Tiers */}
      <GOSITiersEditor
        tiers={formData.gosi_tiers}
        onChange={(tiers) => setFormData({ ...formData, gosi_tiers: tiers })}
      />

      {/* Save Button */}
      <div className={`flex justify-end ${isRTL ? 'flex-row-reverse' : ''}`}>
        <Button
          onClick={handleSave}
          disabled={createSettingsMutation.isPending || updateSettingsMutation.isPending}
          className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 px-8 py-6 text-lg"
        >
          <Save className={`w-5 h-5 ${isRTL ? 'ml-2' : 'mr-2'}`} />
          {createSettingsMutation.isPending || updateSettingsMutation.isPending
            ? (language === 'ar' ? 'جاري الحفظ...' : 'Saving...')
            : (language === 'ar' ? 'حفظ الإعدادات' : 'Save Settings')}
        </Button>
      </div>
    </div>
  );
}