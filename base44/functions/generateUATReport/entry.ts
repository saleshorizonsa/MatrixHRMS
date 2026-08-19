import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { jsPDF } from 'npm:jspdf@2.5.1';

const STATUS_LABELS = {
  passed: 'Passed',
  failed: 'Failed',
  pending: 'Pending',
  in_progress: 'In Progress'
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { module_group } = await req.json();
    const records = await base44.asServiceRole.entities.UATRecord.list('-updated_date');

    const filtered = module_group && module_group !== 'all'
      ? records.filter(r => r.module_group === module_group)
      : records;

    const groups = {};
    filtered.forEach(r => {
      const g = r.module_group || 'Uncategorized';
      if (!groups[g]) groups[g] = [];
      groups[g].push(r);
    });

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    let y = margin;

    // Title
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('UAT Sign-off Report', margin, y);
    y += 8;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    const scopeText = module_group && module_group !== 'all'
      ? `Module: ${module_group}`
      : 'All Modules';
    doc.text(`${scopeText} | Generated on ${new Date().toLocaleString()} by ${user.full_name || user.email}`, margin, y);
    y += 6;

    const total = filtered.length;
    const passed = filtered.filter(r => r.status === 'passed').length;
    const failed = filtered.filter(r => r.status === 'failed').length;
    const inProgress = filtered.filter(r => r.status === 'in_progress').length;
    const pending = filtered.filter(r => r.status === 'pending').length;
    const progressPct = total > 0 ? Math.round((passed / total) * 100) : 0;

    doc.setTextColor(0);
    doc.setFontSize(9);
    doc.text(`Total: ${total}  |  Passed: ${passed}  |  Failed: ${failed}  |  In Progress: ${inProgress}  |  Pending: ${pending}  |  Progress: ${progressPct}%`, margin, y);
    y += 8;

    Object.entries(groups).forEach(([group, groupRecords]) => {
      if (y > pageHeight - 30) { doc.addPage(); y = margin; }

      // Group header
      doc.setFillColor(240, 253, 244);
      doc.rect(margin, y - 4, pageWidth - 2 * margin, 8, 'F');
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(6, 78, 59);
      doc.text(group, margin + 2, y + 1);
      const gPassed = groupRecords.filter(r => r.status === 'passed').length;
      const gTotal = groupRecords.length;
      doc.setFontSize(9);
      doc.text(`${gPassed}/${gTotal} passed`, pageWidth - margin - 20, y + 1);
      y += 10;

      groupRecords.forEach(r => {
        if (y > pageHeight - 20) { doc.addPage(); y = margin; }

        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0);
        const label = r.page_label || r.page_name;
        const sub = r.sub_module ? ` - ${r.sub_module}` : '';
        doc.text(`${label}${sub}`, margin, y);
        const statusColor = r.status === 'passed' ? [16, 185, 129] : r.status === 'failed' ? [239, 68, 68] : r.status === 'in_progress' ? [245, 158, 11] : [100, 116, 139];
        doc.setTextColor(...statusColor);
        doc.text(STATUS_LABELS[r.status] || r.status, pageWidth - margin - 25, y);
        y += 5;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        if (r.signed_by_name) {
          const dateStr = r.signature_date ? new Date(r.signature_date).toLocaleString() : '';
          doc.text(`Signed by: ${r.signed_by_name}${dateStr ? ' | ' + dateStr : ''}`, margin + 2, y);
          y += 4;
        }
        if (r.comments) {
          const lines = doc.splitTextToSize(`Comments: ${r.comments}`, pageWidth - 2 * margin - 4);
          doc.text(lines, margin + 2, y);
          y += lines.length * 4;
        }

        // History
        if (r.history && r.history.length > 0) {
          doc.setFontSize(7);
          doc.setTextColor(148, 163, 184);
          doc.text(`History (${r.history.length} changes):`, margin + 2, y);
          y += 3.5;
          r.history.slice().reverse().forEach(h => {
            if (y > pageHeight - 15) { doc.addPage(); y = margin; }
            const hDate = h.signature_date ? new Date(h.signature_date).toLocaleString() : '';
            doc.text(`- ${STATUS_LABELS[h.status] || h.status} | ${h.signed_by_name || 'Unknown'} | ${hDate}${h.comments ? ' | ' + h.comments.substring(0, 50) : ''}`, margin + 4, y);
            y += 3.5;
          });
        }

        doc.setDrawColor(226, 232, 240);
        doc.line(margin, y, pageWidth - margin, y);
        y += 5;
        doc.setTextColor(71, 85, 105);
        doc.setFontSize(8);
      });
    });

    // Footer
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth / 2, pageHeight - 8, { align: 'center' });
    }

    const pdfBytes = doc.output('arraybuffer');
    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="UAT_Report_${(module_group || 'all').replace(/\s+/g, '_')}.pdf"`
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});