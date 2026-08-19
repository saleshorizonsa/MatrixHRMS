import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/components/TranslationContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '@/components/ui/select';
import { Search, Plus, Wallet, Activity, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

const SICK_LEAVE_DEFAULT_ENTITLEMENT = 30;

export default function SickLeaveBalanceManager() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [editTarget, setEditTarget] = useState(null); // { employee, balance }
  const ITEMS_PER_PAGE = 10;

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['employees-sick-balances'],
    queryFn: () => base44.entities.Employee.list()
  });

  const { data: sickBalances = [], isLoading: loadingBalances } = useQuery({
    queryKey: ['sick-leave-balances-all'],
    queryFn: () => base44.entities.LeaveBalance.filter({ leave_type: 'sick' })
  });

  const balanceByEmployee = useMemo(() => {
    const map = {};
    sickBalances.forEach(b => {
      // Keep the most recent year balance per employee
      if (!map[b.employee_id] || b.year > map[b.employee_id].year) {
        map[b.employee_id] = b;
      }
    });
    return map;
  }, [sickBalances]);

  const filteredEmployees = employees.filter(e => {
    const name = `${e.first_name || ''} ${e.last_name || ''}`.toLowerCase();
    return name.includes(search.toLowerCase()) || (e.employee_id || '').toLowerCase().includes(search.toLowerCase());
  });

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEmployees = filteredEmployees.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const totalEntitled = sickBalances.reduce((s, b) => s + (b.total_entitled || 0), 0);
  const totalUsed = sickBalances.reduce((s, b) => s + (b.used || 0), 0);
  const totalRemaining = sickBalances.reduce((s, b) => s + (b.remaining || 0), 0);

  const saveBalanceMutation = useMutation({
    mutationFn: async ({ employee, balance, values }) => {
      if (balance?.id) {
        // Update existing balance
        return base44.entities.LeaveBalance.update(balance.id, {
          total_entitled: values.total_entitled,
          remaining: values.total_entitled - (balance.used || 0) - (balance.pending || 0),
          used: balance.used || 0,
          pending: balance.pending || 0
        });
      } else {
        // Create new sick leave balance
        return base44.entities.LeaveBalance.create({
          employee_id: employee.id,
          leave_type: 'sick',
          year: new Date().getFullYear(),
          total_entitled: values.total_entitled,
          used: 0,
          pending: 0,
          remaining: values.total_entitled
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['sick-leave-balances-all']);
      queryClient.invalidateQueries(['leave-balances']);
      setEditTarget(null);
      toast.success(t('sick_leave_balance_saved') || 'Sick leave balance saved');
    },
    onError: () => {
      toast.error(t('failed_to_save_sick_balance') || 'Failed to save sick leave balance');
    }
  });

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid md:grid-cols-3 gap-6">
        <Card className="border-2 border-red-200 bg-gradient-to-br from-red-50 to-white">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-red-600 flex items-center justify-center shadow-lg">
                <Wallet className="w-7 h-7 text-white" />
              </div>
              <div>
                <p className="text-sm text-red-700 font-medium">All Employees Total Entitled</p>
                <p className="text-3xl font-bold text-red-900">{totalEntitled}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-white">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-amber-600 flex items-center justify-center shadow-lg">
                <Activity className="w-7 h-7 text-white" />
              </div>
              <div>
                <p className="text-sm text-amber-700 font-medium">All Employees Used</p>
                <p className="text-3xl font-bold text-amber-900">{totalUsed}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-white">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-emerald-600 flex items-center justify-center shadow-lg">
                <Wallet className="w-7 h-7 text-white" />
              </div>
              <div>
                <p className="text-sm text-emerald-700 font-medium">All Employees Days Remaining</p>
                <p className="text-3xl font-bold text-emerald-900">{totalRemaining}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 ${isRTL ? 'right-3' : 'left-3'}`} />
        <Input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
          placeholder={t('search_employees') || 'Search employees...'}
          className={isRTL ? 'pr-10' : 'pl-10'}
        />
      </div>

      {/* Employee list with sick balances */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b bg-gradient-to-r from-red-50 to-white">
          <CardTitle className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-red-600" />
            {t('sick_leave_balances') || 'Sick Leave Balances'} ({filteredEmployees.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          {loadingEmployees || loadingBalances ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20" />)}
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="text-center py-12">
              <AlertCircle className="w-12 h-12 mx-auto mb-3 text-slate-300" />
              <p className="text-slate-500">{t('no_employees_found') || 'No employees found'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedEmployees.map(employee => {
                const balance = balanceByEmployee[employee.id];
                const remaining = balance?.remaining ?? 0;
                const entitled = balance?.total_entitled ?? 0;
                const used = balance?.used ?? 0;
                return (
                  <div
                    key={employee.id}
                    className={`flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 hover:shadow-md transition-all ${isRTL ? 'md:flex-row-reverse' : ''}`}
                  >
                    <div className={`flex items-center gap-3 flex-1 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <Avatar className="w-12 h-12 border-2 border-white shadow">
                        <AvatarImage src={employee.profile_picture} />
                        <AvatarFallback className="bg-gradient-to-br from-red-500 to-red-600 text-white font-bold">
                          {`${employee.first_name?.[0] || ''}${employee.last_name?.[0] || ''}` || '?'}
                        </AvatarFallback>
                      </Avatar>
                      <div className={isRTL ? 'text-right' : ''}>
                        <p className="font-semibold text-slate-900">
                          {employee.first_name} {employee.last_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {employee.job_title} • {employee.department}
                        </p>
                      </div>
                    </div>
                    <div className={`flex items-center gap-6 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className={isRTL ? 'text-right' : 'text-center'}>
                        <p className="text-xs text-slate-500">{t('entitled') || 'Entitled'}</p>
                        <p className="font-bold text-slate-900">{entitled}</p>
                      </div>
                      <div className={isRTL ? 'text-right' : 'text-center'}>
                        <p className="text-xs text-slate-500">{t('used')}</p>
                        <p className="font-bold text-amber-700">{used}</p>
                      </div>
                      <div className={isRTL ? 'text-right' : 'text-center'}>
                        <p className="text-xs text-slate-500">{t('remaining') || 'Remaining'}</p>
                        <Badge className={`text-sm ${remaining > 0 ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-red-100 text-red-700 border-red-200'}`}>
                          {remaining}
                        </Badge>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditTarget({ employee, balance })}
                        className="gap-2 border-red-300 text-red-600 hover:bg-red-50"
                      >
                        <Plus className="w-4 h-4" />
                        {balance ? (t('edit') || 'Edit') : (t('add_sick_balance') || 'Add Balance')}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination controls */}
          {filteredEmployees.length > ITEMS_PER_PAGE && (
            <div className={`flex items-center justify-between gap-4 pt-4 border-t border-slate-100 mt-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
              <p className="text-sm text-slate-500">
                {t('showing') || 'Showing'} {((safePage - 1) * ITEMS_PER_PAGE) + 1}–{Math.min(safePage * ITEMS_PER_PAGE, filteredEmployees.length)} {t('of') || 'of'} {filteredEmployees.length}
              </p>
              <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                >
                  <ChevronLeft className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
                  {t('previous') || 'Previous'}
                </Button>
                <span className="text-sm font-medium text-slate-700 px-2">
                  {safePage} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                >
                  {t('next') || 'Next'}
                  <ChevronRight className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-red-600" />
              {t('manage_sick_leave_balance') || 'Manage Sick Leave Balance'}
            </DialogTitle>
          </DialogHeader>
          {editTarget && (
            <EditBalanceForm
              employee={editTarget.employee}
              balance={editTarget.balance}
              onSave={(values) => saveBalanceMutation.mutate({ employee: editTarget.employee, balance: editTarget.balance, values })}
              onCancel={() => setEditTarget(null)}
              isSaving={saveBalanceMutation.isPending}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditBalanceForm({ employee, balance, onSave, onCancel, isSaving }) {
  const { t } = useTranslation();
  const [totalEntitled, setTotalEntitled] = useState(
    balance?.total_entitled ?? SICK_LEAVE_DEFAULT_ENTITLEMENT
  );
  const used = balance?.used ?? 0;
  const pending = balance?.pending ?? 0;
  const newRemaining = Math.max(0, (totalEntitled || 0) - used - pending);

  return (
    <div className="space-y-5">
      <div className="p-4 bg-slate-50 rounded-lg flex items-center gap-3">
        <Avatar className="w-12 h-12">
          <AvatarFallback className="bg-gradient-to-br from-red-500 to-red-600 text-white font-bold">
            {`${employee.first_name?.[0] || ''}${employee.last_name?.[0] || ''}` || '?'}
          </AvatarFallback>
        </Avatar>
        <div>
          <p className="font-semibold text-slate-900">{employee.first_name} {employee.last_name}</p>
          <p className="text-xs text-slate-500">{employee.job_title} • {employee.department}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="p-3 bg-amber-50 rounded-lg">
          <p className="text-xs text-amber-600">{t('used')}</p>
          <p className="font-bold text-amber-700">{used}</p>
        </div>
        <div className="p-3 bg-blue-50 rounded-lg">
          <p className="text-xs text-blue-600">{t('pending')}</p>
          <p className="font-bold text-blue-700">{pending}</p>
        </div>
        <div className="p-3 bg-emerald-50 rounded-lg">
          <p className="text-xs text-emerald-600">{t('remaining') || 'Remaining'}</p>
          <p className="font-bold text-emerald-700">{newRemaining}</p>
        </div>
      </div>

      <div>
        <Label className="text-base font-semibold">
          {t('total_entitled_days') || 'Total Entitled Days'} *
        </Label>
        <Input
          type="number"
          min="0"
          value={totalEntitled}
          onChange={(e) => setTotalEntitled(Number(e.target.value))}
          className="h-12 mt-1"
        />
        <p className="text-xs text-slate-500 mt-1">
          {t('sick_balance_edit_note') || 'Remaining will be recalculated as Entitled - Used - Pending.'}
        </p>
      </div>

      <DialogFooter className="gap-3">
        <Button variant="outline" onClick={onCancel}>{t('cancel')}</Button>
        <Button
          onClick={() => onSave({ total_entitled: totalEntitled })}
          disabled={isSaving || totalEntitled < 0}
          className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800"
        >
          {isSaving ? (t('saving') || 'Saving...') : (t('save') || 'Save')}
        </Button>
      </DialogFooter>
    </div>
  );
}