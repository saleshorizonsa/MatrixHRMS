import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, CheckCircle, Shield, Mail } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { differenceInDays, parseISO, format } from 'date-fns';
import { toast } from 'sonner';

export default function InsuranceExpiryAlertsPanel({ policies = [], employees = [] }) {
  const [notifying, setNotifying] = useState(null);

  const alerts = useMemo(() => {
    return policies
      .filter(p => {
        if (!p.expiry_date) return false;
        const days = differenceInDays(parseISO(p.expiry_date), new Date());
        return (p.status === 'active' && days <= 60) || (p.status === 'expired');
      })
      .map(p => {
        const emp = employees.find(e => e.id === p.employee_id);
        const days = differenceInDays(parseISO(p.expiry_date), new Date());
        let urgency = 'low';
        if (days < 0) urgency = 'overdue';
        else if (days <= 14) urgency = 'critical';
        else if (days <= 30) urgency = 'high';
        return {
          ...p,
          employeeName: emp ? `${emp.first_name} ${emp.last_name}` : 'Unknown',
          employeeEmail: emp?.email,
          department: emp?.department,
          daysLeft: days,
          urgency
        };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [policies, employees]);

  const overdue = alerts.filter(a => a.urgency === 'overdue');
  const critical = alerts.filter(a => a.urgency === 'critical');
  const high = alerts.filter(a => a.urgency === 'high');
  const low = alerts.filter(a => a.urgency === 'low');

  const handleNotify = async (alert) => {
    setNotifying(alert.id);
    await new Promise(r => setTimeout(r, 800)); // Simulate
    toast.success(`Renewal reminder sent to ${alert.employeeName}`);
    setNotifying(null);
  };

  const AlertRow = ({ alert }) => {
    const urgencyConfig = {
      overdue: { bg: 'bg-red-50 border-red-200', badge: 'bg-red-100 text-red-700', text: 'text-red-700', label: 'Overdue' },
      critical: { bg: 'bg-red-50 border-orange-200', badge: 'bg-orange-100 text-orange-700', text: 'text-orange-700', label: 'Critical' },
      high: { bg: 'bg-amber-50 border-amber-200', badge: 'bg-amber-100 text-amber-700', text: 'text-amber-700', label: 'High' },
      low: { bg: 'bg-yellow-50 border-yellow-100', badge: 'bg-yellow-100 text-yellow-700', text: 'text-yellow-700', label: 'Upcoming' },
    }[alert.urgency];

    return (
      <div className={`flex items-center justify-between p-3 rounded-xl border ${urgencyConfig.bg} gap-3`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${urgencyConfig.badge}`}>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-slate-800">{alert.employeeName}</p>
              <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${urgencyConfig.badge}`}>{urgencyConfig.label}</span>
            </div>
            <p className="text-xs text-slate-500 capitalize truncate">
              {alert.insurance_type} Insurance · {alert.provider_name} · {alert.policy_number}
            </p>
            <p className="text-xs text-slate-400">{alert.department}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <p className={`text-sm font-bold ${urgencyConfig.text}`}>
              {alert.daysLeft < 0 ? `${Math.abs(alert.daysLeft)}d overdue` : `${alert.daysLeft}d left`}
            </p>
            <p className="text-xs text-slate-400">Expires {format(parseISO(alert.expiry_date), 'dd MMM yyyy')}</p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-7 px-2"
            disabled={notifying === alert.id}
            onClick={() => handleNotify(alert)}
          >
            <Mail className="w-3 h-3 mr-1" />
            {notifying === alert.id ? 'Sending...' : 'Notify'}
          </Button>
        </div>
      </div>
    );
  };

  if (alerts.length === 0) {
    return (
      <Card className="border-emerald-100">
        <CardContent className="p-12 text-center">
          <CheckCircle className="w-14 h-14 mx-auto mb-4 text-emerald-400" />
          <p className="text-slate-600 font-medium">All policies are up to date!</p>
          <p className="text-xs text-slate-400 mt-1">No policies expiring within the next 60 days.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Overdue', count: overdue.length, color: 'bg-red-100 text-red-700 border-red-200' },
          { label: 'Critical (≤14d)', count: critical.length, color: 'bg-orange-100 text-orange-700 border-orange-200' },
          { label: 'High (≤30d)', count: high.length, color: 'bg-amber-100 text-amber-700 border-amber-200' },
          { label: 'Upcoming (≤60d)', count: low.length, color: 'bg-yellow-100 text-yellow-700 border-yellow-100' },
        ].map((s, i) => (
          <div key={i} className={`flex items-center justify-between p-3 rounded-xl border ${s.color}`}>
            <span className="text-xs font-medium">{s.label}</span>
            <span className="text-lg font-bold">{s.count}</span>
          </div>
        ))}
      </div>

      {/* Alert Groups */}
      {overdue.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-red-700 mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Overdue ({overdue.length})
          </h3>
          <div className="space-y-2">{overdue.map(a => <AlertRow key={a.id} alert={a} />)}</div>
        </div>
      )}
      {critical.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-orange-700 mb-2 flex items-center gap-2">
            <Clock className="w-4 h-4" /> Critical — Expiring within 14 days ({critical.length})
          </h3>
          <div className="space-y-2">{critical.map(a => <AlertRow key={a.id} alert={a} />)}</div>
        </div>
      )}
      {high.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-amber-700 mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> High — Expiring within 30 days ({high.length})
          </h3>
          <div className="space-y-2">{high.map(a => <AlertRow key={a.id} alert={a} />)}</div>
        </div>
      )}
      {low.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-yellow-700 mb-2 flex items-center gap-2">
            <Shield className="w-4 h-4" /> Upcoming — Expiring within 60 days ({low.length})
          </h3>
          <div className="space-y-2">{low.map(a => <AlertRow key={a.id} alert={a} />)}</div>
        </div>
      )}
    </div>
  );
}