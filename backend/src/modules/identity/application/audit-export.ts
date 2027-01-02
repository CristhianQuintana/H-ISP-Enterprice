import { auditCategory, type AuditCategoryCode } from '../domain/audit-categories';

export const AUDIT_EXPORT_SHEETS: { code: 'all' | AuditCategoryCode; name: string }[] = [
  { code: 'all', name: 'Todo' },
  { code: 'access', name: 'Accesos y autenticación' },
  { code: 'users', name: 'Administración de usuarios' },
  { code: 'companies', name: 'Gestión de empresas' },
  { code: 'web', name: 'Actividad de la plataforma web' },
  { code: 'mobile', name: 'Actividad de app móvil' },
  { code: 'warehouse', name: 'Movimientos y operaciones' },
  { code: 'modules', name: 'Módulos empresariales' },
];

export const AUDIT_EXPORT_COLUMNS = [
  'ID',
  'Evento',
  'Tipo',
  'Categoría',
  'Usuario',
  'Correo',
  'Empresa',
  'Módulo',
  'Entidad',
  'Registro',
  'Fecha',
  'IP',
  'Origen',
  'Severidad',
  'Resultado',
  'Correlación',
  'Cambios',
] as const;

export type AuditExportRow = {
  id: string
  title: string
  eventTypeName: string
  categoryName: string
  actorName: string | null
  actorEmail: string | null
  companyName: string | null
  moduleName: string
  entityName: string
  entityId: string | null
  createdAt: string | Date
  ipAddress: string | null
  origin: string | null
  severityName: string
  resultName: string
  correlationId: string | null
  changes: { field: string; before: string; after: string }[]
  action: string
};

export function auditExportFileName(generatedAt: Date): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(generatedAt);
  return `auditoria_${day}.xlsx`;
}

export async function buildAuditExportFile(rows: AuditExportRow[], generatedAt: Date, generatedBy: string): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = generatedBy;
  workbook.created = generatedAt;

  for (const sheetDef of AUDIT_EXPORT_SHEETS) {
    const sheetRows = sheetDef.code === 'all' ? rows : rows.filter((row) => auditCategory(row.action) === sheetDef.code);
    const sheet = workbook.addWorksheet(sheetDef.name);
    const header = sheet.addRow([...AUDIT_EXPORT_COLUMNS]);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B3554' } };
    header.alignment = { vertical: 'middle', horizontal: 'left' };
    header.height = 22;

    for (const row of sheetRows) {
      const changes = row.changes.length === 0
        ? 'Sin cambios de datos'
        : row.changes.map((change) => `${change.field}: ${change.before} -> ${change.after}`).join(' | ');
      const excelRow = sheet.addRow([
        row.id,
        row.title,
        row.eventTypeName,
        row.categoryName,
        row.actorName ?? 'No identificado',
        row.actorEmail ?? 'No disponible',
        row.companyName ?? 'No disponible',
        row.moduleName,
        row.entityName,
        row.entityId ?? 'No disponible',
        formatAuditDate(row.createdAt),
        row.ipAddress ?? 'No disponible',
        row.origin ?? 'No disponible',
        row.severityName,
        row.resultName,
        row.correlationId ?? 'No disponible',
        changes,
      ]);
      excelRow.alignment = { vertical: 'middle', wrapText: true };
    }

    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: AUDIT_EXPORT_COLUMNS.length } };
    AUDIT_EXPORT_COLUMNS.forEach((label, index) => {
      const width = Math.min(42, Math.max(14, label.length + 4));
      sheet.getColumn(index + 1).width = width;
    });
    sheet.getColumn(2).width = 32;
    sheet.getColumn(17).width = 42;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function formatAuditDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'No disponible';
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}
