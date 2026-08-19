import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import { Edit2, Lock, CheckCircle, XCircle, Clock } from "lucide-react";
import { toast } from "sonner";

export default function LoanActionsDialog({ loan, userRole, onClose }) {
  const [mode, setMode] = useState(null); // 'edit' | 'close_request' | 'close_approve' | 'close_reject'
  const [editData, setEditData] = useState({
    current_balance: loan?.current_balance || 0,
    total_paid: loan?.total_paid || 0,
    monthly_deduction: loan?.monthly_deduction || 0,
    notes: loan?.notes || ''
  });
  const [closeReason, setCloseReason] = useState('');
  const [closeComments, setCloseComments] = useState('');
  const queryClient = useQueryClient();

  const canManage = userRole === 'admin' || userRole === 'finance_user';

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.LoanRequest.update(loan.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['loan-requests-all']);
      queryClient.invalidateQueries(['loan-requests']);
      toast.success('Loan details updated successfully');
      setMode(null);
      onClose();
    },
    onError: () => toast.error('Failed to update loan')
  });

  const closeWorkflowMutation = useMutation({
    mutationFn: async ({ action, comments }) => {
      const response = await base44.functions.invoke('loanApprovalWorkflow', {
        action,
        loanRequestId: loan.id,
        comments
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['loan-requests-all']);
      queryClient.invalidateQueries(['loan-requests']);
      toast.success('Loan closure processed successfully');
      setMode(null);
      setCloseReason('');
      setCloseComments('');
      onClose();
    },
    onError: (error) => {
      toast.error(error.response?.data?.error || 'Failed to process loan closure');
    }
  });

  if (!loan) return null;

  const handleEditSubmit = (e) => {
    e.preventDefault();
    updateMutation.mutate(editData);
  };

  const handleCloseRequest = () => {
    if (!closeReason.trim()) {
      toast.error('Please provide a reason for closing the loan');
      return;
    }
    closeWorkflowMutation.mutate({ action: 'close_loan_request', comments: closeReason });
  };

  const handleCloseApprove = () => {
    closeWorkflowMutation.mutate({ action: 'close_loan_approve', comments: closeComments });
  };

  const handleCloseReject = () => {
    if (!closeComments.trim()) {
      toast.error('Please provide a reason for rejecting the closure');
      return;
    }
    closeWorkflowMutation.mutate({ action: 'close_loan_reject', comments: closeComments });
  };

  return (
    <>
      {/* Action Buttons (shown in parent dialog footer area) */}
      {canManage && loan.status === 'disbursed' && (
        <div className="flex flex-wrap gap-2 pt-3 border-t">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setMode('edit')}
            className="border-blue-200 text-blue-700 hover:bg-blue-50"
          >
            <Edit2 className="w-4 h-4 mr-1" />
            Update Loan Details
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setMode('close_request')}
            className="border-orange-200 text-orange-700 hover:bg-orange-50"
          >
            <Lock className="w-4 h-4 mr-1" />
            Request Close
          </Button>
        </div>
      )}

      {canManage && loan.status === 'pending_closure' && (
        <div className="pt-3 border-t">
          <div className="flex items-center gap-2 mb-3">
            <Badge className="bg-orange-100 text-orange-700">
              <Clock className="w-3 h-3 mr-1" />
              Pending Closure Approval
            </Badge>
          </div>
          {loan.closure_reason && (
            <p className="text-sm text-slate-600 mb-2">
              <strong>Closure Reason:</strong> {loan.closure_reason}
            </p>
          )}
          {loan.closure_requested_by && (
            <p className="text-xs text-slate-500 mb-3">
              Requested by: {loan.closure_requested_by} on {loan.closure_request_date}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => setMode('close_approve')}
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={closeWorkflowMutation.isPending}
            >
              <CheckCircle className="w-4 h-4 mr-1" />
              Approve Closure
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMode('close_reject')}
              className="border-red-200 text-red-700 hover:bg-red-50"
              disabled={closeWorkflowMutation.isPending}
            >
              <XCircle className="w-4 h-4 mr-1" />
              Reject Closure
            </Button>
          </div>
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog open={mode === 'edit'} onOpenChange={(open) => !open && setMode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-blue-600" />
              Update Loan Details
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div>
              <Label>Current Balance (SAR)</Label>
              <Input
                type="number"
                step="0.01"
                value={editData.current_balance}
                onChange={(e) => setEditData({ ...editData, current_balance: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div>
              <Label>Total Paid (SAR)</Label>
              <Input
                type="number"
                step="0.01"
                value={editData.total_paid}
                onChange={(e) => setEditData({ ...editData, total_paid: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div>
              <Label>Monthly Deduction (SAR)</Label>
              <Input
                type="number"
                step="0.01"
                value={editData.monthly_deduction}
                onChange={(e) => setEditData({ ...editData, monthly_deduction: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea
                value={editData.notes}
                onChange={(e) => setEditData({ ...editData, notes: e.target.value })}
                rows={3}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMode(null)}>Cancel</Button>
              <Button type="submit" disabled={updateMutation.isPending} className="bg-emerald-600 hover:bg-emerald-700">
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Close Request Dialog */}
      <Dialog open={mode === 'close_request'} onOpenChange={(open) => !open && setMode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-orange-600" />
              Request Loan Closure
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              You are requesting to close this loan. This will require approval from HR Manager or Finance Dept before the loan is officially closed.
            </p>
            <div>
              <Label>Reason for Closure *</Label>
              <Textarea
                value={closeReason}
                onChange={(e) => setCloseReason(e.target.value)}
                placeholder="e.g., Employee has fully repaid the loan, early settlement, etc."
                rows={4}
                className="mt-2"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMode(null)}>Cancel</Button>
            <Button
              onClick={handleCloseRequest}
              disabled={closeWorkflowMutation.isPending}
              className="bg-orange-600 hover:bg-orange-700"
            >
              {closeWorkflowMutation.isPending ? 'Submitting...' : 'Submit Closure Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close Approve/Reject Dialog */}
      <Dialog open={mode === 'close_approve' || mode === 'close_reject'} onOpenChange={(open) => !open && setMode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {mode === 'close_approve' ? (
                <CheckCircle className="w-5 h-5 text-emerald-600" />
              ) : (
                <XCircle className="w-5 h-5 text-red-600" />
              )}
              {mode === 'close_approve' ? 'Approve Loan Closure' : 'Reject Loan Closure'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {mode === 'close_approve'
                ? 'The loan will be marked as paid off and officially closed.'
                : 'The loan will remain active as disbursed.'}
            </p>
            <div>
              <Label>{mode === 'close_approve' ? 'Comments (Optional)' : 'Rejection Reason *'}</Label>
              <Textarea
                value={closeComments}
                onChange={(e) => setCloseComments(e.target.value)}
                placeholder={mode === 'close_approve' ? 'Add any comments...' : 'Please provide a reason'}
                rows={4}
                className="mt-2"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMode(null)}>Cancel</Button>
            <Button
              onClick={mode === 'close_approve' ? handleCloseApprove : handleCloseReject}
              disabled={closeWorkflowMutation.isPending || (mode === 'close_reject' && !closeComments.trim())}
              className={mode === 'close_approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}
            >
              {closeWorkflowMutation.isPending ? 'Processing...' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}