import React, { useState } from 'react';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export default function PayslipRequestForm({ employee, onSuccess, onCancel }) {
  const { language } = useTranslation();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState('');
  const [notes, setNotes] = useState('');

  const mutation = useMutation({
    mutationFn: (data) => base44.entities.ESSRequest.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['my-ess-requests']);
      toast.success(language === 'ar' ? 'تم تقديم طلب كشف الراتب بنجاح' : 'Payslip request submitted successfully');
      onSuccess?.();
    },
    onError: () => toast.error(language === 'ar' ? 'فشل تقديم الطلب' : 'Failed to submit request'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!month) {
      toast.error(language === 'ar' ? 'يرجى اختيار الشهر' : 'Please select a month');
      return;
    }
    mutation.mutate({
      employee_id: employee.id,
      request_type: 'payslip',
      month,
      request_details: notes,
      status: 'pending',
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <Label className="text-sm font-semibold">{language === 'ar' ? 'الشهر المطلوب' : 'Requested Month'} *</Label>
        <Input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="mt-2"
          max={new Date().toISOString().slice(0, 7)}
        />
        <p className="text-xs text-slate-500 mt-1">
          {language === 'ar' ? 'اختر الشهر الذي تريد كشف راتبه' : 'Select the month for which you need the payslip'}
        </p>
      </div>

      <div>
        <Label className="text-sm font-semibold">{language === 'ar' ? 'ملاحظات إضافية' : 'Additional Notes'}</Label>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={language === 'ar' ? 'أي متطلبات خاصة...' : 'Any special requirements...'}
          rows={3}
          className="mt-2"
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
        <Button type="submit" disabled={mutation.isPending} className="bg-emerald-600 hover:bg-emerald-700">
          {mutation.isPending ? (language === 'ar' ? 'جاري الإرسال...' : 'Submitting...') : (language === 'ar' ? 'تقديم الطلب' : 'Submit Request')}
        </Button>
      </div>
    </form>
  );
}