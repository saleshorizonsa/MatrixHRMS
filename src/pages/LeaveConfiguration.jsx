import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from "@/components/TranslationContext";
import { Plus, Pencil, Trash2, Settings, BookOpen, Power, PowerOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import LeaveTypeForm from "@/components/leave/LeaveTypeForm";

export default function LeaveConfiguration() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingType, setEditingType] = useState(null);

  const { data: leaveTypes = [], isLoading } = useQuery({
    queryKey: ['leave-types'],
    queryFn: () => base44.entities.LeaveType.list('sort_order')
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.LeaveType.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['leave-types']);
      setShowForm(false);
      setEditingType(null);
      toast.success(language === 'ar' ? 'تم إنشاء نوع الإجازة' : 'Leave type created successfully');
    },
    onError: () => toast.error(language === 'ar' ? 'فشل إنشاء نوع الإجازة' : 'Failed to create leave type')
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.LeaveType.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['leave-types']);
      setShowForm(false);
      setEditingType(null);
      toast.success(language === 'ar' ? 'تم تحديث نوع الإجازة' : 'Leave type updated successfully');
    },
    onError: () => toast.error(language === 'ar' ? 'فشل تحديث نوع الإجازة' : 'Failed to update leave type')
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.LeaveType.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['leave-types']);
      toast.success(language === 'ar' ? 'تم حذف نوع الإجازة' : 'Leave type deleted');
    },
    onError: () => toast.error(language === 'ar' ? 'فشل حذف نوع الإجازة' : 'Failed to delete leave type')
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }) => base44.entities.LeaveType.update(id, { is_active: isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries(['leave-types']);
      toast.success(language === 'ar' ? 'تم تحديث الحالة' : 'Status updated');
    }
  });

  const handleEdit = (leaveType) => {
    setEditingType(leaveType);
    setShowForm(true);
  };

  const handleAdd = () => {
    setEditingType(null);
    setShowForm(true);
  };

  const handleSubmit = (data) => {
    if (editingType) {
      updateMutation.mutate({ id: editingType.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleDelete = (leaveType) => {
    if (confirm(language === 'ar'
      ? `هل أنت متأكد من حذف "${leaveType.name_en}"؟`
      : `Are you sure you want to delete "${leaveType.name_en}"?`)) {
      deleteMutation.mutate(leaveType.id);
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className={`flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 ${isRTL ? 'lg:flex-row-reverse' : ''}`}>
        <div className={isRTL ? 'text-right' : ''}>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">
            {language === 'ar' ? 'إعدادات الإجازات' : 'Leave Configuration'}
          </h1>
          <p className="text-slate-600">
            {language === 'ar'
              ? 'قم بتكوين أنواع الإجازات والاستحقاقات والقواعد'
              : 'Configure leave types, entitlements, and policies'}
          </p>
        </div>
        <Button
          onClick={handleAdd}
          className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 shadow-lg gap-2"
        >
          <Plus className="w-4 h-4" />
          {language === 'ar' ? 'إضافة نوع إجازة' : 'Add Leave Type'}
        </Button>
      </div>

      {/* Info Card */}
      <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-white">
        <CardContent className="p-4">
          <div className={`flex items-start gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
            <BookOpen className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
            <p className="text-sm text-blue-900">
              {language === 'ar'
                ? 'هذه الإعدادات تتحكم في أنواع الإجازات المتاحة للموظفين، أيام الاستحقاق، والقواعد المعروضة في صفحة سياسات الإجازات. الأنواع غير النشطة لن تكون متاحة لطلبات جديدة.'
                : 'These settings control the leave types available to employees, their entitlement days, and the rules displayed on the Leave Policies page. Inactive types will not be available for new requests.'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Leave Types Grid */}
      {isLoading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-64" />)}
        </div>
      ) : leaveTypes.length === 0 ? (
        <Card className="border-dashed border-2 border-slate-200">
          <CardContent className="p-12 text-center">
            <Settings className="w-16 h-16 mx-auto mb-4 text-slate-300" />
            <p className="text-slate-500 mb-4">
              {language === 'ar' ? 'لا توجد أنواع إجازات مكونة' : 'No leave types configured yet'}
            </p>
            <Button onClick={handleAdd} className="bg-emerald-600 hover:bg-emerald-700">
              <Plus className="w-4 h-4 mr-2" />
              {language === 'ar' ? 'إضافة أول نوع إجازة' : 'Add First Leave Type'}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {leaveTypes.map((lt) => (
            <Card key={lt.id} className={`border-2 ${lt.is_active ? 'border-slate-200' : 'border-slate-200 opacity-60'} hover:shadow-xl transition-all`}>
              <CardHeader className={`bg-gradient-to-r ${lt.color || 'from-slate-500 to-slate-600'} text-white rounded-t-lg`}>
                <CardTitle className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <span className="text-3xl">{lt.icon || '📅'}</span>
                  <div className={isRTL ? 'text-right' : ''}>
                    <h3 className="text-lg font-bold">{isRTL && lt.name_ar ? lt.name_ar : lt.name_en}</h3>
                    <p className="text-sm font-medium opacity-90">{lt.entitlement_description || ''}</p>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-3">
                <div className={`flex flex-wrap gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <Badge className={lt.is_paid ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}>
                    {lt.is_paid ? (language === 'ar' ? 'مدفوعة' : 'Paid') : (language === 'ar' ? 'غير مدفوعة' : 'Unpaid')}
                  </Badge>
                  <Badge className="bg-blue-100 text-blue-700">
                    {lt.is_recurring ? (language === 'ar' ? 'سنوية' : 'Recurring') : (language === 'ar' ? 'مرة واحدة' : 'One-time')}
                  </Badge>
                  {lt.carry_forward && (
                    <Badge className="bg-purple-100 text-purple-700">
                      {language === 'ar' ? 'قابل للترحيل' : 'Carry Forward'}
                    </Badge>
                  )}
                  {lt.requires_document && (
                    <Badge className="bg-amber-100 text-amber-700">
                      {language === 'ar' ? 'يتطلب مستند' : 'Document'}
                    </Badge>
                  )}
                  {!lt.is_active && (
                    <Badge className="bg-red-100 text-red-700">
                      {language === 'ar' ? 'غير نشط' : 'Inactive'}
                    </Badge>
                  )}
                </div>

                {lt.rules && lt.rules.length > 0 && (
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {lt.rules.slice(0, 3).map((rule, idx) => (
                      <p key={idx} className="text-xs text-slate-600 flex items-start gap-1.5">
                        <span className="text-emerald-600 mt-0.5">•</span>
                        {rule}
                      </p>
                    ))}
                    {lt.rules.length > 3 && (
                      <p className="text-xs text-slate-400">
                        +{lt.rules.length - 3} {language === 'ar' ? 'المزيد' : 'more'}
                      </p>
                    )}
                  </div>
                )}

                <div className={`flex gap-2 pt-2 border-t border-slate-100 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleEdit(lt)}
                    className="gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {t('edit')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleActiveMutation.mutate({ id: lt.id, isActive: !lt.is_active })}
                    className="gap-1.5"
                  >
                    {lt.is_active ? <PowerOff className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
                    {lt.is_active ? (language === 'ar' ? 'تعطيل' : 'Deactivate') : (language === 'ar' ? 'تفعيل' : 'Activate')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDelete(lt)}
                    className="gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Form Dialog */}
      <Dialog open={showForm} onOpenChange={(open) => { setShowForm(open); if (!open) setEditingType(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingType
                ? (language === 'ar' ? 'تعديل نوع الإجازة' : 'Edit Leave Type')
                : (language === 'ar' ? 'إضافة نوع إجازة' : 'Add Leave Type')}
            </DialogTitle>
            <DialogDescription>
              {language === 'ar'
                ? 'قم بتكوين تفاصيل نوع الإجازة'
                : 'Configure the leave type details'}
            </DialogDescription>
          </DialogHeader>
          <LeaveTypeForm
            leaveType={editingType}
            onSubmit={handleSubmit}
            onCancel={() => { setShowForm(false); setEditingType(null); }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}