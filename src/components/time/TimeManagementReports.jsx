import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval, getDay } from "date-fns";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import JSZip from "jszip";
import {
  FileDown, Users, Building2, LayoutGrid, Calendar,
  Clock, TrendingUp, AlertTriangle, CheckCircle2, XCircle, BarChart3, RefreshCw, ChevronDown, FileSpreadsheet, FileText
} from "lucide-react";

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const STATUS_COLORS = {
  present: "bg-emerald-100 text-emerald-700",
  absent: "bg-red-100 text-red-700",
  late: "bg-amber-100 text-amber-700",
  half_day: "bg-orange-100 text-orange-700",
  on_leave: "bg-blue-100 text-blue-700",
  weekend: "bg-slate-100 text-slate-500",
  holiday: "bg-purple-100 text-purple-700",
  forgot_punch_out: "bg-rose-100 text-rose-700",
};

// ─── helpers ──────────────────────────────────────────────────────────────────

function buildEmployeeRows({ emp, days, attendanceMap, shiftAssignments, shiftMap, companyName }) {
  const rows = [];
  for (const day of days) {
    const dateStr = format(day, "yyyy-MM-dd");
    const existing = attendanceMap[`${emp.id}_${dateStr}`];
    if (existing) {
      rows.push({
        date: dateStr,
        clock_in: existing.clock_in || "",
        clock_out: existing.clock_out || "",
        hours: existing.actual_hours?.toFixed(2) || "0.00",
        overtime: existing.overtime_hours?.toFixed(2) || "0.00",
        status: existing.status || "",
        late_by: existing.late_by || 0,
      });
    } else {
      const assignment = shiftAssignments.find(sa =>
        sa.employee_id === emp.id &&
        sa.status === "active" &&
        sa.start_date <= dateStr &&
        (!sa.end_date || sa.end_date >= dateStr)
      );
      const shift = assignment ? shiftMap[assignment.shift_id] : null;
      const dayName = DAY_NAMES[getDay(day)];
      const isWorkingDay = shift ? (shift.working_days || []).includes(dayName) : false;
      rows.push({
        date: dateStr,
        clock_in: "",
        clock_out: "",
        hours: "0.00",
        overtime: "0.00",
        status: isWorkingDay ? "absent" : "weekend",
        late_by: 0,
      });
    }
  }
  return rows;
}

