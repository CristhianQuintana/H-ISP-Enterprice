import { readFile } from 'node:fs/promises';

export interface PersonnelExportRow {
  name: string;
  document: string;
  company: string;
  area: string;
  jobTitle: string;
  employmentType: string;
  workModality: string;
  status: string;
  email: string;
  phone: string;
  startDate: string;
  address: string;
  addressSecondary: string;
}

export interface CashBoxDocument {
  companyName: string;
  logoPath: string | null;
  logoMimeType: string | null;
  requestNumber: string;
  requestType: 'OPENING' | 'REPLENISHMENT' | 'CLOSING';
  administrativeUnit: string;
  fundResponsible: string;
  requestDate: string;
  periodLabel: string;
  requestDescription: string;
  totalAmount: string;
  currency: string;
  items: Array<{
    expenseType: string;
    periodLabel: string;
    detail: string;
    documentNumber: string;
    amount: string;
  }>;
}

const REQUEST_TYPE_LABEL: Record<CashBoxDocument['requestType'], string> = {
  OPENING: 'APERTURA',
  REPLENISHMENT: 'REPOSICIÓN',
  CLOSING: 'CIERRE',
};

export interface SettlementPdf {
  code: string;
  status: string;
  employeeName: string;
  document: string;
  companyName: string;
  areaJob: string;
  admissionDate: string;
  periodLabel: string;
  paymentDate: string;
  periodType: string;
  schedule: string;
  periodRange: string;
  currency: string;
  earnings: Array<{ description: string; base: string; amount: string }>;
  deductions: Array<{ description: string; base: string; amount: string }>;
  totalEarnings: string;
  totalDeductions: string;
  netAmount: string;
  observations: string;
}

