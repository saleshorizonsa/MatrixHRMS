import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Calculator } from "lucide-react";
import { toast } from "sonner";

export default function EOSBRequestForm({ employee, onSuccess, onCancel }) {
  const [formData, setFormData] = useState({
    termination_type: "resignation",
    termination_date: "",
    settlement_basis: "basic_salary",
    include_housing_allowance: false,
    notes: "",
  });

  const createMutation = useMutation({
    mutationFn: (data) =>
      base44.entities.EOSBRecord.create({
        ...data,
        employee_id: employee.id,
        calculation_date: new Date().toISOString().split("T")[0],
        hire_date: employee.hire_date,
        last_basic_salary: employee.basic_salary || employee.salary || 0,
        status: "calculated",
      }),
    onSuccess: () => {
      toast.success("EOSB request submitted successfully");
      onSuccess();
    },
    onError: () => toast.error("Failed to submit EOSB request"),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.termination_date) {
      toast.error("Termination date is required");
      return;
    }
    createMutation.mutate(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card className="bg-amber-50 border-amber-200">
        <CardContent className="p-4 flex items-start gap-3">
          <Calculator className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-sm text-amber-800">
            This request will create an EOSB record for {employee.first_name} {employee.last_name}.
            The full settlement calculation can be completed from the EOSB Management page.
          </p>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className="mb-1.5 block text-sm">Termination Type *</Label>
          <Select
            value={formData.termination_type}
            onValueChange={(v) => setFormData({ ...formData, termination_type: v })}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="resignation">Resignation</SelectItem>
              <SelectItem value="termination_with_cause">Termination With Cause</SelectItem>
              <SelectItem value="termination_without_cause">Termination Without Cause</SelectItem>
              <SelectItem value="contract_end">Contract End</SelectItem>
              <SelectItem value="retirement">Retirement</SelectItem>
              <SelectItem value="death">Death</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="mb-1.5 block text-sm">Termination Date *</Label>
          <Input
            type="date"
            value={formData.termination_date}
            onChange={(e) => setFormData({ ...formData, termination_date: e.target.value })}
            required
          />
        </div>

        <div>
          <Label className="mb-1.5 block text-sm">Settlement Basis</Label>
          <Select
            value={formData.settlement_basis}
            onValueChange={(v) => setFormData({ ...formData, settlement_basis: v })}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="basic_salary">Basic Salary</SelectItem>
              <SelectItem value="total_salary">Total Salary</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-end pb-2">
          <div className="flex items-center gap-2">
            <Checkbox
              id="include_housing"
              checked={formData.include_housing_allowance}
              onCheckedChange={(checked) =>
                setFormData({ ...formData, include_housing_allowance: checked })
              }
            />
            <Label htmlFor="include_housing" className="text-sm cursor-pointer">
              Include Housing Allowance
            </Label>
          </div>
        </div>
      </div>

      <div>
        <Label className="mb-1.5 block text-sm">Notes</Label>
        <Textarea
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          placeholder="Additional notes or remarks..."
          rows={3}
        />
      </div>

      <div className="flex justify-end gap-3 pt-2 border-t">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700" disabled={createMutation.isPending}>
          {createMutation.isPending ? "Submitting..." : "Submit EOSB Request"}
        </Button>
      </div>
    </form>
  );
}