// Returns { filename, buffer } per employee when returnBuffers=true, else downloads directly
async function generateExcelForEmployees({ targetEmployees, days, attendanceMap, shiftAssignments, shiftMap, getCompany, dateFrom, dateTo, returnBuffers = false }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "MadratHR";
  workbook.created = new Date();

  const HEADERS = ["Date", "Clock In", "Clock Out", "Hours Worked", "Overtime (h)", "Late (min)", "Status"];
  const COL_WIDTHS = [14, 12, 12, 14, 14, 12, 14];

  // Status fill colours (light)
  const STATUS_FILLS = {
    present:          { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } },
    absent:           { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } },
    late:             { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } },
    half_day:         { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } },
    on_leave:         { type: "pattern", pattern: "solid", fgColor: { argb: "FFE0F2FE" } },
    weekend:          { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } },
    holiday:          { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDE9FE" } },
    forgot_punch_out: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF1F2" } },
  };

  for (const emp of targetEmployees) {
    const comp = getCompany(emp.company_id);
    const rows = buildEmployeeRows({ emp, days, attendanceMap, shiftAssignments, shiftMap, companyName: comp?.name_en || "" });

    const sheetName = `${emp.first_name} ${emp.last_name}`.substring(0, 31);
    const ws = workbook.addWorksheet(sheetName);

    // ── Title block ──────────────────────────────────────────────────────────
    ws.mergeCells("A1:G1");
    const titleCell = ws.getCell("A1");
    titleCell.value = "Attendance Report";
    titleCell.font = { bold: true, size: 16, color: { argb: "FF059669" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(1).height = 28;

    ws.mergeCells("A2:G2");
    const nameCell = ws.getCell("A2");
    nameCell.value = `Employee: ${emp.first_name} ${emp.last_name}  |  ID: ${emp.employee_id}  |  Dept: ${emp.department || "—"}  |  Company: ${comp?.name_en || "—"}`;
    nameCell.font = { size: 11, bold: true };
    nameCell.alignment = { horizontal: "center" };
    ws.getRow(2).height = 20;

    ws.mergeCells("A3:G3");
    const periodCell = ws.getCell("A3");
    periodCell.value = `Period: ${dateFrom}  →  ${dateTo}`;
    periodCell.font = { size: 10, italic: true, color: { argb: "FF64748B" } };
    periodCell.alignment = { horizontal: "center" };
    ws.getRow(3).height = 16;

    ws.addRow([]); // spacer row 4

    // ── Header row ───────────────────────────────────────────────────────────
    const headerRow = ws.addRow(HEADERS); // row 5
    headerRow.height = 22;
    headerRow.eachCell(cell => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF059669" } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = {
        top: { style: "thin" }, bottom: { style: "thin" },
        left: { style: "thin" }, right: { style: "thin" }
      };
    });

    // ── Data rows ────────────────────────────────────────────────────────────
    for (const r of rows) {
      const dataRow = ws.addRow([
        r.date, r.clock_in, r.clock_out, r.hours, r.overtime, r.late_by,
        r.status.replace(/_/g, " ").toUpperCase()
      ]);
      dataRow.height = 18;
      const fill = STATUS_FILLS[r.status] || STATUS_FILLS.weekend;
      dataRow.eachCell((cell, colNumber) => {
        cell.fill = fill;
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } }
        };
        // Lock / protect every cell
        cell.protection = { locked: true };
      });
    }

    // ── Summary row ──────────────────────────────────────────────────────────
    ws.addRow([]);
    const totalHours = rows.reduce((s, r) => s + parseFloat(r.hours), 0);
    const totalOT = rows.reduce((s, r) => s + parseFloat(r.overtime), 0);
    const presentDays = rows.filter(r => ["present", "late", "half_day"].includes(r.status)).length;
    const absentDays = rows.filter(r => r.status === "absent").length;
    const summaryRow = ws.addRow(["SUMMARY", "", "", `Total: ${totalHours.toFixed(2)}h`, `OT: ${totalOT.toFixed(2)}h`, "", `Present: ${presentDays}  Absent: ${absentDays}`]);
    summaryRow.eachCell(cell => {
      cell.font = { bold: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      cell.border = { top: { style: "medium" } };
    });

    // ── Column widths & protection ───────────────────────────────────────────
    COL_WIDTHS.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.protect("madrat-readonly", {
      selectLockedCells: true,
      selectUnlockedCells: false,
      formatCells: false,
      formatColumns: false,
      formatRows: false,
      insertRows: false,
      insertColumns: false,
      deleteRows: false,
      deleteColumns: false,
      sort: false,
      autoFilter: false,
    });
  }

  // ── Download ─────────────────────────────────────────────────────────────
  const buffer = await workbook.xlsx.writeBuffer();
  if (returnBuffers) return buffer;
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `attendance_report_${dateFrom}_${dateTo}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

// Returns array of { filename, buffer } when returnBuffers=true, else saves files directly
function generatePDFForEmployees({ targetEmployees, days, attendanceMap, shiftAssignments, shiftMap, getCompany, dateFrom, dateTo, returnBuffers = false }) {
  const results = [];
  for (const emp of targetEmployees) {
    const comp = getCompany(emp.company_id);
    const rows = buildEmployeeRows({ emp, days, attendanceMap, shiftAssignments, shiftMap });

    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 8;
    const colWidths = [24, 19, 19, 20, 22, 18, 24];
    const rowH = 5.5;
    const headers = ["Date", "Clock In", "Clock Out", "Hours", "Overtime (h)", "Late (min)", "Status"];

    const drawPageHeader = () => {
      // Title bar
      doc.setFillColor(5, 150, 105);
      doc.rect(0, 0, pageW, 14, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Attendance Report", pageW / 2, 6, { align: "center" });
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.text(`${emp.first_name} ${emp.last_name}  |  ID: ${emp.employee_id}  |  ${emp.department || ""}  |  ${comp?.name_en || ""}`, pageW / 2, 11, { align: "center" });

      // Period
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(7);
      doc.text(`Period: ${dateFrom}  →  ${dateTo}`, pageW / 2, 16, { align: "center" });
      doc.setTextColor(0, 0, 0);
    };

    const drawTableHeader = (y) => {
      doc.setFillColor(5, 150, 105);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(7);
      doc.setFont("helvetica", "bold");
      let x = margin;
      headers.forEach((h, i) => {
        doc.rect(x, y, colWidths[i], rowH, "F");
        doc.text(h, x + colWidths[i] / 2, y + rowH - 2, { align: "center" });
        x += colWidths[i];
      });
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal");
      return y + rowH;
    };

    const STATUS_RGBA = {
      present:          [209, 250, 229],
      absent:           [254, 226, 226],
      late:             [254, 243, 199],
      half_day:         [255, 237, 213],
      on_leave:         [224, 242, 254],
      weekend:          [241, 245, 249],
      holiday:          [237, 233, 254],
      forgot_punch_out: [255, 241, 242],
    };

    drawPageHeader();
    let y = 19;
    y = drawTableHeader(y);

    rows.forEach((r, idx) => {
      if (y + rowH > doc.internal.pageSize.getHeight() - 10) {
        doc.addPage();
        drawPageHeader();
        y = 19;
        y = drawTableHeader(y);
      }
      const fill = STATUS_RGBA[r.status] || [241, 245, 249];
      doc.setFillColor(...fill);
      let x = margin;
      const cells = [r.date, r.clock_in || "—", r.clock_out || "—", `${r.hours}h`, `${r.overtime}h`, `${r.late_by} min`, r.status.replace(/_/g, " ").toUpperCase()];
      cells.forEach((val, i) => {
        doc.rect(x, y, colWidths[i], rowH, "F");
        doc.setDrawColor(226, 232, 240);
        doc.rect(x, y, colWidths[i], rowH, "S");
        doc.setFontSize(6.5);
        doc.setTextColor(30, 41, 59);
        doc.text(String(val), x + colWidths[i] / 2, y + rowH - 1.5, { align: "center" });
        x += colWidths[i];
      });
      y += rowH;
    });

    // Summary footer
    const totalHours = rows.reduce((s, r) => s + parseFloat(r.hours), 0);
    const totalOT = rows.reduce((s, r) => s + parseFloat(r.overtime), 0);
    const presentDays = rows.filter(r => ["present", "late", "half_day"].includes(r.status)).length;
    const absentDays = rows.filter(r => r.status === "absent").length;

    y += 2;
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, colWidths.reduce((a, b) => a + b, 0), 7, "F");
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(5, 150, 105);
    doc.text(
      `Total Hours: ${totalHours.toFixed(2)}h  |  Overtime: ${totalOT.toFixed(2)}h  |  Present: ${presentDays} days  |  Absent: ${absentDays} days`,
      pageW / 2, y + 5, { align: "center" }
    );

    // Page numbers
    const pageCount = doc.internal.getNumberOfPages();
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.setFont("helvetica", "normal");
      doc.text(`Page ${p} of ${pageCount}`, pageW - margin, doc.internal.pageSize.getHeight() - 5, { align: "right" });
    }

    const filename = `${emp.first_name}_${emp.last_name}_attendance_${dateFrom}_${dateTo}.pdf`;
    if (returnBuffers) {
      results.push({ filename, buffer: doc.output("arraybuffer") });
    } else {
      doc.save(filename);
    }
  }
  if (returnBuffers) return results;
}

// ─── Main Component ────────────────────────────────────────────────────────────

export default function TimeManagementReports() {
  const today = new Date();
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState(format(startOfMonth(today), "yyyy-MM-dd"));
  const [dateTo, setDateTo] = useState(format(endOfMonth(today), "yyyy-MM-dd"));
  const [generating, setGenerating] = useState(false);

  const { data: employees = [], isLoading: loadingEmps } = useQuery({
    queryKey: ["employees"],
    queryFn: () => base44.entities.Employee.list(),
  });

  const { data: companies = [] } = useQuery({
    queryKey: ["companies"],
    queryFn: () => base44.entities.Company.list(),
  });

  const { data: attendances = [], isLoading: loadingAtt } = useQuery({
    queryKey: ["attendances-all"],
    queryFn: () => base44.entities.Attendance.list("-date", 2000),
  });

  const { data: shiftAssignments = [] } = useQuery({
    queryKey: ["shift-assignments-all"],
    queryFn: () => base44.entities.ShiftAssignment.list(),
  });

  const { data: shifts = [] } = useQuery({
    queryKey: ["shifts-all"],
    queryFn: () => base44.entities.Shift.list(),
  });

  const departments = useMemo(() => {
    return [...new Set(employees.map(e => e.department).filter(Boolean))].sort();
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      if (companyFilter !== "all" && emp.company_id !== companyFilter) return false;
      if (departmentFilter !== "all" && emp.department !== departmentFilter) return false;
      return true;
    });
  }, [employees, companyFilter, departmentFilter]);

  const empIds = useMemo(() => new Set(filteredEmployees.map(e => e.id)), [filteredEmployees]);

  const filtered = useMemo(() => {
    return attendances.filter(a => {
      if (!empIds.has(a.employee_id)) return false;
      if (employeeFilter !== "all" && a.employee_id !== employeeFilter) return false;
      if (a.date < dateFrom || a.date > dateTo) return false;
      return true;
    });
  }, [attendances, empIds, employeeFilter, dateFrom, dateTo]);

  const stats = useMemo(() => {
    const total = filtered.length;
    const present = filtered.filter(a => a.status === "present").length;
    const absent = filtered.filter(a => a.status === "absent").length;
    const late = filtered.filter(a => a.late_by > 0).length;
    const totalOT = filtered.reduce((s, a) => s + (a.overtime_hours || 0), 0);
    const totalHours = filtered.reduce((s, a) => s + (a.actual_hours || 0), 0);
    return { total, present, absent, late, totalOT, totalHours };
  }, [filtered]);

  const getEmployee = (id) => employees.find(e => e.id === id);
  const getCompany = (id) => companies.find(c => c.id === id);

  // Shared data prep for full reports
  const getReportParams = () => {
    const targetEmployees = filteredEmployees.filter(e =>
      employeeFilter === "all" ? true : e.id === employeeFilter
    );
    const days = eachDayOfInterval({ start: parseISO(dateFrom), end: parseISO(dateTo) });
    const attendanceMap = {};
    attendances.forEach(a => { attendanceMap[`${a.employee_id}_${a.date}`] = a; });
    const shiftMap = {};
    shifts.forEach(s => { shiftMap[s.id] = s; });
    return { targetEmployees, days, attendanceMap, shiftMap };
  };

  const handleGenerateExcel = async () => {
    setGenerating(true);
    const { targetEmployees, days, attendanceMap, shiftMap } = getReportParams();
    const isAll = employeeFilter === "all" && targetEmployees.length > 1;
    if (isAll) {
      // One workbook per employee → zip
      const zip = new JSZip();
      for (const emp of targetEmployees) {
        const buf = await generateExcelForEmployees({
          targetEmployees: [emp], days, attendanceMap, shiftAssignments, shiftMap, getCompany, dateFrom, dateTo, returnBuffers: true
        });
        zip.file(`${emp.first_name}_${emp.last_name}_attendance_${dateFrom}_${dateTo}.xlsx`, buf);
      }
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance_reports_${dateFrom}_${dateTo}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      await generateExcelForEmployees({ targetEmployees, days, attendanceMap, shiftAssignments, shiftMap, getCompany, dateFrom, dateTo });
    }
    setGenerating(false);
  };

  const handleGeneratePDF = async () => {
    setGenerating(true);
    const { targetEmployees, days, attendanceMap, shiftMap } = getReportParams();
    const isAll = employeeFilter === "all" && targetEmployees.length > 1;
    if (isAll) {
      // One PDF per employee → zip
      const zip = new JSZip();
      const results = generatePDFForEmployees({
        targetEmployees, days, attendanceMap, shiftAssignments, shiftMap, getCompany, dateFrom, dateTo, returnBuffers: true
      });
      for (const { filename, buffer } of results) {
        zip.file(filename, buffer);
      }
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance_reports_${dateFrom}_${dateTo}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      generatePDFForEmployees({ targetEmployees, days, attendanceMap, shiftAssignments, shiftMap, getCompany, dateFrom, dateTo });
    }
    setGenerating(false);
  };

  const handleExportCSV = () => {
    const headers = ["Employee", "Employee ID", "Company", "Department", "Date", "Clock In", "Clock Out", "Hours", "Overtime", "Status", "Late By (min)"];
    const rows = filtered.map(a => {
      const emp = getEmployee(a.employee_id);
      const comp = getCompany(emp?.company_id);
      return [
        `${emp?.first_name || ""} ${emp?.last_name || ""}`,
        emp?.employee_id || "",
        comp?.name_en || "",
        emp?.department || "",
        a.date,
        a.clock_in || "",
        a.clock_out || "",
        a.actual_hours?.toFixed(2) || "0",
        a.overtime_hours?.toFixed(2) || "0",
        a.status || "",
        a.late_by || "0",
      ];
    });
    const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance_report_${dateFrom}_${dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isLoading = loadingEmps || loadingAtt;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b bg-gradient-to-r from-teal-50 to-white pb-4">
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <BarChart3 className="w-5 h-5 text-teal-600" />
            Attendance Reports
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-slate-600"><Building2 className="w-3.5 h-3.5" /> Company</Label>
              <Select value={companyFilter} onValueChange={v => { setCompanyFilter(v); setEmployeeFilter("all"); }}>
                <SelectTrigger><SelectValue placeholder="All Companies" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Companies</SelectItem>
                  {companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name_en}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-slate-600"><LayoutGrid className="w-3.5 h-3.5" /> Department</Label>
              <Select value={departmentFilter} onValueChange={v => { setDepartmentFilter(v); setEmployeeFilter("all"); }}>
                <SelectTrigger><SelectValue placeholder="All Departments" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {departments.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-slate-600"><Users className="w-3.5 h-3.5" /> Employee</Label>
              <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
                <SelectTrigger><SelectValue placeholder="All Employees" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Employees</SelectItem>
                  {filteredEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-slate-600"><Calendar className="w-3.5 h-3.5" /> From</Label>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-slate-600"><Calendar className="w-3.5 h-3.5" /> To</Label>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: "Total Records", value: stats.total, icon: Calendar, color: "text-slate-600", bg: "bg-slate-50" },
          { label: "Present", value: stats.present, icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Absent", value: stats.absent, icon: XCircle, color: "text-red-600", bg: "bg-red-50" },
          { label: "Late Arrivals", value: stats.late, icon: AlertTriangle, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Total Hours", value: `${stats.totalHours.toFixed(1)}h`, icon: Clock, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Overtime", value: `${stats.totalOT.toFixed(1)}h`, icon: TrendingUp, color: "text-purple-600", bg: "bg-purple-50" },
        ].map(s => (
          <Card key={s.label} className="border-0 shadow-sm">
            <CardContent className={`p-4 ${s.bg} rounded-xl`}>
              <div className="flex items-center gap-2 mb-1">
                <s.icon className={`w-4 h-4 ${s.color}`} />
                <span className="text-xs text-slate-500">{s.label}</span>
              </div>
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Records Table */}
      <Card className="border-0 shadow-lg">
        <CardHeader className="border-b flex flex-row items-center justify-between">
          <CardTitle className="text-slate-800 text-base">
            Attendance Records
            <span className="ml-2 text-sm font-normal text-slate-400">({filtered.length} records)</span>
          </CardTitle>
          <div className="flex items-center gap-2">
            {/* Generate Full Report dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700"
                  disabled={generating || filteredEmployees.length === 0}
                >
                  {generating ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <FileDown className="w-4 h-4 mr-2" />}
                  Generate Full Report
                  <ChevronDown className="w-3.5 h-3.5 ml-1" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={handleGenerateExcel} className="gap-2 cursor-pointer">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  Export as Excel (.xlsx)
                  <span className="ml-auto text-xs text-slate-400">1 sheet / employee</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleGeneratePDF} className="gap-2 cursor-pointer">
                  <FileText className="w-4 h-4 text-red-500" />
                  Export as PDF
                  <span className="ml-auto text-xs text-slate-400">1 file / employee</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Quick CSV export */}
            <Button onClick={handleExportCSV} size="sm" variant="outline" disabled={filtered.length === 0}>
              <FileDown className="w-4 h-4 mr-2" /> Export CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <Calendar className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No attendance records for selected filters</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    {["Employee", "ID", "Company", "Department", "Date", "Clock In", "Clock Out", "Hours", "Overtime (h)", "Late (min)", "Status"].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map(a => {
                    const emp = getEmployee(a.employee_id);
                    const comp = getCompany(emp?.company_id);
                    return (
                      <tr key={a.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 text-sm font-medium text-slate-800 whitespace-nowrap">{emp ? `${emp.first_name} ${emp.last_name}` : "—"}</td>
                        <td className="px-4 py-3 text-sm text-slate-500 whitespace-nowrap">{emp?.employee_id || "—"}</td>
                        <td className="px-4 py-3 text-sm text-slate-500 whitespace-nowrap">{comp?.name_en || "—"}</td>
                        <td className="px-4 py-3 text-sm text-slate-500 whitespace-nowrap">{emp?.department || "—"}</td>
                        <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap font-medium">{format(parseISO(a.date), "dd MMM yyyy")}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-emerald-600 whitespace-nowrap">{a.clock_in || "—"}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-slate-600 whitespace-nowrap">{a.clock_out || "—"}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-blue-600 whitespace-nowrap">{a.actual_hours?.toFixed(2) || "0.00"}h</td>
                        <td className="px-4 py-3 text-sm font-semibold text-purple-600 whitespace-nowrap">{a.overtime_hours?.toFixed(2) || "0.00"}h</td>
                        <td className="px-4 py-3 text-sm text-amber-600 font-semibold whitespace-nowrap">{a.late_by || 0} min</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge className={`${STATUS_COLORS[a.status] || "bg-slate-100 text-slate-600"} border-0 text-xs capitalize`}>
                            {a.status?.replace("_", " ") || "—"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}