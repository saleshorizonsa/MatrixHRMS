/**
 * Export utilities for generating CSV and PDF reports
 */

/**
 * Export data to CSV format
 * @param {Array} data - Array of objects to export
 * @param {string} fileName - Name of the file (without extension)
 */
export function exportToCSV(data, fileName = 'report') {
  if (!data || data.length === 0) {
    console.error('No data to export');
    return;
  }

  // Get headers from first object
  const headers = Object.keys(data[0]);
  
  // Create CSV content
  let csvContent = headers.join(',') + '\n';
  
  data.forEach(row => {
    const values = headers.map(header => {
      const value = row[header];
      // Escape quotes and wrap in quotes if contains comma
      const escaped = String(value).replace(/"/g, '""');
      return escaped.includes(',') ? `"${escaped}"` : escaped;
    });
    csvContent += values.join(',') + '\n';
  });

  // Create and trigger download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  
  link.setAttribute('href', url);
  link.setAttribute('download', `${fileName}.csv`);
  link.style.visibility = 'hidden';
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Export data to a real PDF file using jsPDF
 * @param {Array} data - Array of objects to export
 * @param {string} fileName - Name of the file (without extension)
 * @param {string} title - Report title
 */
export async function exportToPDF(data, fileName = 'report', title = 'Report') {
  if (!data || data.length === 0) {
    console.error('No data to export');
    return;
  }

  const { jsPDF } = await import('jspdf');

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  let y = margin;

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, margin, y);
  y += 22;

  // Meta info
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  doc.text(`Total Records: ${data.length}`, pageWidth - margin, y, { align: 'right' });
  y += 18;

  // Get headers
  const headers = Object.keys(data[0]);

  // Calculate column widths (equal distribution based on content)
  const maxContentWidth = headers.map(header => {
    const maxDataWidth = Math.max(
      ...data.map(row => String(row[header] ?? 'N/A').length),
      header.length
    );
    return Math.min(maxDataWidth, 40);
  });
  const totalUnits = maxContentWidth.reduce((sum, w) => sum + w, 0);
  const availableWidth = pageWidth - margin * 2;
  const colWidths = maxContentWidth.map(w => (w / totalUnits) * availableWidth);

  const rowHeight = 18;
  const fontSize = 8;

  const drawRow = (cells, isHeader = false) => {
    if (y + rowHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    doc.setFont('helvetica', isHeader ? 'bold' : 'normal');
    doc.setFontSize(fontSize);

    let x = margin;
    cells.forEach((cell, i) => {
      // Background for header
      if (isHeader) {
        doc.setFillColor(240, 240, 240);
        doc.rect(x, y - 12, colWidths[i], rowHeight, 'F');
      }
      // Cell text (truncate to fit)
      const maxChars = Math.floor(colWidths[i] / (fontSize * 0.55));
      const text = String(cell).length > maxChars
        ? String(cell).substring(0, maxChars - 1) + '…'
        : String(cell);
      doc.text(text, x + 4, y);
      x += colWidths[i];
    });

    // Row border
    doc.setDrawColor(220, 220, 220);
    doc.line(margin, y + 4, pageWidth - margin, y + 4);

    y += rowHeight;
  };

  // Header row
  drawRow(headers.map(h => h.replace(/_/g, ' ')), true);

  // Data rows
  data.forEach(row => {
    drawRow(headers.map(header => row[header] ?? 'N/A'));
  });

  doc.save(`${fileName}.pdf`);
}

/**
 * Format number as currency (SAR)
 * @param {number} amount
 * @returns {string}
 */
export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-SA', {
    style: 'currency',
    currency: 'SAR',
    minimumFractionDigits: 2
  }).format(amount || 0);
}

/**
 * Format date for reports
 * @param {string|Date} date
 * @returns {string}
 */
export function formatDate(date) {
  if (!date) return 'N/A';
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export default {
  exportToCSV,
  exportToPDF,
  formatCurrency,
  formatDate
};