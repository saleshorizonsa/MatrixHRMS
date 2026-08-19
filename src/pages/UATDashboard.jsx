import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle2, XCircle, Clock, Loader2, ShieldCheck, AlertTriangle, TrendingUp, FileDown } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { format } from "date-fns";
import { toast } from "sonner";

const STATUS_META = {
  passed: { label: "Passed", color: "bg-emerald-100 text-emerald-800 border-emerald-200", icon: CheckCircle2 },
  failed: { label: "Failed", color: "bg-red-100 text-red-800 border-red-200", icon: XCircle },
  pending: { label: "Pending", color: "bg-slate-100 text-slate-700 border-slate-200", icon: Clock },
  in_progress: { label: "In Progress", color: "bg-amber-100 text-amber-800 border-amber-200", icon: Loader2 }
};

export default function UATDashboard() {
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterGroup, setFilterGroup] = useState("all");
  const [exporting, setExporting] = useState(false);
  const [exportingGroup, setExportingGroup] = useState(null);

  const { data: uatRecords = [], isLoading } = useQuery({
    queryKey: ["uat-summary"],
    queryFn: () => base44.entities.UATRecord.list()
  });

  const handleExport = async (moduleGroup) => {
    const isAll = !moduleGroup || moduleGroup === "all";
    if (isAll) setExporting(true);
    else setExportingGroup(moduleGroup);
    try {
      const response = await base44.functions.invoke("generateUATReport", { module_group: moduleGroup || "all" });
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `UAT_Report_${(moduleGroup || "all").replace(/\s+/g, "_")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("UAT report downloaded.");
    } catch (error) {
      toast.error(error.message || "Failed to generate report.");
    } finally {
      setExporting(false);
      setExportingGroup(null);
    }
  };

  const stats = useMemo(() => {
    const total = uatRecords.length;
    const passed = uatRecords.filter(r => r.status === "passed").length;
    const failed = uatRecords.filter(r => r.status === "failed").length;
    const pending = uatRecords.filter(r => r.status === "pending").length;
    const inProgress = uatRecords.filter(r => r.status === "in_progress").length;
    return { total, passed, failed, pending, inProgress };
  }, [uatRecords]);

  const byGroup = useMemo(() => {
    const groups = {};
    uatRecords.forEach(r => {
      const g = r.module_group || "Uncategorized";
      if (!groups[g]) groups[g] = { total: 0, passed: 0, failed: 0, pending: 0, in_progress: 0, records: [] };
      groups[g].total++;
      groups[g][r.status]++;
      groups[g].records.push(r);
    });
    return groups;
  }, [uatRecords]);

  const filteredRecords = useMemo(() => {
    return uatRecords.filter(r => {
      if (filterStatus !== "all" && r.status !== filterStatus) return false;
      if (filterGroup !== "all" && r.module_group !== filterGroup) return false;
      return true;
    });
  }, [uatRecords, filterStatus, filterGroup]);

  const progressPct = stats.total > 0 ? Math.round((stats.passed / stats.total) * 100) : 0;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-emerald-600" />
            UAT Control Center
          </h1>
          <p className="text-sm text-slate-500 mt-1">Track User Acceptance Testing progress across all modules</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport("all")}
            disabled={exporting}
          >
            {exporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileDown className="w-4 h-4 mr-2" />}
            Export All PDF
          </Button>
          <Badge className="text-sm px-3 py-1.5 bg-emerald-100 text-emerald-800 border-emerald-200">
            {progressPct}% Complete
          </Badge>
        </div>
      </div>

      {/* Progress Bar */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
            <span className="text-sm font-medium text-slate-600">{stats.passed} / {stats.total} passed</span>
          </div>
        </CardContent>
      </Card>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: "Total", value: stats.total, icon: TrendingUp, color: "text-slate-700 bg-slate-100" },
          { label: "Passed", value: stats.passed, icon: CheckCircle2, color: "text-emerald-700 bg-emerald-100" },
          { label: "Failed", value: stats.failed, icon: XCircle, color: "text-red-700 bg-red-100" },
          { label: "In Progress", value: stats.inProgress, icon: Loader2, color: "text-amber-700 bg-amber-100" },
          { label: "Pending", value: stats.pending, icon: Clock, color: "text-slate-500 bg-slate-100" }
        ].map(s => (
          <Card key={s.label} className="border-slate-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-medium">{s.label}</p>
                  <p className="text-2xl font-bold mt-1">{s.value}</p>
                </div>
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color}`}>
                  <s.icon className="w-5 h-5" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-sm font-medium text-slate-600">Filter:</span>
        <div className="flex gap-1 flex-wrap">
          {["all", "pending", "in_progress", "passed", "failed"].map(s => (
            <Button
              key={s}
              size="sm"
              variant={filterStatus === s ? "default" : "outline"}
              onClick={() => setFilterStatus(s)}
            >
              {s === "all" ? "All Status" : STATUS_META[s]?.label || s}
            </Button>
          ))}
        </div>
        <span className="text-slate-300">|</span>
        <div className="flex gap-1 flex-wrap">
          <Button
            size="sm"
            variant={filterGroup === "all" ? "default" : "outline"}
            onClick={() => setFilterGroup("all")}
          >
            All Groups
          </Button>
          {Object.keys(byGroup).map(g => (
            <Button
              key={g}
              size="sm"
              variant={filterGroup === g ? "default" : "outline"}
              onClick={() => setFilterGroup(g)}
            >
              {g}
            </Button>
          ))}
        </div>
      </div>

      {/* Grouped results */}
      {isLoading ? (
        <div className="grid gap-4">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : Object.keys(byGroup).length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <AlertTriangle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">No UAT records yet</p>
            <p className="text-sm text-slate-400 mt-1">Sign-off records will appear here as testers review each module.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {Object.entries(byGroup)
            .filter(([g]) => filterGroup === "all" || g === filterGroup)
            .map(([group, data]) => {
              const groupProgress = data.total > 0 ? Math.round((data.passed / data.total) * 100) : 0;
              return (
                <Card key={group}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{group}</CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-emerald-700 bg-emerald-50">{data.passed} passed</Badge>
                        <Badge variant="outline" className="text-red-700 bg-red-50">{data.failed} failed</Badge>
                        <Badge variant="outline" className="text-slate-600">{data.total} total</Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => handleExport(group)}
                          disabled={exportingGroup === group}
                        >
                          {exportingGroup === group ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <FileDown className="w-3.5 h-3.5 mr-1" />}
                          PDF
                        </Button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 mt-2">
                      <div className="flex-1 bg-slate-200 rounded-full h-2 overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: `${groupProgress}%` }} />
                      </div>
                      <span className="text-xs text-slate-500">{groupProgress}%</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="divide-y divide-slate-100">
                      {data.records
                        .filter(r => filterStatus === "all" || r.status === filterStatus)
                        .map(r => {
                          const meta = STATUS_META[r.status] || STATUS_META.pending;
                          const Icon = meta.icon;
                          return (
                            <div key={r.id} className="flex items-center justify-between py-3">
                              <div className="flex items-center gap-3">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${meta.color}`}>
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div>
                                  <p className="text-sm font-medium text-slate-800">{r.page_label}{r.sub_module ? ` · ${r.sub_module}` : ""}</p>
                                  {r.comments && <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{r.comments}</p>}
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    {r.signed_by_name ? `Signed by ${r.signed_by_name}` : "Not signed"}
                                    {r.signature_date ? ` · ${format(new Date(r.signature_date), "MMM dd, yyyy HH:mm")}` : ""}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className={meta.color}>{meta.label}</Badge>
                                <Link to={createPageUrl(r.page_name)}>
                                  <Button size="sm" variant="ghost">Open</Button>
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      {data.records.filter(r => filterStatus === "all" || r.status === filterStatus).length === 0 && (
                        <p className="text-sm text-slate-400 py-3 text-center">No records match the current filter.</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
        </div>
      )}
    </div>
  );
}