import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from "@/components/TranslationContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, Calendar, Clock, AlertCircle, CheckCircle, Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function LeavePolicy() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';

  const { data: leaveTypes = [], isLoading } = useQuery({
    queryKey: ['leave-types'],
    queryFn: () => base44.entities.LeaveType.list('sort_order')
  });

  const activeLeaveTypes = leaveTypes.filter(lt => lt.is_active !== false);

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card className="border-0 shadow-lg bg-gradient-to-r from-emerald-50 to-blue-50">
        <CardContent className="p-8">
          <div className={`flex items-start gap-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-700 flex items-center justify-center shadow-lg shrink-0">
              <BookOpen className="w-8 h-8 text-white" />
            </div>
            <div className={`flex-1 ${isRTL ? 'text-right' : ''}`}>
              <h2 className="text-2xl font-bold text-slate-900 mb-2">
                {language === 'ar' ? 'سياسات الإجازات' : 'Leave Policies'}
              </h2>
              <p className="text-slate-600 mb-4">
                {language === 'ar'
                  ? 'دليل شامل لاستحقاقات الإجازات وفقاً لنظام العمل السعودي'
                  : 'Comprehensive guide to leave entitlements as per Saudi Arabia Labor Law'}
              </p>
              <div className={`flex flex-wrap gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <Badge className="bg-emerald-100 text-emerald-700">{language === 'ar' ? 'متوافق مع نظام العمل' : 'Saudi Labor Law Compliant'}</Badge>
                <Badge className="bg-blue-100 text-blue-700">{language === 'ar' ? 'محدث 2024' : 'Updated 2024'}</Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Important Notice */}
      <Alert className="border-blue-200 bg-blue-50">
        <Info className="h-5 w-5 text-blue-600" />
        <AlertDescription className="text-blue-900">
          <strong>{language === 'ar' ? 'مهم:' : 'Important:'}</strong> {language === 'ar'
            ? 'جميع سياسات الإجازات تتبع لوائح نظام العمل السعودي. قد تختلف بعض المزايا بناءً على عقد العمل وسياسة الشركة.'
            : 'All leave policies follow Saudi Arabia Labor Law regulations. Some benefits may vary based on your employment contract and company policy.'}
        </AlertDescription>
      </Alert>

      {/* Policy Cards */}
      {isLoading ? (
        <div className="grid md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-64" />)}
        </div>
      ) : activeLeaveTypes.length === 0 ? (
        <Card className="border-dashed border-2 border-slate-200">
          <CardContent className="p-12 text-center">
            <Calendar className="w-16 h-16 mx-auto mb-4 text-slate-300" />
            <p className="text-slate-500">
              {language === 'ar' ? 'لا توجد سياسات إجازات مكونة. يرجى التواصل مع الموارد البشرية.' : 'No leave policies configured. Please contact HR.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {activeLeaveTypes.map((policy) => (
            <Card key={policy.id} className="border-2 border-slate-200 hover:shadow-xl transition-all">
              <CardHeader className={`bg-gradient-to-r ${policy.color || 'from-slate-500 to-slate-600'} text-white rounded-t-lg`}>
                <CardTitle className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-3xl">{policy.icon || '📅'}</span>
                  <div className={isRTL ? 'text-right' : ''}>
                    <h3 className="text-xl font-bold">{isRTL && policy.name_ar ? policy.name_ar : policy.name_en}</h3>
                    <p className="text-sm font-medium opacity-90">{policy.entitlement_description || ''}</p>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                {policy.rules && policy.rules.length > 0 && (
                  <ul className="space-y-3">
                    {policy.rules.map((rule, idx) => (
                      <li key={idx} className={`flex items-start gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                        <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                        <span className="text-sm text-slate-700">{rule}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* General Guidelines */}
      <Card className="border-2 border-purple-200 bg-gradient-to-r from-purple-50 to-white">
        <CardHeader>
          <CardTitle className={`flex items-center gap-2 text-purple-900 ${isRTL ? 'flex-row-reverse' : ''}`}>
            <AlertCircle className="w-6 h-6" />
            {language === 'ar' ? 'إرشادات الإجازات العامة' : 'General Leave Guidelines'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-6">
            <div className={isRTL ? 'text-right' : ''}>
              <h4 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-purple-600" />
                {language === 'ar' ? 'عملية طلب الإجازة' : 'Leave Request Process'}
              </h4>
              <ul className="space-y-2 text-sm text-slate-700">
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-purple-600 font-bold">1.</span>
                  <span>{language === 'ar' ? 'تقديم الطلب عبر بوابة الخدمة الذاتية مع سبب صالح' : 'Submit request through ESS portal with valid reason'}</span>
                </li>
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-purple-600 font-bold">2.</span>
                  <span>{language === 'ar' ? 'يراجع المدير ويوافق أو يرفض' : 'Manager reviews and approves/rejects'}</span>
                </li>
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-purple-600 font-bold">3.</span>
                  <span>{language === 'ar' ? 'تعالج الموارد البشرية الطلبات الموافق عليها' : 'HR processes approved requests'}</span>
                </li>
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-purple-600 font-bold">4.</span>
                  <span>{language === 'ar' ? 'يتم تحديث رصيد الإجازة تلقائياً' : 'Leave balance automatically updated'}</span>
                </li>
              </ul>
            </div>

            <div className={isRTL ? 'text-right' : ''}>
              <h4 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Clock className="w-5 h-5 text-purple-600" />
                {language === 'ar' ? 'ملاحظات مهمة' : 'Important Notes'}
              </h4>
              <ul className="space-y-2 text-sm text-slate-700">
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span>{language === 'ar' ? 'الجمعة والسبت عطلة نهاية الأسبوع (غير محتسبة)' : 'Friday and Saturday are official weekends (not counted)'}</span>
                </li>
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span>{language === 'ar' ? 'العطلات الرسمية لا تخصم من رصيد الإجازة' : 'Public holidays are not deducted from leave balance'}</span>
                </li>
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span>{language === 'ar' ? 'يجب الموافقة على الإجازة قبل البدء' : 'Leave must be approved before starting'}</span>
                </li>
                <li className={`flex items-start gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span>{language === 'ar' ? 'يُنصح بإشعار مسبق (3-7 أيام على الأقل)' : 'Advance notice recommended (minimum 3-7 days)'}</span>
                </li>
              </ul>
            </div>
          </div>

          <Alert className="border-amber-200 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-900">
              <strong>{language === 'ar' ? 'قيود:' : 'Restrictions:'}</strong> {language === 'ar'
                ? 'لا يمكنك تقديم طلبات إجازة متداخلة. قد تُعالج الحالات الطارئة بشكل فردي مع الوثائق المناسبة.'
                : 'You cannot submit overlapping leave requests. Emergency situations may be handled on a case-by-case basis with proper documentation.'}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}