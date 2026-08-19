import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/components/TranslationContext";

export default function LeaveTypeForm({ leaveType, onSubmit, onCancel }) {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';

  const [form, setForm] = useState({
    leave_type_key: '',
    name_en: '',
    name_ar: '',
    icon: '📅',
    color: 'from-slate-500 to-slate-600',
    entitlement_days: 0,
    entitlement_description: '',
    is_paid: true,
    is_recurring: true,
    carry_forward: false,
    max_carry_forward_days: 0,
    requires_document: false,
    document_threshold_days: 0,
    rules: [],
    is_active: true,
    sort_order: 0
  });

  const [rulesText, setRulesText] = useState('');

  useEffect(() => {
    if (leaveType) {
      setForm({
        leave_type_key: leaveType.leave_type_key || '',
        name_en: leaveType.name_en || '',
        name_ar: leaveType.name_ar || '',
        icon: leaveType.icon || '📅',
        color: leaveType.color || 'from-slate-500 to-slate-600',
        entitlement_days: leaveType.entitlement_days || 0,
        entitlement_description: leaveType.entitlement_description || '',
        is_paid: leaveType.is_paid !== false,
        is_recurring: leaveType.is_recurring !== false,
        carry_forward: leaveType.carry_forward || false,
        max_carry_forward_days: leaveType.max_carry_forward_days || 0,
        requires_document: leaveType.requires_document || false,
        document_threshold_days: leaveType.document_threshold_days || 0,
        rules: leaveType.rules || [],
        is_active: leaveType.is_active !== false,
        sort_order: leaveType.sort_order || 0
      });
      setRulesText((leaveType.rules || []).join('\n'));
    }
  }, [leaveType]);

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const rules = rulesText.split('\n').map(r => r.trim()).filter(Boolean);
    onSubmit({ ...form, rules, entitlement_days: Number(form.entitlement_days), max_carry_forward_days: Number(form.max_carry_forward_days), document_threshold_days: Number(form.document_threshold_days), sort_order: Number(form.sort_order) });
  };

  const colorOptions = [
    { value: 'from-blue-500 to-blue-600', label: 'Blue' },
    { value: 'from-red-500 to-red-600', label: 'Red' },
    { value: 'from-pink-500 to-pink-600', label: 'Pink' },
    { value: 'from-purple-500 to-purple-600', label: 'Purple' },
    { value: 'from-emerald-500 to-emerald-600', label: 'Emerald' },
    { value: 'from-amber-500 to-amber-600', label: 'Amber' },
    { value: 'from-slate-500 to-slate-600', label: 'Slate' },
    { value: 'from-orange-500 to-orange-600', label: 'Orange' },
    { value: 'from-teal-500 to-teal-600', label: 'Teal' }
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="leave_type_key">{language === 'ar' ? 'مفتاح نوع الإجازة' : 'Leave Type Key'} *</Label>
          <Input
            id="leave_type_key"
            value={form.leave_type_key}
            onChange={(e) => handleChange('leave_type_key', e.target.value)}
            placeholder="e.g., annual, sick"
            required
            disabled={!!leaveType}
            className="mt-1"
          />
          <p className="text-xs text-slate-500 mt-1">
            {language === 'ar' ? 'يجب أن يتطابق مع أنواع الإجازات في النظام' : 'Must match system leave type keys'}
          </p>
        </div>
        <div>
          <Label htmlFor="icon">{language === 'ar' ? 'الأيقونة' : 'Icon'}</Label>
          <Input
            id="icon"
            value={form.icon}
            onChange={(e) => handleChange('icon', e.target.value)}
            placeholder="📅"
            className="mt-1"
          />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="name_en">{language === 'ar' ? 'الاسم (إنجليزي)' : 'Name (English)'} *</Label>
          <Input
            id="name_en"
            value={form.name_en}
            onChange={(e) => handleChange('name_en', e.target.value)}
            placeholder="Annual Leave"
            required
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="name_ar">{language === 'ar' ? 'الاسم (عربي)' : 'Name (Arabic)'}</Label>
          <Input
            id="name_ar"
            value={form.name_ar}
            onChange={(e) => handleChange('name_ar', e.target.value)}
            placeholder="إجازة سنوية"
            className="mt-1"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="color">{language === 'ar' ? 'اللون' : 'Color'}</Label>
        <div className="grid grid-cols-5 md:grid-cols-9 gap-2 mt-1">
          {colorOptions.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleChange('color', opt.value)}
              className={`h-10 rounded-lg bg-gradient-to-br ${opt.value} transition-all ${form.color === opt.value ? 'ring-2 ring-offset-2 ring-slate-900' : ''}`}
              title={opt.label}
            />
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="entitlement_days">{language === 'ar' ? 'أيام الاستحقاق' : 'Entitlement Days'}</Label>
          <Input
            id="entitlement_days"
            type="number"
            min="0"
            value={form.entitlement_days}
            onChange={(e) => handleChange('entitlement_days', e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="entitlement_description">{language === 'ar' ? 'وصف الاستحقاق' : 'Entitlement Description'}</Label>
          <Input
            id="entitlement_description"
            value={form.entitlement_description}
            onChange={(e) => handleChange('entitlement_description', e.target.value)}
            placeholder="e.g., 21 days per year"
            className="mt-1"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="rules">{language === 'ar' ? 'القواعد (سطر لكل قاعدة)' : 'Rules (one per line)'}</Label>
        <Textarea
          id="rules"
          value={rulesText}
          onChange={(e) => setRulesText(e.target.value)}
          placeholder={language === 'ar' ? 'اكتب كل قاعدة في سطر منفصل' : 'Enter one rule per line'}
          rows={5}
          className="mt-1"
        />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className={`flex items-center justify-between p-3 rounded-lg border border-slate-200 ${isRTL ? 'flex-row-reverse' : ''}`}>
          <Label htmlFor="is_paid" className="cursor-pointer">{language === 'ar' ? 'مدفوعة' : 'Paid Leave'}</Label>
          <Switch id="is_paid" checked={form.is_paid} onCheckedChange={(v) => handleChange('is_paid', v)} />
        </div>
        <div className={`flex items-center justify-between p-3 rounded-lg border border-slate-200 ${isRTL ? 'flex-row-reverse' : ''}`}>
          <Label htmlFor="is_recurring" className="cursor-pointer">{language === 'ar' ? 'متكررة سنوياً' : 'Recurring Annually'}</Label>
          <Switch id="is_recurring" checked={form.is_recurring} onCheckedChange={(v) => handleChange('is_recurring', v)} />
        </div>
        <div className={`flex items-center justify-between p-3 rounded-lg border border-slate-200 ${isRTL ? 'flex-row-reverse' : ''}`}>
          <Label htmlFor="carry_forward" className="cursor-pointer">{language === 'ar' ? 'ترحيل الرصيد' : 'Carry Forward'}</Label>
          <Switch id="carry_forward" checked={form.carry_forward} onCheckedChange={(v) => handleChange('carry_forward', v)} />
        </div>
        <div className={`flex items-center justify-between p-3 rounded-lg border border-slate-200 ${isRTL ? 'flex-row-reverse' : ''}`}>
          <Label htmlFor="requires_document" className="cursor-pointer">{language === 'ar' ? 'يتطلب مستند' : 'Requires Document'}</Label>
          <Switch id="requires_document" checked={form.requires_document} onCheckedChange={(v) => handleChange('requires_document', v)} />
        </div>
      </div>

      {form.carry_forward && (
        <div>
          <Label htmlFor="max_carry_forward_days">{language === 'ar' ? 'حد أيام الترحيل' : 'Max Carry Forward Days'}</Label>
          <Input
            id="max_carry_forward_days"
            type="number"
            min="0"
            value={form.max_carry_forward_days}
            onChange={(e) => handleChange('max_carry_forward_days', e.target.value)}
            className="mt-1"
          />
        </div>
      )}

      {form.requires_document && (
        <div>
          <Label htmlFor="document_threshold_days">{language === 'ar' ? 'حد أيام المستند' : 'Document Threshold Days'}</Label>
          <Input
            id="document_threshold_days"
            type="number"
            min="0"
            value={form.document_threshold_days}
            onChange={(e) => handleChange('document_threshold_days', e.target.value)}
            className="mt-1"
          />
          <p className="text-xs text-slate-500 mt-1">
            {language === 'ar' ? '0 = مطلوب دائماً، أو عدد الأيام التي تتجاوزها يتطلب المستند' : '0 = always required, or days after which document is needed'}
          </p>
        </div>
      )}

      <div className={`flex items-center justify-between p-3 rounded-lg border border-slate-200 ${isRTL ? 'flex-row-reverse' : ''}`}>
        <Label htmlFor="is_active" className="cursor-pointer">{language === 'ar' ? 'نشط' : 'Active'}</Label>
        <Switch id="is_active" checked={form.is_active} onCheckedChange={(v) => handleChange('is_active', v)} />
      </div>

      <div className={`flex gap-3 pt-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
        <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
          {leaveType ? (language === 'ar' ? 'تحديث' : t('update')) : (language === 'ar' ? 'إنشاء' : t('create'))}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}