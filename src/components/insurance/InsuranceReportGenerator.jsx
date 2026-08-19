import React, { useState } from 'react';
import { FileText, FileSpreadsheet, Filter, Loader2 } from 'lucide-react';
import { differenceInDays, parseISO, format, getYear } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import jsPDF from 'jspdf';

const CURRENT_YEAR = new Date().getFullYear();

function buildReportData(policies, employees, filters) {
  const { statusFilter, typeFilter, expiryFilter } = filters;
  const now = new Date();

  return policies
    .filter(p => {
      const matchStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchType = typeFilter === 'all' || p.insurance_type === typeFilter;
      let matchExpiry = true;
      if (expiryFilter === 'current_year' && p.expiry_date) {
        matchExpiry = getYear(parseISO(p.expiry_date)) === CURRENT_YEAR;
      } else if (expiryFilter === 'next_30' && p.expiry_date) {
        const d = differenceInDays(parseISO(p.expiry_date), now);
        matchExpiry = d >= 0 && d <= 30;
      } else if (expiryFilter === 'next_60' && p.expiry_date) {
        const d = differenceInDays(parseISO(p.expiry_date), now);
        matchExpiry = d >= 0 && d <= 60;
      } else if (expiryFilter === 'overdue' && p.expiry_date) {
        matchExpiry = differenceInDays(parseISO(p.expiry_date), now) < 0;
      }
      return matchStatus && matchType && matchExpiry;
    })
    .map(p => {
      const emp = employees.find(e => e.id === p.employee_id);
      const daysLeft = p.expiry_date ? differenceInDays(parseISO(p.expiry_date), now) : null;
      return {
        employeeName: emp ? `${emp.first_name} ${emp.last_name}` : 'Unknown',
        employeeId: emp?.employee_id || '—',
        department: emp?.department || '—',
        insuranceType: (p.insurance_type || '').charAt(0).toUpperCase() + (p.insurance_type || '').slice(1),
        provider: p.provider_name || '—',
        policyNumber: p.policy_number || '—',
        coverage: p.coverage_amount || 0,
        premium: p.premium_amount || 0,
        startDate: p.start_date ? format(parseISO(p.start_date), 'dd MMM yyyy') : '—',
        expiryDate: p.expiry_date ? format(parseISO(p.expiry_date), 'dd MMM yyyy') : '—',
        daysLeft,
        status: (p.status || 'active').charAt(0).toUpperCase() + (p.status || 'active').slice(1),
      };
    });
}

function generatePDF(rows) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  // Header bar
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 0, pageW, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Insurance Policy Report', 14, 14);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated: ${format(new Date(), 'dd MMM yyyy HH:mm')}  |  Year: ${CURRENT_YEAR}`, pageW - 14, 14, { align: 'right' });

  // Summary
  const totalPremium = rows.reduce((s, r) => s + r.premium, 0);
  const totalCoverage = rows.reduce((s, r) => s + r.coverage, 0);
  const activeCount = rows.filter(r => r.status === 'Active').length;
  const expiringSoon = rows.filter(r => r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 60).length;

  doc.setTextColor(30, 30, 30);
  doc.setFontSize(8.5);
  doc.text(
    `Total: ${rows.length}  |  Active: ${activeCount}  |  Expiring ≤60d: ${expiringSoon}  |  Monthly Premium: SAR ${totalPremium.toLocaleString()}  |  Coverage: SAR ${totalCoverage.toLocaleString()}`,
    14, 30
  );

  // Table setup
  const cols = [
    { header: 'Employee', width: 36 },
    { header: 'Emp ID', width: 18 },
    { header: 'Dept', width: 22 },
    { header: 'Type', width: 18 },
    { header: 'Provider', width: 26 },
    { header: 'Policy #', width: 24 },
    { header: 'Coverage (SAR)', width: 28 },
    { header: 'Premium/mo', width: 24 },
    { header: 'Start', width: 22 },
    { header: 'Expiry', width: 22 },
    { header: 'Days Left', width: 20 },
    { header: 'Status', width: 16 },
  ];

  const startX = 14;
  let y = 36;
  const rowH = 7;
  const headerH = 8;

  // Draw header row
  doc.setFillColor(5, 150, 105);
  doc.rect(startX, y, cols.reduce((s, c) => s + c.width, 0), headerH, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  let cx = startX;
  cols.forEach(col => {
    doc.text(col.header, cx + 2, y + 5.5);
    cx += col.width;
  });
  y += headerH;

  // Draw data rows
  doc.setFont('helvetica', 'normal');
  rows.forEach((r, i) => {
    if (y > 185) {
      doc.addPage();
      y = 14;
    }

    // Alternate row bg
    if (i % 2 === 0) {
      doc.setFillColor(245, 250, 248);
      doc.rect(startX, y, cols.reduce((s, c) => s + c.width, 0), rowH, 'F');
    }

    const daysStr = r.daysLeft !== null
      ? (r.daysLeft < 0 ? `${Math.abs(r.daysLeft)}d ov.` : `${r.daysLeft}d`)
      : '—';

    const cellValues = [
      r.employeeName, r.employeeId, r.department, r.insuranceType,
      r.provider, r.policyNumber,
      r.coverage ? r.coverage.toLocaleString() : '—',
      r.premium ? r.premium.toLocaleString() : '—',
      r.startDate, r.expiryDate, daysStr, r.status
    ];

    cx = startX;
    cellValues.forEach((val, ci) => {
      // Color coding
      if (ci === 10 && r.daysLeft !== null) {
        if (r.daysLeft < 0) doc.setTextColor(220, 38, 38);
        else if (r.daysLeft <= 30) doc.setTextColor(239, 68, 68);
        else if (r.daysLeft <= 60) doc.setTextColor(217, 119, 6);
        else doc.setTextColor(50, 50, 50);
      } else if (ci === 11) {
        if (r.status === 'Active') doc.setTextColor(5, 150, 105);
        else if (r.status === 'Expired') doc.setTextColor(220, 38, 38);
        else if (r.status === 'Pending') doc.setTextColor(217, 119, 6);
        else doc.setTextColor(100, 100, 100);
      } else {
        doc.setTextColor(50, 50, 50);
      }
      doc.setFontSize(7);
      const colW = cols[ci].width;
      // Truncate text to fit
      const maxChars = Math.floor(colW / 1.8);
      const display = val.length > maxChars ? val.substring(0, maxChars - 1) + '…' : val;
      doc.text(display, cx + 2, y + 4.8);
      cx += colW;
    });

    // Row border
    doc.setDrawColor(220, 220, 220);
    doc.line(startX, y + rowH, cx - cols[cols.length - 1].width + cols.reduce((s, c) => s + c.width, 0), y + rowH);

    y += rowH;
  });

  // Footer
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text(`Page ${i} of ${pageCount}  —  MadratHR Insurance Report`, 14, doc.internal.pageSize.getHeight() - 5);
  }

  doc.save(`Insurance_Report_${CURRENT_YEAR}_${format(new Date(), 'yyyyMMdd')}.pdf`);
}

