import React from 'react';
import { calculateGOSI } from '@/lib/saudiLaborCalculations';
import { MATRIX_CONFIG } from '@/lib/matrixConfig';
import { AlertTriangle } from 'lucide-react';

// Re-exported so existing imports keep working. The implementation now lives
// in the shared engine - do NOT add calculation logic to this file.
export { calculateGOSI };

export default function GOSICalculator({ employee, salaryComponents, gosiTiers, onCalculate }) {
  const gosi = calculateGOSI(
    { ...employee, ...(salaryComponents || {}) },
    { tiers: gosiTiers },
    MATRIX_CONFIG
  );

  React.useEffect(() => {
    if (onCalculate) onCalculate(gosi);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee, salaryComponents, gosiTiers]);

  if (!gosi.applicable) {
    return (
      <div className="bg-slate-50 rounded-xl p-6 border border-slate-200">
        <h3 className="font-semibold text-slate-900">GOSI</h3>
        <p className="text-sm text-slate-500 mt-1">
          This employee is marked as exempt from GOSI contributions.
        </p>
      </div>
    );
  }

  const Row = ({ label, value, tone = 'text-slate-700', bold }) => (
    <div className="flex justify-between items-center py-2 border-b border-blue-100">
      <span className={`text-sm ${bold ? 'text-slate-600' : 'text-xs text-slate-500'}`}>{label}</span>
      <span className={`${bold ? 'font-semibold' : 'font-medium'} ${tone}`}>
        {value.toLocaleString()} SAR
      </span>
    </div>
  );

  return (
    <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6 border border-blue-100">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg">
          <span className="text-white font-bold text-sm">GOSI</span>
        </div>
        <div>
          <h3 className="font-semibold text-slate-900">GOSI Calculation</h3>
          <p className="text-xs text-slate-500">
            {gosi.isSaudi ? 'Saudi National' : 'Non-Saudi Expatriate'}
            {gosi.tierApplied ? ` · ${gosi.tierApplied}` : ''}
          </p>
        </div>
      </div>

      <div className="space-y-1">
        <Row label="Calculation Base" value={gosi.base} bold />
        <Row
          label={`Employee Share (${(gosi.employeeRate * 100).toFixed(1)}%)`}
          value={gosi.employeeShare}
          tone="text-red-600"
          bold
        />
        <Row
          label={`Employer Share (${(gosi.employerRate * 100).toFixed(1)}%)`}
          value={gosi.employerShare}
          tone="text-blue-600"
          bold
        />
        <div className="flex justify-between items-center py-3 bg-white rounded-lg px-3 mt-4">
          <span className="font-semibold text-slate-900">Total GOSI Contribution</span>
          <span className="font-bold text-lg text-indigo-600">
            {gosi.total.toLocaleString()} SAR
          </span>
        </div>
      </div>

      {/* Data-quality warnings must be visible to the operator, not swallowed. */}
      {gosi.warnings.length > 0 && (
        <div className="mt-4 space-y-2">
          {gosi.warnings.map((warning, index) => (
            <div key={index} className="flex gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900 leading-relaxed">{warning}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