export async function renderPersonnelXlsx(rows: PersonnelExportRow[], generatedAt: Date): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'COTAS PERÚ S.A.C.';
  workbook.created = generatedAt;
  const sheet = workbook.addWorksheet('Directorio de personal');
  const headers = [
    'Nombre', 'Documento', 'Empresa', 'Área', 'Cargo', 'Vínculo', 'Modalidad', 'Estado',
    'Correo', 'Teléfono', 'Fecha de ingreso', 'Dirección', 'Dirección 2',
  ];
  const header = sheet.addRow(headers);
  header.font = { bold: true, color: { argb: 'FF1A3A4F' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF3F8' } };
  for (const row of rows) {
    sheet.addRow([
      row.name, row.document, row.company, row.area, row.jobTitle, row.employmentType, row.workModality,
      row.status, row.email, row.phone, row.startDate, row.address, row.addressSecondary,
    ]);
  }
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  headers.forEach((_, index) => {
    sheet.getColumn(index + 1).width = index === 0 || index >= 11 ? 32 : 18;
  });
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function renderCashBoxXlsx(document: CashBoxDocument): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'COTAS PERÚ S.A.C.';
  const sheet = workbook.addWorksheet('Caja chica');
  sheet.columns = [
    { width: 8 }, { width: 28 }, { width: 16 }, { width: 52 }, { width: 16 }, { width: 16 },
  ];
  const thin = { style: 'thin' as const, color: { argb: 'FF222222' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const center = { vertical: 'middle' as const, horizontal: 'center' as const, wrapText: true };
  const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });

  if (document.logoPath && document.logoMimeType) {
    try {
      const logo = Buffer.from(await readFile(document.logoPath));
      const extension = document.logoMimeType.includes('png') || document.logoMimeType.includes('webp') ? 'png' : 'jpeg';
      const imageId = workbook.addImage({ buffer: logo as unknown as ArrayBuffer, extension });
      sheet.addImage(imageId, { tl: { col: 0.1, row: 0.15 }, ext: { width: 92, height: 48 } });
    } catch {
      // El logotipo es opcional; el documento se genera igual si el archivo no está disponible.
    }
  }

  sheet.mergeCells('A1:F1');
  sheet.getRow(1).height = 28;
  sheet.getCell('A1').value = document.companyName;
  sheet.getCell('A1').font = { bold: true, size: 12, color: { argb: 'FF123B68' } };
  sheet.getCell('A1').alignment = { vertical: 'middle', horizontal: 'right' };

  sheet.mergeCells('A2:F2');
  sheet.getRow(2).height = 26;
  sheet.getCell('A2').value = 'REQUERIMIENTO DE CAJA CHICA';
  sheet.getCell('A2').font = { bold: true, size: 18, color: { argb: 'FF123B68' } };
  sheet.getCell('A2').alignment = center;

  sheet.mergeCells('A3:F3');
  sheet.getRow(3).height = 22;
  sheet.getCell('A3').value = `SOLICITUD DE ${REQUEST_TYPE_LABEL[document.requestType]} DE CAJA CHICA NRO. ${document.requestNumber}`;
  sheet.getCell('A3').font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  sheet.getCell('A3').fill = fill('FF123B68');
  sheet.getCell('A3').alignment = center;

  sheet.mergeCells('A4:D4');
  sheet.mergeCells('E4:F4');
  sheet.getCell('A4').value = 'Unidad Administrativa';
  sheet.getCell('E4').value = 'Monto total';
  for (const cell of ['A4', 'E4']) {
    sheet.getCell(cell).font = { bold: true };
    sheet.getCell(cell).alignment = center;
    sheet.getCell(cell).fill = fill('FFE8EEF5');
    sheet.getCell(cell).border = border;
  }
  sheet.mergeCells('A5:D5');
  sheet.mergeCells('E5:F5');
  sheet.getCell('A5').value = document.administrativeUnit;
  const moneyFmt = document.currency === 'USD' ? '"US$" #,##0.00' : '"S/" #,##0.00';
  sheet.getCell('E5').value = Number(document.totalAmount);
  sheet.getCell('E5').numFmt = moneyFmt;
  sheet.getCell('A5').alignment = center;
  sheet.getCell('A5').font = { bold: true };
  sheet.getCell('E5').alignment = center;
  sheet.getCell('E5').font = { bold: true };
  sheet.getCell('E5').fill = fill('FFFFF200');
  sheet.getCell('A5').border = border;
  sheet.getCell('E5').border = border;

  sheet.mergeCells('A6:C6');
  sheet.getCell('A6').value = 'Responsable de fondo de caja chica';
  sheet.getCell('D6').value = 'Fecha';
  sheet.mergeCells('E6:F6');
  sheet.getCell('E6').value = 'Periodo';
  for (const cell of ['A6', 'D6', 'E6']) {
    sheet.getCell(cell).font = { bold: true };
    sheet.getCell(cell).alignment = center;
    sheet.getCell(cell).fill = fill('FFE8EEF5');
    sheet.getCell(cell).border = border;
  }
  sheet.mergeCells('A7:C7');
  sheet.mergeCells('E7:F7');
  sheet.getCell('A7').value = document.fundResponsible;
  sheet.getCell('D7').value = document.requestDate;
  sheet.getCell('E7').value = document.periodLabel;
  for (const cell of ['A7', 'D7', 'E7']) {
    sheet.getCell(cell).alignment = center;
    sheet.getCell(cell).font = { bold: true };
    sheet.getCell(cell).border = border;
  }

  sheet.mergeCells('A8:F8');
  sheet.getCell('A8').value = 'RELACIÓN DE GASTOS A EFECTUAR';
  sheet.getCell('A8').font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getCell('A8').fill = fill('FF31558A');
  sheet.getCell('A8').alignment = center;

  sheet.mergeCells('A9:F9');
  sheet.getCell('A9').value = document.requestDescription;
  sheet.getCell('A9').font = { bold: true };
  sheet.getCell('A9').fill = fill('FFFFC400');
  sheet.getCell('A9').alignment = center;

  const headers = ['N°', 'TIPO DE GASTO', 'PERIODO', 'DETALLE', 'N° DE DOC.', 'MONTO'];
  headers.forEach((label, index) => {
    const cell = sheet.getRow(10).getCell(index + 1);
    cell.value = label;
    cell.font = { bold: true };
    cell.fill = fill('FFE8EEF5');
    cell.alignment = center;
    cell.border = border;
  });

  document.items.forEach((item, index) => {
    const row = sheet.getRow(11 + index);
    row.getCell(1).value = index + 1;
    row.getCell(2).value = item.expenseType;
    row.getCell(3).value = item.periodLabel;
    row.getCell(4).value = item.detail;
    row.getCell(5).value = item.documentNumber;
    row.getCell(5).numFmt = '@';
    row.getCell(6).value = Number(item.amount);
    row.getCell(6).numFmt = moneyFmt;
    row.getCell(6).fill = fill('FFF7D0F5');
    row.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
    for (let col = 1; col <= 6; col += 1) {
      row.getCell(col).border = border;
      if (col !== 6) row.getCell(col).alignment = { vertical: 'middle', horizontal: col === 4 ? 'left' : 'center', wrapText: true };
    }
  });

  const totalRow = 11 + document.items.length;
  sheet.mergeCells(`A${totalRow}:E${totalRow}`);
  sheet.getCell(`A${totalRow}`).value = 'TOTAL';
  sheet.getCell(`A${totalRow}`).alignment = { horizontal: 'right', vertical: 'middle' };
  sheet.getCell(`A${totalRow}`).font = { bold: true };
  sheet.getCell(`F${totalRow}`).value = Number(document.totalAmount);
  sheet.getCell(`F${totalRow}`).numFmt = moneyFmt;
  sheet.getCell(`F${totalRow}`).font = { bold: true };
  sheet.getCell(`F${totalRow}`).fill = fill('FFFFF200');
  for (let col = 1; col <= 6; col += 1) sheet.getRow(totalRow).getCell(col).border = border;

  sheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    horizontalCentered: true,
    printTitlesRow: '10:10',
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };
  sheet.views = [{ state: 'frozen', ySplit: 10 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export interface SettlementWorkbook {
  sheets: Array<{
    sheetName: string;
    code: string;
    status: string;
    employeeName: string;
    document: string;
    companyName: string;
    jobTitle: string;
    areaName: string;
    admissionDate: string;
    paymentDate: string;
    periodLabel: string;
    periodType: string;
    schedule: string;
    dailyRate: string | null;
    hourlyRate: string | null;
    currency: string;
    earnings: Array<{ description: string; quantity: string | null; unit: string | null; unitAmount: string | null; amount: string }>;
    deductions: Array<{ description: string; quantity: string | null; unit: string | null; unitAmount: string | null; amount: string }>;
    totalEarnings: string;
    totalDeductions: string;
    netAmount: string;
    observations: string;
  }>;
}

export async function renderSettlementsXlsx(workbookData: SettlementWorkbook): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'COTAS PERÚ S.A.C.';
  const used = new Set<string>();
  for (const item of workbookData.sheets) {
    let name = item.sheetName;
    let suffix = 1;
    while (used.has(name)) {
      const extra = ` ${suffix}`;
      name = `${item.sheetName.slice(0, 31 - extra.length)}${extra}`;
      suffix += 1;
    }
    used.add(name);
    const sheet = workbook.addWorksheet(name);
    sheet.columns = [{ width: 28 }, { width: 16 }, { width: 14 }, { width: 16 }, { width: 16 }];
    const moneyFmt = item.currency === 'USD' ? '"US$" #,##0.00' : '"S/" #,##0.00';
    sheet.mergeCells('A1:E1');
    sheet.getCell('A1').value = 'LIQUIDACIÓN DE SUELDO';
    sheet.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF123B68' } };
    sheet.getCell('A2').value = item.companyName;
    sheet.getCell('E2').value = item.code;
    const pairs: Array<[string, string]> = [
      ['Trabajador', item.employeeName],
      ['Documento', item.document],
      ['Cargo', item.jobTitle],
      ['Área', item.areaName],
      ['Fecha de ingreso', item.admissionDate],
      ['Fecha de pago', item.paymentDate],
      ['Periodo', item.periodLabel],
      ['Modalidad', item.periodType],
      ['Jornada', item.schedule],
      ['Tarifa por día', item.dailyRate ?? 'No disponible'],
      ['Tarifa por hora', item.hourlyRate ?? 'No disponible'],
      ['Estado', item.status],
    ];
    pairs.forEach((pair, index) => {
      const row = 4 + index;
      sheet.getCell(`A${row}`).value = pair[0];
      sheet.getCell(`A${row}`).font = { bold: true };
      sheet.mergeCells(`B${row}:E${row}`);
      sheet.getCell(`B${row}`).value = pair[1];
    });
    let cursor = 17;
    const writeBlock = (title: string, rows: SettlementWorkbook['sheets'][number]['earnings'], totalLabel: string, total: string) => {
      sheet.mergeCells(`A${cursor}:E${cursor}`);
      sheet.getCell(`A${cursor}`).value = title;
      sheet.getCell(`A${cursor}`).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getCell(`A${cursor}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF123B68' } };
      cursor += 1;
      ['Concepto', 'Cantidad', 'Unidad', 'Tarifa', 'Importe'].forEach((label, index) => {
        const cell = sheet.getRow(cursor).getCell(index + 1);
        cell.value = label;
        cell.font = { bold: true };
      });
      cursor += 1;
      for (const row of rows) {
        sheet.getCell(`A${cursor}`).value = row.description;
        sheet.getCell(`B${cursor}`).value = row.quantity ? Number(row.quantity) : '';
        sheet.getCell(`C${cursor}`).value = row.unit ?? '';
        sheet.getCell(`D${cursor}`).value = row.unitAmount ? Number(row.unitAmount) : '';
        sheet.getCell(`E${cursor}`).value = Number(row.amount);
        sheet.getCell(`E${cursor}`).numFmt = moneyFmt;
        cursor += 1;
      }
      sheet.getCell(`A${cursor}`).value = totalLabel;
      sheet.getCell(`A${cursor}`).font = { bold: true };
      sheet.getCell(`E${cursor}`).value = Number(total);
      sheet.getCell(`E${cursor}`).numFmt = moneyFmt;
      sheet.getCell(`E${cursor}`).font = { bold: true };
      cursor += 2;
    };
    writeBlock('HABERES', item.earnings, 'TOTAL HABERES', item.totalEarnings);
    writeBlock('DESCUENTOS', item.deductions, 'TOTAL DESCUENTOS', item.totalDeductions);
    sheet.getCell(`A${cursor}`).value = 'NETO A PAGAR';
    sheet.getCell(`A${cursor}`).font = { bold: true };
    sheet.getCell(`E${cursor}`).value = Number(item.netAmount);
    sheet.getCell(`E${cursor}`).numFmt = moneyFmt;
    sheet.getCell(`E${cursor}`).font = { bold: true };
    sheet.getCell(`E${cursor}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF200' } };
    cursor += 2;
    sheet.getCell(`A${cursor}`).value = 'Observaciones';
    sheet.getCell(`A${cursor}`).font = { bold: true };
    sheet.mergeCells(`B${cursor}:E${cursor}`);
    sheet.getCell(`B${cursor}`).value = item.observations || 'No registrado';
    sheet.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, paperSize: 9 };
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function renderSettlementPdf(data: SettlementPdf): Promise<Buffer> {
  const PDFDocument = (await import('pdfkit')).default;
  const doc = new PDFDocument({ size: 'A4', margin: 42, bufferPages: true });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });
  const left = 42;
  const width = doc.page.width - 84;

  const ensure = (needed: number) => {
    if (doc.y + needed > doc.page.height - 50) {
      doc.addPage();
      return true;
    }
    return false;
  };

  doc.fillColor('#14749c').font('Helvetica-Bold').fontSize(9).text('GESTIÓN DE PERSONAL', left, 42);
  doc.fillColor('#18364d').fontSize(18).text('LIQUIDACIÓN DE SUELDO', left, 58);
  doc.fillColor('#557084').font('Helvetica').fontSize(10).text(data.code, left, 62, { width, align: 'right' });
  doc.moveTo(left, 84).lineTo(left + width, 84).strokeColor('#193b56').lineWidth(1.5).stroke();
  doc.y = 96;

  const pairs: Array<[string, string]> = [
    ['Trabajador', data.employeeName],
    ['Documento', data.document],
    ['Empresa', data.companyName],
    ['Área / cargo', data.areaJob],
    ['Fecha de ingreso', data.admissionDate],
    ['Periodo liquidado', data.periodLabel],
    ['Fecha de pago', data.paymentDate],
    ['Modalidad', data.periodType],
    ['Horario de trabajo', data.schedule],
    ['Rango / quincena', data.periodRange],
    ['Moneda', data.currency],
    ['Estado', data.status],
  ];
  pairs.forEach(([label, value], index) => {
    const col = index % 2;
    const x = left + col * (width / 2);
    if (col === 0) ensure(28);
    const y = doc.y;
    doc.fillColor('#7b8d99').font('Helvetica').fontSize(8).text(label, x, y, { width: width / 2 - 12 });
    doc.fillColor('#29465a').font('Helvetica-Bold').fontSize(10).text(value || 'No registrado', x, y + 11, { width: width / 2 - 12 });
    if (col === 1) doc.y = y + 28;
  });
  if (pairs.length % 2 === 1) doc.y += 28;

  doc.moveDown(0.4);
  ensure(70);
  doc.rect(left, doc.y, width, 62).strokeColor('#d9e2e8').stroke();
  const boxY = doc.y + 8;
  doc.fillColor('#29465a').font('Helvetica').fontSize(10).text(`Total haberes: ${data.totalEarnings}`, left + 12, boxY);
  doc.text(`Total descuentos: ${data.totalDeductions}`, left + 12, boxY + 16);
  doc.font('Helvetica-Bold').fontSize(12).text(`TOTAL NETO A PAGAR: ${data.netAmount}`, left + 12, boxY + 34);
  doc.y = boxY + 62;

  const drawTable = (title: string, rows: Array<{ description: string; base: string; amount: string }>, totalLabel: string, total: string) => {
    const drawHeader = () => {
      doc.fillColor('#18364d').font('Helvetica-Bold').fontSize(11).text(title, left, doc.y);
      const headerY = doc.y + 4;
      doc.rect(left, headerY, width, 18).fill('#edf3f6');
      doc.fillColor('#29465a').fontSize(8).text('N.º', left + 6, headerY + 5, { width: 28 });
      doc.text('Concepto', left + 36, headerY + 5, { width: 220 });
      doc.text('Cantidad / base', left + 260, headerY + 5, { width: 140 });
      doc.text('Importe', left + 410, headerY + 5, { width: 90, align: 'right' });
      doc.y = headerY + 20;
    };
    ensure(48);
    doc.moveDown(0.6);
    drawHeader();
    rows.forEach((row, index) => {
      doc.font('Helvetica').fontSize(9);
      const rowHeight = Math.max(
        18,
        doc.heightOfString(row.description, { width: 220 }) + 6,
        doc.heightOfString(row.base || '—', { width: 140 }) + 6,
      );
      if (ensure(rowHeight)) drawHeader();
      const y = doc.y;
      doc.fillColor('#29465a').font('Helvetica').fontSize(9);
      doc.text(String(index + 1), left + 6, y, { width: 28 });
      doc.text(row.description, left + 36, y, { width: 220 });
      doc.text(row.base || '—', left + 260, y, { width: 140 });
      doc.text(row.amount, left + 410, y, { width: 90, align: 'right' });
      doc.y = y + rowHeight;
    });
    if (ensure(20)) drawHeader();
    doc.font('Helvetica-Bold').text(totalLabel, left + 36, doc.y, { width: 360 });
    doc.text(total, left + 410, doc.y - 12, { width: 90, align: 'right' });
    doc.moveDown(0.4);
  };

  drawTable('Detalle de haberes', data.earnings, 'TOTAL HABERES', data.totalEarnings);
  drawTable('Detalle de descuentos', data.deductions, 'TOTAL DESCUENTOS', data.totalDeductions);

  ensure(90);
  doc.moveDown(0.5);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#18364d').text('Observaciones', left, doc.y);
  doc.font('Helvetica').fontSize(10).fillColor('#526a7c').text(data.observations || 'No registrado', left, doc.y + 4, { width });
  doc.moveDown(2.2);
  const signY = doc.y + 24;
  doc.moveTo(left + 30, signY).lineTo(left + 200, signY).strokeColor('#718392').stroke();
  doc.moveTo(left + width - 200, signY).lineTo(left + width - 30, signY).stroke();
  doc.fontSize(9).fillColor('#29465a').text('V.º B.º Administración', left + 30, signY + 6, { width: 170, align: 'center' });
  doc.text('Firma del trabajador', left + width - 200, signY + 6, { width: 170, align: 'center' });

  const pages = doc.bufferedPageRange();
  for (let index = 0; index < pages.count; index += 1) {
    doc.switchToPage(index);
    doc.fontSize(8).fillColor('#82919a').text(`Página ${index + 1} de ${pages.count}`, left, doc.page.height - 32, { width, align: 'right' });
  }
  doc.end();
  return done;
}

export function limaDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
