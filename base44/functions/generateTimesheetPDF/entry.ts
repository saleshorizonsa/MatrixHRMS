import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import jsPDF from 'npm:jspdf@2.5.1';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { employee_ids, start_date, end_date } = await req.json();

    if (!employee_ids || !start_date || !end_date || employee_ids.length === 0) {
      return Response.json({ error: 'Missing required parameters or empty employee_ids' }, { status: 400 });
    }

    // Fetch employee data
    const employeesData = await base44.entities.Employee.filter({ id: { "$in": employee_ids } });
    if (!employeesData || employeesData.length === 0) {
      return Response.json({ error: 'Employees not found' }, { status: 404 });
    }

    // Fetch attendance records for the date range for all selected employees
    const attendances = await base44.entities.Attendance.filter({
      employee_id: { "$in": employee_ids },
      date: { "$gte": start_date, "$lte": end_date }
    });

    const filteredAttendances = attendances.sort((a, b) => new Date(a.date) - new Date(b.date));

    // Create PDF
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    let yPosition = 10;

    // Header
    doc.setFontSize(16);
    doc.setTextColor(40, 116, 166);
    doc.text('TIMESHEET REPORT', pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 10;

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text(`Period: ${start_date} to ${end_date}`, pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 15;

    employeesData.forEach((empData, empIndex) => {
      // Add new page for each employee if it's not the first employee
      if (empIndex > 0) {
        doc.addPage();
        yPosition = 10;
      }

      // Employee Information
      doc.setFontSize(14);
      doc.setTextColor(40, 116, 166);
      doc.text(`Employee: ${empData.first_name} ${empData.last_name} (${empData.employee_id})`, 15, yPosition);
      yPosition += 10;
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text(`Department: ${empData.department || 'N/A'}`, 15, yPosition);
      yPosition += 10;

      const employeeAttendances = filteredAttendances.filter(a => a.employee_id === empData.id);

      // Calculate statistics for this employee
      const totalDays = employeeAttendances.length;
      const presentDays = employeeAttendances.filter(a => a.status === 'present').length;
      const absentDays = employeeAttendances.filter(a => a.status === 'absent').length;
      const leaveDays = employeeAttendances.filter(a => a.status === 'on_leave').length;
      const lateArrivals = employeeAttendances.filter(a => a.late_by > 0).length;
      const totalHours = employeeAttendances.reduce((sum, a) => sum + (a.actual_hours || 0), 0);
      const overtimeHours = employeeAttendances.reduce((sum, a) => sum + (a.overtime_hours || 0), 0);

      // Summary Statistics
      doc.setFontSize(10);
      doc.setFont(undefined, 'bold');
      doc.text('SUMMARY STATISTICS', 15, yPosition);
      yPosition += 7;

      doc.setFont(undefined, 'normal');
      doc.setFontSize(9);
      const summaryData = [
        ['Total Days', totalDays.toString()],
        ['Present', presentDays.toString()],
        ['Absent', absentDays.toString()],
        ['On Leave', leaveDays.toString()],
        ['Late Arrivals', lateArrivals.toString()],
        ['Total Hours', totalHours.toFixed(2)],
        ['Overtime Hours', overtimeHours.toFixed(2)]
      ];

      const colWidth = (pageWidth - 30) / 2;
      for (let i = 0; i < summaryData.length; i += 2) {
        doc.text(summaryData[i][0] + ': ' + summaryData[i][1], 15, yPosition);
        if (i + 1 < summaryData.length) {
          doc.text(summaryData[i + 1][0] + ': ' + summaryData[i + 1][1], 15 + colWidth, yPosition);
        }
        yPosition += 6;
      }

      yPosition += 5;

      // Detailed Attendance Table for this employee
      if (employeeAttendances.length > 0) {
        doc.setFont(undefined, 'bold');
        doc.setFontSize(10);
        doc.text('DETAILED ATTENDANCE', 15, yPosition);
        yPosition += 8;

        // Table headers
        doc.setFontSize(8);
        doc.setFont(undefined, 'bold');
        const headers = ['Date', 'Status', 'Clock In', 'Clock Out', 'Hours', 'OT Hours'];
        const colWidths = [25, 20, 25, 25, 20, 20];
        let xPos = 15;

        headers.forEach((header, i) => {
          doc.text(header, xPos, yPosition);
          xPos += colWidths[i];
        });

        yPosition += 6;
        doc.setDrawColor(200, 200, 200);
        doc.line(15, yPosition - 1, pageWidth - 15, yPosition - 1);
        yPosition += 2;

        // Table rows
        doc.setFont(undefined, 'normal');
        employeeAttendances.forEach((att) => {
          // Check if we need a new page
          if (yPosition > pageHeight - 20) {
            doc.addPage();
            yPosition = 10;
            // Re-draw headers on new page
            doc.setFontSize(8);
            doc.setFont(undefined, 'bold');
            xPos = 15;
            headers.forEach((header, i) => {
              doc.text(header, xPos, yPosition);
              xPos += colWidths[i];
            });
            yPosition += 6;
            doc.setDrawColor(200, 200, 200);
            doc.line(15, yPosition - 1, pageWidth - 15, yPosition - 1);
            yPosition += 2;
            doc.setFont(undefined, 'normal');
          }

          const date = att.date;
          const status = att.status.charAt(0).toUpperCase() + att.status.slice(1);
          const clockIn = att.clock_in || '-';
          const clockOut = att.clock_out || '-';
          const hours = (att.actual_hours || 0).toFixed(2);
          const otHours = (att.overtime_hours || 0).toFixed(2);

          xPos = 15;
          doc.text(date, xPos, yPosition);
          xPos += colWidths[0];
          doc.text(status, xPos, yPosition);
          xPos += colWidths[1];
          doc.text(clockIn, xPos, yPosition);
          xPos += colWidths[2];
          doc.text(clockOut, xPos, yPosition);
          xPos += colWidths[3];
          doc.text(hours, xPos, yPosition);
          xPos += colWidths[4];
          doc.text(otHours, xPos, yPosition);

          yPosition += 5;
        });
      }
    });

    // Footer on last page
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(`Generated on: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 15, pageHeight - 10);

    const pdfBytes = doc.output('arraybuffer');

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=Timesheet_${employee_ids.length === 1 ? employeesData[0].employee_id : 'AllEmployees'}_${start_date}_to_${end_date}.pdf`
      }
    });
  } catch (error) {
    console.error('Error generating timesheet PDF:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});