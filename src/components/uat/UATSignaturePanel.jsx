import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Clock, Loader2, MessageSquare, History } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const STATUS_CONFIG = {
  pending: { label: "Pending", color: "bg-slate-100 text-slate-700 border-slate-300", icon: Clock },
  in_progress: { label: "In Progress", color: "bg-amber-100 text-amber-800 border-amber-300", icon: Loader2 },
  passed: { label: "Passed", color: "bg-emerald-100 text-emerald-800 border-emerald-300", icon: CheckCircle2 },
  failed: { label: "Failed", color: "bg-red-100 text-red-800 border-red-300", icon: XCircle }
};

export default function UATSignaturePanel({ moduleGroup, pageName, pageLabel, subModule, entityName, entityRecordId, entityRecordLabel }) {
  const queryClient = useQueryClient();
  const [comments, setComments] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("pending");
  const [showHistory, setShowHistory] = useState(false);

  const queryKey = ["uat-records", pageName, subModule || "", entityRecordId || ""];

  const { data: existingRecord, isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const filters = { page_name: pageName };
      if (subModule) filters.sub_module = subModule;
      if (entityRecordId) filters.entity_record_id = entityRecordId;
      const results = await base44.entities.UATRecord.filter(filters);
      return results[0] || null;
    }
  });

  useEffect(() => {
    if (existingRecord) {
      setSelectedStatus(existingRecord.status);
      setComments(existingRecord.comments || "");
    }
  }, [existingRecord]);

  const saveMutation = useMutation({
    mutationFn: async (newStatus) => {
      if (newStatus === "failed" && !comments.trim()) {
        throw new Error("Comments are mandatory when marking UAT as Failed.");
      }
      const user = await base44.auth.me();
      const now = new Date().toISOString();
      const baseData = {
        module_group: moduleGroup,
        page_name: pageName,
        page_label: pageLabel,
        sub_module: subModule || null,
        entity_name: entityName || null,
        entity_record_id: entityRecordId || null,
        entity_record_label: entityRecordLabel || null,
        status: newStatus,
        comments: comments.trim(),
        signed_by_id: user?.id,
        signed_by_name: user?.full_name || user?.email || "Unknown",
        signature_date: now,
        previous_status: existingRecord?.status || "pending",
        history: [
          ...(existingRecord?.history || []),
          {
            status: newStatus,
            comments: comments.trim(),
            signed_by_id: user?.id,
            signed_by_name: user?.full_name || user?.email || "Unknown",
            signature_date: now
          }
        ]
      };

      if (existingRecord) {
        return base44.entities.UATRecord.update(existingRecord.id, baseData);
      }
      return base44.entities.UATRecord.create(baseData);
    },
    onSuccess: () => {
      toast.success("UAT sign-off saved.");
      queryClient.invalidateQueries({ queryKey: ["uat-records"] });
      queryClient.invalidateQueries({ queryKey: ["uat-summary"] });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to save UAT sign-off.");
    }
  });

  const handleSave = (status) => {
    setSelectedStatus(status);
    saveMutation.mutate(status);
  };

  const currentStatus = existingRecord?.status || "pending";
  const statusConfig = STATUS_CONFIG[currentStatus] || STATUS_CONFIG.pending;
  const StatusIcon = statusConfig.icon;

  if (isLoading) {
    return (
      <Card className="border-slate-200">
        <CardContent className="p-4 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
        </CardContent>
      </Card>
    );
  }

  if (currentStatus === "passed") {
    return (
      <Card className="border-emerald-200 bg-emerald-50/50">
        <CardContent className="p-4 flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-emerald-800">UAT has been done. Thank you</p>
            <p className="text-xs text-emerald-700" dir="rtl">تم اعتماد اختبارات القبول. شكراً لك</p>
            {existingRecord?.signed_by_name && (
              <p className="text-xs text-slate-500 mt-1">
                Signed by {existingRecord.signed_by_name}
                {existingRecord.signature_date ? ` · ${format(new Date(existingRecord.signature_date), "MMM dd, yyyy")}` : ""}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200 bg-slate-50/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Badge variant="outline" className={`${statusConfig.color} font-medium`}>
              <StatusIcon className="w-3.5 h-3.5 mr-1" />
              {statusConfig.label}
            </Badge>
            UAT Sign-off
          </CardTitle>
          {existingRecord?.history?.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowHistory(!showHistory)}
              className="text-xs"
            >
              <History className="w-3.5 h-3.5 mr-1" />
              History ({existingRecord.history.length})
            </Button>
          )}
        </div>
        {subModule && (
          <p className="text-xs text-slate-500">{subModule}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <label className="text-xs font-medium text-slate-600 flex items-center gap-1 mb-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            Tester Feedback / Issue Details
          </label>
          <Textarea
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Enter UAT feedback or issue details..."
            className="bg-white text-sm"
            rows={3}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSave("in_progress")}
            disabled={saveMutation.isPending}
            className="border-amber-300 text-amber-800 hover:bg-amber-50"
          >
            <Clock className="w-3.5 h-3.5 mr-1" />
            In Progress
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSave("passed")}
            disabled={saveMutation.isPending}
            className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
            Pass
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSave("failed")}
            disabled={saveMutation.isPending}
            className="border-red-300 text-red-800 hover:bg-red-50"
          >
            <XCircle className="w-3.5 h-3.5 mr-1" />
            Fail
          </Button>
          {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin self-center" />}
        </div>

        {existingRecord?.signed_by_name && (
          <div className="flex justify-between items-center text-xs text-slate-500 pt-2 border-t border-slate-200">
            <span>Signed by: <strong>{existingRecord.signed_by_name}</strong></span>
            {existingRecord.signature_date && (
              <span>{format(new Date(existingRecord.signature_date), "MMM dd, yyyy HH:mm")}</span>
            )}
          </div>
        )}

        {showHistory && existingRecord?.history?.length > 0 && (
          <div className="border-t border-slate-200 pt-3 space-y-2 max-h-40 overflow-y-auto">
            {existingRecord.history.slice().reverse().map((h, idx) => {
              const cfg = STATUS_CONFIG[h.status] || STATUS_CONFIG.pending;
              const HIcon = cfg.icon;
              return (
                <div key={idx} className="text-xs border rounded p-2 bg-white">
                  <div className="flex items-center justify-between mb-1">
                    <Badge variant="outline" className={cfg.color}>
                      <HIcon className="w-3 h-3 mr-1" />
                      {cfg.label}
                    </Badge>
                    {h.signature_date && (
                      <span className="text-slate-400">{format(new Date(h.signature_date), "MMM dd, yyyy HH:mm")}</span>
                    )}
                  </div>
                  {h.comments && <p className="text-slate-600">{h.comments}</p>}
                  <p className="text-slate-400 mt-1">— {h.signed_by_name}</p>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}