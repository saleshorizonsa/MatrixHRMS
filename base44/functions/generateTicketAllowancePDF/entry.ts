import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@4.0.0';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { claimData, employeeData, dependentData } = await req.json();

    const doc = new jsPDF();

    // Header
    doc.setFontSize(20);
    doc.text('Ticket Allowance Claim', 20, 20);

    doc.setFontSize(10);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 20, 30);

    // Employee Information
    doc.setFontSize(14);
    doc.text('Employee Information', 20, 45);
    doc.setFontSize(10);
    doc.text(`Name: ${employeeData.first_name} ${employeeData.last_name}`, 20, 55);
    doc.text(`Employee ID: ${employeeData.employee_id}`, 20, 62);
    doc.text(`Department: ${employeeData.department || 'N/A'}`, 20, 69);

    // Claim Details
    doc.setFontSize(14);
    doc.text('Claim Details', 20, 85);
    doc.setFontSize(10);
    doc.text(`Claim For: ${claimData.claim_for === 'dependent' ? 'Dependent' : 'Employee'}`, 20, 95);
    
    if (claimData.claim_for === 'dependent' && dependentData) {
      doc.text(`Dependent: ${dependentData.full_name} (${dependentData.relationship})`, 20, 102);
    }

    doc.text(`Destination: ${claimData.travel_destination}`, 20, 109);
    doc.text(`Travel Period: ${new Date(claimData.travel_date_start).toLocaleDateString()} - ${new Date(claimData.travel_date_end).toLocaleDateString()}`, 20, 116);
    doc.text(`Ticket Amount: ${claimData.ticket_amount.toLocaleString()} SAR`, 20, 123);
    
    if (claimData.notes) {
      doc.text('Notes:', 20, 130);
      const splitNotes = doc.splitTextToSize(claimData.notes, 170);
      doc.text(splitNotes, 20, 137);
    }

    // Status
    doc.setFontSize(12);
    doc.text(`Status: ${claimData.status.toUpperCase()}`, 20, 160);

    // Footer
    doc.setFontSize(8);
    doc.text('This is a computer-generated document. No signature is required.', 20, 280);

    const pdfBytes = doc.output('arraybuffer');

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=ticket-allowance-${claimData.employee_id}-${Date.now()}.pdf`
      }
    });
  } catch (error) {
    console.error('Error generating PDF:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});