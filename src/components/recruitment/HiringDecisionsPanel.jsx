import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { User, Mail, Phone, Briefcase, Star, CheckCircle, XCircle, ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import WelcomeNoteModal from "@/components/recruitment/WelcomeNoteModal";

export default function HiringDecisionsPanel({ candidates, requisitions, interviews, employees }) {
  const queryClient = useQueryClient();
  const [welcomeNoteData, setWelcomeNoteData] = useState(null);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);
  const [generatingFor, setGeneratingFor] = useState(null);

  const updateCandidateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Candidate.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['candidates']);
    }
  });

  // Candidates with a completed final interview, awaiting final hire/reject decision
  const pendingDecisionCandidates = candidates.filter(candidate => {
    if (candidate.stage === 'hired' || candidate.stage === 'rejected' || candidate.stage === 'offer_rejected') {
      return false;
    }
    const finalInterviews = interviews.filter(
      i => i.candidate_id === candidate.id && i.interview_type === 'final' && i.status === 'completed'
    );
    return finalInterviews.length > 0;
  });

  const stageBadge = (stage) => {
    const map = {
      'interviewed': { label: 'Interviewed', className: 'bg-blue-100 text-blue-700' },
      'offer_extended': { label: 'Offer Extended', className: 'bg-amber-100 text-amber-700' },
      'offer_accepted': { label: 'Offer Accepted', className: 'bg-green-100 text-green-700' },
    };
    return map[stage] || { label: 'Pending', className: 'bg-slate-100 text-slate-700' };
  };

  const handleAccept = (candidate) => {
    updateCandidateMutation.mutate({
      id: candidate.id,
      data: { ...candidate, stage: 'offer_extended', status: 'active' }
    });
    toast.success(`${candidate.first_name} ${candidate.last_name} accepted — offer extended`);
  };

  const handleOfferAccepted = (candidate) => {
    updateCandidateMutation.mutate({
      id: candidate.id,
      data: { ...candidate, stage: 'offer_accepted', status: 'active' }
    });
    toast.success(`${candidate.first_name} ${candidate.last_name} — offer accepted`);
  };

  const handleReject = (candidate) => {
    const reason = window.prompt(`Enter rejection reason for ${candidate.first_name} ${candidate.last_name}:`) || '';
    updateCandidateMutation.mutate({
      id: candidate.id,
      data: { ...candidate, stage: 'rejected', status: 'rejected', rejection_reason: reason }
    });
    toast.success(`${candidate.first_name} ${candidate.last_name} rejected`);
  };

  const handleHire = async (candidate) => {
    updateCandidateMutation.mutate({
      id: candidate.id,
      data: { ...candidate, stage: 'hired', status: 'hired' }
    });
    toast.success(`${candidate.first_name} ${candidate.last_name} marked as hired`);

    // Generate welcome note and notify all departments
    setGeneratingFor(candidate.id);
    try {
      const res = await base44.functions.invoke('generateWelcomeNote', { candidate_id: candidate.id });
      setWelcomeNoteData(res.data);
      setWelcomeModalOpen(true);
      toast.success(`Welcome note sent to ${res.data.notified_count} department(s)`);
    } catch (error) {
      toast.error("Failed to generate welcome note: " + (error.message || "Unknown error"));
    } finally {
      setGeneratingFor(null);
    }
  };

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="border-b bg-gradient-to-r from-emerald-50 to-white">
        <div className="flex items-center gap-3">
          <ClipboardCheck className="w-5 h-5 text-emerald-600" />
          <div>
            <CardTitle>Hiring Decisions</CardTitle>
            <p className="text-sm text-slate-500 mt-1">
              Interview completed → extend offer → candidate accepts → approve or reject with reason
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {pendingDecisionCandidates.length === 0 ? (
          <div className="text-center py-12">
            <ClipboardCheck className="w-16 h-16 mx-auto mb-4 text-slate-300" />
            <p className="text-slate-500">No pending hiring decisions</p>
            <p className="text-xs text-slate-400 mt-1">
              Candidates who complete the final interview will appear here.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pendingDecisionCandidates.map(candidate => {
              const requisition = requisitions.find(r => r.id === candidate.requisition_id);
              const finalInterview = interviews.find(
                i => i.candidate_id === candidate.id && i.interview_type === 'final' && i.status === 'completed'
              );

              return (
                <Card key={candidate.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
                          <User className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-slate-900">
                            {candidate.first_name} {candidate.last_name}
                          </h4>
                          <Badge className="text-xs mt-1">
                            {finalInterview ? `Final: ${finalInterview.overall_rating || 'N/A'}★` : 'Final Interview Done'}
                          </Badge>
                        </div>
                      </div>
                      {candidate.overall_rating && (
                        <div className="flex items-center gap-1">
                          <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                          <span className="text-sm font-semibold">{candidate.overall_rating}</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 text-sm text-slate-600 mb-3">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4" />
                        <span className="truncate">{requisition?.job_title || 'N/A'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4" />
                        <span className="truncate">{candidate.email}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4" />
                        <span>{candidate.phone}</span>
                      </div>
                    </div>

                    {finalInterview?.feedback && (
                      <div className="bg-slate-50 rounded-lg p-3 mb-3 text-xs text-slate-600">
                        <p className="font-semibold mb-1">Interviewer Feedback</p>
                        <p className="line-clamp-3">{finalInterview.feedback}</p>
                      </div>
                    )}

                    <div className="flex flex-col gap-2 pt-3 border-t">
                      <Badge className={`text-xs w-fit ${stageBadge(candidate.stage).className}`}>
                        {stageBadge(candidate.stage).label}
                      </Badge>
                      {candidate.stage === 'offer_accepted' ? (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1 bg-green-700 hover:bg-green-800"
                            onClick={() => handleHire(candidate)}
                            disabled={generatingFor === candidate.id}
                          >
                            <CheckCircle className="w-4 h-4 mr-1" />
                            {generatingFor === candidate.id ? "Sending..." : "Approve & Hire"}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="flex-1"
                            onClick={() => handleReject(candidate)}
                          >
                            <XCircle className="w-4 h-4 mr-1" />
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => handleAccept(candidate)}
                            >
                              <CheckCircle className="w-4 h-4 mr-1" />
                              Extend Offer
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="flex-1"
                              onClick={() => handleReject(candidate)}
                            >
                              <XCircle className="w-4 h-4 mr-1" />
                              Reject
                            </Button>
                          </div>
                          <Button
                            size="sm"
                            className="w-full bg-green-700 hover:bg-green-800"
                            onClick={() => handleOfferAccepted(candidate)}
                          >
                            <ClipboardCheck className="w-4 h-4 mr-1" />
                            Offer Accepted
                          </Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </CardContent>
      <WelcomeNoteModal
        open={welcomeModalOpen}
        onClose={() => setWelcomeModalOpen(false)}
        data={welcomeNoteData}
      />
    </Card>
  );
}