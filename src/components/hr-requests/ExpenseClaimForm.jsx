import React, { useState } from 'react';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { toast } from "sonner";

const EXPENSE_TYPES = [
  { value: 'flight', label: 'Flight', label_ar: 'تذكرة طيران' },
  { value: 'hotel', label: 'Hotel', label_ar: 'فندق' },
  { value: 'car_rental', label: 'Car Rental', label_ar: 'تأجير سيارة' },
  { value: 'fuel', label: 'Fuel', label_ar: 'وقود' },
  { value: 'meals', label: 'Meals', label_ar: 'وجبات' },
  { value: 'entertainment', label: 'Entertainment', label_ar: 'ترفيه' },
  { value: 'transportation', label: 'Transportation', label_ar: 'مواصلات' },
  { value: 'office_supplies', label: 'Office Supplies', label_ar: 'مستلزمات مكتبية' },
  { value: 'communication', label: 'Communication', label_ar: 'اتصالات' },
  { value: 'parking', label: 'Parking', label_ar: 'مواقف' },
  { value: 'other', label: 'Other', label_ar: 'أخرى' },
];

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', label_ar: 'نقداً' },
  { value: 'credit_card', label: 'Credit Card', label_ar: 'بطاقة ائتمان' },
  { value: 'company_card', label: 'Company Card', label_ar: 'بطاقة الشركة' },
  { value: 'bank_transfer', label: 'Bank Transfer', label_ar: 'تحويل بنكي' },
];

export default function ExpenseClaimForm({ employee, onSuccess, onCancel }) {
  const { language } = useTranslation();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    expense_date: '',
    expense_type: 'meals',
    description: '',
    merchant: '',
    amount: '',
    payment_method: 'cash',
    notes: '',
  });

  const mutation = useMutation({
    mutationFn: (data) => base44.entities.ExpenseClaim.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['expense-claims']);
      toast.success(language === 'ar' ? 'تم تقديم طلب المصروفات بنجاح' : 'Expense claim submitted successfully');
      onSuccess?.();
    },
    onError: () => toast.error(language === 'ar' ? 'فشل تقديم الطلب' : 'Failed to submit claim'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.expense_date || !formData.amount) {
      toast.error(language === 'ar' ? 'يرجى تعبئة الحقول المطلوبة' : 'Please fill in required fields');
      return;
    }
    mutation.mutate({
      employee_id: employee.id,
      ...formData,
      amount: parseFloat(formData.amount),
      amount_in_sar: parseFloat(formData.amount),
      status: 'submitted',
      claim_date: new Date().toISOString().split('T')[0],
    });
  };

  const set = (field, value) => setFormData(prev => ({ ...prev, [field]: value }));

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className="text-sm font-semibold">{language === 'ar' ? 'نوع المصروف' : 'Expense Type'} *</Label>
          <Select value={formData.expense_type} onValueChange={(v) => set('expense_type', v)}>
            <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
            <SelectContent>
              {EXPENSE_TYPES.map(et => (
                <SelectItem key={et.value} value={et.value}>
                  {language === 'ar' ? et.label_ar : et.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-sm font-semibold">{language === 'ar' ? 'تاريخ المصروف' : 'Expense Date'} *</Label>
          <Input type="date" value={formData.expense_date} onChange={(e) => set('expense_date', e.target.value)} className="mt-2" />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className="text-sm font-semibold">{language === 'ar' ? 'المبلغ (ريال)' : 'Amount (SAR)'} *</Label>
          <Input type="number" min="0" step="0.01" value={formData.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0.00" className="mt-2" />
        </div>
        <div>
          <Label className="text-sm font-semibold">{language === 'ar' ? 'طريقة الدفع' : 'Payment Method'}</Label>
          <Select value={formData.payment_method} onValueChange={(v) => set('payment_method', v)}>
            <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PAYMENT_METHODS.map(pm => (
                <SelectItem key={pm.value} value={pm.value}>
                  {language === 'ar' ? pm.label_ar : pm.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label className="text-sm font-semibold">{language === 'ar' ? 'الجهة / المورد' : 'Merchant / Vendor'}</Label>
        <Input value={formData.merchant} onChange={(e) => set('merchant', e.target.value)} placeholder={language === 'ar' ? 'اسم الجهة' : 'Merchant name'} className="mt-2" />
      </div>

      <div>
        <Label className="text-sm font-semibold">{language === 'ar' ? 'الوصف' : 'Description'}</Label>
        <Textarea value={formData.description} onChange={(e) => set('description', e.target.value)} placeholder={language === 'ar' ? 'وصف تفصيلي للمصروف...' : 'Detailed description of the expense...'} rows={3} className="mt-2" />
      </div>

      <div>
        <Label className="text-sm font-semibold">{language === 'ar' ? 'ملاحظات' : 'Notes'}</Label>
        <Textarea value={formData.notes} onChange={(e) => set('notes', e.target.value)} placeholder={language === 'ar' ? 'أي ملاحظات إضافية...' : 'Any additional notes...'} rows={2} className="mt-2" />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
        <Button type="submit" disabled={mutation.isPending} className="bg-orange-600 hover:bg-orange-700">
          {mutation.isPending ? (language === 'ar' ? 'جاري الإرسال...' : 'Submitting...') : (language === 'ar' ? 'تقديم الطلب' : 'Submit Claim')}
        </Button>
      </div>
    </form>
  );
}