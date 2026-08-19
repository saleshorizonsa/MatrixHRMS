import React, { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import { DollarSign, Search, FileText, Calendar, CreditCard } from "lucide-react";
import { format } from "date-fns";
import LoanActionsDialog from "./LoanActionsDialog";

const STATUS_COLORS = {
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-blue-100 text-blue-700",
  rejected: "bg-red-100 text-red-700",
  disbursed: "bg-emerald-100 text-emerald-700",
  paid_off: "bg-slate-100 text-slate-700",
  cancelled: "bg-slate-100 text-slate-500",
  pending_closure: "bg-orange-100 text-orange-700",
};

export default function LoanList({ loans, employees, userRole }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState(null);

  const getEmployeeName = (id) => {
    const emp = employees.find((e) => e.id === id);
    return emp ? `${emp.first_name} ${emp.last_name}` : "Unknown";
  };

  const filtered = useMemo(() => {
    return loans.filter((loan) => {
      const empName = getEmployeeName(loan.employee_id).toLowerCase();
      const matchesSearch =
        !search ||
        empName.includes(search.toLowerCase()) ||
        loan.purpose?.toLowerCase().includes(search.toLowerCase()) ||
        loan.loan_type?.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "all" || loan.status === statusFilter;
      const matchesType = typeFilter === "all" || loan.loan_type === typeFilter;
      return matchesSearch && matchesStatus && matchesType;
    });
  }, [loans, search, statusFilter, typeFilter, employees]);

  return (
    <>
      <Card className="border-0 shadow-lg">
        <CardContent className="p-6 space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search employee, purpose, or type..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="disbursed">Disbursed</SelectItem>
                <SelectItem value="pending_closure">Pending Closure</SelectItem>
                <SelectItem value="paid_off">Paid Off</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[170px]">
                <SelectValue placeholder="Loan Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="personal_loan">Personal Loan</SelectItem>
                <SelectItem value="salary_advance">Salary Advance</SelectItem>
                <SelectItem value="housing_loan">Housing Loan</SelectItem>
                <SelectItem value="car_loan">Car Loan</SelectItem>
                <SelectItem value="emergency_loan">Emergency Loan</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* List */}
          {filtered.length === 0 ? (
            <div className="text-center py-12">
              <DollarSign className="w-12 h-12 mx-auto mb-3 text-slate-300" />
              <p className="text-slate-500">No loan requests found</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((loan) => (
                <div
                  key={loan.id}
                  className="flex items-center justify-between p-4 border border-slate-200 rounded-xl hover:shadow-md hover:border-emerald-200 transition-all cursor-pointer"
                  onClick={() => setSelected(loan)}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center shrink-0">
                      <DollarSign className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-slate-900">
                          {getEmployeeName(loan.employee_id)}
                        </h4>
                        <Badge className={STATUS_COLORS[loan.status] || "bg-slate-100 text-slate-700"}>
                          {loan.status?.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <p className="text-sm text-slate-500 capitalize">
                        {loan.loan_type?.replace(/_/g, " ")} • {loan.repayment_period_months} months
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-600">
                      {loan.amount_requested?.toLocaleString()} SAR
                    </p>
                    {loan.current_balance > 0 && loan.status === "disbursed" && (
                      <p className="text-xs text-amber-600">
                        Balance: {loan.current_balance.toLocaleString()} SAR
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              Loan Request Details
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900">{getEmployeeName(selected.employee_id)}</p>
                  <p className="text-sm text-slate-500 capitalize">
                    {selected.loan_type?.replace(/_/g, " ")}
                  </p>
                </div>
                <Badge className={STATUS_COLORS[selected.status] || "bg-slate-100"}>
                  {selected.status?.replace(/_/g, " ")}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <Info icon={DollarSign} label="Amount Requested" value={`${selected.amount_requested?.toLocaleString()} SAR`} />
                <Info icon={CreditCard} label="Monthly Deduction" value={`${selected.monthly_deduction?.toLocaleString() || 0} SAR`} />
                <Info icon={Calendar} label="Repayment Period" value={`${selected.repayment_period_months} months`} />
                <Info icon={Calendar} label="Submitted" value={selected.created_date ? format(new Date(selected.created_date), "MMM dd, yyyy") : "-"} />
              </div>

              {selected.purpose && (
                <div>
                  <p className="text-xs text-slate-500 mb-1">Purpose</p>
                  <p className="text-sm text-slate-800 bg-slate-50 rounded-lg p-3">{selected.purpose}</p>
                </div>
              )}

              {selected.approved_amount != null && selected.approved_amount !== selected.amount_requested && (
                <Info icon={DollarSign} label="Approved Amount" value={`${selected.approved_amount.toLocaleString()} SAR`} />
              )}

              {selected.current_balance > 0 && selected.status === "disbursed" && (
                <div className="flex justify-between bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm">
                  <span className="text-amber-800">Outstanding Balance</span>
                  <span className="font-bold text-amber-700">{selected.current_balance.toLocaleString()} SAR</span>
                </div>
              )}

              {selected.notes && (
                <div>
                  <p className="text-xs text-slate-500 mb-1">Notes</p>
                  <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3">{selected.notes}</p>
                </div>
              )}

              {selected.rejection_reason && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-xs text-red-700 font-semibold mb-1">Rejection Reason</p>
                  <p className="text-sm text-red-700">{selected.rejection_reason}</p>
                </div>
              )}

              {selected.attachment_url && (
                <a href={selected.attachment_url} target="_blank" rel="noreferrer">
                  <Button variant="outline" className="w-full">
                    <FileText className="w-4 h-4 mr-2" />
                    View Attachment
                  </Button>
                </a>
              )}

              <LoanActionsDialog loan={selected} userRole={userRole} onClose={() => setSelected(null)} />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Info({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="font-semibold text-slate-900">{value}</p>
      </div>
    </div>
  );
}