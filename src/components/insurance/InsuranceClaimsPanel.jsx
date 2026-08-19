import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Upload, Plus, FileText, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { differenceInDays, parseISO, format } from 'date-fns';

const CLAIM_TYPE_LABELS = {
  medical_reimbursement: 'Medical Reimbursement',
  pharmacy: 'Pharmacy',
  hospitalization: 'Hospitalization',
  lab_test: 'Lab Test',
  dental: 'Dental',
  vision: 'Vision',
  maternity: 'Maternity',
  emergency: 'Emergency',
  other: 'Other'
};

const STATUS_CONFIG = {
  submitted: { label: 'Submitted', color: 'bg-blue-100 text-blue-700' },
  under_review: { label: 'Under Review', color: 'bg-amber-100 text-amber-700' },
  approved: { label: 'Approved', color: 'bg-emerald-100 text-emerald-700' },
  partially_approved: { label: 'Partially Approved', color: 'bg-cyan-100 text-cyan-700' },
  rejected: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
  paid: { label: 'Paid', color: 'bg-green-100 text-green-700' }
};

const INITIAL_CLAIM = {
  insurance_id: '',
  claim_type: 'medical_reimbursement',
  claim_date: '',
  provider_name: '',
  diagnosis: '',
  claimed_amount: 0,
  patient_name: '',
  patient_relationship: 'self',
  document_url: '',
  notes: ''
};

