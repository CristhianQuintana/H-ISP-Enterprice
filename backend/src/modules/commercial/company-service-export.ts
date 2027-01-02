export const COMPANY_SERVICE_EXPORT_COLUMNS = [
  { id: 'code', label: 'Código del servicio' },
  { id: 'name', label: 'Denominación' },
  { id: 'serviceType', label: 'Tipo de servicio' },
  { id: 'technology', label: 'Tecnología' },
  { id: 'provider', label: 'Proveedor' },
  { id: 'providerType', label: 'Tipo de proveedor' },
  { id: 'providerDocument', label: 'RUC / DNI del proveedor' },
  { id: 'capacity', label: 'Capacidad y unidad' },
  { id: 'plan', label: 'Plan' },
  { id: 'node', label: 'Nodo' },
  { id: 'distributionBox', label: 'Caja de distribución' },
  { id: 'agreement', label: 'Convenio' },
  { id: 'currency', label: 'Moneda' },
  { id: 'installationPrice', label: 'Precio de instalación' },
  { id: 'rentalPrice', label: 'Precio de renta' },
  { id: 'status', label: 'Estado' },
  { id: 'contractDocumentType', label: 'Tipo de documento contractual' },
  { id: 'contractNumber', label: 'N.º de contrato' },
  { id: 'contractDate', label: 'Fecha de contrato' },
  { id: 'validity', label: 'Vigencia' },
  { id: 'createdAt', label: 'Fecha de registro' },
] as const;

export type CompanyServiceExportColumnId = (typeof COMPANY_SERVICE_EXPORT_COLUMNS)[number]['id'];
export type CompanyServiceExportFormat = 'xlsx' | 'docx' | 'pdf';
export type CompanyServiceExportType = 'all' | 'internet' | 'telephony' | 'dedicated' | 'iptv' | 'other';
export type CompanyServiceExportStatus = 'all' | 'active' | 'pending' | 'inactive' | 'expired';
export type CompanyServiceExportProvider = 'all' | 'registered' | 'external';

export interface CompanyServiceExportRow {
  code: string;
  name: string;
  serviceType: string;
  technology: string;
  provider: string;
  providerType: string;
  providerDocument: string;
  capacity: string;
  plan: string;
  node: string;
  distributionBox: string;
  agreement: string;
  currency: string;
  installationPrice: string;
  rentalPrice: string;
  rentalAmount: number | null;
  status: string;
  contractDocumentType: string;
  contractNumber: string;
  contractDate: string;
  contractDateValue: Date | null;
  validity: string;
  createdAt: Date;
  createdAtText: string;
}

export interface CompanyServiceExportFile {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}

const COLUMN_IDS = new Set<string>(COMPANY_SERVICE_EXPORT_COLUMNS.map((column) => column.id));

export function resolveServiceExportColumns(requested: string[]): typeof COMPANY_SERVICE_EXPORT_COLUMNS[number][] {
  const unique: string[] = [];
  for (const id of requested) {
    if (!COLUMN_IDS.has(id) || unique.includes(id)) continue;
    unique.push(id);
  }
  if (unique.length === 0) return [];
  return COMPANY_SERVICE_EXPORT_COLUMNS.filter((column) => unique.includes(column.id));
}

export function classifyServiceType(description: string): CompanyServiceExportType {
  const text = description.toLocaleLowerCase('es-PE');
  if (text.includes('internet')) return 'internet';
  if (text.includes('telefon')) return 'telephony';
  if (text.includes('iptv') || text.includes('televisi')) return 'iptv';
  if (text.includes('enlace') || text.includes('dedicado') || text.includes('datos')) return 'dedicated';
  return 'other';
}

export function serviceTypeLabel(type: CompanyServiceExportType): string {
  if (type === 'internet') return 'Internet';
  if (type === 'telephony') return 'Telefonía';
  if (type === 'dedicated') return 'Datos / enlace dedicado';
  if (type === 'iptv') return 'IPTV';
  if (type === 'other') return 'Otros';
  return 'Todos';
}

