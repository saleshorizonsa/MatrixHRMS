import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";

export default function LeaveBalanceForm({ employeeId, balance, onSubmit, onCancel }) {
  const [formData, setFormData] = useState(balance || {
    employee_id: employeeId,
    leave_type: 'annual',
    year: new Date().getFullYear(),
    total_entitled: 0,
    used: 0,
    pending: 0,
    remaining: 0,
    carried_forward: 0,
    carried_forward_details: [],
    notes: ''
  });

  const [newCarriedForward, setNewCarriedForward] = useState({ from_year: '', days: 0 });

  // Auto-calculate carried_forward and remaining
  useEffect(() => {
    const totalCarriedForward = (formData.carried_forward_details || []).reduce((sum, cf) => sum + (cf.days || 0), 0);
    const remaining = (formData.total_entitled || 0) + totalCarriedForward - (formData.used || 0) - (formData.pending || 0);
    setFormData(prev => ({ ...prev, carried_forward: totalCarriedForward, remaining }));
  }, [formData.total_entitled, formData.used, formData.pending, formData.carried_forward_details]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label>Leave Type *</Label>
          <Select
            value={formData.leave_type}
            onValueChange={(val) => setFormData({ ...formData, leave_type: val })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="annual">Annual Leave</SelectItem>
              <SelectItem value="sick">Sick Leave</SelectItem>
              <SelectItem value="maternity">Maternity Leave</SelectItem>
              <SelectItem value="paternity">Paternity Leave</SelectItem>
              <SelectItem value="hajj">Hajj Leave</SelectItem>
              <SelectItem value="emergency">Emergency Leave</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Year *</Label>
          <Input
            type="number"
            value={formData.year}
            onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) })}
            required
          />
        </div>
      </div>

      <div>
        <Label>Total Entitled (Days) *</Label>
        <Input
          type="number"
          step="0.5"
          value={formData.total_entitled}
          onChange={(e) => setFormData({ ...formData, total_entitled: parseFloat(e.target.value) })}
          required
        />
      </div>

      {/* Carried Forward Details */}
      <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-200">
        <Label className="text-sm font-semibold text-emerald-900 mb-3 block">
          Carried Forward from Previous Years
        </Label>

        {formData.carried_forward_details && formData.carried_forward_details.length > 0 && (
          <div className="space-y-2 mb-3">
            {formData.carried_forward_details.map((cf, index) => (
              <div key={index} className="flex items-center justify-between bg-white p-2 rounded border">
                <span className="text-sm font-medium">From {cf.from_year}: {cf.days} days</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const newDetails = formData.carried_forward_details.filter((_, i) => i !== index);
                    setFormData({ ...formData, carried_forward_details: newDetails });
                  }}
                  className="text-red-600 hover:text-red-700 h-7"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Input
            type="number"
            placeholder="From Year"
            value={newCarriedForward.from_year}
            onChange={(e) => setNewCarriedForward({ ...newCarriedForward, from_year: parseInt(e.target.value) })}
            className="h-9"
          />
          <Input
            type="number"
            step="0.5"
            placeholder="Days"
            value={newCarriedForward.days}
            onChange={(e) => setNewCarriedForward({ ...newCarriedForward, days: parseFloat(e.target.value) })}
            className="h-9"
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (newCarriedForward.from_year && newCarriedForward.days > 0) {
                setFormData({
                  ...formData,
                  carried_forward_details: [
                    ...(formData.carried_forward_details || []),
                    { from_year: newCarriedForward.from_year, days: newCarriedForward.days }
                  ]
                });
                setNewCarriedForward({ from_year: '', days: 0 });
              }
            }}
            className="bg-emerald-600 hover:bg-emerald-700 h-9"
          >
            <Plus className="w-3 h-3 mr-1" />
            Add
          </Button>
        </div>

        <div className="mt-3 pt-3 border-t border-emerald-300">
          <div className="flex justify-between text-sm font-semibold">
            <span>Total Carried Forward:</span>
            <span className="text-emerald-700">{formData.carried_forward} days</span>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label>Used (Days)</Label>
          <Input
            type="number"
            step="0.5"
            value={formData.used}
            onChange={(e) => setFormData({ ...formData, used: parseFloat(e.target.value) })}
          />
        </div>
        <div>
          <Label>Pending (Days)</Label>
          <Input
            type="number"
            step="0.5"
            value={formData.pending}
            onChange={(e) => setFormData({ ...formData, pending: parseFloat(e.target.value) })}
          />
        </div>
      </div>

      <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-blue-900">Remaining Days:</span>
          <span className="text-2xl font-bold text-blue-600">{formData.remaining.toFixed(1)}</span>
        </div>
      </div>

      <div>
        <Label>Notes</Label>
        <Input
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          placeholder="Optional notes..."
        />
      </div>

      <div className="flex gap-3 justify-end pt-4 border-t">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
          {balance ? 'Update' : 'Create'} Balance
        </Button>
      </div>
    </form>
  );
}