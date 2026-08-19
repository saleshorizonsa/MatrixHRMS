import React from "react";
import { Plus, Trash2, Shield } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const DEFAULT_TIER = {
  tier_name: "",
  min_salary: 0,
  max_salary: 0,
  saudi_employee_rate: 0.10,
  saudi_employer_rate: 0.12,
  non_saudi_employer_rate: 0.02,
};

export default function GOSITiersEditor({ tiers = [], onChange }) {
  const addTier = () => {
    onChange([...tiers, { ...DEFAULT_TIER }]);
  };

  const removeTier = (index) => {
    onChange(tiers.filter((_, i) => i !== index));
  };

  const updateTier = (index, field, value) => {
    const updated = tiers.map((tier, i) =>
      i === index ? { ...tier, [field]: value } : tier
    );
    onChange(updated);
  };

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-purple-50 to-white">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-purple-600" />
              GOSI Contribution Rates
            </CardTitle>
            <CardDescription className="mt-1">
              Define GOSI rates per salary tier. The first matching tier (by salary basis) is applied.
              If no tier matches, the system defaults to 10% / 12% / 2%.
            </CardDescription>
          </div>
          <Button onClick={addTier} size="sm" className="bg-purple-600 hover:bg-purple-700">
            <Plus className="w-4 h-4 mr-1" /> Add Tier
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-6 space-y-4">
        {tiers.length === 0 && (
          <div className="text-center py-8 text-slate-400 border-2 border-dashed rounded-lg">
            <Shield className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No custom tiers. System defaults (10% / 12% / 2%) will be used.</p>
            <Button variant="outline" size="sm" onClick={addTier} className="mt-3">
              <Plus className="w-4 h-4 mr-1" /> Add First Tier
            </Button>
          </div>
        )}

        {tiers.map((tier, index) => (
          <div key={index} className="border border-slate-200 rounded-xl p-5 space-y-4 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600">Tier {index + 1}</span>
              <Button variant="ghost" size="icon" onClick={() => removeTier(index)} className="text-red-500 hover:text-red-700 h-7 w-7">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div className="md:col-span-3">
                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Tier Name</Label>
                <Input
                  value={tier.tier_name}
                  onChange={(e) => updateTier(index, "tier_name", e.target.value)}
                  placeholder='e.g. Standard, High Earner'
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Min Salary (SAR)</Label>
                <Input
                  type="number"
                  min="0"
                  value={tier.min_salary}
                  onChange={(e) => updateTier(index, "min_salary", parseFloat(e.target.value) || 0)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Max Salary (SAR, 0 = unlimited)</Label>
                <Input
                  type="number"
                  min="0"
                  value={tier.max_salary}
                  onChange={(e) => updateTier(index, "max_salary", parseFloat(e.target.value) || 0)}
                  className="mt-1"
                />
              </div>
              <div />
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <Label className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Saudi Employee Rate</Label>
                <div className="relative mt-1">
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    max="1"
                    value={tier.saudi_employee_rate}
                    onChange={(e) => updateTier(index, "saudi_employee_rate", parseFloat(e.target.value) || 0)}
                    className="pr-10"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                    {(tier.saudi_employee_rate * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
              <div>
                <Label className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Saudi Employer Rate</Label>
                <div className="relative mt-1">
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    max="1"
                    value={tier.saudi_employer_rate}
                    onChange={(e) => updateTier(index, "saudi_employer_rate", parseFloat(e.target.value) || 0)}
                    className="pr-10"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                    {(tier.saudi_employer_rate * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
              <div>
                <Label className="text-xs font-semibold text-orange-700 uppercase tracking-wide">Non-Saudi Employer Rate</Label>
                <div className="relative mt-1">
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    max="1"
                    value={tier.non_saudi_employer_rate}
                    onChange={(e) => updateTier(index, "non_saudi_employer_rate", parseFloat(e.target.value) || 0)}
                    className="pr-10"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                    {(tier.non_saudi_employer_rate * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-500 bg-white border border-slate-100 rounded-lg p-3">
              <strong>Summary:</strong> Salary {tier.min_salary.toLocaleString()} – {tier.max_salary ? tier.max_salary.toLocaleString() : '∞'} SAR &nbsp;|&nbsp;
              Saudi: employee {(tier.saudi_employee_rate * 100).toFixed(1)}% + employer {(tier.saudi_employer_rate * 100).toFixed(1)}% &nbsp;|&nbsp;
              Non-Saudi employer: {(tier.non_saudi_employer_rate * 100).toFixed(1)}%
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}