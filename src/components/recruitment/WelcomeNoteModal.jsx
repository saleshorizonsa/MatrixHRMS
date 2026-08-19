import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Copy, Check, Building2, Send } from "lucide-react";
import { toast } from "sonner";

export default function WelcomeNoteModal({ open, onClose, data }) {
  const [copied, setCopied] = useState(false);

  if (!data) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(data.welcome_note);
      setCopied(true);
      toast.success("Welcome note copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      toast.error("Failed to copy");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="w-5 h-5 text-emerald-600" />
            New Employee Welcome Note
          </DialogTitle>
          <DialogDescription>
            A welcome note has been generated and sent to {data.notified_count} department(s).
            Copy the details below to share manually if needed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="bg-emerald-50 rounded-lg p-3">
              <p className="text-xs text-slate-500">Employee</p>
              <p className="font-semibold text-slate-900">{data.candidate_name}</p>
            </div>
            <div className="bg-emerald-50 rounded-lg p-3">
              <p className="text-xs text-slate-500">Joining Date</p>
              <p className="font-semibold text-slate-900">{data.joining_date}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-500">Job Title</p>
              <p className="font-semibold text-slate-900">{data.job_title}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-500">Department</p>
              <p className="font-semibold text-slate-900">{data.department}</p>
            </div>
          </div>

          {data.notified_departments?.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-xs font-semibold text-blue-900 mb-2 flex items-center gap-1">
                <Building2 className="w-4 h-4" />
                Departments Notified ({data.notified_count})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {data.notified_departments.map((d, i) => (
                  <span key={i} className="text-xs bg-white px-2 py-1 rounded border border-blue-200 text-blue-700">
                    {d.department}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-slate-700 mb-1 block">Welcome Note (copy to share)</label>
            <Textarea
              readOnly
              value={data.welcome_note}
              className="font-mono text-xs h-72 resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={handleCopy} className="bg-emerald-600 hover:bg-emerald-700">
            {copied ? <Check className="w-4 h-4 mr-1" /> : <Copy className="w-4 h-4 mr-1" />}
            {copied ? "Copied!" : "Copy Note"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}