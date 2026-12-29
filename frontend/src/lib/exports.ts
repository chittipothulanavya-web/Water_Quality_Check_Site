import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ScanRecord } from '../types';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportScanJson(scan: ScanRecord): void {
  const blob = new Blob([JSON.stringify(scan, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `aquasense-scan-${scan.id.slice(0, 8)}.json`);
}

export function exportHistoryJson(scans: ScanRecord[]): void {
  const blob = new Blob([JSON.stringify(scans, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `aquasense-history-${new Date().toISOString().slice(0, 10)}.json`);
}

export function exportHistoryCsv(scans: ScanRecord[]): void {
  const headers = [
    'ID',
    'Timestamp',
    'Label',
    'Source',
    'Best Suitable Use',
    'Is Usable',
    'LED Alert',
    'Temp (C)',
    'TDS (ppm)',
    'EC (uS/cm)',
    'pH',
    'WQI Primary',
    'Turbidity (NTU est.)',
    'Hardness (mg/L est.)',
    'Alkalinity (mg/L est.)',
    'Chloride (mg/L EC proxy)',
    'DO (mg/L est.)',
    'Total Coliform (MPN/100mL est.)',
    'Fecal Coliform (MPN/100mL est.)',
    'Acidity Proxy',
    'Potability Prob (est.)',
    'Reason',
  ];

  const rows = scans.map((s) => {
    const { main_measured: mm, secondary_estimated: se } = s.response;
    return [
      s.id,
      s.timestamp,
      s.label,
      s.source,
      s.response.best_suitable_use,
      s.response.is_usable,
      s.response.led_alert,
      mm.temp,
      mm.tds,
      mm.ec,
      mm.ph,
      mm.wqi_primary,
      se.turbidity,
      se.hardness,
      se.alkalinity,
      se.chloride,
      se.do,
      se.total_coliform,
      se.fecal_coliform,
      se.acidity_proxy,
      se.potability_prob,
      s.response.reason,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `aquasense-history-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportScanPdf(scan: ScanRecord): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { main_measured: mm, secondary_estimated: se } = scan.response;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('AquaSense AI — Water Quality Report', 14, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Scan ID: ${scan.id}  |  Source: ${scan.source.toUpperCase()}  |  ${new Date(scan.timestamp).toLocaleString()}`, 14, 22);

  // Verdict card
  const alertColor: [number, number, number] =
    scan.response.led_alert === 'GREEN'
      ? [16, 185, 129]
      : scan.response.led_alert === 'YELLOW'
        ? [245, 158, 11]
        : [239, 68, 68];

  doc.setDrawColor(...alertColor);
  doc.setLineWidth(0.7);
  doc.roundedRect(14, 38, 182, 26, 2.5, 2.5, 'S');
  doc.setFillColor(...alertColor);
  doc.rect(14, 38, 4, 26, 'F');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('SINGLE-BEST-USE VERDICT', 23, 45);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.text(scan.response.best_suitable_use, 23, 52.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const splitReason = doc.splitTextToSize(scan.response.reason, 165);
  doc.text(splitReason, 23, 58.5);

  // Measured parameters table
  autoTable(doc, {
    startY: 72,
    head: [['Measured Sensor Parameter', 'Value', 'Unit', 'Note']],
    body: [
      ['Temperature (DS18B20 / D2)', String(mm.temp), '°C', 'Primary sensor'],
      ['TDS (Analog / A1)', String(mm.tds), 'ppm', 'Primary sensor'],
      ['Electrical Conductivity (EC)', String(mm.ec), 'µS/cm', scan.request.ec === null ? 'Derived: TDS / 0.5' : 'Measured / provided'],
      ['pH (Analog / A0)', String(mm.ph), 'pH', 'Primary sensor'],
      ['Primary WQI (4-param)', String(mm.wqi_primary), '0–100', '0 = best, 100 = worst'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], fontSize: 9 },
    bodyStyles: { fontSize: 8.5, cellPadding: 2.5 },
    margin: { left: 14, right: 14 },
  });

  const afterMainY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;

  // Secondary estimates table
  autoTable(doc, {
    startY: afterMainY + 8,
    head: [['Secondary Parameter (AI Estimate)', 'Value', 'Unit', 'Estimator Type']],
    body: [
      ['Turbidity', String(se.turbidity), 'NTU', 'potability_model.pt (estimate)'],
      ['Total Hardness', String(se.hardness), 'mg/L', 'groundwater_model.pt (estimate)'],
      ['Total Alkalinity', String(se.alkalinity), 'mg/L', 'groundwater_model.pt (estimate)'],
      ['Chloride', String(se.chloride), 'mg/L', 'Empirical proxy: EC × 0.15'],
      ['Dissolved Oxygen (DO)', String(se.do), 'mg/L', 'bio_model.pt (estimate)'],
      ['Total Coliform', String(se.total_coliform), 'MPN/100mL', 'bio_model.pt (risk indicator)'],
      ['Fecal Coliform', String(se.fecal_coliform), 'MPN/100mL', 'bio_model.pt (risk indicator)'],
      ['Acidity Proxy', se.acidity_proxy, '—', 'Qualitative pH/alkalinity rule'],
      ['Potability Probability', `${(se.potability_prob * 100).toFixed(1)}%`, 'prob', 'potability_model.pt (estimate)'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], fontSize: 9 },
    bodyStyles: { fontSize: 8.5, cellPadding: 2.5 },
    margin: { left: 14, right: 14 },
  });

  const afterSecY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 215;

  // Disclaimer footer
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const disclaimer =
    'Disclaimer: Secondary parameters (turbidity, hardness, alkalinity, DO, coliforms, potability probability) are AI estimates / risk indicators inferred from limited sensor inputs. Chloride is approximated empirically as EC × 0.15 because groundwater_model.pt outputs Alkalinity and Hardness only. Always confirm drinking water safety with certified laboratory testing and UV/boiling treatment.';
  doc.text(doc.splitTextToSize(disclaimer, 182), 14, Math.min(afterSecY + 10, 272));

  doc.save(`aquasense-report-${scan.id.slice(0, 8)}.pdf`);
}