export function resolveServiceExportType(
  modal: CompanyServiceExportType,
): CompanyServiceExportType | undefined {
  return modal === 'all' ? undefined : modal;
}

export function resolveServiceExportPayment(
  modal: CompanyServiceExportStatus,
  list?: string,
): 'PAID' | 'PENDING' | 'none' | undefined {
  const fromList = list === 'PAID' || list === 'PENDING' ? list : undefined;
  if (modal === 'pending') {
    if (fromList === 'PAID') return 'none';
    return 'PENDING';
  }
  return fromList;
}

export function companyServiceExportFileName(
  format: CompanyServiceExportFormat,
  serviceType: CompanyServiceExportType,
  status: CompanyServiceExportStatus,
  providerType: CompanyServiceExportProvider,
  generatedAt: Date,
): string {
  const day = limaDay(generatedAt);
  const parts = ['servicios'];
  if (serviceType === 'internet') parts.push('internet');
  if (serviceType === 'telephony') parts.push('telefonia');
  if (serviceType === 'dedicated') parts.push('enlace');
  if (serviceType === 'iptv') parts.push('iptv');
  if (serviceType === 'other') parts.push('otros');
  if (status === 'active') parts.push('activos');
  if (status === 'pending') parts.push('pendientes');
  if (status === 'inactive') parts.push('inactivos');
  if (status === 'expired') parts.push('vencidos');
  if (providerType === 'registered') parts.push('proveedores_registrados');
  if (providerType === 'external') parts.push('proveedores_externos');
  return `${parts.join('_')}_${day}.${format}`;
}

export function limaDay(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
}

export function limaDateTime(value: Date): string {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(value);
}

