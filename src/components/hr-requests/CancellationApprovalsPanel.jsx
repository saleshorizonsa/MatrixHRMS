import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { XCircle, CheckCircle, AlertCircle, User, Calendar } from "lucide-react";
import { format } from "date-fns";

const ENTITY_LABELS = {
  LeaveRequest: "Leave Request",
  LoanRequest: "Loan Request",
  TravelRequest: "Travel Request",
  ExpenseClaim: "Expense Claim",
  ProfileChangeRequest: "Profile Change Request",
};

export default function CancellationApprovalsPanel({ employees = [] }) {
  const queryClient = useQueryClient();
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [action, setAction] = useState(null); // 'approve' | 'reject'
  const [comments, setComments] = useState("");

  const { data: cancellationRequests = [], isLoading } = useQuery({
    queryKey: ["pending-cancellations"],
    queryFn: () => base44.entities.CancellationRequest.filter({ status: "pending" }),
  });

  const processMutation = useMutation({
    mutationFn: ({ id, action, comments }) =>
      base44.functions.invoke("cancellationApprovalWorkflow", {
        cancellation_request_id: id,
        action,
        comments,
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries(["pending-cancellations"]);
      queryClient.invalidateQueries(["emp-cancellation-requests"]);
      queryClient.invalidateQueries(["emp-leave-requests"]);
      queryClient.invalidateQueries(["emp-loan-requests"]);
      queryClient.invalidateQueries(["emp-travel-requests"]);
      toast.success(
        variables.action === "approve"
          ? "Cancellation approved — original request has been cancelled."
          : "Cancellation request rejected."
      );
      setSelectedRequest(null);
      setComments("");
    },
    onError: (err) => toast.error(err?.response?.data?.error || "Failed to process request"),
  });

  const getEmployee = (employeeId) =>
    employees.find((e) => e.id === employeeId);

  const handleConfirm = () => {
    if (action === "reject" && !comments.trim()) {
      toast.error("Rejection reason is required");
      return;
    }
    processMutation.mutate({ id: selectedRequest.id, action, comments });
  };

  if (isLoading) {
    return <div className="text-center py-8 text-slate-400">Loading cancellation requests...</div>;
  }

  if (cancellationRequests.length === 0) {
    return (
      <div className="text-center py-12 text-slate-400">
        <XCircle className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p>No pending cancellation requests</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">{cancellationRequests.length} pending cancellation request(s)</p>

      {cancellationRequests.map((cr) => {
        const emp = getEmployee(cr.employee_id);
        return (
          <Card key={cr.id} className="border border-orange-200 bg-orange-50/30">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 flex-1">
                  <div className="w-9 h-9 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                    <XCircle className="w-4 h-4 text-red-600" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-semibold text-slate-800 text-sm">
                        {emp ? `${emp.first_name} ${emp.last_name}` : cr.employee_id}
                      </span>
                      <Badge className="bg-red-100 text-red-700 border-0 text-xs">Cancellation Request</Badge>
                    </div>
                    <p className="text-sm text-slate-600 mb-1">
                      Requesting cancellation of: <strong>{ENTITY_LABELS[cr.original_request_entity_name] || cr.original_request_entity_name}</strong>
                    </p>
                    {cr.original_request_summary && (
                      <p className="text-xs text-slate-500 mb-1">Original: {cr.original_request_summary}</p>
                    )}
                    <p className="text-xs text-slate-500">
                      <span className="font-medium">Reason:</span> {cr.reason}
                    </p>
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Submitted {cr.created_date ? format(new Date(cr.created_date), "dd MMM yyyy") : "—"}
                      {cr.submitted_by && ` by ${cr.submitted_by}`}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => { setSelectedRequest(cr); setAction("reject"); setComments(""); }}
                  >
                    <AlertCircle className="w-3 h-3 mr-1" />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => { setSelectedRequest(cr); setAction("approve"); setComments(""); }}
                  >
                    <CheckCircle className="w-3 h-3 mr-1" />
                    Approve
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {/* Confirmation Dialog */}
      <Dialog open={!!selectedRequest} onOpenChange={(open) => !open && setSelectedRequest(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className={`flex items-center gap-2 ${action === "approve" ? "text-emerald-700" : "text-red-600"}`}>
              {action === "approve" ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
              {action === "approve" ? "Approve Cancellation" : "Reject Cancellation"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {action === "approve" && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
                <p className="font-medium">Approving this will:</p>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>Mark this cancellation request as <strong>approved</strong></li>
                  <li>Mark the original request as <strong>cancelled</strong></li>
                  <li>This action cannot be undone</li>
                </ul>
              </div>
            )}
            <div className="space-y-2">
              <Label>
                {action === "approve" ? "Comments (Optional)" : "Rejection Reason"}
                {action === "reject" && <span className="text-red-500 ml-1">*</span>}
              </Label>
              <Textarea
                placeholder={action === "approve" ? "Add any comments..." : "Why is this cancellation being rejected?"}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedRequest(null)}>Cancel</Button>
            <Button
              className={action === "approve" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-red-600 hover:bg-red-700 text-white"}
              onClick={handleConfirm}
              disabled={processMutation.isPending}
            >
              {processMutation.isPending ? "Processing..." : action === "approve" ? "Confirm Approval" : "Confirm Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}