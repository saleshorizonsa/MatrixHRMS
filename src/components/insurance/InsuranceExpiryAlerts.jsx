import React from 'react';
import { AlertTriangle, Bell } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { differenceInDays, parseISO, format } from 'date-fns';

export default function InsuranceExpiryAlerts({ policies = [], employees = [] }) {
  const alerts = policies
    .filter(p => p.expiry_date && p.status === 'active')
    .map(p => {
      const days = differenceInDays(parseISO(p.expiry_date), new Date());
      const emp = employees.find(e => e.id === p.employee_id);
      return { ...p, daysToExpiry: days, employeeName: emp ? `${emp.first_name} ${emp.last_name}` : 'Unknown' };
    })
    .filter(p => p.daysToExpiry <= 30)
    .sort((a, b) => a.daysToExpiry - b.daysToExpiry);

  if (alerts.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm mb-2">
        <Bell className="w-4 h-4" />
        Expiry Alerts ({alerts.length} policies expiring within 30 days)
      </div>
      {alerts.map(alert => (
        <Alert key={alert.id} className={`border-l-4 ${alert.daysToExpiry < 0 ? 'border-red-500 bg-red-50' : 'border-amber-500 bg-amber-50'}`}>
          <AlertTriangle className={`h-4 w-4 ${alert.daysToExpiry < 0 ? 'text-red-600' : 'text-amber-600'}`} />
          <AlertDescription className="flex justify-between items-center">
            <span>
              <strong>{alert.employeeName}</strong> — {alert.insurance_type?.replace(/_/g, ' ')} ({alert.provider_name})
            </span>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${alert.daysToExpiry < 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
              {alert.daysToExpiry < 0 ? `Overdue by ${Math.abs(alert.daysToExpiry)}d` : `${alert.daysToExpiry}d left`}
            </span>
          </AlertDescription>
        </Alert>
      ))}
    </div>
  );
}