export function mimeFor(format: CompanyServiceExportFormat): string {
  if (format === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (format === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return 'application/pdf';
}

export async function buildCompanyServiceExportFile(
  format: CompanyServiceExportFormat,
  columns: typeof COMPANY_SERVICE_EXPORT_COLUMNS[number][],
  rows: CompanyServiceExportRow[],
  generatedAt: Date,
  generatedBy: string,
): Promise<Buffer> {
  if (format === 'xlsx') return renderXlsx(columns, rows, generatedAt, generatedBy);
  if (format === 'docx') return renderDocx(columns, rows, generatedAt);
  return renderPdf(columns, rows, generatedAt);
}

function cellText(row: CompanyServiceExportRow, id: CompanyServiceExportColumnId): string {
  if (id === 'createdAt') return row.createdAtText;
  if (id === 'rentalPrice') return row.rentalPrice || '—';
  return row[id] || '—';
}

async function renderXlsx(
  columns: typeof COMPANY_SERVICE_EXPORT_COLUMNS[number][],
  rows: CompanyServiceExportRow[],
  generatedAt: Date,
  generatedBy: string,
) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = generatedBy;
  workbook.created = generatedAt;
  const sheet = workbook.addWorksheet('Servicios');
  const header = sheet.addRow(columns.map((column) => column.label));
  header.font = { bold: true, color: { argb: 'FF1A3A4F' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF3F8' } };

  for (const row of rows) {
    const values = columns.map((column) => {
      if (column.id === 'createdAt') return row.createdAt;
      if (column.id === 'contractDate') return row.contractDateValue;
      if (column.id === 'rentalPrice') return row.rentalAmount;
      const text = cellText(row, column.id);
      return text === '—' ? '' : text;
    });
    const excelRow = sheet.addRow(values);
    columns.forEach((column, index) => {
      const cell = excelRow.getCell(index + 1);
      if (column.id === 'createdAt' || column.id === 'contractDate') cell.numFmt = 'dd/mm/yyyy';
      if (column.id === 'rentalPrice') cell.numFmt = '#,##0.00';
    });
  }

  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  columns.forEach((column, index) => {
    const width = Math.min(
      42,
      Math.max(
        14,
        column.label.length + 2,
        ...rows.map((row) => Math.min(cellText(row, column.id).length + 2, 42)),
      ),
    );
    sheet.getColumn(index + 1).width = width;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function renderDocx(columns: typeof COMPANY_SERVICE_EXPORT_COLUMNS[number][], rows: CompanyServiceExportRow[], generatedAt: Date) {
  const { Document, Header, Packer, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import('docx');
  const landscape = columns.length > 6;
  const header = new TableRow({
    tableHeader: true,
    children: columns.map(
      (column) =>
        new TableCell({
          width: { size: Math.floor(100 / columns.length), type: WidthType.PERCENTAGE },
          children: [new Paragraph({ children: [new TextRun({ text: column.label, bold: true, size: 16, color: '1A3A4F' })] })],
        }),
    ),
  });
  const body = rows.map(
    (row) =>
      new TableRow({
        children: columns.map(
          (column) =>
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: cellText(row, column.id), size: 16 })] })],
            }),
        ),
      }),
  );
  const document = new Document({
    creator: 'COTAS PERÚ S.A.C.',
    sections: [
      {
        properties: {
          page: {
            size: { orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        headers: {
          default: new Header({
            children: [new Paragraph({ children: [new TextRun({ text: 'Listado de servicios', size: 18, color: '54758A' })] })],
          }),
        },
        children: [
          new Paragraph({ children: [new TextRun({ text: 'Listado de servicios', bold: true, size: 32, color: '152E43' })] }),
          new Paragraph({ children: [new TextRun({ text: `Fecha de generación: ${limaDateTime(generatedAt)}`, size: 18, color: '5B6E7C' })] }),
          new Paragraph({ text: '' }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [header, ...body] }),
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}

async function renderPdf(columns: typeof COMPANY_SERVICE_EXPORT_COLUMNS[number][], rows: CompanyServiceExportRow[], generatedAt: Date) {
  const PDFDocument = (await import('pdfkit')).default;
  const landscape = columns.length > 6;
  const doc = new PDFDocument({ size: 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 36, bufferPages: true });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });

  const left = 36;
  const usable = doc.page.width - 72;
  const colWidth = usable / Math.max(columns.length, 1);
  const fontSize = columns.length > 8 ? 7 : 8;

  const drawTitle = () => {
    doc.fillColor('#152E43').font('Helvetica-Bold').fontSize(16).text('Listado de servicios', left, 32, { width: usable });
    doc.fillColor('#5B6E7C').font('Helvetica').fontSize(9).text(`Fecha de generación: ${limaDateTime(generatedAt)}`, left, 52, { width: usable });
    doc.y = 72;
  };

  const measure = (text: string, width: number) => Math.max(16, doc.heightOfString(text, { width }) + 8);

  const drawHead = () => {
    const labels = columns.map((column) => column.label);
    const height = Math.max(...labels.map((label) => measure(label, colWidth - 8)));
    const y = doc.y;
    doc.rect(left, y, usable, height).fill('#EAF3F8');
    doc.fillColor('#1A3A4F').font('Helvetica-Bold').fontSize(fontSize);
    labels.forEach((label, index) => {
      doc.text(label, left + 4 + index * colWidth, y + 4, { width: colWidth - 8 });
    });
    doc.y = y + height;
  };

  drawTitle();
  drawHead();

  for (const row of rows) {
    const values = columns.map((column) => cellText(row, column.id));
    doc.font('Helvetica').fontSize(fontSize);
    const height = Math.max(...values.map((value) => measure(value, colWidth - 8)));
    if (doc.y + height > doc.page.height - 42) {
      doc.addPage();
      drawTitle();
      drawHead();
    }
    const y = doc.y;
    doc.fillColor('#2C4254').font('Helvetica').fontSize(fontSize);
    values.forEach((value, index) => {
      doc.text(value, left + 4 + index * colWidth, y + 4, { width: colWidth - 8 });
    });
    doc.moveTo(left, y + height).lineTo(left + usable, y + height).strokeColor('#E4EAF0').stroke();
    doc.y = y + height;
  }

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(i);
    doc.fillColor('#829198').font('Helvetica').fontSize(8).text(`Página ${i + 1} de ${range.count}`, left, doc.page.height - 28, {
      width: usable,
      align: 'right',
    });
  }
  doc.end();
  return done;
}
