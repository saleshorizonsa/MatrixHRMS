import React, { useMemo } from 'react';
import { Shield, AlertTriangle, CheckCircle, Clock, DollarSign, TrendingUp, Users, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { differenceInDays, parseISO, format } from 'date-fns';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#6b7280', '#3b82f6', '#8b5cf6', '#ec4899'];

export default function InsuranceOverview({ policies = [], employees = [] }) {
  const stats = useMemo(() => {
    const active = policies.filter(p => p.status === 'active').length;
    const expired = policies.filter(p => p.status === 'expired').length;
    const pending = policies.filter(p => p.status === 'pending').length;
    const cancelled = policies.filter(p => p.status === 'cancelled').length;
    const totalPremium = policies.reduce((sum, p) => sum + (p.premium_amount || 0), 0);
    const totalCoverage = policies.reduce((sum, p) => sum + (p.coverage_amount || 0), 0);
    const expiringIn30 = policies.filter(p => {
      if (!p.expiry_date || p.status !== 'active') return false;
      const days = differenceInDays(parseISO(p.expiry_date), new Date());
      return days >= 0 && days <= 30;
    }).length;
    return { active, expired, pending, cancelled, totalPremium, totalCoverage, expiringIn30 };
  }, [policies]);

  const typeDistribution = useMemo(() => {
    const counts = {};
    policies.forEach(p => {
      const type = p.insurance_type || 'other';
      counts[type] = (counts[type] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }));
  }, [policies]);

  const statusDistribution = useMemo(() => [
    { name: 'Active', value: stats.active, color: '#10b981' },
    { name: 'Expired', value: stats.expired, color: '#ef4444' },
    { name: 'Pending', value: stats.pending, color: '#f59e0b' },
    { name: 'Cancelled', value: stats.cancelled, color: '#6b7280' },
  ].filter(s => s.value > 0), [stats]);

  const providerStats = useMemo(() => {
    const counts = {};
    policies.forEach(p => {
      if (p.provider_name) {
        counts[p.provider_name] = (counts[p.provider_name] || 0) + 1;
      }
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [policies]);

  const upcomingRenewals = useMemo(() => {
    return policies
      .filter(p => {
        if (!p.expiry_date || p.status !== 'active') return false;
        const days = differenceInDays(parseISO(p.expiry_date), new Date());
        return days >= 0 && days <= 60;
      })
      .sort((a, b) => new Date(a.expiry_date) - new Date(b.expiry_date))
      .slice(0, 8)
      .map(p => {
        const emp = employees.find(e => e.id === p.employee_id);
        const days = differenceInDays(parseISO(p.expiry_date), new Date());
        return { ...p, employeeName: emp ? `${emp.first_name} ${emp.last_name}` : 'Unknown', daysLeft: days };
      });
  }, [policies, employees]);

  if (policies.length === 0) {
    return (
      <Card className="border-dashed border-2 border-slate-200">
        <CardContent className="p-16 text-center">
          <Shield className="w-16 h-16 mx-auto mb-4 text-slate-300" />
          <p className="text-slate-500 font-medium">No insurance policies found across all employees.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Policies', value: policies.length, icon: Shield, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100' },
          { label: 'Active Policies', value: stats.active, icon: CheckCircle, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' },
          { label: 'Expiring (30 days)', value: stats.expiringIn30, icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100' },
          { label: 'Expired Policies', value: stats.expired, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-100' },
        ].map((s, i) => (
          <Card key={i} className={`border ${s.border}`}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`w-11 h-11 rounded-xl ${s.bg} flex items-center justify-center shrink-0`}>
                <s.icon className={`w-6 h-6 ${s.color}`} />
              </div>
              <div>
                <p className="text-xs text-slate-500">{s.label}</p>
                <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Financial KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-purple-100">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-50 flex items-center justify-center shrink-0">
              <DollarSign className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Yearly Premium</p>
              <p className="text-2xl font-bold text-purple-600">{stats.totalPremium.toLocaleString()} <span className="text-sm font-normal">SAR</span></p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-teal-100">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
              <TrendingUp className="w-6 h-6 text-teal-600" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Coverage Amount</p>
              <p className="text-2xl font-bold text-teal-600">{stats.totalCoverage.toLocaleString()} <span className="text-sm font-normal">SAR</span></p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-slate-700">Policy Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={statusDistribution} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={4} dataKey="value" label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                  {statusDistribution.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-2 justify-center mt-2">
              {statusDistribution.map((s, i) => (
                <span key={i} className="flex items-center gap-1 text-xs">
                  <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: s.color }} />
                  {s.name} ({s.value})
                </span>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Type Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-slate-700">Policies by Type</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={typeDistribution} layout="vertical" margin={{ left: 10 }}>
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {typeDistribution.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Provider Stats & Upcoming Renewals */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Provider Breakdown */}
        {providerStats.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-slate-700">Top Insurance Providers</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {providerStats.map((p, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="text-sm text-slate-700">{p.name}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${(p.count / policies.length) * 100}%` }}
                      />
                    </div>
                    <Badge variant="outline" className="text-xs">{p.count}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Upcoming Renewals */}
        {upcomingRenewals.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Upcoming Renewals (60 days)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 max-h-64 overflow-y-auto">
              {upcomingRenewals.map((p, i) => (
                <div key={i} className={`flex items-center justify-between p-2 rounded-lg ${p.daysLeft <= 14 ? 'bg-red-50' : p.daysLeft <= 30 ? 'bg-amber-50' : 'bg-slate-50'}`}>
                  <div>
                    <p className="text-xs font-medium text-slate-800">{p.employeeName}</p>
                    <p className="text-xs text-slate-500 capitalize">{p.insurance_type} · {p.provider_name}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-xs font-bold ${p.daysLeft <= 14 ? 'text-red-600' : p.daysLeft <= 30 ? 'text-amber-600' : 'text-slate-600'}`}>
                      {p.daysLeft}d left
                    </p>
                    <p className="text-xs text-slate-400">{format(parseISO(p.expiry_date), 'dd MMM')}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}