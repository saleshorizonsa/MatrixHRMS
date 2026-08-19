import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import {
  ClipboardEdit, CheckCircle2, XCircle, Clock, User, Calendar,
  AlertTriangle, Plus, ChevronDown, ChevronUp, TrendingUp
} from "lucide-react";

const STATUS_OPTIONS = [
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
  { value: "late", label: "Late" },
  { value: "half_day", label: "Half Day" },
  { value: "on_leave", label: "On Leave" },
  { value: "forgot_punch_out", label: "Forgot Punch Out" },
];

const STATUS_COLORS = {
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700",
};

function NewAdjustmentForm({ employees, attendances, onClose, onSubmitted }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    employee_id: "",
    date: format(new Date(), "yyyy-MM-dd"),
    requested_clock_in: "",
    requested_clock_out: "",
    requested_status: "present",
    requested_overtime_hours: 0,
    reason: "",
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  // Find existing attendance for selected employee+date
  const existingAtt = attendances.find(
    a => a.employee_id === form.employee_id && a.date === form.date
  );

  const submitMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      return base44.entities.AttendanceAdjustmentRequest.create({
        ...data,
        attendance_id: existingAtt?.id || null,
        original_clock_in: existingAtt?.clock_in || null,
        original_clock_out: existingAtt?.clock_out || null,
        original_status: existingAtt?.status || null,
        original_overtime_hours: existingAtt?.overtime_hours || 0,
        submitted_by: user.email,
        status: "pending",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(["adjustment-requests"]);
      toast.success("Adjustment request submitted successfully");
      onSubmitted?.();
      onClose?.();
    },
    onError: (e) => toast.error(e.message),
  });

  const handleSubmit = () => {
    if (!form.employee_id || !form.date || !form.reason) {
      toast.error("Employee, date and reason are required");
      return;
    }
    submitMutation.mutate(form);
  };

  return (
    <Card className="border border-blue-200 bg-blue-50/30">
      <CardHeader className="pb-3">
        <CardTitle className="text-base text-blue-800 flex items-center gap-2">
          <ClipboardEdit className="w-4 h-4" /> New Adjustment Request
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Employee *</Label>
            <Select value={form.employee_id} onValueChange={v => set("employee_id", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select employee..." />
              </SelectTrigger>
              <SelectContent>
                {employees.map(e => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.first_name} {e.last_name} ({e.employee_id})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Date *</Label>
            <input
              type="date"
              value={form.date}
              onChange={e => set("date", e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            />
          </div>
        </div>

        {existingAtt && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm">
            <p className="font-medium text-amber-800 mb-1 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Existing Record Found
            </p>
            <p className="text-amber-700">
              Status: <strong>{existingAtt.status}</strong> &nbsp;|&nbsp;
              Clock In: <strong>{existingAtt.clock_in || "—"}</strong> &nbsp;|&nbsp;
              Clock Out: <strong>{existingAtt.clock_out || "—"}</strong>
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label>New Clock In (HH:MM)</Label>
            <input
              type="time"
              value={form.requested_clock_in}
              onChange={e => set("requested_clock_in", e.target.value + ":00")}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label>New Clock Out (HH:MM)</Label>
            <input
              type="time"
              value={form.requested_clock_out.slice(0, 5)}
              onChange={e => set("requested_clock_out", e.target.value + ":00")}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label>New Status</Label>
            <Select value={form.requested_status} onValueChange={v => set("requested_status", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(o => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Overtime Hours</Label>
            <input
              type="number"
              min="0"
              max="24"
              step="0.5"
              value={form.requested_overtime_hours}
              onChange={e => set("requested_overtime_hours", parseFloat(e.target.value) || 0)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              placeholder="0"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Reason for Adjustment *</Label>
          <textarea
            value={form.reason}
            onChange={e => set("reason", e.target.value)}
            placeholder="Please provide a detailed reason for this adjustment..."
            rows={3}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            disabled={submitMutation.isPending}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {submitMutation.isPending ? "Submitting..." : "Submit Request"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ReviewDialog({ request, employees, onClose }) {
  const queryClient = useQueryClient();
  const [comments, setComments] = useState("");

  const emp = employees.find(e => e.id === request.employee_id);

  const reviewMutation = useMutation({
    mutationFn: ({ action }) =>
      base44.functions.invoke("processAttendanceAdjustment", {
        requestId: request.id,
        action,
        reviewComments: comments,
      }),
    onSuccess: (_, { action }) => {
      queryClient.invalidateQueries(["adjustment-requests"]);
      queryClient.invalidateQueries(["attendances-all"]);
      queryClient.invalidateQueries(["attendances"]);
      toast.success(`Request ${action === "approve" ? "approved" : "rejected"} successfully`);
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4">
        <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
          <ClipboardEdit className="w-5 h-5" /> Review Adjustment Request
        </h3>

        <div className="space-y-2 text-sm">
          <div className="flex gap-2">
            <User className="w-4 h-4 text-slate-400 mt-0.5" />
            <span className="text-slate-600">Employee:</span>
            <strong>{emp?.first_name} {emp?.last_name} ({emp?.employee_id})</strong>
          </div>
          <div className="flex gap-2">
            <Calendar className="w-4 h-4 text-slate-400 mt-0.5" />
            <span className="text-slate-600">Date:</span>
            <strong>{format(parseISO(request.date), "dd MMM yyyy")}</strong>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="p-3 bg-slate-50 rounded-lg">
            <p className="text-xs text-slate-500 mb-1 font-medium uppercase">Original</p>
            <p>Status: <strong>{request.original_status || "—"}</strong></p>
            <p>In: <strong>{request.original_clock_in || "—"}</strong></p>
            <p>Out: <strong>{request.original_clock_out || "—"}</strong></p>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg">
            <p className="text-xs text-blue-600 mb-1 font-medium uppercase">Requested</p>
            <p>Status: <strong>{request.requested_status || "—"}</strong></p>
            <p>In: <strong>{request.requested_clock_in || "—"}</strong></p>
            <p>Out: <strong>{request.requested_clock_out || "—"}</strong></p>
            <p>Overtime: <strong>{request.requested_overtime_hours ? `${request.requested_overtime_hours}h` : "—"}</strong></p>
          </div>
        </div>

        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm">
          <p className="font-medium text-amber-800 mb-1">Reason</p>
          <p className="text-amber-700">{request.reason}</p>
        </div>

        <div className="space-y-1.5">
          <Label>Review Comments (optional)</Label>
          <textarea
            value={comments}
            onChange={e => setComments(e.target.value)}
            placeholder="Add your comments..."
            rows={2}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
          />
        </div>

        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => reviewMutation.mutate({ action: "reject" })}
            disabled={reviewMutation.isPending}
            variant="outline"
            className="border-red-200 text-red-600 hover:bg-red-50"
          >
            <XCircle className="w-4 h-4 mr-1.5" /> Reject
          </Button>
          <Button
            onClick={() => reviewMutation.mutate({ action: "approve" })}
            disabled={reviewMutation.isPending}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            <CheckCircle2 className="w-4 h-4 mr-1.5" /> Approve
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function AttendanceAdjustmentPanel({ currentUser }) {
  const [showForm, setShowForm] = useState(false);
  const [reviewRequest, setReviewRequest] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const { data: employees = [] } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list(),
  });

  const { data: attendances = [] } = useQuery({
    queryKey: ["attendances-all"],
    queryFn: () => base44.entities.Attendance.list("-date", 2000),
  });

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["adjustment-requests"],
    queryFn: () => base44.entities.AttendanceAdjustmentRequest.list("-created_date", 200),
  });

  const isManager = currentUser?.role === "admin" || currentUser?.role === "manager";
  const pending = requests.filter(r => r.status === "pending");
  const displayed = showAll ? requests : requests.slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <ClipboardEdit className="w-5 h-5 text-blue-600" />
            Attendance Adjustment Requests
          </h2>
          {pending.length > 0 && (
            <p className="text-sm text-amber-600 mt-0.5">
              {pending.length} pending request{pending.length > 1 ? "s" : ""} awaiting approval
            </p>
          )}
        </div>
        <Button
          onClick={() => setShowForm(v => !v)}
          className="bg-blue-600 hover:bg-blue-700"
          size="sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          New Adjustment
        </Button>
      </div>

      {showForm && (
        <NewAdjustmentForm
          employees={employees}
          attendances={attendances}
          onClose={() => setShowForm(false)}
          onSubmitted={() => setShowForm(false)}
        />
      )}

      {/* Requests list */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b">
          <CardTitle className="text-base text-slate-800">All Requests</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : requests.length === 0 ? (
            <div className="py-14 text-center text-slate-400">
              <ClipboardEdit className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>No adjustment requests yet</p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {displayed.map(r => {
                  const emp = employees.find(e => e.id === r.employee_id);
                  return (
                    <div key={r.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50 transition-colors">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-medium text-slate-800 text-sm">
                            {emp?.first_name} {emp?.last_name}
                          </span>
                          <span className="text-xs text-slate-400">({emp?.employee_id})</span>
                          <Badge className={`${STATUS_COLORS[r.status]} border-0 text-xs capitalize`}>
                            {r.status}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {r.date ? format(parseISO(r.date), "dd MMM yyyy") : "—"}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {r.requested_clock_in || "—"} → {r.requested_clock_out || "—"}
                          </span>
                          {r.requested_overtime_hours > 0 && (
                            <span className="flex items-center gap-1 text-purple-600 font-medium">
                              <TrendingUp className="w-3 h-3" />
                              OT: {r.requested_overtime_hours}h
                            </span>
                          )}
                          <span className="italic truncate max-w-xs">{r.reason}</span>
                        </div>
                        {r.status !== "pending" && r.reviewed_by && (
                          <p className="text-xs text-slate-400 mt-1">
                            {r.status === "approved" ? "Approved" : "Rejected"} by {r.reviewed_by} on {r.review_date}
                            {r.review_comments ? ` — "${r.review_comments}"` : ""}
                          </p>
                        )}
                      </div>
                      {isManager && r.status === "pending" && (
                        <Button
                          size="sm"
                          onClick={() => setReviewRequest(r)}
                          className="bg-blue-600 hover:bg-blue-700 shrink-0"
                        >
                          Review
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
              {requests.length > 10 && (
                <div className="p-4 text-center border-t">
                  <Button variant="ghost" size="sm" onClick={() => setShowAll(v => !v)}>
                    {showAll ? (
                      <><ChevronUp className="w-4 h-4 mr-1" /> Show Less</>
                    ) : (
                      <><ChevronDown className="w-4 h-4 mr-1" /> Show All ({requests.length})</>
                    )}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {reviewRequest && (
        <ReviewDialog
          request={reviewRequest}
          employees={employees}
          onClose={() => setReviewRequest(null)}
        />
      )}
    </div>
  );
}