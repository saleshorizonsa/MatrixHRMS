import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { CheckCircle2, XCircle, Clock, FileText, Download } from "lucide-react";
import { toast } from "sonner";

export default function SettlementApprovalsPanel({ userRole }) {
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showDialog, setShowDialog] = useState(false);
  const [comments, setComments] = useState("");
  const [action, setAction] = useState("");
  const queryClient = useQueryClient();

  const { data: requests, isLoading } = useQuery({
    queryKey: ['settlementRequests', userRole],
    queryFn: async () => {
      const allRequests = await base44.entities.VacationSettlementRequest.list('-created_date');
      
      // Filter based on user role
      if (userRole === 'hr_supervisor') {
        return allRequests.filter(r => r.status === 'pending_supervisor');
      } else if (userRole === 'hr_manager') {
        return allRequests.filter(r => r.status === 'pending_manager');
      }
      
      // For admin or HR, show all
      return allRequests;
    },
    initialData: []
  });

  const approveMutation = useMutation({
    mutationFn: async ({ request_id, approver_role, action, comments }) => {
      const response = await base44.functions.invoke('approveSettlementRequest', {
        request_id,
        approver_role,
        action,
        comments
      });
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries(['settlementRequests']);
      toast.success(data.message || 'Action completed successfully');
      setShowDialog(false);
      setSelectedRequest(null);
      setComments("");
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to process request');
    }
  });

  const handleAction = (request, actionType) => {
    setSelectedRequest(request);
    setAction(actionType);
    setShowDialog(true);
  };

  const confirmAction = () => {
    const approver_role = userRole === 'hr_supervisor' ? 'supervisor' : 'manager';
    approveMutation.mutate({
      request_id: selectedRequest.id,
      approver_role,
      action,
      comments
    });
  };

  const getStatusBadge = (status) => {
    const variants = {
      pending_supervisor: { label: "Pending Supervisor", color: "bg-yellow-100 text-yellow-800" },
      pending_manager: { label: "Pending Manager", color: "bg-blue-100 text-blue-800" },
      approved: { label: "Approved", color: "bg-green-100 text-green-800" },
      rejected: { label: "Rejected", color: "bg-red-100 text-red-800" }
    };
    const variant = variants[status] || variants.pending_supervisor;
    return <Badge className={variant.color}>{variant.label}</Badge>;
  };

  if (isLoading) {
    return <div className="text-center py-8">Loading settlement requests...</div>;
  }

  if (!requests || requests.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Clock className="w-12 h-12 mx-auto text-gray-400 mb-4" />
          <p className="text-gray-600">No pending settlement requests</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-4">
        {requests.map((request) => (
          <Card key={request.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-lg">
                    {request.calculation_result?.employee_name || 'Employee'}
                  </CardTitle>
                  <p className="text-sm text-gray-500 mt-1">
                    {request.settlement_type === 'unused' ? 'Unused Vacation Payout' : 
                     request.settlement_type === 'advance' ? 'Vacation Advance' : 
                     'End of Service Benefit'}
                  </p>
                </div>
                {getStatusBadge(request.status)}
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <p className="text-sm text-gray-600">Settlement Amount</p>
                  <p className="text-lg font-semibold text-emerald-600">
                    {request.calculation_result?.settlement_amount} SAR
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Requested By</p>
                  <p className="text-sm font-medium">{request.requested_by}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Days</p>
                  <p className="text-sm font-medium">
                    {request.vacation_days || request.calculation_result?.settlement_days || 'N/A'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Requested On</p>
                  <p className="text-sm font-medium">
                    {new Date(request.created_date).toLocaleDateString()}
                  </p>
                </div>
              </div>

              {request.status === 'approved' && request.pdf_url && (
                <div className="mb-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(request.pdf_url, '_blank')}
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download PDF
                  </Button>
                </div>
              )}

              {request.supervisor_approved_by && (
                <div className="mb-4 p-3 bg-blue-50 rounded-lg">
                  <p className="text-sm font-medium text-blue-900">Supervisor Approval</p>
                  <p className="text-xs text-blue-700">
                    Approved by {request.supervisor_approved_by} on {new Date(request.supervisor_approval_date).toLocaleDateString()}
                  </p>
                  {request.supervisor_comments && (
                    <p className="text-xs text-blue-600 mt-1">"{request.supervisor_comments}"</p>
                  )}
                </div>
              )}

              {request.status === 'rejected' && (
                <div className="mb-4 p-3 bg-red-50 rounded-lg">
                  <p className="text-sm font-medium text-red-900">Rejected</p>
                  <p className="text-xs text-red-700">
                    By {request.rejected_by} on {new Date(request.rejection_date).toLocaleDateString()}
                  </p>
                  {request.rejection_reason && (
                    <p className="text-xs text-red-600 mt-1">"{request.rejection_reason}"</p>
                  )}
                </div>
              )}

              {((userRole === 'hr_supervisor' && request.status === 'pending_supervisor') ||
                (userRole === 'hr_manager' && request.status === 'pending_manager')) && (
                <div className="flex gap-2 mt-4">
                  <Button
                    onClick={() => handleAction(request, 'approve')}
                    className="bg-emerald-600 hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Approve
                  </Button>
                  <Button
                    onClick={() => handleAction(request, 'reject')}
                    variant="destructive"
                  >
                    <XCircle className="w-4 h-4 mr-2" />
                    Reject
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action === 'approve' ? 'Approve Settlement Request' : 'Reject Settlement Request'}
            </DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-gray-600 mb-4">
              {action === 'approve' 
                ? 'Are you sure you want to approve this settlement request?' 
                : 'Please provide a reason for rejection:'}
            </p>
            <Textarea
              placeholder="Add comments (optional)"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={confirmAction}
              className={action === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
              variant={action === 'reject' ? 'destructive' : 'default'}
            >
              {action === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}