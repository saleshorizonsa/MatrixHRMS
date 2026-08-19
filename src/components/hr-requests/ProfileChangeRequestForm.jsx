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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";

const CHANGE_TYPES = [
  { value: 'contact_info', label: 'Contact Info', label_ar: 'معلومات الاتصال', fields: ['phone', 'email'] },
  { value: 'emergency_contact', label: 'Emergency Contact', label_ar: 'جهة الاتصال الطارئة', fields: ['emergency_contact_name', 'emergency_contact_phone'] },
  { value: 'bank_details', label: 'Bank Details', label_ar: 'تفاصيل البنك', fields: ['bank_name', 'bank_account', 'iban'] },
  { value: 'address', label: 'Address', label_ar: 'العنوان', fields: ['address'] },
  { value: 'personal_info', label: 'Personal Information', label_ar: 'المعلومات الشخصية', fields: ['marital_status', 'nationality'] },
];

const FIELD_CONFIGS = {
  phone: { label: 'Phone Number', label_ar: 'رقم الهاتف', placeholder: '+966 5X XXX XXXX' },
  email: { label: 'Email Address', label_ar: 'البريد الإلكتروني', placeholder: 'email@example.com' },
  emergency_contact_name: { label: 'Emergency Contact Name', label_ar: 'اسم جهة الاتصال الطارئة', placeholder: '' },
  emergency_contact_phone: { label: 'Emergency Contact Phone', label_ar: 'هاتف جهة الاتصال الطارئة', placeholder: '+966 5X XXX XXXX' },
  bank_name: { label: 'Bank Name', label_ar: 'اسم البنك', placeholder: 'e.g. Al Rajhi Bank' },
  bank_account: { label: 'Account Number', label_ar: 'رقم الحساب', placeholder: '' },
  iban: { label: 'IBAN', label_ar: 'رقم الآيبان', placeholder: 'SA00 0000 0000 0000 0000 0000' },
  address: { label: 'Address', label_ar: 'العنوان', placeholder: '' },
  marital_status: { label: 'Marital Status', label_ar: 'الحالة الاجتماعية', placeholder: '' },
  nationality: { label: 'Nationality', label_ar: 'الجنسية', placeholder: '' },
};

export default function ProfileChangeRequestForm({ employee, onSuccess, onCancel }) {
  const { language } = useTranslation();
  const queryClient = useQueryClient();
  const [changeType, setChangeType] = useState('contact_info');
  const [fields, setFields] = useState({});
  const [reason, setReason] = useState('');

  const selectedType = CHANGE_TYPES.find(t => t.value === changeType);

  const mutation = useMutation({
    mutationFn: (data) => base44.entities.ProfileChangeRequest.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['profile-change-requests']);
      toast.success(language === 'ar' ? 'تم تقديم طلب التغيير بنجاح' : 'Profile change request submitted successfully');
      onSuccess?.();
    },
    onError: () => toast.error(language === 'ar' ? 'فشل تقديم الطلب' : 'Failed to submit request'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const currentData = {};
    selectedType.fields.forEach(f => { currentData[f] = employee[f] || ''; });
    mutation.mutate({
      employee_id: employee.id,
      request_type: changeType,
      current_data: currentData,
      requested_data: fields,
      reason,
      status: 'pending',
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <Label className="text-sm font-semibold">{language === 'ar' ? 'نوع التغيير' : 'Change Type'} *</Label>
        <Select value={changeType} onValueChange={(v) => { setChangeType(v); setFields({}); }}>
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CHANGE_TYPES.map(ct => (
              <SelectItem key={ct.value} value={ct.value}>
                {language === 'ar' ? ct.label_ar : ct.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Alert className="bg-blue-50 border-blue-200">
        <AlertCircle className="h-4 w-4 text-blue-600" />
        <AlertDescription className="text-blue-700 text-sm">
          {language === 'ar'
            ? 'سيتم مراجعة هذا الطلب من قبل المدير قبل التطبيق'
            : 'This request will be reviewed by HR/manager before being applied'}
        </AlertDescription>
      </Alert>

      <div className="space-y-4">
        {selectedType?.fields.map(field => {
          const cfg = FIELD_CONFIGS[field];
          return (
            <div key={field}>
              <Label className="text-sm font-semibold">
                {language === 'ar' ? cfg.label_ar : cfg.label}
              </Label>
              <p className="text-xs text-slate-500 mb-1">
                {language === 'ar' ? 'الحالي: ' : 'Current: '}{employee[field] || '—'}
              </p>
              <Input
                value={fields[field] || ''}
                onChange={(e) => setFields({ ...fields, [field]: e.target.value })}
                placeholder={cfg.placeholder || (language === 'ar' ? 'أدخل القيمة الجديدة' : 'Enter new value')}
              />
            </div>
          );
        })}
      </div>

      <div>
        <Label className="text-sm font-semibold">{language === 'ar' ? 'سبب التغيير' : 'Reason for Change'}</Label>
        <Textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={language === 'ar' ? 'اشرح سبب طلب التغيير...' : 'Explain the reason for this change...'}
          rows={3}
          className="mt-2"
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
        <Button type="submit" disabled={mutation.isPending} className="bg-purple-600 hover:bg-purple-700">
          {mutation.isPending ? (language === 'ar' ? 'جاري الإرسال...' : 'Submitting...') : (language === 'ar' ? 'تقديم الطلب' : 'Submit Request')}
        </Button>
      </div>
    </form>
  );
}