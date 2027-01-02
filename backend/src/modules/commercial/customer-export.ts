export const CUSTOMER_EXPORT_COLUMNS = [
  { id: 'code', label: 'Código de cliente' },
  { id: 'name', label: 'Nombre / razón social' },
  { id: 'clientType', label: 'Tipo de cliente' },
  { id: 'document', label: 'Tipo y número de documento' },
  { id: 'status', label: 'Estado' },
  { id: 'phone', label: 'Teléfono' },
  { id: 'email', label: 'Correo electrónico' },
  { id: 'address', label: 'Dirección' },
  { id: 'district', label: 'Distrito / provincia' },
  { id: 'coordinates', label: 'Latitud y longitud' },
  { id: 'services', label: 'Servicios asociados' },
  { id: 'registeredAt', label: 'Fecha de registro' },
] as const;

export type CustomerExportColumnId = (typeof CUSTOMER_EXPORT_COLUMNS)[number]['id'];
export type CustomerExportFormat = 'xlsx' | 'docx' | 'pdf';
export type CustomerExportType = 'all' | 'domestic' | 'corporate';
export type CustomerExportStatus = 'all' | 'active' | 'inactive' | 'suspended';

export interface CustomerExportRow {
  code: string;
  name: string;
  clientType: string;
  document: string;
  status: string;
  phone: string;
  email: string;
  address: string;
  district: string;
  coordinates: string;
  latitude: number | null;
  longitude: number | null;
  services: string;
  registeredAt: Date;
  registeredAtText: string;
}

export interface CustomerExportFile {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}

const COLUMN_IDS = new Set<string>(CUSTOMER_EXPORT_COLUMNS.map((column) => column.id));

export function resolveExportColumns(requested: string[]): typeof CUSTOMER_EXPORT_COLUMNS[number][] {
  const unique: string[] = [];
  for (const id of requested) {
    if (!COLUMN_IDS.has(id) || unique.includes(id)) continue;
    unique.push(id);
  }
  if (unique.length === 0) return [];
  return CUSTOMER_EXPORT_COLUMNS.filter((column) => unique.includes(column.id));
}

export function resolveExportCustomerType(modal: CustomerExportType, list?: string): 'DOMESTIC' | 'CORPORATE' | 'none' | undefined {
  const fromModal = modal === 'domestic' ? 'DOMESTIC' : modal === 'corporate' ? 'CORPORATE' : undefined;
  const fromList = list === 'DOMESTIC' || list === 'CORPORATE' ? list : undefined;
  if (!fromModal) return fromList;
  if (!fromList) return fromModal;
  return fromModal === fromList ? fromModal : 'none';
}

export function resolveExportStatus(
  modal: CustomerExportStatus,
  list?: string,
): 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'none' | undefined {
  const fromModal = modal === 'active' ? 'ACTIVE' : modal === 'inactive' ? 'INACTIVE' : modal === 'suspended' ? 'SUSPENDED' : undefined;
  const fromList = list === 'ACTIVE' || list === 'INACTIVE' || list === 'SUSPENDED' ? list : undefined;
  if (!fromModal) return fromList;
  if (!fromList) return fromModal;
  return fromModal === fromList ? fromModal : 'none';
}

export function customerExportFileName(format: CustomerExportFormat, clientType: CustomerExportType, generatedAt: Date): string {
  const day = limaDay(generatedAt);
  const prefix = clientType === 'domestic' ? 'clientes_domesticos' : clientType === 'corporate' ? 'clientes_corporativos' : 'clientes';
  return `${prefix}_${day}.${format}`;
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

export function mimeFor(format: CustomerExportFormat): string {
  if (format === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (format === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return 'application/pdf';
}

export async function buildCustomerExportFile(
  format: CustomerExportFormat,
  columns: typeof CUSTOMER_EXPORT_COLUMNS[number][],
  rows: CustomerExportRow[],
  generatedAt: Date,
  generatedBy: string,
): Promise<Buffer> {
  if (format === 'xlsx') return renderXlsx(columns, rows, generatedAt, generatedBy);
  if (format === 'docx') return renderDocx(columns, rows, generatedAt);
  return renderPdf(columns, rows, generatedAt);
}

function cellText(row: CustomerExportRow, id: CustomerExportColumnId): string {
  if (id === 'registeredAt') return row.registeredAtText;
  return row[id] || '—';
}

async function renderXlsx(
  columns: typeof CUSTOMER_EXPORT_COLUMNS[number][],
  rows: CustomerExportRow[],
  generatedAt: Date,
  generatedBy: string,
) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = generatedBy;
  workbook.created = generatedAt;
  const sheet = workbook.addWorksheet('Clientes');
  const header = sheet.addRow(columns.map((column) => column.label));
  header.font = { bold: true, color: { argb: 'FF1A3A4F' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF3F8' } };

  for (const row of rows) {
    const values = columns.map((column) => {
      if (column.id === 'registeredAt') return row.registeredAt;
      if (column.id === 'coordinates') {
        if (row.latitude == null || row.longitude == null) return null;
        return `${row.latitude}, ${row.longitude}`;
      }
      const text = cellText(row, column.id);
      return text === '—' ? '' : text;
    });
    const excelRow = sheet.addRow(values);
    columns.forEach((column, index) => {
      const cell = excelRow.getCell(index + 1);
      if (column.id === 'registeredAt') {
        cell.numFmt = 'dd/mm/yyyy';
        cell.value = row.registeredAt;
      }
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
        ...rows.map((row) => {
          const text = column.id === 'registeredAt' ? row.registeredAtText : cellText(row, column.id);
          return Math.min(text.length + 2, 42);
        }),
      ),
    );
    sheet.getColumn(index + 1).width = width;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function renderDocx(columns: typeof CUSTOMER_EXPORT_COLUMNS[number][], rows: CustomerExportRow[], generatedAt: Date) {
  const {
    Document,
    Header,
    Packer,
    PageOrientation,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');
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
            children: [new Paragraph({ children: [new TextRun({ text: 'Listado de clientes', size: 18, color: '54758A' })] })],
          }),
        },
        children: [
          new Paragraph({ children: [new TextRun({ text: 'Listado de clientes', bold: true, size: 32, color: '152E43' })] }),
          new Paragraph({ children: [new TextRun({ text: `Fecha de generación: ${limaDateTime(generatedAt)}`, size: 18, color: '5B6E7C' })] }),
          new Paragraph({ text: '' }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [header, ...body],
          }),
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}

async function renderPdf(columns: typeof CUSTOMER_EXPORT_COLUMNS[number][], rows: CustomerExportRow[], generatedAt: Date) {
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
    doc.fillColor('#152E43').font('Helvetica-Bold').fontSize(16).text('Listado de clientes', left, 32, { width: usable });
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
