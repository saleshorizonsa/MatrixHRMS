import React, { useState } from 'react';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Play, AlertCircle, Users, DollarSign, TrendingUp, ClipboardCheck, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import PayrollReviewPanel from "./PayrollReviewPanel";

export default function PayrollProcessor({ companyId }) {
  const [selectedMonth, setSelectedMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );
  const [generatedMonth, setGeneratedMonth] = useState(null);
  const [generationSummary, setGenerationSummary] = useState(null);
  const [showReview, setShowReview] = useState(false);
  const queryClient = useQueryClient();

  const processPayrollMutation = useMutation({
    mutationFn: async (month) => {
      const response = await base44.functions.invoke('processMonthlyPayroll', { month, company_id: companyId });
      return response.data;
    },
    onSuccess: (data) => {
      setGenerationSummary(data);
      setGeneratedMonth(selectedMonth);
      setShowReview(true);
      queryClient.invalidateQueries(['payroll-records']);
      toast.success(`Payroll generated for ${data.processed_count} employees — please review deductions before confirming.`);
    },
    onError: (error) => {
      toast.error(error.response?.data?.error || 'Failed to process payroll');
    }
  });

  const handleProcessPayroll = () => {
    if (!selectedMonth) {
      toast.error('Please select a month');
      return;
    }
    const companyLabel = companyId ? '' : ' all companies';
    if (window.confirm(`Generate draft payroll for ${selectedMonth} (${companyLabel.trim() || 'all companies'})?\n\nYou will be able to review and adjust deductions before confirming.`)) {
      processPayrollMutation.mutate(selectedMonth);
    }
  };

  const handleConfirmed = () => {
    queryClient.invalidateQueries(['payroll-stats']);
    // Stay on review but show success
  };

  return (
    <div className="space-y-6">
      {/* Generation Card */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b bg-gradient-to-r from-emerald-50 to-white">
          <CardTitle className="flex items-center gap-2">
            <Play className="w-5 h-5 text-emerald-600" />
            Process Monthly Payroll
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <Alert className="border-blue-200 bg-blue-50">
            <AlertCircle className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-blue-900 text-sm">
              <strong>Payroll is generated in two steps:</strong>
              <ol className="list-decimal list-inside mt-2 space-y-1">
                <li>Generate draft payroll — calculates gross salary, GOSI, loan deductions, and absence deductions</li>
                <li>Review &amp; confirm — HR can uncheck loan or absence deductions per employee before finalizing</li>
              </ol>
            </AlertDescription>
          </Alert>

          <div className="flex items-end gap-4">
            <div className="flex-1">
              <Label>Select Month</Label>
              <Input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setShowReview(false);
                  setGenerationSummary(null);
                }}
                className="mt-2"
              />
            </div>
            <Button
              onClick={handleProcessPayroll}
              disabled={processPayrollMutation.isPending}
              className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 h-10"
              size="lg"
            >
              {processPayrollMutation.isPending ? (
                "Generating..."
              ) : (
                <>
                  <Play className="w-4 h-4 mr-2" />
                  Generate Draft
                </>
              )}
            </Button>
            {generatedMonth && !showReview && (
              <Button
                variant="outline"
                onClick={() => setShowReview(true)}
                className="h-10 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              >
                <ClipboardCheck className="w-4 h-4 mr-2" />
                Review &amp; Confirm
              </Button>
            )}
          </div>

          {generationSummary && (
            <div className="grid md:grid-cols-3 gap-4 pt-2 border-t">
              <div className="flex items-center gap-3 bg-slate-50 rounded-xl p-4">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Users className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Generated</p>
                  <p className="font-bold text-slate-800">{generationSummary.processed_count} employees</p>
                </div>
              </div>
              <div className="flex items-center gap-3 bg-slate-50 rounded-xl p-4">
                <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Gross</p>
                  <p className="font-bold text-slate-800">{(generationSummary.total_gross || 0).toLocaleString()} SAR</p>
                </div>
              </div>
              <div className="flex items-center gap-3 bg-amber-50 rounded-xl p-4">
                <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                  <ArrowRight className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <p className="text-xs text-amber-700">Next Step</p>
                  <p className="font-bold text-amber-800">Review &amp; Confirm ↓</p>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Review Panel */}
      {showReview && generatedMonth && (
        <Card className="border-0 shadow-lg">
          <CardHeader className="border-b bg-gradient-to-r from-amber-50 to-white">
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-amber-600" />
              Review &amp; Confirm — {generatedMonth}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <PayrollReviewPanel month={generatedMonth} onConfirmed={handleConfirmed} companyId={companyId} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}