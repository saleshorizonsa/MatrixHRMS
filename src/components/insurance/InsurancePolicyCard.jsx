import React from 'react';
import { Shield, Edit2, Trash2, AlertTriangle, CheckCircle, Clock, XCircle, FileText, ExternalLink } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { differenceInDays, parseISO, format } from 'date-fns';

const STATUS_CONFIG = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle },
  pending: { label: 'Pending', color: 'bg-amber-100 text-amber-700', icon: Clock },
  expired: { label: 'Expired', color: 'bg-red-100 text-red-700', icon: XCircle },
  cancelled: { label: 'Cancelled', color: 'bg-slate-100 text-slate-700', icon: XCircle },
};

const TYPE_COLORS = {
  health: 'from-emerald-500 to-emerald-600',
  life: 'from-blue-500 to-blue-600',
  medical: 'from-teal-500 to-teal-600',
  dental: 'from-cyan-500 to-cyan-600',
  vision: 'from-purple-500 to-purple-600',
  disability: 'from-orange-500 to-orange-600',
  other: 'from-slate-500 to-slate-600',
};

export default function InsurancePolicyCard({ policy, onEdit, onDelete }) {
  const statusCfg = STATUS_CONFIG[policy.status] || STATUS_CONFIG.active;
  const StatusIcon = statusCfg.icon;
  const gradientColor = TYPE_COLORS[policy.insurance_type] || TYPE_COLORS.other;

  let daysToExpiry = null;
  let expiryWarning = null;
  if (policy.expiry_date && policy.status === 'active') {
    daysToExpiry = differenceInDays(parseISO(policy.expiry_date), new Date());
    if (daysToExpiry < 0) expiryWarning = { text: 'Overdue', cls: 'text-red-600 bg-red-50' };
    else if (daysToExpiry <= 30) expiryWarning = { text: `Expires in ${daysToExpiry}d`, cls: 'text-amber-600 bg-amber-50' };
    else if (daysToExpiry <= 60) expiryWarning = { text: `Expires in ${daysToExpiry}d`, cls: 'text-yellow-600 bg-yellow-50' };
  }

  return (
    <Card className={`border hover:shadow-lg transition-all duration-200 ${expiryWarning && daysToExpiry <= 30 ? 'border-amber-200' : ''}`}>
      <CardContent className="p-0">
        {/* Colored header strip */}
        <div className={`bg-gradient-to-r ${gradientColor} rounded-t-xl p-4 text-white`}>
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              <div>
                <h4 className="font-bold capitalize">{policy.insurance_type?.replace(/_/g, ' ')} Insurance</h4>
                <p className="text-white/80 text-sm">{policy.provider_name}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" onClick={() => onEdit(policy)} className="text-white hover:bg-white/20 h-7 w-7">
                <Edit2 className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => onDelete(policy.id)} className="text-white hover:bg-white/20 h-7 w-7">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-1 rounded">#{policy.policy_number}</span>
            <span className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full ${statusCfg.color}`}>
              <StatusIcon className="w-3 h-3" />
              {statusCfg.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="bg-slate-50 rounded-lg p-2">
              <p className="text-slate-500 text-xs mb-0.5">Coverage</p>
              <p className="font-bold text-slate-800">{policy.coverage_amount?.toLocaleString() || '—'} SAR</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-2">
              <p className="text-slate-500 text-xs mb-0.5">Yearly Premium</p>
              <p className="font-bold text-slate-800">{policy.premium_amount?.toLocaleString() || '—'} SAR</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-2">
              <p className="text-slate-500 text-xs mb-0.5">Start Date</p>
              <p className="font-medium text-slate-700">{policy.start_date ? format(parseISO(policy.start_date), 'dd MMM yyyy') : '—'}</p>
            </div>
            <div className={`rounded-lg p-2 ${expiryWarning ? expiryWarning.cls : 'bg-slate-50'}`}>
              <p className={`text-xs mb-0.5 ${expiryWarning ? '' : 'text-slate-500'}`}>Expiry Date</p>
              <p className="font-medium flex items-center gap-1">
                {expiryWarning && <AlertTriangle className="w-3 h-3" />}
                {policy.expiry_date ? format(parseISO(policy.expiry_date), 'dd MMM yyyy') : '—'}
              </p>
              {expiryWarning && <p className="text-xs font-bold mt-0.5">{expiryWarning.text}</p>}
            </div>
          </div>

          {policy.beneficiaries?.length > 0 && (
            <div>
              <p className="text-xs text-slate-500 mb-1">Beneficiaries</p>
              <div className="flex flex-wrap gap-1">
                {policy.beneficiaries.map((b, i) => (
                  <span key={i} className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">{b}</span>
                ))}
              </div>
            </div>
          )}

          {policy.document_url && (
            <a href={policy.document_url} target="_blank" rel="noreferrer"
              className="flex items-center gap-2 text-xs text-emerald-600 hover:text-emerald-700 hover:underline">
              <FileText className="w-3 h-3" />
              View Policy Document
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}