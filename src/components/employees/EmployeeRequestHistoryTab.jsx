import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { FileText, Calendar, DollarSign, Plane, User, XCircle, Clock, CheckCircle, AlertCircle, Ban, ChevronDown, ChevronUp } from "lucide-react";
import { format, parseISO } from "date-fns";

const REQUEST_TYPE_CONFIG = {
  LeaveRequest: { label: "Leave Request", icon: Calendar, color: "bg-blue-100 text-blue-700" },
  LoanRequest: { label: "Loan Request", icon: DollarSign, color: "bg-purple-100 text-purple-700" },
  TravelRequest: { label: "Travel Request", icon: Plane, color: "bg-amber-100 text-amber-700" },
  ExpenseClaim: { label: "Expense Claim", icon: DollarSign, color: "bg-orange-100 text-orange-700" },
  ProfileChangeRequest: { label: "Profile Change", icon: User, color: "bg-teal-100 text-teal-700" },
  CancellationRequest: { label: "Cancellation Request", icon: XCircle, color: "bg-red-100 text-red-700" },
  AttendanceAdjustmentRequest: { label: "Attendance Adjustment", icon: Clock, color: "bg-cyan-100 text-cyan-700" },
};

const STATUS_CONFIG = {
  pending: { label: "Pending", icon: Clock, color: "bg-yellow-100 text-yellow-700" },
  approved: { label: "Approved", icon: CheckCircle, color: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "Rejected", icon: AlertCircle, color: "bg-red-100 text-red-700" },
  cancelled: { label: "Cancelled", icon: Ban, color: "bg-slate-100 text-slate-600" },
  disbursed: { label: "Disbursed", icon: CheckCircle, color: "bg-green-100 text-green-700" },
  paid_off: { label: "Paid Off", icon: CheckCircle, color: "bg-green-100 text-green-700" },
};

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || { label: status, color: "bg-slate-100 text-slate-700" };
  return <Badge className={`${cfg.color} border-0 text-xs font-medium`}>{cfg.label}</Badge>;
}

