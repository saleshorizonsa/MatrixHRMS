import React, { useState, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PlaneLanding, Search } from "lucide-react";
import { format, differenceInCalendarDays } from "date-fns";
import { toast } from "sonner";

export default function ReturnFromVacationDialog({ open, onOpenChange, employees, leaveRequests, currentUser }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [returnDate, setReturnDate] = useState('');
  const [comments, setComments] = useState('');
  const queryClient = useQueryClient();

  // Only approved leaves that have already started
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const eligibleLeaves = useMemo(() => {
    return leaveRequests.filter(leave => {
      if (leave.status !== 'approved') return false;
      const start = new Date(leave.start_date);
      start.setHours(0, 0, 0, 0);
      return start <= today;
    });
  }, [leaveRequests, today]);

  const filteredLeaves = useMemo(() => {
    if (!searchTerm) return eligibleLeaves;
    const term = searchTerm.toLowerCase();
    return eligibleLeaves.filter(leave => {
      const employee = employees.find(e => e.id === leave.employee_id);
      const name = employee ? `${employee.first_name} ${employee.last_name}`.toLowerCase() : '';
      const empId = employee?.employee_id?.toLowerCase() || '';
      return name.includes(term) || empId.includes(term);
    });
  }, [eligibleLeaves, searchTerm, employees]);

  const createReturnMutation = useMutation({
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
        submitted_by: currentUser?.email || ''
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['leave-requests']);
      queryClient.invalidateQueries(['vacation-return-requests']);
      onOpenChange(false);
      setSelectedLeave(null);
      setReturnDate('');
      setComments('');
      setSearchTerm('');
      toast.success('Return from vacation submitted. HR will review and adjust the leave balance.');
    },
    onError: () => toast.error('Failed to submit return request')
  });

  const handleConfirm = () => {
    if (selectedLeave && returnDate) {
      createReturnMutation.mutate({
        leaveRequest: selectedLeave,
        actualReturnDate: returnDate,
        comments: comments.trim()
      });
    }
  };

  const handleDialogChange = (open) => {
    onOpenChange(open);
    if (!open) {
      setSelectedLeave(null);
      setReturnDate('');
      setComments('');
      setSearchTerm('');
    }
  };

  const daysTaken = selectedLeave && returnDate
    ? differenceInCalendarDays(new Date(returnDate), new Date(selectedLeave.start_date)) + 1
    : 0;
  const daysSaved = selectedLeave ? Math.max(0, selectedLeave.total_days - daysTaken) : 0;

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PlaneLanding className="w-5 h-5 text-emerald-600" />
            Return from Vacation
          </DialogTitle>
        </DialogHeader>

        {!selectedLeave ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Select an employee with an approved, active leave to report their return date.
            </p>
            <div className="relative">
              <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search employees..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {filteredLeaves.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <PlaneLanding className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p>No employees currently on approved leave</p>
                </div>
              ) : (
                filteredLeaves.map(leave => {
                  const employee = employees.find(e => e.id === leave.employee_id);
                  return (
                    <button
                      key={leave.id}
                      onClick={() => {
                        setSelectedLeave(leave);
                        setReturnDate(format(today, 'yyyy-MM-dd'));
                      }}
                      className="w-full flex items-center justify-between p-4 border border-slate-200 rounded-lg hover:bg-emerald-50 hover:border-emerald-300 transition-colors text-left"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {employee ? `${employee.first_name} ${employee.last_name}` : `Employee #${leave.employee_id?.slice(0, 8)}`}
                        </p>
                        <p className="text-sm text-slate-500 capitalize">
                          {leave.leave_type} • {format(new Date(leave.start_date), 'MMM dd')} — {format(new Date(leave.end_date), 'MMM dd, yyyy')} ({leave.total_days} days)
                        </p>
                      </div>
                      <Badge className="bg-emerald-100 text-emerald-700">Approved</Badge>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-emerald-50 rounded-lg border-l-4 border-emerald-400">
              <p className="text-sm text-emerald-900">
                Report the actual return date. A request will be submitted for HR to review and restore any unused leave days to the balance.
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg border">
              <p className="font-semibold text-slate-900 capitalize">
                {selectedLeave.leave_type} Leave
              </p>
              <p className="text-sm text-slate-600 mt-1">
                {format(new Date(selectedLeave.start_date), 'MMM dd, yyyy')} — {format(new Date(selectedLeave.end_date), 'MMM dd, yyyy')} ({selectedLeave.total_days} days)
              </p>
            </div>
            <div>
              <Label className="font-semibold">Actual Return Date *</Label>
              <Input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                min={selectedLeave.start_date}
                max={selectedLeave.end_date}
                className="mt-2"
                required
              />
              {returnDate && (
                <p className="text-xs text-slate-500 mt-1">
                  {daysTaken} day(s) taken • {daysSaved} day(s) saved
                </p>
              )}
            </div>
            <div>
              <Label className="font-semibold">Comments (optional)</Label>
              <Textarea
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Any notes about the return..."
                rows={3}
                className="mt-2"
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-3">
          {selectedLeave && (
            <Button variant="outline" onClick={() => setSelectedLeave(null)}>
              Back
            </Button>
          )}
          <Button variant="outline" onClick={() => handleDialogChange(false)}>
            Cancel
          </Button>
          {selectedLeave && (
            <Button
              onClick={handleConfirm}
              disabled={!returnDate || createReturnMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <PlaneLanding className="w-4 h-4 mr-2" />
              Submit Return
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}