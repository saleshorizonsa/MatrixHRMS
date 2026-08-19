import React, { useState } from 'react';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Calendar, Plus, Clock, XCircle, PlaneLanding } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import LeaveRequestForm from "../leave/LeaveRequestForm";
import { toast } from "sonner";
import { format, differenceInCalendarDays } from "date-fns";

export default function LeaveRequestsESS({ employee, leaveRequests, leaveBalances }) {
  const [showForm, setShowForm] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [showReturnDialog, setShowReturnDialog] = useState(false);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnDate, setReturnDate] = useState('');
  const [returnComments, setReturnComments] = useState('');
  const queryClient = useQueryClient();

  const createLeaveMutation = useMutation({
    mutationFn: (data) => base44.entities.LeaveRequest.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['my-leaves']);
      setShowForm(false);
      toast.success('Leave request submitted successfully');
    },
    onError: () => toast.error('Failed to submit leave request')
  });

  const requestCancellationMutation = useMutation({
    mutationFn: async ({ leaveRequest, reason }) => {
      await base44.entities.CancellationRequest.create({
        employee_id: leaveRequest.employee_id,
        original_request_id: leaveRequest.id,
        original_request_entity_name: 'LeaveRequest',
        reason: reason,
        submitted_by: employee?.email || '',
        original_request_summary: `${leaveRequest.leave_type} leave from ${leaveRequest.start_date} to ${leaveRequest.end_date} (${leaveRequest.total_days} days)`
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['my-leaves']);
      queryClient.invalidateQueries(['cancellation-requests']);
      setShowCancelDialog(false);
      setCancelTarget(null);
      setCancelReason('');
      toast.success('Cancellation request submitted. HR will review and process it.');
    },
    onError: () => toast.error('Failed to submit cancellation request')
  });

  const requestReturnMutation = useMutation({
    mutationFn: async ({ leaveRequest, actualReturnDate, comments }) => {
      const startDate = new Date(leaveRequest.start_date);
      const returnDateObj = new Date(actualReturnDate);
      const daysTaken = differenceInCalendarDays(returnDateObj, startDate) + 1;
      const daysSaved = Math.max(0, leaveRequest.total_days - daysTaken);
      await base44.entities.VacationReturnRequest.create({
        employee_id: leaveRequest.employee_id,
        leave_request_id: leaveRequest.id,
        leave_type: leaveRequest.leave_type,
        original_start_date: leaveRequest.start_date,
        original_end_date: leaveRequest.end_date,
        actual_return_date: actualReturnDate,
        days_taken: daysTaken,
        days_saved: daysSaved,
        comments: comments || '',
        submitted_by: employee?.email || ''
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['my-leaves']);
      queryClient.invalidateQueries(['vacation-return-requests']);
      setShowReturnDialog(false);
      setReturnTarget(null);
      setReturnDate('');
      setReturnComments('');
      toast.success('Return from vacation submitted. HR will review and adjust your balance.');
    },
    onError: () => toast.error('Failed to submit return request')
  });

  const handleReturnClick = (leave) => {
    setReturnTarget(leave);
    setReturnDate(format(new Date(), 'yyyy-MM-dd'));
    setReturnComments('');
    setShowReturnDialog(true);
  };

  const handleReturnConfirm = () => {
    if (returnTarget && returnDate) {
      requestReturnMutation.mutate({
        leaveRequest: returnTarget,
        actualReturnDate: returnDate,
        comments: returnComments.trim()
      });
    }
  };

  const isLeaveActive = (leave) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(leave.start_date);
    start.setHours(0, 0, 0, 0);
    return leave.status === 'approved' && today >= start;
  };

  const handleCancelClick = (leave) => {
    setCancelTarget(leave);
    setCancelReason('');
    setShowCancelDialog(true);
  };

  const handleCancelConfirm = () => {
    if (cancelTarget && cancelReason.trim()) {
      requestCancellationMutation.mutate({ leaveRequest: cancelTarget, reason: cancelReason.trim() });
    }
  };

  const statusColors = {
    pending: 'bg-amber-100 text-amber-700',
    approved: 'bg-emerald-100 text-emerald-700',
    rejected: 'bg-red-100 text-red-700',
    cancelled: 'bg-slate-100 text-slate-700',
    reversed: 'bg-slate-200 text-slate-700'
  };

  return (
    <div className="space-y-6">
      {/* Leave Balances */}
      <div className="grid md:grid-cols-3 gap-4">
        {leaveBalances.map(balance => (
          <Card key={balance.id} className="border-blue-200">
            <CardContent className="p-4">
              <h4 className="text-sm font-medium text-slate-600 mb-2 capitalize">
                {balance.leave_type.replace(/_/g, ' ')}
              </h4>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-blue-600">{balance.remaining}</span>
                <span className="text-sm text-slate-500 mb-1">/ {balance.total_entitled} days</span>
              </div>
              <p className="text-xs text-slate-500 mt-2">
                Used: {balance.used} • Pending: {balance.pending}
              </p>
            </CardContent>
          </Card>
        ))}
        {leaveBalances.length === 0 && (
          <Card className="border-slate-200 col-span-3">
            <CardContent className="p-8 text-center">
              <p className="text-slate-500">No leave balance information available</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Request Button */}
      <div className="flex justify-end">
        <Button onClick={() => setShowForm(true)} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" />
          Request Leave
        </Button>
      </div>

      {/* Leave Requests */}
      <Card className="border-0 shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            My Leave Requests ({leaveRequests.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {leaveRequests.length === 0 ? (
            <div className="text-center py-12">
              <Calendar className="w-16 h-16 mx-auto mb-4 text-slate-300" />
              <p className="text-slate-500">No leave requests yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {leaveRequests.map(leave => (
                <Card key={leave.id} className="border border-slate-200">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h4 className="font-semibold text-slate-900 capitalize">
                          {leave.leave_type.replace(/_/g, ' ')}
                        </h4>
                        <p className="text-sm text-slate-600">{leave.reason}</p>
                      </div>
                      <Badge className={statusColors[leave.status]}>
                        {leave.status}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-sm mt-3">
                      <div>
                        <span className="text-slate-500">Start Date</span>
                        <p className="font-medium">{format(new Date(leave.start_date), 'MMM dd, yyyy')}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">End Date</span>
                        <p className="font-medium">{format(new Date(leave.end_date), 'MMM dd, yyyy')}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">Duration</span>
                        <p className="font-medium">{leave.total_days} days</p>
                      </div>
                    </div>
                    {leave.rejection_reason && (
                      <div className="mt-3 p-2 bg-red-50 rounded text-sm text-red-700">
                        <strong>Rejection:</strong> {leave.rejection_reason}
                      </div>
                    )}
                    {leave.reversal_reason && (
                      <div className="mt-3 p-2 bg-slate-50 rounded text-sm text-slate-700">
                        <strong>Reversed:</strong> {leave.reversal_reason}
                      </div>
                    )}
                    {leave.status === 'approved' && (
                      <div className="mt-3 flex justify-end gap-2">
                        {isLeaveActive(leave) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleReturnClick(leave)}
                            className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                          >
                            <PlaneLanding className="w-4 h-4 mr-2" />
                            Return from Vacation
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleCancelClick(leave)}
                          className="text-amber-700 border-amber-300 hover:bg-amber-50"
                        >
                          <XCircle className="w-4 h-4 mr-2" />
                          Request Cancellation
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Leave Request Form */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Request Leave</DialogTitle>
          </DialogHeader>
          <LeaveRequestForm
            employee={employee}
            leaveBalances={leaveBalances}
            onSubmit={(data) => createLeaveMutation.mutate(data)}
            onCancel={() => setShowForm(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Return from Vacation Dialog */}
      <Dialog open={showReturnDialog} onOpenChange={setShowReturnDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PlaneLanding className="w-5 h-5 text-emerald-600" />
              Return from Vacation
            </DialogTitle>
          </DialogHeader>
          {returnTarget && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 rounded-lg border-l-4 border-emerald-400">
                <p className="text-sm text-emerald-900">
                  Report your actual return date. HR will review and restore any unused leave days to your balance.
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg border">
                <p className="font-semibold capitalize">{returnTarget.leave_type.replace(/_/g, ' ')} Leave</p>
                <p className="text-sm text-slate-600 mt-1">
                  {format(new Date(returnTarget.start_date), 'MMM dd, yyyy')} — {format(new Date(returnTarget.end_date), 'MMM dd, yyyy')} ({returnTarget.total_days} days)
                </p>
              </div>
              <div>
                <Label className="font-semibold">Actual Return Date *</Label>
                <Input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  min={returnTarget.start_date}
                  max={returnTarget.end_date}
                  className="mt-2"
                  required
                />
                {returnDate && (
                  <p className="text-xs text-slate-500 mt-1">
                    {differenceInCalendarDays(new Date(returnDate), new Date(returnTarget.start_date)) + 1} day(s) taken • {Math.max(0, returnTarget.total_days - (differenceInCalendarDays(new Date(returnDate), new Date(returnTarget.start_date)) + 1))} day(s) saved
                  </p>
                )}
              </div>
              <div>
                <Label className="font-semibold">Comments (optional)</Label>
                <Textarea
                  value={returnComments}
                  onChange={(e) => setReturnComments(e.target.value)}
                  placeholder="Any notes about your return..."
                  rows={3}
                  className="mt-2"
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-3">
            <Button variant="outline" onClick={() => setShowReturnDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleReturnConfirm}
              disabled={!returnDate || requestReturnMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <PlaneLanding className="w-4 h-4 mr-2" />
              Submit Return
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancellation Request Dialog */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <XCircle className="w-5 h-5 text-amber-600" />
              Request Leave Cancellation
            </DialogTitle>
          </DialogHeader>
          {cancelTarget && (
            <div className="space-y-4">
              <div className="p-4 bg-amber-50 rounded-lg border-l-4 border-amber-400">
                <p className="text-sm text-amber-900">
                  Your cancellation request will be reviewed by HR. Once approved, your leave balance will be restored and attendance records updated.
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg border">
                <p className="font-semibold capitalize">{cancelTarget.leave_type.replace(/_/g, ' ')} Leave</p>
                <p className="text-sm text-slate-600 mt-1">
                  {format(new Date(cancelTarget.start_date), 'MMM dd, yyyy')} — {format(new Date(cancelTarget.end_date), 'MMM dd, yyyy')} ({cancelTarget.total_days} days)
                </p>
              </div>
              <div>
                <Label className="font-semibold">Reason for Cancellation *</Label>
                <Textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Please explain why you need to cancel this approved leave..."
                  rows={4}
                  className="mt-2"
                  required
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-3">
            <Button variant="outline" onClick={() => setShowCancelDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCancelConfirm}
              disabled={!cancelReason.trim() || requestCancellationMutation.isPending}
              className="bg-amber-600 hover:bg-amber-700"
            >
              <XCircle className="w-4 h-4 mr-2" />
              Submit Cancellation Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}