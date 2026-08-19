import React from 'react';
import { Shield, AlertTriangle, CheckCircle, Clock, DollarSign } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { differenceInDays, parseISO } from 'date-fns';

export default function InsuranceStatsBar({ policies = [] }) {
  const active = policies.filter(p => p.status === 'active').length;
  const expired = policies.filter(p => p.status === 'expired').length;
  const pending = policies.filter(p => p.status === 'pending').length;
  const expiringIn30 = policies.filter(p => {
    if (!p.expiry_date || p.status !== 'active') return false;
    const days = differenceInDays(parseISO(p.expiry_date), new Date());
    return days >= 0 && days <= 30;
  }).length;
  const totalPremium = policies.reduce((sum, p) => sum + (p.premium_amount || 0), 0);

  const stats = [
    { label: 'Active Policies', value: active, icon: CheckCircle, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Expiring Soon (30d)', value: expiringIn30, icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Expired', value: expired, icon: Clock, color: 'text-red-600', bg: 'bg-red-50' },
    { label: 'Total Yearly Premium', value: `${totalPremium.toLocaleString()} SAR`, icon: DollarSign, color: 'text-blue-600', bg: 'bg-blue-50' },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {stats.map((s, i) => (
        <Card key={i} className="border-0 shadow-sm">
          <CardContent className="p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg ${s.bg} flex items-center justify-center shrink-0`}>
              <s.icon className={`w-5 h-5 ${s.color}`} />
            </div>
            <div>
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}