async function generateExcel(rows) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MadratHR';

  const ws = wb.addWorksheet('Insurance Policies', { views: [{ state: 'frozen', ySplit: 3 }] });

  // Title
  ws.mergeCells('A1:L1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `Insurance Policy Report — ${CURRENT_YEAR}`;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF10B981' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  // Sub-title
  ws.mergeCells('A2:L2');
  const totalPremium = rows.reduce((s, r) => s + r.premium, 0);
  const totalCoverage = rows.reduce((s, r) => s + r.coverage, 0);
  const subCell = ws.getCell('A2');
  subCell.value = `Total: ${rows.length} policies  |  Monthly Premiums: SAR ${totalPremium.toLocaleString()}  |  Coverage: SAR ${totalCoverage.toLocaleString()}  |  ${format(new Date(), 'dd MMM yyyy HH:mm')}`;
  subCell.font = { size: 9, color: { argb: 'FF374151' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 18;

  // Headers
  const headers = ['Employee Name', 'Employee ID', 'Department', 'Type', 'Provider', 'Policy #', 'Coverage (SAR)', 'Premium/mo (SAR)', 'Start Date', 'Expiry Date', 'Days Left', 'Status'];
  const headerRow = ws.addRow(headers);
  headerRow.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  ws.getRow(3).height = 20;

  // Data
  rows.forEach((r, idx) => {
    const daysStr = r.daysLeft !== null ? (r.daysLeft < 0 ? `${Math.abs(r.daysLeft)}d overdue` : `${r.daysLeft}d`) : '—';
    const row = ws.addRow([
      r.employeeName, r.employeeId, r.department, r.insuranceType, r.provider, r.policyNumber,
      r.coverage, r.premium, r.startDate, r.expiryDate, daysStr, r.status
    ]);

    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF0FDF4';
    row.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { vertical: 'middle' };
    });

    const sc = row.getCell(12);
    if (r.status === 'Active') sc.font = { color: { argb: 'FF059669' }, bold: true };
    else if (r.status === 'Expired') sc.font = { color: { argb: 'FFDC2626' }, bold: true };
    else if (r.status === 'Pending') sc.font = { color: { argb: 'FFD97706' }, bold: true };

    const dc = row.getCell(11);
    if (r.daysLeft !== null) {
      if (r.daysLeft < 0) dc.font = { color: { argb: 'FFDC2626' }, bold: true };
      else if (r.daysLeft <= 30) dc.font = { color: { argb: 'FFEF4444' }, bold: true };
      else if (r.daysLeft <= 60) dc.font = { color: { argb: 'FFD97706' }, bold: true };
    }

    row.getCell(7).numFmt = '#,##0';
    row.getCell(8).numFmt = '#,##0';
  });

  // Summary sheet
  const ws2 = wb.addWorksheet('Summary');
  ws2.mergeCells('A1:B1');
  const s1 = ws2.getCell('A1');
  s1.value = 'Insurance Summary';
  s1.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  s1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF10B981' } };
  s1.alignment = { horizontal: 'center' };
  ws2.getRow(1).height = 24;

  [
    ['Metric', 'Value'],
    ['Total Policies', rows.length],
    ['Active', rows.filter(r => r.status === 'Active').length],
    ['Expired', rows.filter(r => r.status === 'Expired').length],
    ['Pending', rows.filter(r => r.status === 'Pending').length],
    ['Expiring ≤30 days', rows.filter(r => r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 30).length],
    ['Expiring ≤60 days', rows.filter(r => r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 60).length],
    ['Total Monthly Premiums (SAR)', totalPremium],
    ['Total Coverage (SAR)', totalCoverage],
  ].forEach((rowData, i) => {
    const row = ws2.addRow(rowData);
    if (i === 0) row.eachCell(c => { c.font = { bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } }; });
    else if (i % 2 === 0) row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } }; });
  });
  ws2.getColumn(1).width = 30;
  ws2.getColumn(2).width = 20;

  // Column widths for main sheet
  [24, 12, 16, 14, 20, 18, 16, 16, 14, 14, 12, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Insurance_Report_${CURRENT_YEAR}_${format(new Date(), 'yyyyMMdd')}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function InsuranceReportGenerator({ policies = [], employees = [], open, onClose }) {
  const [statusFilter, setStatusFilter] = useState('active');
  const [typeFilter, setTypeFilter] = useState('all');
  const [expiryFilter, setExpiryFilter] = useState('current_year');
  const [generating, setGenerating] = useState(null);

  const filters = { statusFilter, typeFilter, expiryFilter };
  const rows = buildReportData(policies, employees, filters);

  const totalPremium = rows.reduce((s, r) => s + r.premium, 0);
  const expiringSoon = rows.filter(r => r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 60).length;

  const handlePDF = async () => {
    if (rows.length === 0) { toast.error('No data matches the selected filters.'); return; }
    setGenerating('pdf');
    try { generatePDF(rows); toast.success('PDF downloaded!'); } catch { toast.error('Failed to generate PDF.'); }
    setGenerating(null);
  };

  const handleExcel = async () => {
    if (rows.length === 0) { toast.error('No data matches the selected filters.'); return; }
    setGenerating('excel');
    try { await generateExcel(rows); toast.success('Excel downloaded!'); } catch { toast.error('Failed to generate Excel.'); }
    setGenerating(null);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileText className="w-5 h-5 text-emerald-600" /> Insurance Report Generator
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <Card className="border border-slate-200">
            <CardHeader className="py-3 px-4 bg-slate-50 border-b">
              <CardTitle className="text-sm flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-500" /> Report Filters
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label className="text-xs font-semibold text-slate-600 mb-1.5 block">Status</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-600 mb-1.5 block">Insurance Type</Label>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {['health','life','medical','dental','vision','disability','other'].map(t => (
                      <SelectItem key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-600 mb-1.5 block">Expiry Window</Label>
                <Select value={expiryFilter} onValueChange={setExpiryFilter}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Expiries</SelectItem>
                    <SelectItem value="current_year">Current Year ({CURRENT_YEAR})</SelectItem>
                    <SelectItem value="next_30">Expiring in 30 Days</SelectItem>
                    <SelectItem value="next_60">Expiring in 60 Days</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Preview Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Policies', value: rows.length, color: 'text-slate-700 bg-slate-100' },
              { label: 'Active', value: rows.filter(r => r.status === 'Active').length, color: 'text-emerald-700 bg-emerald-100' },
              { label: 'Expiring Soon', value: expiringSoon, color: 'text-amber-700 bg-amber-100' },
              { label: 'Monthly Premium', value: `SAR ${totalPremium.toLocaleString()}`, color: 'text-blue-700 bg-blue-100' },
            ].map(stat => (
              <div key={stat.label} className={`rounded-xl px-3 py-2.5 text-center ${stat.color}`}>
                <p className="text-xs font-medium opacity-80">{stat.label}</p>
                <p className="text-base font-bold">{stat.value}</p>
              </div>
            ))}
          </div>

          {rows.length === 0 && (
            <p className="text-center text-sm text-slate-400 py-2">No policies match the selected filters.</p>
          )}

          <div className="flex gap-3 pt-1">
            <Button onClick={handlePDF} disabled={!!generating || rows.length === 0} className="flex-1 bg-red-600 hover:bg-red-700 text-white gap-2">
              {generating === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              Download PDF
            </Button>
            <Button onClick={handleExcel} disabled={!!generating || rows.length === 0} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white gap-2">
              {generating === 'excel' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              Download Excel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}