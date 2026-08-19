import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { CheckCircle2, XCircle, Calendar, DollarSign, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function EmployeeEligibilityCard({ employee }) {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';

  const { data: eligibility, isLoading } = useQuery({
    queryKey: ['employee-eligibility', employee.id],
    queryFn: async () => {
      const response = await base44.functions.invoke('checkEmployeeEligibility', {
        employee_id: employee.id
      });
      return response.data;
    },
    enabled: !!employee
  });

  if (isLoading) {
    return (
      <Card className="border-0 shadow-lg">
        <CardContent className="p-6">
          <Skeleton className="h-32" />
        </CardContent>
      </Card>
    );
  }

  if (!eligibility) return null;

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-purple-50 to-white">
        <CardTitle className={isRTL ? 'text-right' : ''}>
          {language === 'ar' ? 'معلومات الأهلية' : 'Eligibility Information'}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-6">
        <div className="grid md:grid-cols-3 gap-6">
          {/* Loan Eligibility */}
          <div className={`p-4 rounded-lg border-2 ${eligibility.loan.eligible ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
            <div className={`flex items-center gap-2 mb-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
              {eligibility.loan.eligible ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <XCircle className="w-5 h-5 text-red-600" />
              )}
              <h3 className={`font-semibold ${eligibility.loan.eligible ? 'text-emerald-900' : 'text-red-900'}`}>
                {language === 'ar' ? 'أهلية القرض' : 'Loan Eligibility'}
              </h3>
            </div>
            
            {eligibility.loan.eligible ? (
              <div className="space-y-2">
                <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-sm text-slate-600">{language === 'ar' ? 'الحد الأقصى' : 'Max Amount'}</span>
                  <Badge className="bg-emerald-600 text-white">
                    {eligibility.loan.max_amount.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}
                  </Badge>
                </div>
                <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-sm text-slate-600">{language === 'ar' ? 'سنوات الخدمة' : 'Years of Service'}</span>
                  <span className="text-sm font-semibold">{(eligibility.loan.years_of_service || 0).toFixed(1)}</span>
                </div>
                <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-sm text-slate-600">{language === 'ar' ? 'مكافأة نهاية الخدمة المتوقعة' : 'Projected EOSB'}</span>
                  <span className="text-sm font-semibold">{eligibility.loan.projected_eosb.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}</span>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-red-700">{eligibility.loan.reason}</p>
                {eligibility.loan.years_of_service !== undefined && (
                  <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <span className="text-sm text-slate-600">{language === 'ar' ? 'سنوات الخدمة' : 'Years of Service'}</span>
                    <span className="text-sm font-semibold">{(eligibility.loan.years_of_service || 0).toFixed(1)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Leave Balance */}
          <div className="p-4 rounded-lg border-2 border-blue-200 bg-blue-50">
            <div className={`flex items-center gap-2 mb-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <Calendar className="w-5 h-5 text-blue-600" />
              <h3 className="font-semibold text-blue-900">
                {language === 'ar' ? 'رصيد الإجازات' : 'Leave Balance'}
              </h3>
            </div>
            
            {eligibility.leave && eligibility.leave.length > 0 ? (
              <div className="space-y-2">
                {eligibility.leave.slice(0, 3).map((leaveType, idx) => (
                  <div key={idx} className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <span className="text-sm text-slate-600 capitalize">{leaveType.leave_type.replace('_', ' ')}</span>
                    <Badge variant="outline" className="text-blue-700 border-blue-300">
                      {leaveType.balance.toFixed(1)} {language === 'ar' ? 'يوم' : 'days'}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600">{language === 'ar' ? 'لا توجد أرصدة إجازات' : 'No leave balances found'}</p>
            )}
          </div>

          {/* Employee Summary */}
          <div className="p-4 rounded-lg border-2 border-purple-200 bg-purple-50">
            <div className={`flex items-center gap-2 mb-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <TrendingUp className="w-5 h-5 text-purple-600" />
              <h3 className="font-semibold text-purple-900">
                {language === 'ar' ? 'ملخص الموظف' : 'Employee Summary'}
              </h3>
            </div>
            
            <div className="space-y-2">
              <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                <span className="text-sm text-slate-600">{language === 'ar' ? 'الراتب الأساسي' : 'Basic Salary'}</span>
                <span className="text-sm font-semibold">{employee.basic_salary?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}</span>
              </div>
              <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                <span className="text-sm text-slate-600">{language === 'ar' ? 'تاريخ التعيين' : 'Hire Date'}</span>
                <span className="text-sm font-semibold">{new Date(employee.hire_date).toLocaleDateString()}</span>
              </div>
              <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                <span className="text-sm text-slate-600">{language === 'ar' ? 'القسم' : 'Department'}</span>
                <span className="text-sm font-semibold">{employee.department}</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}