export default function InsuranceClaimsPanel({ employees, policies }) {
  const [showForm, setShowForm] = useState(false);
  const [editingClaim, setEditingClaim] = useState(null);
  const [formData, setFormData] = useState(INITIAL_CLAIM);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [searchClaim, setSearchClaim] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [reviewDialog, setReviewDialog] = useState(null);
  const [reviewData, setReviewData] = useState({ status: '', approved_amount: 0, review_notes: '', rejection_reason: '' });
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const queryClient = useQueryClient();

  const { data: claims = [], isLoading } = useQuery({
    queryKey: ['insurance-claims'],
    queryFn: () => base44.entities.InsuranceClaim.list('-submitted_date')
  });

  const employeePolicies = useMemo(() => {
    if (!selectedEmployeeId) return [];
    return policies.filter(p => p.employee_id === selectedEmployeeId);
  }, [selectedEmployeeId, policies]);

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.InsuranceClaim.create({
      ...data,
      employee_id: selectedEmployeeId,
      claim_number: 'CLM-' + Date.now().toString().slice(-8),
      submitted_date: new Date().toISOString().slice(0, 10),
      status: 'submitted'
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['insurance-claims']);
      toast.success('Claim submitted successfully');
      resetForm();
    },
    onError: () => toast.error('Failed to submit claim')
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.InsuranceClaim.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['insurance-claims']);
      toast.success('Claim updated successfully');
      setReviewDialog(null);
    },
    onError: () => toast.error('Failed to update claim')
  });

  const resetForm = () => {
    setShowForm(false);
    setEditingClaim(null);
    setFormData(INITIAL_CLAIM);
    setSelectedEmployeeId('');
  };

  const handleSubmit = () => {
    if (!formData.insurance_id || !formData.claim_date || !formData.claimed_amount) {
      toast.error('Please fill all required fields');
      return;
    }
    createMutation.mutate(formData);
  };

  const handleDocumentUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFormData(prev => ({ ...prev, document_url: file_url }));
      toast.success('Document uploaded');
    } catch {
      toast.error('Upload failed');
    }
    setUploadingDoc(false);
  };

  const openReview = (claim) => {
    setReviewDialog(claim);
    setReviewData({
      status: claim.status === 'submitted' ? 'under_review' : claim.status,
      approved_amount: claim.approved_amount || 0,
      review_notes: claim.review_notes || '',
      rejection_reason: claim.rejection_reason || ''
    });
  };

  const submitReview = () => {
    const update = {
      status: reviewData.status,
      approved_amount: reviewData.status === 'approved' ? formData.claimed_amount || reviewDialog.claimed_amount
        : reviewData.status === 'partially_approved' ? parseFloat(reviewData.approved_amount) || 0
        : reviewData.status === 'rejected' ? 0 : reviewData.approved_amount,
      review_notes: reviewData.review_notes,
      rejection_reason: reviewData.status === 'rejected' ? reviewData.rejection_reason : '',
      review_date: new Date().toISOString().slice(0, 10),
      reviewed_by: 'HR'
    };
    if (reviewData.status === 'paid') {
      update.payment_date = new Date().toISOString().slice(0, 10);
    }
    updateMutation.mutate({ id: reviewDialog.id, data: update });
  };

  const getEmployeeName = (empId) => {
    const emp = employees.find(e => e.id === empId);
    return emp ? `${emp.first_name} ${emp.last_name}` : 'Unknown';
  };

  const getPolicyInfo = (insId) => {
    const pol = policies.find(p => p.id === insId);
    return pol ? `${pol.provider_name} (${pol.insurance_type})` : 'N/A';
  };

  const filteredClaims = claims.filter(c => {
    const empName = getEmployeeName(c.employee_id).toLowerCase();
    const matchSearch = !searchClaim ||
      empName.includes(searchClaim.toLowerCase()) ||
      c.claim_number?.toLowerCase().includes(searchClaim.toLowerCase()) ||
      c.provider_name?.toLowerCase().includes(searchClaim.toLowerCase());
    const matchStatus = filterStatus === 'all' || c.status === filterStatus;
    return matchSearch && matchStatus;
  });

  const totalClaimed = claims.reduce((sum, c) => sum + (c.claimed_amount || 0), 0);
  const totalApproved = claims.reduce((sum, c) => sum + (c.approved_amount || 0), 0);
  const pendingCount = claims.filter(c => ['submitted', 'under_review'].includes(c.status)).length;

  return (
    <div className="space-y-5">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 font-medium">Total Claims</p>
            <p className="text-2xl font-bold text-slate-800">{claims.length}</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 font-medium">Pending Review</p>
            <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 font-medium">Total Claimed</p>
            <p className="text-lg font-bold text-blue-600">{totalClaimed.toLocaleString()} SAR</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 font-medium">Total Approved</p>
            <p className="text-lg font-bold text-emerald-600">{totalApproved.toLocaleString()} SAR</p>
          </CardContent>
        </Card>
      </div>

      {/* Actions Bar */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex flex-wrap gap-3 items-center flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input className="pl-9" placeholder="Search by employee, claim #, provider..." value={searchClaim} onChange={(e) => setSearchClaim(e.target.value)} />
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                <SelectItem key={key} value={key}>{cfg.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-emerald-600 hover:bg-emerald-700">
          <Plus className="w-4 h-4 mr-2" /> New Claim
        </Button>
      </div>

      {/* New Claim Form */}
      {showForm && (
        <Card className="border-emerald-200 shadow-md">
          <CardHeader className="bg-gradient-to-r from-emerald-50 to-white border-b">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="w-5 h-5 text-emerald-600" /> Submit New Insurance Claim
              </CardTitle>
              <Button variant="ghost" size="icon" onClick={resetForm}><X className="w-4 h-4" /></Button>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label className="mb-1.5 block text-sm">Employee *</Label>
                <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
                  <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                  <SelectContent>
                    {employees.map(emp => (
                      <SelectItem key={emp.id} value={emp.id}>{emp.first_name} {emp.last_name} ({emp.employee_id})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Insurance Policy *</Label>
                <Select value={formData.insurance_id} onValueChange={(v) => setFormData({ ...formData, insurance_id: v })} disabled={!selectedEmployeeId}>
                  <SelectTrigger><SelectValue placeholder={selectedEmployeeId ? "Select policy" : "Select employee first"} /></SelectTrigger>
                  <SelectContent>
                    {employeePolicies.filter(p => p.status === 'active').map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.provider_name} — {p.insurance_type}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Claim Type *</Label>
                <Select value={formData.claim_type} onValueChange={(v) => setFormData({ ...formData, claim_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CLAIM_TYPE_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Service Date *</Label>
                <Input type="date" value={formData.claim_date} onChange={(e) => setFormData({ ...formData, claim_date: e.target.value })} />
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Healthcare Provider</Label>
                <Input value={formData.provider_name} onChange={(e) => setFormData({ ...formData, provider_name: e.target.value })} placeholder="Hospital/clinic name" />
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Claimed Amount (SAR) *</Label>
                <Input type="number" value={formData.claimed_amount} onChange={(e) => setFormData({ ...formData, claimed_amount: parseFloat(e.target.value) || 0 })} />
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Patient Name</Label>
                <Input value={formData.patient_name} onChange={(e) => setFormData({ ...formData, patient_name: e.target.value })} placeholder="Employee or dependent name" />
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Patient Relationship</Label>
                <Select value={formData.patient_relationship} onValueChange={(v) => setFormData({ ...formData, patient_relationship: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['self', 'spouse', 'child', 'parent', 'other'].map(r => (
                      <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="mb-1.5 block text-sm">Diagnosis / Reason</Label>
              <Input value={formData.diagnosis} onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })} placeholder="Brief diagnosis or reason for visit" />
            </div>
            <div>
              <Label className="mb-1.5 block text-sm">Supporting Document (Invoice/Receipt)</Label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer border border-dashed border-slate-300 rounded-lg px-4 py-2 hover:border-emerald-400 hover:bg-emerald-50 transition-all text-sm text-slate-600">
                  <Upload className="w-4 h-4" />
                  {uploadingDoc ? 'Uploading...' : (formData.document_url ? 'Replace Document' : 'Upload Document')}
                  <input type="file" accept=".pdf,.jpg,.png,.doc,.docx" className="hidden" onChange={handleDocumentUpload} disabled={uploadingDoc} />
                </label>
                {formData.document_url && <a href={formData.document_url} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline">View uploaded</a>}
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t">
              <Button variant="outline" onClick={resetForm}>Cancel</Button>
              <Button onClick={handleSubmit} className="bg-emerald-600 hover:bg-emerald-700" disabled={createMutation.isPending}>
                {createMutation.isPending && <RefreshCw className="w-4 h-4 mr-2 animate-spin" />}
                Submit Claim
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Claims List */}
      {isLoading ? (
        <div className="text-center py-12 text-slate-400">Loading claims...</div>
      ) : filteredClaims.length === 0 ? (
        <Card className="border-dashed border-2 border-slate-200">
          <CardContent className="p-12 text-center">
            <FileText className="w-14 h-14 mx-auto mb-4 text-slate-300" />
            <p className="text-slate-500">No insurance claims found.</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b">
                  <tr className="text-left text-xs text-slate-500 uppercase">
                    <th className="px-4 py-3 font-semibold">Claim #</th>
                    <th className="px-4 py-3 font-semibold">Employee</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold text-right">Claimed</th>
                    <th className="px-4 py-3 font-semibold text-right">Approved</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredClaims.map((claim) => (
                    <tr key={claim.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{claim.claim_number}</td>
                      <td className="px-4 py-3 font-medium text-slate-800">{getEmployeeName(claim.employee_id)}</td>
                      <td className="px-4 py-3 text-slate-600">{CLAIM_TYPE_LABELS[claim.claim_type] || claim.claim_type}</td>
                      <td className="px-4 py-3 text-slate-500">{claim.claim_date ? format(parseISO(claim.claim_date), 'dd MMM yyyy') : '—'}</td>
                      <td className="px-4 py-3 text-right font-medium text-blue-600">{(claim.claimed_amount || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-medium text-emerald-600">{(claim.approved_amount || 0).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <Badge className={`${STATUS_CONFIG[claim.status]?.color} text-xs`}>
                          {STATUS_CONFIG[claim.status]?.label || claim.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {claim.document_url && (
                            <a href={claim.document_url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-emerald-600">
                              <FileText className="w-4 h-4" />
                            </a>
                          )}
                          {['submitted', 'under_review', 'approved', 'partially_approved'].includes(claim.status) && (
                            <Button size="sm" variant="outline" onClick={() => openReview(claim)} className="h-7 text-xs">
                              Review
                            </Button>
                          )}
                          {claim.status === 'approved' && (
                            <Button size="sm" variant="ghost" onClick={() => updateMutation.mutate({ id: claim.id, data: { status: 'paid', payment_date: new Date().toISOString().slice(0, 10) } })} className="h-7 text-xs text-green-600">
                              Mark Paid
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Review Dialog */}
      <Dialog open={!!reviewDialog} onOpenChange={(open) => !open && setReviewDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Review Claim — {reviewDialog?.claim_number}</DialogTitle>
          </DialogHeader>
          {reviewDialog && (
            <div className="space-y-4">
              <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-sm">
                <p><span className="text-slate-500">Employee:</span> <span className="font-medium">{getEmployeeName(reviewDialog.employee_id)}</span></p>
                <p><span className="text-slate-500">Policy:</span> {getPolicyInfo(reviewDialog.insurance_id)}</p>
                <p><span className="text-slate-500">Claimed Amount:</span> <span className="font-medium text-blue-600">{reviewDialog.claimed_amount?.toLocaleString()} SAR</span></p>
                <p><span className="text-slate-500">Diagnosis:</span> {reviewDialog.diagnosis || '—'}</p>
              </div>
              <div>
                <Label className="mb-1.5 block text-sm">Decision</Label>
                <Select value={reviewData.status} onValueChange={(v) => setReviewData({ ...reviewData, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="under_review">Under Review</SelectItem>
                    <SelectItem value="approved">Approved (Full)</SelectItem>
                    <SelectItem value="partially_approved">Partially Approved</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {reviewData.status === 'partially_approved' && (
                <div>
                  <Label className="mb-1.5 block text-sm">Approved Amount (SAR)</Label>
                  <Input type="number" value={reviewData.approved_amount} onChange={(e) => setReviewData({ ...reviewData, approved_amount: parseFloat(e.target.value) || 0 })} />
                </div>
              )}
              {reviewData.status === 'rejected' && (
                <div>
                  <Label className="mb-1.5 block text-sm">Rejection Reason</Label>
                  <Input value={reviewData.rejection_reason} onChange={(e) => setReviewData({ ...reviewData, rejection_reason: e.target.value })} placeholder="Reason for rejection" />
                </div>
              )}
              <div>
                <Label className="mb-1.5 block text-sm">Review Notes</Label>
                <Input value={reviewData.review_notes} onChange={(e) => setReviewData({ ...reviewData, review_notes: e.target.value })} placeholder="Internal notes" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialog(null)}>Cancel</Button>
            <Button onClick={submitReview} className="bg-emerald-600 hover:bg-emerald-700" disabled={updateMutation.isPending}>
              {updateMutation.isPending && <RefreshCw className="w-4 h-4 mr-2 animate-spin" />}
              Submit Review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}