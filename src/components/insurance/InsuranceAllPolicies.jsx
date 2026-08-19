import React, { useState, useMemo } from 'react';
import { Search, Shield, AlertTriangle, CheckCircle, XCircle, Clock, FileText, ExternalLink } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { differenceInDays, parseISO, format } from 'date-fns';

const STATUS_CONFIG = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle },
  pending: { label: 'Pending', color: 'bg-amber-100 text-amber-700', icon: Clock },
  expired: { label: 'Expired', color: 'bg-red-100 text-red-700', icon: XCircle },
  cancelled: { label: 'Cancelled', color: 'bg-slate-100 text-slate-700', icon: XCircle },
};

const TYPE_COLORS = {
  health: 'bg-emerald-500', life: 'bg-blue-500', medical: 'bg-teal-500',
  dental: 'bg-cyan-500', vision: 'bg-purple-500', disability: 'bg-orange-500', other: 'bg-slate-500',
};

export default function InsuranceAllPolicies({ policies = [], employees = [] }) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterExpiry, setFilterExpiry] = useState('all');

  const enriched = useMemo(() => {
    return policies.map(p => {
      const emp = employees.find(e => e.id === p.employee_id);
      let daysLeft = null;
      if (p.expiry_date) {
        daysLeft = differenceInDays(parseISO(p.expiry_date), new Date());
      }
      return { ...p, employeeName: emp ? `${emp.first_name} ${emp.last_name}` : 'Unknown', employeeId: emp?.employee_id, department: emp?.department, daysLeft };
    });
  }, [policies, employees]);

  const filtered = useMemo(() => {
    return enriched.filter(p => {
      const s = search.toLowerCase();
      const matchSearch = !s ||
        p.employeeName?.toLowerCase().includes(s) ||
        p.provider_name?.toLowerCase().includes(s) ||
        p.policy_number?.toLowerCase().includes(s) ||
        p.insurance_type?.toLowerCase().includes(s);
      const matchType = filterType === 'all' || p.insurance_type === filterType;
      const matchStatus = filterStatus === 'all' || p.status === filterStatus;
      const matchExpiry = filterExpiry === 'all' ||
        (filterExpiry === 'expiring30' && p.daysLeft !== null && p.daysLeft >= 0 && p.daysLeft <= 30) ||
        (filterExpiry === 'expiring60' && p.daysLeft !== null && p.daysLeft >= 0 && p.daysLeft <= 60) ||
        (filterExpiry === 'overdue' && p.daysLeft !== null && p.daysLeft < 0);
      return matchSearch && matchType && matchStatus && matchExpiry;
    });
  }, [enriched, search, filterType, filterStatus, filterExpiry]);

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search by employee, provider, policy #..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-36"><SelectValue placeholder="All Types" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {['health','life','medical','dental','vision','disability','other'].map(t => (
              <SelectItem key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-36"><SelectValue placeholder="All Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterExpiry} onValueChange={setFilterExpiry}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All Expiry" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Expiry</SelectItem>
            <SelectItem value="expiring30">Expiring in 30 days</SelectItem>
            <SelectItem value="expiring60">Expiring in 60 days</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-slate-400">{filtered.length} of {policies.length} policies</span>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <Card className="border-dashed border-2 border-slate-200">
          <CardContent className="p-12 text-center">
            <Shield className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p className="text-slate-500">No policies match your filters.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Employee</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Type</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Provider</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Policy #</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Coverage</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Premium/yr</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Expiry</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Doc</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, i) => {
                const statusCfg = STATUS_CONFIG[p.status] || STATUS_CONFIG.active;
                const StatusIcon = statusCfg.icon;
                const expiryUrgent = p.daysLeft !== null && p.daysLeft <= 30 && p.status === 'active';
                return (
                  <tr key={p.id} className={`border-b border-slate-100 hover:bg-slate-50 transition-colors ${i % 2 === 0 ? '' : 'bg-slate-50/40'}`}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{p.employeeName}</p>
                      <p className="text-xs text-slate-400">{p.employeeId} · {p.department}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${TYPE_COLORS[p.insurance_type] || 'bg-slate-400'}`} />
                        <span className="capitalize">{p.insurance_type}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.provider_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.policy_number}</td>
                    <td className="px-4 py-3 text-slate-700">{p.coverage_amount ? `${p.coverage_amount.toLocaleString()} SAR` : '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{p.premium_amount ? `${p.premium_amount.toLocaleString()} SAR` : '—'}</td>
                    <td className="px-4 py-3">
                      {p.expiry_date ? (
                        <span className={expiryUrgent ? 'text-amber-600 font-semibold flex items-center gap-1' : 'text-slate-600'}>
                          {expiryUrgent && <AlertTriangle className="w-3 h-3" />}
                          {format(parseISO(p.expiry_date), 'dd MMM yyyy')}
                          {p.daysLeft !== null && p.status === 'active' && (
                            <span className={`ml-1 text-xs ${p.daysLeft < 0 ? 'text-red-500' : p.daysLeft <= 30 ? 'text-amber-500' : 'text-slate-400'}`}>
                              ({p.daysLeft < 0 ? `${Math.abs(p.daysLeft)}d overdue` : `${p.daysLeft}d`})
                            </span>
                          )}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full w-fit ${statusCfg.color}`}>
                        <StatusIcon className="w-3 h-3" />
                        {statusCfg.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {p.document_url ? (
                        <a href={p.document_url} target="_blank" rel="noreferrer" className="text-emerald-600 hover:text-emerald-700">
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}