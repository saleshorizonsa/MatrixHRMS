import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DollarSign, Clock, CheckCircle2, XCircle, Upload, AlertCircle, Lock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { useTranslation } from '@/components/TranslationContext';

const STATUS_COLORS = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  rejected: 'bg-red-100 text-red-700',
  disbursed: 'bg-purple-100 text-purple-700',
  completed: 'bg-emerald-100 text-emerald-700',
  paid_off: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-500',
  pending_closure: 'bg-orange-100 text-orange-700'
};

const STATUS_ICONS = {
  pending: Clock,
  approved: CheckCircle2,
  rejected: XCircle,
  disbursed: DollarSign,
  completed: CheckCircle2,
  paid_off: CheckCircle2,
  cancelled: XCircle,
  pending_closure: Clock
};

export default function LoanBalanceReadOnlyTab({ employeeId }) {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';

  const { data: loans = [], isLoading } = useQuery({
    queryKey: ['loan-requests-readonly', employeeId],
    queryFn: () => base44.entities.LoanRequest.filter({ employee_id: employeeId }, '-created_date'),
    enabled: !!employeeId
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2].map(i => <Skeleton key={i} className="h-48" />)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={isRTL ? 'text-right' : ''}>
        <div className={`flex items-center gap-2 mb-1 ${isRTL ? 'flex-row-reverse' : ''}`}>
          <h3 className="text-lg font-semibold text-slate-900">
            {language === 'ar' ? 'أرصدة القروض' : 'Loan Balances'}
          </h3>
          <Badge variant="outline" className="text-xs bg-slate-50 text-slate-600 border-slate-200">
            <Lock className="w-3 h-3 mr-1" />
            {language === 'ar' ? 'للعرض فقط' : 'Read-only'}
          </Badge>
        </div>
        <p className="text-sm text-slate-600">
          {language === 'ar'
            ? 'ملخص القروض للعرض فقط. يتم إدارة طلبات وتحديثات القروض من صفحة إدارة القروض.'
            : 'Read-only loan summary. Loan requests and updates are managed from the Loan Management page.'}
        </p>
      </div>

      {loans.length === 0 ? (
        <Card className="border-dashed border-2">
          <CardContent className="p-8 text-center">
            <DollarSign className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p className="text-slate-500">
              {language === 'ar' ? 'لا توجد قروض لهذا الموظف' : 'No loans found for this employee'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {loans.map((loan) => {
            const StatusIcon = STATUS_ICONS[loan.status] || Clock;
            const progressPercentage = loan.amount_requested > 0
              ? ((loan.total_paid || 0) / loan.amount_requested) * 100
              : 0;

            return (
              <Card key={loan.id} className="border-slate-200">
                <CardContent className="p-5">
                  <div className={`flex items-start justify-between mb-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <div className={isRTL ? 'text-right' : ''}>
                      <div className={`flex items-center gap-2 mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                        <h4 className="font-semibold text-slate-900">
                          {loan.loan_type?.replace(/_/g, ' ') || 'Loan'}
                        </h4>
                        <Badge className={STATUS_COLORS[loan.status] || 'bg-slate-100 text-slate-700'}>
                          <StatusIcon className="w-3 h-3 mr-1" />
                          {loan.status?.replace(/_/g, ' ')}
                        </Badge>
                        {loan.is_opening_balance && (
                          <Badge variant="outline" className="text-xs">
                            <Upload className="w-3 h-3 mr-1" />
                            Opening Balance
                          </Badge>
                        )}
                        {!loan.include_in_payroll && (
                          <Badge variant="outline" className="text-xs bg-amber-50 text-amber-700 border-amber-200">
                            <AlertCircle className="w-3 h-3 mr-1" />
                            Not in payroll
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-slate-600">{loan.purpose}</p>
                      {loan.request_date && (
                        <p className="text-xs text-slate-500 mt-1">
                          {language === 'ar' ? 'تاريخ الطلب:' : 'Requested:'} {format(new Date(loan.request_date), 'MMM dd, yyyy')}
                        </p>
                      )}
                      {loan.deduction_start_month && (
                        <p className="text-xs text-emerald-600 mt-1">
                          {language === 'ar' ? 'بداية الخصم:' : 'Deductions start:'} {loan.deduction_start_month}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <p className="text-xs text-blue-700 mb-1">
                        {language === 'ar' ? 'المبلغ الأصلي' : 'Original Amount'}
                      </p>
                      <p className="text-lg font-bold text-blue-900">
                        {loan.amount_requested?.toLocaleString()} SAR
                      </p>
                    </div>
                    <div className="p-3 bg-emerald-50 rounded-lg">
                      <p className="text-xs text-emerald-700 mb-1">
                        {language === 'ar' ? 'المدفوع' : 'Paid'}
                      </p>
                      <p className="text-lg font-bold text-emerald-900">
                        {(loan.total_paid || 0).toLocaleString()} SAR
                      </p>
                    </div>
                    <div className="p-3 bg-purple-50 rounded-lg">
                      <p className="text-xs text-purple-700 mb-1">
                        {language === 'ar' ? 'المتبقي' : 'Remaining'}
                      </p>
                      <p className="text-lg font-bold text-purple-900">
                        {(loan.current_balance || loan.remaining_balance || 0).toLocaleString()} SAR
                      </p>
                    </div>
                    <div className="p-3 bg-amber-50 rounded-lg">
                      <p className="text-xs text-amber-700 mb-1">
                        {language === 'ar' ? 'الشهري' : 'Monthly'}
                      </p>
                      <p className="text-lg font-bold text-amber-900">
                        {(loan.monthly_deduction || 0).toLocaleString()} SAR
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className={`flex items-center justify-between mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <span className="text-xs text-slate-600">
                        {language === 'ar' ? 'تقدم السداد' : 'Repayment Progress'}
                      </span>
                      <span className="text-xs font-bold text-emerald-600">{progressPercentage.toFixed(0)}%</span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all"
                        style={{ width: `${Math.min(progressPercentage, 100)}%` }}
                      />
                    </div>
                  </div>

                  {loan.status === 'pending_closure' && (
                    <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                      <p className="text-xs text-orange-800 font-semibold">
                        {language === 'ar' ? 'طلب إغلاق القرض قيد المراجعة' : 'Loan closure request pending approval'}
                      </p>
                      {loan.closure_reason && (
                        <p className="text-xs text-orange-700 mt-1">
                          {language === 'ar' ? 'السبب:' : 'Reason:'} {loan.closure_reason}
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}