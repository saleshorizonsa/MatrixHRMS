import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Calendar, DollarSign, Plane, CheckCircle, XCircle, Clock, AlertCircle, FileText, Printer } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

// Role-to-tab mapping: which roles are restricted to specific request types
const ROLE_TAB_ACCESS = {
  hr_leave: ['leave'],
  hr_loan: ['loan'],
  hr_letter: ['letters'],
  hr_travel: ['travel'],
};

function getAllowedTabs(userRole) {
  if (!userRole || userRole === 'admin' || !ROLE_TAB_ACCESS[userRole]) {
    return ['leave', 'loan', 'travel', 'letters']; // all tabs
  }
  return ROLE_TAB_ACCESS[userRole];
}

export default function HRPendingRequestsTab({ allEmployees = [] }) {
  const { language } = useTranslation();
  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['current-user-pending-tab'],
    queryFn: () => base44.auth.me()
  });

  const allowedTabs = getAllowedTabs(currentUser?.role);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [requestType, setRequestType] = useState(null);
  const [action, setAction] = useState('');
  const [comments, setComments] = useState('');
  const [showDialog, setShowDialog] = useState(false);

  // Fetch all pending requests
  const { data: leaveRequests = [], isLoading: loadingLeave } = useQuery({
    queryKey: ['hr-pending-leave'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFilteredLeaveRequests', { filters: { status: 'pending' } });
      return res.data?.leave_requests || [];
    }
  });

  const { data: loanRequests = [], isLoading: loadingLoan } = useQuery({
    queryKey: ['hr-pending-loan'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFilteredLoanRequests', { filters: { status: 'pending' } });
      return res.data?.loan_requests || [];
    }
  });

  const { data: travelRequests = [], isLoading: loadingTravel } = useQuery({
    queryKey: ['hr-pending-travel'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFilteredTravelRequests', { filters: { status: 'pending' } });
      return res.data?.travel_requests || [];
    }
  });

  const LETTER_REQUEST_TYPES = ['salary_certificate', 'employment_letter', 'experience_letter', 'to_whom_it_may_concern', 'salary_transfer_letter', 'bank_letter', 'visa_support_letter', 'noc_letter'];

  const { data: letterRequests = [], isLoading: loadingLetters } = useQuery({
    queryKey: ['hr-pending-letters'],
    queryFn: async () => {
      const all = await base44.entities.ESSRequest.filter({ status: 'pending' });
      return all.filter(r => LETTER_REQUEST_TYPES.includes(r.request_type) || r.created_for === 'hr_initiated');
    }
  });

  const letterApprovalMutation = useMutation({
    mutationFn: async ({ id, action, notes, request }) => {
      const updated = await base44.entities.ESSRequest.update(id, {
        status: action === 'approve' ? 'approved' : 'rejected',
        processed_by: 'hr',
        processed_date: new Date().toISOString().split('T')[0],
        response_notes: notes,
      });
      return { updated, action, request };
    },
    onSuccess: ({ action, request }) => {
      queryClient.invalidateQueries(['hr-pending-letters']);
      if (action === 'approve') {
        toast.success('Letter request approved — generating document...');
        // Trigger letter PDF generation
        base44.functions.invoke('generateDocumentPDF', {
          employee_id: request.employee_id,
          document_type: request.request_type,
          request_details: request.request_details,
        }).then((res) => {
          const url = res.data?.pdf_url || res.data?.document_url;
          if (url) {
            window.open(url, '_blank');
          } else {
            toast.info('Document generated. Check Documents section to download.');
          }
        }).catch(() => {
          toast.info('Letter approved. Generate the PDF from the HR Document Generator.');
        });
      } else {
        toast.success('Letter request rejected');
      }
      closeDialog();
    },
    onError: () => toast.error('Failed to process letter request')
  });

  const leaveApprovalMutation = useMutation({
    mutationFn: async ({ action, leaveRequestId, comments }) => {
      const res = await base44.functions.invoke('leaveApprovalWorkflow', { action, leaveRequestId, comments });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['hr-pending-leave']);
      toast.success('Leave request processed successfully');
      closeDialog();
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed to process leave request')
  });

  const loanApprovalMutation = useMutation({
    mutationFn: async ({ action, loanRequestId, comments }) => {
      const res = await base44.functions.invoke('loanApprovalWorkflow', { action, loanRequestId, comments });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['hr-pending-loan']);
      toast.success('Loan request processed successfully');
      closeDialog();
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed to process loan request')
  });

  const travelApprovalMutation = useMutation({
    mutationFn: async ({ action, travelRequestId, comments }) => {
      const res = await base44.functions.invoke('travelApprovalWorkflow', { action, travelRequestId, comments });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['hr-pending-travel']);
      toast.success('Travel request processed successfully');
      closeDialog();
    },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed to process travel request')
  });

  const isProcessing = leaveApprovalMutation.isPending || loanApprovalMutation.isPending || travelApprovalMutation.isPending || letterApprovalMutation.isPending;

  const openDialog = (req, type, actionType) => {
    setSelectedRequest(req);
    setRequestType(type);
    setAction(actionType);
    setComments('');
    setShowDialog(true);
  };

  const closeDialog = () => {
    setShowDialog(false);
    setSelectedRequest(null);
    setRequestType(null);
    setAction('');
    setComments('');
  };

  const confirmAction = () => {
    if (!selectedRequest || !action) return;
    const isApprove = action === 'approve';

    if (requestType === 'leave') {
      leaveApprovalMutation.mutate({
        action: isApprove ? 'hr_approve' : 'hr_reject',
        leaveRequestId: selectedRequest.id,
        comments
      });
    } else if (requestType === 'loan') {
      loanApprovalMutation.mutate({
        action: isApprove ? 'hr_approve' : 'hr_reject',
        loanRequestId: selectedRequest.id,
        comments
      });
    } else if (requestType === 'travel') {
      travelApprovalMutation.mutate({
        action: isApprove ? 'finance_approve' : 'finance_reject',
        travelRequestId: selectedRequest.id,
        comments
      });
    } else if (requestType === 'letter') {
      letterApprovalMutation.mutate({
        id: selectedRequest.id,
        action: isApprove ? 'approve' : 'reject',
        notes: comments,
        request: selectedRequest,
      });
    }
  };

  const getEmployeeName = (employeeId) => {
    const emp = allEmployees.find(e => e.id === employeeId);
    return emp ? `${emp.first_name} ${emp.last_name}` : employeeId;
  };

  const leaveTypeColor = (type) => {
    const colors = { annual: 'bg-blue-100 text-blue-700', sick: 'bg-red-100 text-red-700', emergency: 'bg-orange-100 text-orange-700', maternity: 'bg-pink-100 text-pink-700', paternity: 'bg-purple-100 text-purple-700', unpaid: 'bg-slate-100 text-slate-700' };
    return colors[type] || 'bg-slate-100 text-slate-700';
  };

  const EmptyState = ({ text }) => (
    <div className="text-center py-12">
      <CheckCircle className="w-14 h-14 mx-auto mb-3 text-emerald-400" />
      <p className="text-slate-500">{text}</p>
    </div>
  );

  const ActionButtons = ({ req, type }) => (
    <div className="flex gap-2 mt-4">
      <Button onClick={() => openDialog(req, type, 'approve')} className="flex-1 bg-emerald-600 hover:bg-emerald-700" size="sm">
        <CheckCircle className="w-4 h-4 mr-1" /> {language === 'ar' ? 'قبول' : 'Approve'}
      </Button>
      <Button onClick={() => openDialog(req, type, 'reject')} variant="outline" className="flex-1 border-red-200 text-red-700 hover:bg-red-50" size="sm">
        <XCircle className="w-4 h-4 mr-1" /> {language === 'ar' ? 'رفض' : 'Reject'}
      </Button>
    </div>
  );

  const totalPending = (allowedTabs.includes('leave') ? leaveRequests.length : 0)
    + (allowedTabs.includes('loan') ? loanRequests.length : 0)
    + (allowedTabs.includes('travel') ? travelRequests.length : 0)
    + (allowedTabs.includes('letters') ? letterRequests.length : 0);

  return (
    <>
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-amber-50 to-white">
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-600" />
            {language === 'ar' ? 'الطلبات المعلقة' : 'Pending Requests'}
            {totalPending > 0 && (
              <Badge className="bg-amber-500 text-white ml-2">{totalPending}</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          {loadingLeave || loadingLoan || loadingTravel || loadingLetters ? (
            <div className="text-center py-8 text-slate-500">
              <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-600 rounded-full animate-spin mx-auto mb-3" />
              {language === 'ar' ? 'جاري التحميل...' : 'Loading...'}
            </div>
          ) : (
            <Tabs defaultValue={allowedTabs[0]}>
              <TabsList className="flex flex-wrap h-auto gap-1 mb-6 bg-slate-100 p-1">
                {allowedTabs.includes('leave') && (
                  <TabsTrigger value="leave" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                    <Calendar className="w-4 h-4 mr-1" />
                    {language === 'ar' ? 'إجازات' : 'Leave'} ({leaveRequests.length})
                  </TabsTrigger>
                )}
                {allowedTabs.includes('loan') && (
                  <TabsTrigger value="loan" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
                    <DollarSign className="w-4 h-4 mr-1" />
                    {language === 'ar' ? 'قروض' : 'Loans'} ({loanRequests.length})
                  </TabsTrigger>
                )}
                {allowedTabs.includes('travel') && (
                  <TabsTrigger value="travel" className="data-[state=active]:bg-purple-600 data-[state=active]:text-white">
                    <Plane className="w-4 h-4 mr-1" />
                    {language === 'ar' ? 'سفر' : 'Travel'} ({travelRequests.length})
                  </TabsTrigger>
                )}
                {allowedTabs.includes('letters') && (
                  <TabsTrigger value="letters" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white">
                    <FileText className="w-4 h-4 mr-1" />
                    {language === 'ar' ? 'خطابات' : 'Letters'} ({letterRequests.length})
                  </TabsTrigger>
                )}
              </TabsList>

              {/* Leave Requests */}
              {allowedTabs.includes('leave') && <TabsContent value="leave">
                {leaveRequests.length === 0 ? (
                  <EmptyState text={language === 'ar' ? 'لا توجد طلبات إجازة معلقة' : 'No pending leave requests'} />
                ) : (
                  <div className="space-y-4">
                    {leaveRequests.map(req => (
                      <Card key={req.id} className="border border-slate-200 hover:shadow-md transition-all">
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                                <Calendar className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-slate-900">{req.employee_name || getEmployeeName(req.employee_id)}</h4>
                                <p className="text-xs text-slate-500">{req.employee_id}</p>
                              </div>
                            </div>
                            <Badge className={leaveTypeColor(req.leave_type)}>{req.leave_type?.replace(/_/g, ' ')}</Badge>
                          </div>
                          <div className="space-y-1 text-sm mb-2">
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'المدة' : 'Duration'}</span>
                              <span className="font-medium">
                                {req.start_date && format(new Date(req.start_date), 'MMM dd')} – {req.end_date && format(new Date(req.end_date), 'MMM dd, yyyy')} ({req.total_days} {language === 'ar' ? 'أيام' : 'days'})
                              </span>
                            </div>
                            {req.reason && (
                              <div className="flex justify-between">
                                <span className="text-slate-500">{language === 'ar' ? 'السبب' : 'Reason'}</span>
                                <span className="text-slate-700 text-right max-w-xs">{req.reason}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'تاريخ الطلب' : 'Submitted'}</span>
                              <span>{req.created_date && format(new Date(req.created_date), 'MMM dd, yyyy')}</span>
                            </div>
                          </div>
                          <ActionButtons req={req} type="leave" />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>}

              {/* Loan Requests */}
              {allowedTabs.includes('loan') && <TabsContent value="loan">
                {loanRequests.length === 0 ? (
                  <EmptyState text={language === 'ar' ? 'لا توجد طلبات قرض معلقة' : 'No pending loan requests'} />
                ) : (
                  <div className="space-y-4">
                    {loanRequests.map(req => (
                      <Card key={req.id} className="border border-slate-200 hover:shadow-md transition-all">
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center">
                                <DollarSign className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-slate-900">{req.employee_name || getEmployeeName(req.employee_id)}</h4>
                                <p className="text-xs text-slate-500">{req.employee_id}</p>
                              </div>
                            </div>
                            <Badge className="bg-emerald-100 text-emerald-700 capitalize">{req.loan_type?.replace(/_/g, ' ')}</Badge>
                          </div>
                          <div className="space-y-1 text-sm mb-2">
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'المبلغ' : 'Amount'}</span>
                              <span className="font-bold text-emerald-600">{req.amount_requested?.toLocaleString()} SAR</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'فترة السداد' : 'Repayment'}</span>
                              <span>{req.repayment_period_months} {language === 'ar' ? 'شهر' : 'months'}</span>
                            </div>
                            {req.purpose && (
                              <div className="flex justify-between">
                                <span className="text-slate-500">{language === 'ar' ? 'الغرض' : 'Purpose'}</span>
                                <span className="text-slate-700 text-right max-w-xs">{req.purpose}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'تاريخ الطلب' : 'Submitted'}</span>
                              <span>{req.created_date && format(new Date(req.created_date), 'MMM dd, yyyy')}</span>
                            </div>
                          </div>
                          <ActionButtons req={req} type="loan" />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>}

              {/* Travel Requests */}
              {allowedTabs.includes('travel') && <TabsContent value="travel">
                {travelRequests.length === 0 ? (
                  <EmptyState text={language === 'ar' ? 'لا توجد طلبات سفر معلقة' : 'No pending travel requests'} />
                ) : (
                  <div className="space-y-4">
                    {travelRequests.map(req => (
                      <Card key={req.id} className="border border-slate-200 hover:shadow-md transition-all">
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center">
                                <Plane className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-slate-900">{req.employee_name || getEmployeeName(req.employee_id)}</h4>
                                <p className="text-xs text-slate-500">{req.employee_id}</p>
                              </div>
                            </div>
                            <Badge className="bg-purple-100 text-purple-700">{language === 'ar' ? 'سفر عمل' : 'Business Travel'}</Badge>
                          </div>
                          <div className="space-y-1 text-sm mb-2">
                            {req.destination && (
                              <div className="flex justify-between">
                                <span className="text-slate-500">{language === 'ar' ? 'الوجهة' : 'Destination'}</span>
                                <span className="font-medium">{req.destination}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'المدة' : 'Dates'}</span>
                              <span>
                                {req.departure_date && format(new Date(req.departure_date), 'MMM dd')} – {req.return_date && format(new Date(req.return_date), 'MMM dd, yyyy')}
                              </span>
                            </div>
                            {req.estimated_cost && (
                              <div className="flex justify-between">
                                <span className="text-slate-500">{language === 'ar' ? 'التكلفة المقدرة' : 'Est. Cost'}</span>
                                <span className="font-medium">{req.estimated_cost?.toLocaleString()} SAR</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'تاريخ الطلب' : 'Submitted'}</span>
                              <span>{req.created_date && format(new Date(req.created_date), 'MMM dd, yyyy')}</span>
                            </div>
                          </div>
                          <ActionButtons req={req} type="travel" />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>}

              {/* Letter Requests */}
              {allowedTabs.includes('letters') && <TabsContent value="letters">
                {letterRequests.length === 0 ? (
                  <EmptyState text={language === 'ar' ? 'لا توجد طلبات خطابات معلقة' : 'No pending letter requests'} />
                ) : (
                  <div className="space-y-4">
                    {letterRequests.map(req => (
                      <Card key={req.id} className="border border-slate-200 hover:shadow-md transition-all">
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center">
                                <FileText className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-slate-900">{getEmployeeName(req.employee_id)}</h4>
                                <p className="text-xs text-slate-500">{req.employee_id}</p>
                              </div>
                            </div>
                            <Badge className="bg-amber-100 text-amber-700 capitalize">
                              {req.request_type?.replace(/_/g, ' ')}
                            </Badge>
                          </div>
                          <div className="space-y-1 text-sm mb-2">
                            {req.request_details && (
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-500 shrink-0">{language === 'ar' ? 'التفاصيل' : 'Details'}</span>
                                <span className="text-slate-700 text-right">{req.request_details}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-500">{language === 'ar' ? 'تاريخ الطلب' : 'Submitted'}</span>
                              <span>{req.created_date && format(new Date(req.created_date), 'MMM dd, yyyy')}</span>
                            </div>
                          </div>
                          <div className="flex gap-2 mt-4">
                            <Button onClick={() => openDialog(req, 'letter', 'approve')} className="flex-1 bg-emerald-600 hover:bg-emerald-700" size="sm">
                              <Printer className="w-4 h-4 mr-1" /> {language === 'ar' ? 'موافقة وطباعة' : 'Approve & Print'}
                            </Button>
                            <Button onClick={() => openDialog(req, 'letter', 'reject')} variant="outline" className="flex-1 border-red-200 text-red-700 hover:bg-red-50" size="sm">
                              <XCircle className="w-4 h-4 mr-1" /> {language === 'ar' ? 'رفض' : 'Reject'}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>}
            </Tabs>
          )}
        </CardContent>
      </Card>

      {/* Confirm Dialog */}
      <Dialog open={showDialog} onOpenChange={closeDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {action === 'approve'
                ? <CheckCircle className="w-5 h-5 text-emerald-600" />
                : <XCircle className="w-5 h-5 text-red-600" />}
              {action === 'approve'
                ? (language === 'ar' ? 'تأكيد القبول' : 'Confirm Approval')
                : (language === 'ar' ? 'تأكيد الرفض' : 'Confirm Rejection')}
            </DialogTitle>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4">
              <Alert className={action === 'approve' ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}>
                <AlertCircle className={`h-4 w-4 ${action === 'approve' ? 'text-emerald-600' : 'text-red-600'}`} />
                <AlertDescription className={action === 'approve' ? 'text-emerald-800' : 'text-red-800'}>
                  {action === 'approve'
                    ? (language === 'ar' ? 'هل تريد قبول هذا الطلب؟' : 'Are you sure you want to approve this request?')
                    : (language === 'ar' ? 'هل تريد رفض هذا الطلب؟' : 'Are you sure you want to reject this request?')}
                  {' '}<strong>{selectedRequest.employee_name || getEmployeeName(selectedRequest.employee_id)}</strong>
                </AlertDescription>
              </Alert>

              <div>
                <Label>{action === 'approve'
                  ? (language === 'ar' ? 'ملاحظات (اختياري)' : 'Comments (Optional)')
                  : (language === 'ar' ? 'سبب الرفض *' : 'Rejection Reason *')}
                </Label>
                <Textarea
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder={action === 'approve'
                    ? (language === 'ar' ? 'أضف تعليقاً...' : 'Add any comments...')
                    : (language === 'ar' ? 'يرجى تقديم سبب الرفض' : 'Please provide a reason for rejection')}
                  rows={4}
                  className="mt-2"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={isProcessing}>
              {language === 'ar' ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              onClick={confirmAction}
              disabled={isProcessing || (action === 'reject' && !comments)}
              className={action === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}
            >
              {isProcessing
                ? (language === 'ar' ? 'جارٍ المعالجة...' : 'Processing...')
                : (language === 'ar' ? 'تأكيد' : 'Confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}