function StatusTracker({ request }) {
  const type = request._type;

  // Build steps based on request type and its approval fields
  const steps = [];

  // Step 1: Submitted
  steps.push({
    label: "Submitted",
    date: request.created_date ? format(new Date(request.created_date), "dd MMM yyyy") : null,
    by: null,
    status: "done",
  });

  // LeaveRequest: manager → hr
  if (type === "LeaveRequest") {
    const managerStatus = request.manager_status || (request.current_approver_role === 'manager' ? 'pending' : null);
    steps.push({
      label: "Manager Review",
      date: request.manager_approval_date || null,
      by: request.manager_approved_by || null,
      status: managerStatus === "approved" ? "done" : managerStatus === "rejected" ? "rejected" : "pending",
      comment: request.manager_comments,
    });
    const hrStatus = request.hr_status || null;
    steps.push({
      label: "HR Review",
      date: request.hr_approval_date || null,
      by: request.hr_approved_by || null,
      status: hrStatus === "approved" ? "done" : hrStatus === "rejected" ? "rejected" : managerStatus === "approved" ? "pending" : "waiting",
      comment: request.hr_comments,
    });
  }

  // LoanRequest, TravelRequest, ExpenseClaim: single approver
  if (["LoanRequest", "TravelRequest", "ExpenseClaim"].includes(type)) {
    steps.push({
      label: "Manager Approval",
      date: request.approval_date || null,
      by: request.approved_by || null,
      status: request.status === "approved" || request.status === "disbursed" || request.status === "paid_off" ? "done"
        : request.status === "rejected" ? "rejected"
        : "pending",
      comment: request.rejection_reason,
    });
  }

  // ProfileChangeRequest: single approval
  if (type === "ProfileChangeRequest") {
    steps.push({
      label: "HR Approval",
      date: request.approval_date || null,
      by: request.approved_by || null,
      status: request.status === "approved" ? "done" : request.status === "rejected" ? "rejected" : "pending",
    });
  }

  // CancellationRequest
  if (type === "CancellationRequest") {
    steps.push({
      label: "HR Review",
      date: request.approval_date || null,
      by: request.approved_by || null,
      status: request.status === "approved" ? "done" : request.status === "rejected" ? "rejected" : "pending",
      comment: request.approval_comments,
    });
  }

  // AttendanceAdjustmentRequest: single manager approval
  if (type === "AttendanceAdjustmentRequest") {
    steps.push({
      label: "Manager Review",
      date: request.review_date || null,
      by: request.reviewed_by || null,
      status: request.status === "approved" ? "done" : request.status === "rejected" ? "rejected" : "pending",
      comment: request.review_comments,
    });
  }

  // Final outcome if fully resolved
  const finalStatus = request.status;
  if (["approved", "disbursed", "paid_off"].includes(finalStatus) && steps.length > 1) {
    steps.push({ label: "Completed", date: null, by: null, status: "done" });
  } else if (finalStatus === "rejected") {
    steps.push({ label: "Rejected", date: null, by: null, status: "rejected", comment: request.rejection_reason });
  } else if (finalStatus === "cancelled") {
    steps.push({ label: "Cancelled", date: null, by: null, status: "rejected" });
  }

  return (
    <div className="mt-3 pt-3 border-t border-slate-100">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Approval Status</p>
      <div className="flex items-start gap-0">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const isDone = step.status === "done";
          const isRejected = step.status === "rejected";
          const isWaiting = step.status === "waiting";
          const isPending = step.status === "pending";

          return (
            <div key={idx} className="flex items-start flex-1">
              <div className="flex flex-col items-center">
                {/* Circle */}
                <div className={`w-7 h-7 rounded-full flex items-center justify-center border-2 shrink-0 ${
                  isDone ? "bg-emerald-500 border-emerald-500" :
                  isRejected ? "bg-red-500 border-red-500" :
                  isPending ? "bg-amber-400 border-amber-400" :
                  "bg-slate-100 border-slate-300"
                }`}>
                  {isDone && <CheckCircle className="w-4 h-4 text-white" />}
                  {isRejected && <XCircle className="w-4 h-4 text-white" />}
                  {isPending && <Clock className="w-4 h-4 text-white" />}
                  {isWaiting && <div className="w-2 h-2 rounded-full bg-slate-400" />}
                </div>
                {/* Label below circle */}
                <p className={`text-center text-xs mt-1 font-medium leading-tight ${
                  isDone ? "text-emerald-700" :
                  isRejected ? "text-red-600" :
                  isPending ? "text-amber-700" :
                  "text-slate-400"
                }`} style={{ maxWidth: 72 }}>
                  {step.label}
                </p>
                {step.date && <p className="text-center text-xs text-slate-400 leading-tight mt-0.5">{step.date}</p>}
                {step.by && <p className="text-center text-xs text-slate-400 leading-tight truncate" style={{ maxWidth: 72 }}>{step.by.split("@")[0]}</p>}
                {step.comment && isRejected && (
                  <p className="text-center text-xs text-red-500 leading-tight mt-0.5 italic" style={{ maxWidth: 80 }}>"{step.comment}"</p>
                )}
              </div>
              {/* Connector line */}
              {!isLast && (
                <div className={`h-0.5 flex-1 mt-3.5 mx-1 ${
                  isDone ? "bg-emerald-400" : "bg-slate-200"
                }`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RequestSummary({ request, type }) {
  if (type === "LeaveRequest") {
    return <span>{request.leave_type?.replace("_", " ")} · {request.total_days} days · {request.start_date} → {request.end_date}</span>;
  }
  if (type === "LoanRequest") {
    return <span>{request.loan_type?.replace("_", " ")} · SAR {request.amount_requested?.toLocaleString()}</span>;
  }
  if (type === "TravelRequest") {
    return <span>{request.destination} · {request.departure_date} → {request.return_date}</span>;
  }
  if (type === "ExpenseClaim") {
    return <span>{request.expense_type?.replace("_", " ")} · SAR {request.amount?.toLocaleString()}</span>;
  }
  if (type === "ProfileChangeRequest") {
    return <span>{request.change_type?.replace("_", " ")} · {request.field_to_change}</span>;
  }
  if (type === "CancellationRequest") {
    return <span>Cancelling {request.original_request_entity_name?.replace("Request", " Request")} · {request.reason}</span>;
  }
  if (type === "AttendanceAdjustmentRequest") {
    const parts = [];
    parts.push(format(parseISO(request.date), "dd MMM yyyy"));
    if (request.requested_overtime_hours > 0) parts.push(`Overtime: ${request.requested_overtime_hours}h`);
    if (request.requested_status && request.requested_status !== "present") parts.push(`Status: ${request.requested_status.replace("_", " ")}`);
    if (request.requested_clock_in || request.requested_clock_out) parts.push(`${(request.requested_clock_in || "—").slice(0,5)} → ${(request.requested_clock_out || "—").slice(0,5)}`);
    return <span>{parts.join(" · ")}</span>;
  }
  return null;
}

export default function EmployeeRequestHistoryTab({ employeeId }) {
  const queryClient = useQueryClient();
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cancelDialog, setCancelDialog] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [currentUser, setCurrentUser] = useState(null);
  const [expandedTracker, setExpandedTracker] = useState(null);

  useQuery({
    queryKey: ["current-user-req-history"],
    queryFn: async () => {
      const u = await base44.auth.me();
      setCurrentUser(u);
      return u;
    }
  });

  const { data: leaveRequests = [] } = useQuery({
    queryKey: ["emp-leave-requests", employeeId],
    queryFn: () => base44.entities.LeaveRequest.filter({ employee_id: employeeId }),
    enabled: !!employeeId,
  });

  const { data: loanRequests = [] } = useQuery({
    queryKey: ["emp-loan-requests", employeeId],
    queryFn: () => base44.entities.LoanRequest.filter({ employee_id: employeeId }),
    enabled: !!employeeId,
  });

  const { data: travelRequests = [] } = useQuery({
    queryKey: ["emp-travel-requests", employeeId],
    queryFn: () => base44.entities.TravelRequest.filter({ employee_id: employeeId }),
    enabled: !!employeeId,
  });

  const { data: expenseClaims = [] } = useQuery({
    queryKey: ["emp-expense-claims", employeeId],
    queryFn: () => base44.entities.ExpenseClaim.filter({ employee_id: employeeId }),
    enabled: !!employeeId,
  });

  const { data: profileChanges = [] } = useQuery({
    queryKey: ["emp-profile-changes", employeeId],
    queryFn: () => base44.entities.ProfileChangeRequest.filter({ employee_id: employeeId }),
    enabled: !!employeeId,
  });

  const { data: cancellationRequests = [] } = useQuery({
    queryKey: ["emp-cancellation-requests", employeeId],
    queryFn: () => base44.entities.CancellationRequest.filter({ employee_id: employeeId }),
    enabled: !!employeeId,
  });

  const { data: adjustmentRequests = [] } = useQuery({
    queryKey: ["emp-adjustment-requests", employeeId],
    queryFn: () => base44.entities.AttendanceAdjustmentRequest.filter({ employee_id: employeeId }),
    enabled: !!employeeId,
  });

  const submitCancellationMutation = useMutation({
    mutationFn: (data) => base44.entities.CancellationRequest.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(["emp-cancellation-requests", employeeId]);
      setCancelDialog(null);
      setCancelReason("");
      toast.success("Cancellation request submitted successfully");
    },
    onError: () => toast.error("Failed to submit cancellation request"),
  });

  const allRequests = [
    ...leaveRequests.map(r => ({ ...r, _type: "LeaveRequest" })),
    ...loanRequests.map(r => ({ ...r, _type: "LoanRequest" })),
    ...travelRequests.map(r => ({ ...r, _type: "TravelRequest" })),
    ...expenseClaims.map(r => ({ ...r, _type: "ExpenseClaim" })),
    ...profileChanges.map(r => ({ ...r, _type: "ProfileChangeRequest" })),
    ...cancellationRequests.map(r => ({ ...r, _type: "CancellationRequest" })),
    ...adjustmentRequests.map(r => ({ ...r, _type: "AttendanceAdjustmentRequest" })),
  ].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));

  const filtered = allRequests.filter(r => {
    if (typeFilter !== "all" && r._type !== typeFilter) return false;
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    return true;
  });

  const canCancel = (request) => {
    if (request._type === "CancellationRequest") return false;
    if (request._type === "AttendanceAdjustmentRequest") return false;
    const cancelledStatuses = ["cancelled", "rejected", "paid_off", "disbursed"];
    if (cancelledStatuses.includes(request.status)) return false;
    // Check if there's already a pending cancellation for this request
    const alreadyPending = cancellationRequests.some(
      cr => cr.original_request_id === request.id && cr.status === "pending"
    );
    return !alreadyPending;
  };

  const handleCancelRequest = () => {
    if (!cancelReason.trim()) {
      toast.error("Please provide a reason for cancellation");
      return;
    }
    submitCancellationMutation.mutate({
      employee_id: employeeId,
      original_request_id: cancelDialog.requestId,
      original_request_entity_name: cancelDialog.entityName,
      reason: cancelReason,
      submitted_by: currentUser?.email,
      original_request_summary: cancelDialog.summary,
    });
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {Object.entries(REQUEST_TYPE_CONFIG).map(([key, cfg]) => (
              <SelectItem key={key} value={key}>{cfg.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>

        <span className="text-sm text-slate-500 self-center">{filtered.length} records</span>
      </div>

      {/* Request List */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-400">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>No requests found</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((request) => {
            const typeCfg = REQUEST_TYPE_CONFIG[request._type] || {};
            const Icon = typeCfg.icon || FileText;
            return (
              <Card key={`${request._type}-${request.id}`} className="border border-slate-200 hover:shadow-sm transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${typeCfg.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-medium text-slate-800 text-sm">{typeCfg.label}</span>
                          <StatusBadge status={request.status} />
                          {request._type === "CancellationRequest" && (
                            <Badge className="bg-red-50 text-red-600 border-red-200 text-xs">Cancellation</Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mb-1">
                          <RequestSummary request={request} type={request._type} />
                        </p>
                        {request.reason && request._type !== "CancellationRequest" && (
                          <p className="text-xs text-slate-400">Reason: {request.reason}</p>
                        )}
                        {request.rejection_reason && (
                          <p className="text-xs text-red-500 mt-1">Rejected: {request.rejection_reason}</p>
                        )}
                        {request.approved_by && (
                          <p className="text-xs text-emerald-600 mt-1">
                            {request.status === "approved" ? "Approved" : "Processed"} by {request.approved_by}
                            {request.approval_date && ` on ${request.approval_date}`}
                          </p>
                        )}
                        <p className="text-xs text-slate-400 mt-1">
                          Submitted {request.created_date ? format(new Date(request.created_date), "dd MMM yyyy") : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs text-slate-600"
                        onClick={() => setExpandedTracker(expandedTracker === `${request._type}-${request.id}` ? null : `${request._type}-${request.id}`)}
                      >
                        {expandedTracker === `${request._type}-${request.id}` ? <ChevronUp className="w-3 h-3 mr-1" /> : <ChevronDown className="w-3 h-3 mr-1" />}
                        Track Status
                      </Button>
                      {canCancel(request) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="shrink-0 text-red-600 border-red-200 hover:bg-red-50 text-xs"
                          onClick={() => {
                            const typeCfgSummary = REQUEST_TYPE_CONFIG[request._type]?.label || request._type;
                            setCancelDialog({
                              requestId: request.id,
                              entityName: request._type,
                              summary: `${typeCfgSummary} - ${request.status}`,
                            });
                            setCancelReason("");
                          }}
                        >
                          <XCircle className="w-3 h-3 mr-1" />
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                  {expandedTracker === `${request._type}-${request.id}` && (
                    <StatusTracker request={request} />
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Cancellation Dialog */}
      <Dialog open={!!cancelDialog} onOpenChange={(open) => !open && setCancelDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <XCircle className="w-5 h-5" />
              Request Cancellation
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
              <p className="font-medium mb-1">Important Notice</p>
              <p>A formal cancellation request will be submitted for HR review and approval. The original request will remain active until this cancellation is approved.</p>
            </div>
            <div className="space-y-2">
              <Label>Cancellation Reason <span className="text-red-500">*</span></Label>
              <Textarea
                placeholder="Please provide a detailed reason for cancelling this request..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialog(null)}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleCancelRequest}
              disabled={submitCancellationMutation.isPending || !cancelReason.trim()}
            >
              {submitCancellationMutation.isPending ? "Submitting..." : "Submit Cancellation Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}