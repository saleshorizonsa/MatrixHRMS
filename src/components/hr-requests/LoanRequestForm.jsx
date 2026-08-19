import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { useNavigationGuard } from "@/components/navigation/NavigationGuardProvider";
import { DollarSign, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { toast } from "sonner";

export default function LoanRequestForm({ employee, onSuccess, onCancel }) {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    loan_type: '',
    amount_requested: '',
    purpose: '',
    repayment_period_months: 12,
    notes: '',
    attachment_url: ''
  });

  const [uploading, setUploading] = useState(false);
  const { markClean } = useNavigationGuard();

  const { data: eligibility } = useQuery({
    queryKey: ['employee-eligibility', employee.id],
    queryFn: async () => {
      const response = await base44.functions.invoke('checkEmployeeEligibility', {
        employee_id: employee.id
      });
      return response.data;
    }
  });

  const createLoanMutation = useMutation({
    mutationFn: (data) => base44.entities.LoanRequest.create(data),
    onSuccess: () => {
      markClean();
      queryClient.invalidateQueries(['loan-requests']);
      toast.success(language === 'ar' ? 'تم إنشاء طلب القرض بنجاح' : 'Loan request created successfully');
      onSuccess();
    },
    onError: () => {
      toast.error(language === 'ar' ? 'فشل إنشاء طلب القرض' : 'Failed to create loan request');
    }
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error(language === 'ar' ? 'حجم الملف يجب أن يكون أقل من 5 ميجابايت' : 'File size must be less than 5MB');
      return;
    }

    setUploading(true);
    try {
      const { data } = await base44.integrations.Core.UploadFile({ file });
      setFormData({ ...formData, attachment_url: data.file_url });
      toast.success(language === 'ar' ? 'تم رفع المستند بنجاح' : 'Document uploaded successfully');
    } catch (error) {
      toast.error(language === 'ar' ? 'فشل رفع المستند' : 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.loan_type) {
      toast.error(language === 'ar' ? 'الرجاء اختيار نوع القرض' : 'Please select a loan type');
      return;
    }

    if (!formData.amount_requested || parseFloat(formData.amount_requested) <= 0) {
      toast.error(language === 'ar' ? 'الرجاء إدخال مبلغ صحيح' : 'Please enter a valid amount');
      return;
    }

    if (!formData.purpose.trim()) {
      toast.error(language === 'ar' ? 'الرجاء إدخال سبب القرض' : 'Please enter loan purpose');
      return;
    }

    if (!eligibility?.loan?.eligible) {
      toast.error(language === 'ar' ? 'الموظف غير مؤهل للحصول على قرض' : 'Employee is not eligible for a loan');
      return;
    }

    if (parseFloat(formData.amount_requested) > eligibility.loan.max_amount) {
      toast.error(
        language === 'ar' 
          ? `المبلغ المطلوب يتجاوز الحد الأقصى المسموح (${eligibility.loan.max_amount.toLocaleString()} ريال)`
          : `Requested amount exceeds maximum allowed (${eligibility.loan.max_amount.toLocaleString()} SAR)`
      );
      return;
    }

    const monthlyDeduction = parseFloat(formData.amount_requested) / parseInt(formData.repayment_period_months);

    await createLoanMutation.mutateAsync({
      employee_id: employee.id,
      loan_type: formData.loan_type,
      amount_requested: parseFloat(formData.amount_requested),
      eligible_amount: eligibility.loan.max_amount,
      purpose: formData.purpose,
      repayment_period_months: parseInt(formData.repayment_period_months),
      monthly_deduction: monthlyDeduction,
      notes: formData.notes,
      attachment_url: formData.attachment_url,
      status: 'pending'
    });
  };

  if (!eligibility?.loan?.eligible) {
    return (
      <div className="space-y-4">
        {eligibility?.loan?.ongoing_loans && eligibility.loan.ongoing_loans.length > 0 && (
          <Alert className="bg-amber-50 border-amber-200">
            <AlertDescription className="text-amber-900">
              <p className="font-semibold mb-2">
                {language === 'ar' ? 'القروض الجارية:' : 'Ongoing Loans:'}
              </p>
              {eligibility.loan.ongoing_loans.map((loan, idx) => (
                <div key={loan.id} className="text-sm mb-1">
                  {idx + 1}. {loan.purpose} - {language === 'ar' ? 'الرصيد:' : 'Balance:'} {(loan.current_balance || loan.approved_amount || loan.amount_requested).toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}
                </div>
              ))}
              <p className="font-semibold mt-2">
                {language === 'ar' ? 'إجمالي الرصيد المستحق:' : 'Total Outstanding:'} {eligibility.loan.total_ongoing_balance?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}
              </p>
            </AlertDescription>
          </Alert>
        )}
        
        {eligibility?.loan?.projected_eosb > 0 && (
          <Alert className="bg-blue-50 border-blue-200">
            <AlertDescription className="text-blue-900">
              <p className="text-sm">
                {language === 'ar' ? 'مكافأة نهاية الخدمة المتوقعة:' : 'Projected EOSB:'} <span className="font-semibold">{eligibility.loan.projected_eosb?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}</span>
              </p>
              {eligibility.loan.total_ongoing_balance > 0 && (
                <>
                  <p className="text-sm">
                    {language === 'ar' ? 'القروض الجارية:' : 'Ongoing Loans:'} <span className="font-semibold">-{eligibility.loan.total_ongoing_balance?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}</span>
                  </p>
                  <p className="text-sm font-semibold mt-1 pt-1 border-t border-blue-300">
                    {language === 'ar' ? 'صافي مكافأة نهاية الخدمة:' : 'Net EOSB:'} {eligibility.loan.net_eosb?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}
                  </p>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
        
        <Alert variant="destructive">
          <AlertDescription>
            {eligibility?.loan?.reason || (language === 'ar' ? 'الموظف غير مؤهل للحصول على قرض' : 'Employee is not eligible for a loan')}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {eligibility?.loan?.ongoing_loans && eligibility.loan.ongoing_loans.length > 0 && (
        <Alert className="bg-amber-50 border-amber-200">
          <DollarSign className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-amber-900">
            <p className="font-semibold mb-2">
              {language === 'ar' ? 'القروض الجارية:' : 'Ongoing Loans:'}
            </p>
            {eligibility.loan.ongoing_loans.map((loan, idx) => (
              <div key={loan.id} className="text-sm mb-1">
                {idx + 1}. {loan.purpose} - {language === 'ar' ? 'الرصيد:' : 'Balance:'} {(loan.current_balance || loan.approved_amount || loan.amount_requested).toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}
              </div>
            ))}
            <p className="font-semibold mt-2">
              {language === 'ar' ? 'إجمالي الرصيد المستحق:' : 'Total Outstanding:'} {eligibility.loan.total_ongoing_balance?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}
            </p>
          </AlertDescription>
        </Alert>
      )}

      <Alert className="bg-blue-50 border-blue-200">
        <DollarSign className="h-4 w-4 text-blue-600" />
        <AlertDescription className="text-blue-900">
          <p className="text-sm">
            {language === 'ar' ? 'مكافأة نهاية الخدمة المتوقعة:' : 'Projected EOSB:'} <span className="font-semibold">{eligibility.loan.projected_eosb?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}</span>
          </p>
          {eligibility.loan.total_ongoing_balance > 0 && (
            <>
              <p className="text-sm">
                {language === 'ar' ? 'القروض الجارية:' : 'Ongoing Loans:'} <span className="font-semibold">-{eligibility.loan.total_ongoing_balance?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}</span>
              </p>
              <p className="text-sm font-semibold mt-1 pt-1 border-t border-blue-300">
                {language === 'ar' ? 'صافي مكافأة نهاية الخدمة:' : 'Net EOSB:'} {eligibility.loan.net_eosb?.toLocaleString()} {language === 'ar' ? 'ريال' : 'SAR'}
              </p>
            </>
          )}
        </AlertDescription>
      </Alert>

      <Alert className="bg-emerald-50 border-emerald-200">
        <DollarSign className="h-4 w-4 text-emerald-600" />
        <AlertDescription className="text-emerald-800">
          {language === 'ar'
            ? `الحد الأقصى المسموح للقرض الجديد: ${eligibility.loan.max_amount.toLocaleString()} ريال (${eligibility.loan.percentage}% من صافي مكافأة نهاية الخدمة)`
            : `Maximum allowed for new loan: ${eligibility.loan.max_amount.toLocaleString()} SAR (${eligibility.loan.percentage}% of net EOSB)`}
        </AlertDescription>
      </Alert>

      <div className={isRTL ? 'text-right' : ''}>
        <Label className="text-base font-semibold">
          {language === 'ar' ? 'نوع القرض' : 'Loan Type'} *
        </Label>
        <Select
          value={formData.loan_type}
          onValueChange={(value) => setFormData({ ...formData, loan_type: value })}
        >
          <SelectTrigger className={`mt-2 ${isRTL ? 'text-right' : ''}`}>
            <SelectValue placeholder={language === 'ar' ? 'اختر نوع القرض...' : 'Select loan type...'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="personal_loan">{language === 'ar' ? 'قرض شخصي' : 'Personal Loan'}</SelectItem>
            <SelectItem value="salary_advance">{language === 'ar' ? 'سلفة على الراتب' : 'Salary Advance'}</SelectItem>
            <SelectItem value="housing_loan">{language === 'ar' ? 'قرض سكني' : 'Housing Loan'}</SelectItem>
            <SelectItem value="car_loan">{language === 'ar' ? 'قرض سيارة' : 'Car Loan'}</SelectItem>
            <SelectItem value="emergency_loan">{language === 'ar' ? 'قرض طارئ' : 'Emergency Loan'}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className={isRTL ? 'text-right' : ''}>
          <Label className="text-base font-semibold">
            {language === 'ar' ? 'المبلغ المطلوب (ريال)' : 'Requested Amount (SAR)'} *
          </Label>
          <Input
            type="number"
            min="0"
            max={eligibility.loan.max_amount}
            value={formData.amount_requested}
            onChange={(e) => setFormData({ ...formData, amount_requested: e.target.value })}
            placeholder="0"
            className={`mt-2 text-lg ${isRTL ? 'text-right' : ''}`}
            required
          />
        </div>

        <div className={isRTL ? 'text-right' : ''}>
          <Label className="text-base font-semibold">
            {language === 'ar' ? 'فترة السداد (شهور)' : 'Repayment Period (Months)'} *
          </Label>
          <Input
            type="number"
            min="1"
            max="24"
            value={formData.repayment_period_months}
            onChange={(e) => setFormData({ ...formData, repayment_period_months: e.target.value })}
            className={`mt-2 text-lg ${isRTL ? 'text-right' : ''}`}
            required
          />
        </div>
      </div>

      {formData.amount_requested && formData.repayment_period_months && (
        <Alert className="bg-blue-50 border-blue-200">
          <AlertDescription className="text-blue-800">
            {language === 'ar'
              ? `الخصم الشهري من الراتب: ${(parseFloat(formData.amount_requested) / parseInt(formData.repayment_period_months)).toLocaleString()} ريال`
              : `Monthly salary deduction: ${(parseFloat(formData.amount_requested) / parseInt(formData.repayment_period_months)).toLocaleString()} SAR`}
          </AlertDescription>
        </Alert>
      )}

      <div className={isRTL ? 'text-right' : ''}>
        <Label className="text-base font-semibold">
          {language === 'ar' ? 'سبب القرض' : 'Loan Purpose'} *
        </Label>
        <Textarea
          value={formData.purpose}
          onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
          placeholder={language === 'ar' ? 'اشرح سبب طلب القرض...' : 'Explain the reason for the loan...'}
          rows={4}
          className={`mt-2 ${isRTL ? 'text-right' : ''}`}
          required
        />
      </div>

      <div className={isRTL ? 'text-right' : ''}>
        <Label className="text-base font-semibold">
          {language === 'ar' ? 'ملاحظات إضافية' : 'Additional Notes'}
        </Label>
        <Textarea
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          placeholder={language === 'ar' ? 'أي ملاحظات إضافية...' : 'Any additional notes...'}
          rows={3}
          className={`mt-2 ${isRTL ? 'text-right' : ''}`}
        />
      </div>

      <div className={isRTL ? 'text-right' : ''}>
        <Label className="text-base font-semibold">
          {language === 'ar' ? 'مستند داعم' : 'Supporting Document'}
        </Label>
        <div className="mt-2 flex items-center gap-3">
          <Input
            type="file"
            onChange={handleFileUpload}
            disabled={uploading}
            className="flex-1"
            accept=".pdf,.jpg,.jpeg,.png"
          />
          {uploading && <span className="text-sm text-slate-500">{language === 'ar' ? 'جاري الرفع...' : 'Uploading...'}</span>}
        </div>
        {formData.attachment_url && (
          <p className="text-sm text-emerald-600 mt-2">
            ✓ {language === 'ar' ? 'تم رفع المستند' : 'Document uploaded'}
          </p>
        )}
      </div>

      <div className={`flex justify-end gap-3 pt-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
        <Button type="button" variant="outline" onClick={onCancel}>
          {language === 'ar' ? 'إلغاء' : 'Cancel'}
        </Button>
        <Button
          type="submit"
          disabled={createLoanMutation.isPending}
          className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800"
        >
          {createLoanMutation.isPending
            ? (language === 'ar' ? 'جاري الإرسال...' : 'Submitting...')
            : (language === 'ar' ? 'إرسال طلب القرض' : 'Submit Loan Request')}
        </Button>
      </div>
    </form>
  );
}