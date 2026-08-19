import React, { useState } from 'react';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { toast } from "sonner";

const LETTER_TYPES = [
  { value: 'salary_certificate', label: 'Salary Certificate', label_ar: 'شهادة راتب' },
  { value: 'employment_letter', label: 'Employment Letter', label_ar: 'خطاب توظيف' },
  { value: 'experience_letter', label: 'Experience Letter', label_ar: 'خطاب خبرة' },
  { value: 'to_whom_it_may_concern', label: 'To Whom It May Concern', label_ar: 'لمن يهمه الأمر' },
  { value: 'salary_transfer_letter', label: 'Salary Transfer Letter', label_ar: 'خطاب تحويل الراتب' },
  { value: 'bank_letter', label: 'Bank Letter', label_ar: 'خطاب بنكي' },
  { value: 'visa_support_letter', label: 'Visa Support Letter', label_ar: 'خطاب دعم التأشيرة' },
  { value: 'noc_letter', label: 'No Objection Certificate (NOC)', label_ar: 'شهادة عدم ممانعة' },
];

export default function LetterRequestForm({ employee, onSuccess, onCancel }) {
  const { language } = useTranslation();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    request_type: 'salary_certificate',
    request_details: '',
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.ESSRequest.create({
      employee_id: employee.id,
      request_type: data.request_type,
      request_details: data.request_details,
      status: 'pending',
      created_for: 'hr_initiated',
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['my-ess-requests']);
      toast.success(language === 'ar' ? 'تم تقديم طلب الخطاب بنجاح' : 'Letter request submitted successfully');
      onSuccess?.();
    },
    onError: () => toast.error(language === 'ar' ? 'فشل تقديم الطلب' : 'Failed to submit letter request'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.request_type) return;
    createMutation.mutate(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <Label className="text-sm font-semibold">
          {language === 'ar' ? 'نوع الخطاب' : 'Letter Type'} *
        </Label>
        <Select
          value={formData.request_type}
          onValueChange={(val) => setFormData({ ...formData, request_type: val })}
        >
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LETTER_TYPES.map(lt => (
              <SelectItem key={lt.value} value={lt.value}>
                {language === 'ar' ? lt.label_ar : lt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="text-sm font-semibold">
          {language === 'ar' ? 'تفاصيل إضافية' : 'Additional Details'}
        </Label>
        <Textarea
          value={formData.request_details}
          onChange={(e) => setFormData({ ...formData, request_details: e.target.value })}
          placeholder={language === 'ar'
            ? 'حدد أي متطلبات إضافية (مثل: موجه لجهة معينة، تفاصيل خاصة...)'
            : 'Specify any additional requirements (e.g., addressed to a specific entity, special mentions...)'}
          rows={4}
          className="mt-2"
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {language === 'ar' ? 'إلغاء' : 'Cancel'}
        </Button>
        <Button
          type="submit"
          disabled={createMutation.isPending}
          className="bg-amber-600 hover:bg-amber-700"
        >
          {createMutation.isPending
            ? (language === 'ar' ? 'جاري الإرسال...' : 'Submitting...')
            : (language === 'ar' ? 'تقديم الطلب' : 'Submit Request')}
        </Button>
      </div>
    </form>
  );
}