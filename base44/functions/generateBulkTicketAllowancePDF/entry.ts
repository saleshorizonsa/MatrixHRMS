import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@4.0.0';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { claims, employeeData, dependents } = await req.json();

    const doc = new jsPDF();

    // Header
    doc.setFontSize(20);
    doc.text('Bulk Ticket Allowance Claims', 20, 20);

    doc.setFontSize(10);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 20, 30);

    // Employee Information
    doc.setFontSize(14);
    doc.text('Employee Information', 20, 45);
    doc.setFontSize(10);
    doc.text(`Name: ${employeeData.first_name} ${employeeData.last_name}`, 20, 55);
    doc.text(`Employee ID: ${employeeData.employee_id}`, 20, 62);
    doc.text(`Department: ${employeeData.department || 'N/A'}`, 20, 69);

    // Summary
    doc.setFontSize(14);
    doc.text('Claims Summary', 20, 85);
    doc.setFontSize(10);
    doc.text(`Total Claims: ${claims.length}`, 20, 95);
    const totalAmount = claims.reduce((sum, c) => sum + c.ticket_amount, 0);
    doc.text(`Total Amount: ${totalAmount.toLocaleString()} SAR`, 20, 102);

    // Claims Details
    let yPos = 120;
    doc.setFontSize(12);
    doc.text('Individual Claims:', 20, yPos);
    yPos += 10;

    claims.forEach((claim, index) => {
      // Check if we need a new page
      if (yPos > 250) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFontSize(11);
      doc.text(`${index + 1}. ${claim.claim_for === 'employee' ? 'Employee' : claim.dependent_name}`, 20, yPos);
      yPos += 6;

      doc.setFontSize(9);
      doc.text(`Destination: ${claim.travel_destination}`, 25, yPos);
      yPos += 5;
      doc.text(`Travel: ${new Date(claim.travel_date_start).toLocaleDateString()} - ${new Date(claim.travel_date_end).toLocaleDateString()}`, 25, yPos);
      yPos += 5;
      doc.text(`Amount: ${claim.ticket_amount.toLocaleString()} SAR`, 25, yPos);
      yPos += 5;
      doc.text(`Status: ${claim.status.toUpperCase()}`, 25, yPos);
      yPos += 10;
    });

    // Footer
    doc.setFontSize(8);
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.text(`Page ${i} of ${pageCount}`, 20, 280);
      doc.text('This is a computer-generated document. No signature is required.', 20, 285);
    }

    const pdfBytes = doc.output('arraybuffer');

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=ticket-allowances-bulk-${Date.now()}.pdf`
      }
    });
  } catch (error) {
    console.error('Error generating bulk PDF:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});