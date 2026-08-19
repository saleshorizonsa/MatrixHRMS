import React, { useState, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Shield, Search, Info, RefreshCw, Save, X } from 'lucide-react';
import { toast } from 'sonner';

export default function GOSIProfileEditor({ employees }) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [editingEmp, setEditingEmp] = useState(null);
  const [gosiData, setGosiData] = useState({});
  const queryClient = useQueryClient();

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Employee.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['employees']);
      toast.success('GOSI details updated successfully');
      setEditingEmp(null);
    },
    onError: () => toast.error('Failed to update GOSI details')
  });

  const openEditor = (emp) => {
    setEditingEmp(emp);
    setGosiData({
      gosi_applicable: emp.gosi_applicable ?? true,
      gosi_eligibility: emp.gosi_eligibility || 'non_saudi',
      gosi_number: emp.gosi_number || '',
      gosi_registration_date: emp.gosi_registration_date || '',
      gosi_salary_basis: emp.gosi_salary_basis || 0
    });
  };

  const handleSave = () => {
    updateMutation.mutate({ id: editingEmp.id, data: gosiData });
  };

  const filteredEmployees = useMemo(() => {
    return (employees || []).filter(emp => {
      const fullName = `${emp.first_name || ''} ${emp.last_name || ''}`.toLowerCase();
      const matchSearch = !search ||
        fullName.includes(search.toLowerCase()) ||
        emp.employee_id?.toLowerCase().includes(search.toLowerCase());
      const hasGosi = emp.gosi_applicable === true;
      const matchStatus =
        filterStatus === 'all' ||
        (filterStatus === 'applicable' && hasGosi) ||
        (filterStatus === 'not_applicable' && !hasGosi) ||
        (filterStatus === 'missing_number' && hasGosi && !emp.gosi_number);
      return matchSearch && matchStatus;
    });
  }, [employees, search, filterStatus]);

  const applicableCount = (employees || []).filter(e => e.gosi_applicable === true).length;
  const notApplicableCount = (employees || []).filter(e => e.gosi_applicable !== true).length;
  const missingNumberCount = (employees || []).filter(e => e.gosi_applicable === true && !e.gosi_number).length;

  // GOSI preview calculation
  const isSaudi = gosiData.gosi_eligibility === 'saudi';
  const gosiBase = gosiData.gosi_salary_basis || 0;
  const employeeShare = isSaudi ? gosiBase * 0.10 : 0;
  const employerShare = isSaudi ? gosiBase * 0.12 : gosiBase * 0.02;

  return (
    <div className="space-y-5">
      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 font-medium">GOSI Applicable</p>
            <p className="text-2xl font-bold text-emerald-600">{applicableCount}</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 font-medium">Not Applicable</p>
            <p className="text-2xl font-bold text-slate-500">{notApplicableCount}</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 font-medium">Missing GOSI Number</p>
            <p className="text-2xl font-bold text-amber-600">{missingNumberCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search by name or employee ID..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Employees</SelectItem>
            <SelectItem value="applicable">GOSI Applicable</SelectItem>
            <SelectItem value="not_applicable">Not Applicable</SelectItem>
            <SelectItem value="missing_number">Missing GOSI Number</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Employee Table */}
      <Card className="border-0 shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b">
                <tr className="text-left text-xs text-slate-500 uppercase">
                  <th className="px-4 py-3 font-semibold">Employee</th>
                  <th className="px-4 py-3 font-semibold">ID</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Eligibility</th>
                  <th className="px-4 py-3 font-semibold">GOSI Number</th>
                  <th className="px-4 py-3 font-semibold">Reg. Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Salary Basis</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-slate-400">No employees found</td>
                  </tr>
                ) : filteredEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {emp.first_name} {emp.last_name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{emp.employee_id}</td>
                    <td className="px-4 py-3 text-slate-600">{emp.department || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge className={`text-xs ${emp.gosi_eligibility === 'saudi' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                        {emp.gosi_eligibility === 'saudi' ? 'Saudi' : 'Non-Saudi'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{emp.gosi_number || <span className="text-amber-600">— Missing —</span>}</td>
                    <td className="px-4 py-3 text-slate-500">{emp.gosi_registration_date || '—'}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-700">{(emp.gosi_salary_basis || 0).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <Badge className={`text-xs ${emp.gosi_applicable ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {emp.gosi_applicable ? 'Active' : 'N/A'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Button size="sm" variant="outline" onClick={() => openEditor(emp)} className="h-7 text-xs">
                        <Shield className="w-3 h-3 mr-1" /> Edit GOSI
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editingEmp} onOpenChange={(open) => !open && setEditingEmp(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-600" />
              GOSI Details — {editingEmp?.first_name} {editingEmp?.last_name}
            </DialogTitle>
          </DialogHeader>
          {editingEmp && (
            <div className="space-y-4">
              {/* GOSI Applicable Toggle */}
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="gosi-applicable-edit"
                  checked={gosiData.gosi_applicable}
                  onCheckedChange={(checked) => setGosiData({ ...gosiData, gosi_applicable: checked })}
                />
                <label htmlFor="gosi-applicable-edit" className="text-sm font-medium">
                  GOSI Applicable
                </label>
              </div>

              {gosiData.gosi_applicable && (
                <>
                  <Alert className="bg-blue-50 border-blue-200">
                    <Info className="h-4 w-4 text-blue-600" />
                    <AlertDescription className="text-xs text-blue-900">
                      GOSI is calculated on the salary basis below. Saudi employees contribute 10% (employee) + 12% (employer). Non-Saudi: employer only 2% (Occupational Hazards).
                    </AlertDescription>
                  </Alert>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="mb-1.5 block text-sm">GOSI Eligibility</Label>
                      <Select value={gosiData.gosi_eligibility} onValueChange={(v) => setGosiData({ ...gosiData, gosi_eligibility: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="saudi">Saudi</SelectItem>
                          <SelectItem value="non_saudi">Non-Saudi</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-sm">GOSI Number</Label>
                      <Input
                        value={gosiData.gosi_number}
                        onChange={(e) => {
                          const gosiNumber = e.target.value;
                          const basic = parseFloat(editingEmp.basic_salary || 0);
                          const housing = parseFloat(editingEmp.housing_allowance || 0);
                          const computedBase = Math.min(basic + housing, 45000);
                          setGosiData({
                            ...gosiData,
                            gosi_number: gosiNumber,
                            gosi_salary_basis: gosiNumber ? parseFloat(computedBase.toFixed(2)) : gosiData.gosi_salary_basis,
                            gosi_registration_date: gosiNumber && !gosiData.gosi_registration_date
                              ? new Date().toISOString().slice(0, 10)
                              : gosiData.gosi_registration_date
                          });
                        }}
                        placeholder="Enter GOSI number to auto-calculate"
                      />
                      <p className="text-xs text-blue-600 mt-1">Entering GOSI number auto-calculates salary basis & contributions</p>
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-sm">Registration Date</Label>
                      <Input type="date" value={gosiData.gosi_registration_date} onChange={(e) => setGosiData({ ...gosiData, gosi_registration_date: e.target.value })} />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-sm">GOSI Salary Basis (SAR)</Label>
                      <Input type="number" min="0" step="0.01" value={gosiData.gosi_salary_basis} onChange={(e) => setGosiData({ ...gosiData, gosi_salary_basis: parseFloat(e.target.value) || 0 })} placeholder="0.00" />
                      <p className="text-xs text-slate-500 mt-1">Auto-calculated from Basic + Housing (capped 45,000). Editable.</p>
                    </div>
                  </div>

                  {/* GOSI Preview */}
                  {gosiData.gosi_salary_basis > 0 && (
                    <div className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-lg p-4 border border-amber-200">
                      <h4 className="font-semibold text-slate-900 mb-3 flex items-center gap-2 text-sm">
                        <Shield className="w-4 h-4 text-amber-600" />
                        GOSI Deduction Preview
                      </h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Calculation Base:</span>
                          <span className="font-semibold">{gosiBase.toLocaleString()} SAR</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Employee Share ({isSaudi ? '10%' : '0%'}):</span>
                          <span className="font-semibold text-red-600">{employeeShare > 0 ? `-${employeeShare.toLocaleString()}` : '0.00'} SAR</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Employer Share ({isSaudi ? '12%' : '2%'}):</span>
                          <span className="font-semibold text-blue-600">{employerShare.toLocaleString()} SAR</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-amber-300">
                          <span className="font-semibold text-slate-900">Total GOSI:</span>
                          <span className="font-bold text-amber-600">{(employeeShare + employerShare).toLocaleString()} SAR</span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingEmp(null)}><X className="w-4 h-4 mr-1" /> Cancel</Button>
            <Button onClick={handleSave} className="bg-amber-600 hover:bg-amber-700" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
              Save GOSI Details
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}