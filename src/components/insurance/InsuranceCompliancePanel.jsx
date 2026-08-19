import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, AlertTriangle, Users, TrendingUp, RefreshCw, ChevronDown, ChevronRight, Heart, Clock, UserCheck } from 'lucide-react';
import { toast } from 'sonner';

const ISSUE_CONFIG = {
  missing_mandatory_health: {
    label: 'Missing Mandatory Health Insurance',
    color: 'bg-red-100 text-red-700',
    icon: Heart
  },
  policy_expiring: {
    label: 'Policy Expiring Soon',
    color: 'bg-amber-100 text-amber-700',
    icon: Clock
  },
  uncovered_dependents: {
    label: 'Uncovered Dependents',
    color: 'bg-orange-100 text-orange-700',
    icon: Users
  }
};

export default function InsuranceCompliancePanel({ companies, departments }) {
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [companyFilter, setCompanyFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');

  const { data: complianceData, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['insurance-compliance', companyFilter, departmentFilter],
    queryFn: () => base44.functions.invoke('checkInsuranceCompliance', {
      company_filter: companyFilter || undefined,
      department_filter: departmentFilter || undefined
    }),
    select: (res) => res.data
  });

  const toggleRow = (id) => {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runCheck = () => {
    refetch();
    toast.success('Compliance check refreshed');
  };

  const summary = complianceData?.summary;
  const flagged = complianceData?.flagged_employees || [];

  return (
    <div className="space-y-5">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Insurance Compliance Engine
          </h3>
          <p className="text-sm text-slate-500">Automated checks for mandatory coverage, expiring policies, and dependent gaps</p>
        </div>
        <Button onClick={runCheck} variant="outline" disabled={isFetching}>
          <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
          Run Compliance Check
        </Button>
      </div>

      {/* Summary Cards */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i} className="border-0 shadow-sm animate-pulse">
              <CardContent className="p-4 h-20 bg-slate-100" />
            </Card>
          ))}
        </div>
      ) : summary ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 font-medium">Total Checked</p>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-2xl font-bold text-slate-800">{summary.total_employees_checked}</p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 font-medium">Compliant</p>
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-bold text-emerald-600">{summary.compliant}</p>
              <p className="text-xs text-emerald-600 font-medium">{summary.compliance_rate}% rate</p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 font-medium">Non-Compliant</p>
                <AlertTriangle className="w-4 h-4 text-red-500" />
              </div>
              <p className="text-2xl font-bold text-red-600">{summary.non_compliant}</p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 font-medium">Expiring Soon</p>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl font-bold text-amber-600">{summary.expiring_soon}</p>
              <p className="text-xs text-amber-600">within 60 days</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Compliance Rate Progress Bar */}
      {summary && (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-700">Overall Compliance Rate</span>
              <span className={`text-sm font-bold ${summary.compliance_rate >= 90 ? 'text-emerald-600' : summary.compliance_rate >= 70 ? 'text-amber-600' : 'text-red-600'}`}>
                {summary.compliance_rate}%
              </span>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${summary.compliance_rate >= 90 ? 'bg-emerald-500' : summary.compliance_rate >= 70 ? 'bg-amber-500' : 'bg-red-500'}`}
                style={{ width: `${summary.compliance_rate}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Flagged Employees List */}
      {isLoading ? (
        <div className="text-center py-12 text-slate-400">Running compliance checks...</div>
      ) : flagged.length === 0 ? (
        <Card className="border-dashed border-2 border-emerald-200 bg-emerald-50/30">
          <CardContent className="p-12 text-center">
            <ShieldCheck className="w-16 h-16 mx-auto mb-4 text-emerald-400" />
            <p className="text-lg font-semibold text-emerald-700">All Clear!</p>
            <p className="text-sm text-slate-500 mt-1">No compliance issues detected. All active employees have mandatory coverage.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-700 uppercase tracking-wide">Flagged Employees ({flagged.length})</h4>
          </div>
          {flagged.map((item) => {
            const emp = item.employee;
            const isExpanded = expandedRows.has(emp.id);
            return (
              <Card key={emp.id} className="border shadow-sm">
                <CardContent className="p-0">
                  <button
                    onClick={() => toggleRow(emp.id)}
                    className="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3">
                      {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                      <div className="w-10 h-10 bg-gradient-to-br from-slate-400 to-slate-500 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                        {emp.first_name?.[0]}{emp.last_name?.[0]}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">{emp.first_name} {emp.last_name}</p>
                        <p className="text-xs text-slate-500">{emp.employee_id} · {emp.department || '—'} · {emp.job_title || '—'}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 justify-end">
                      {item.issues.map((issue) => {
                        const cfg = ISSUE_CONFIG[issue];
                        const Icon = cfg?.icon;
                        return (
                          <Badge key={issue} className={`${cfg?.color} text-xs gap-1`}>
                            {Icon && <Icon className="w-3 h-3" />}
                            {cfg?.label}
                          </Badge>
                        );
                      })}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t bg-slate-50/50 p-4 space-y-4">
                      {/* Expiring Policies */}
                      {item.expiring_policies?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Expiring Policies</p>
                          <div className="space-y-1.5">
                            {item.expiring_policies.map((p) => (
                              <div key={p.id} className="flex items-center justify-between bg-white rounded-lg px-3 py-2 text-sm border border-slate-100">
                                <div className="flex items-center gap-2">
                                  <span className="capitalize text-slate-700 font-medium">{p.type}</span>
                                  <span className="text-slate-400">·</span>
                                  <span className="text-slate-600">{p.provider}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-slate-500">Expires: {p.expiry_date}</span>
                                  <Badge className={`text-xs ${p.days_to_expiry <= 30 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                                    {p.days_to_expiry} days left
                                  </Badge>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Uncovered Dependents */}
                      {item.uncovered_dependents?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Uncovered Dependents ({item.uncovered_dependents.length})</p>
                          <div className="flex flex-wrap gap-2">
                            {item.uncovered_dependents.map((d) => (
                              <div key={d.id} className="flex items-center gap-2 bg-white rounded-lg px-3 py-1.5 text-sm border border-slate-100">
                                <span className="text-slate-700 font-medium">{d.full_name}</span>
                                <span className="text-xs text-slate-400 capitalize">({d.relationship})</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Quick Stats */}
                      <div className="flex gap-4 text-xs text-slate-500 pt-1">
                        <span>Active policies: <strong className="text-slate-700">{item.active_policies}</strong></span>
                        <span>Total policies: <strong className="text-slate-700">{item.total_policies}</strong></span>
                        <span>Dependents: <strong className="text-slate-700">{item.dependent_count}</strong></span>
                      </div>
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