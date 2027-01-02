import { limaDay } from '../personnel/payroll-documents';

export type NetworkNodeExportRow = {
  code: string;
  name: string;
  nodeTypeLabel: string;
  companyName: string | null;
  operationalStatusLabel: string;
  department: string | null;
  province: string | null;
  district: string | null;
  address: string | null;
  locationReference: string | null;
  latitude: number | null;
  longitude: number | null;
  landlordName: string | null;
  createdAt: Date | string;
};

export async function renderNetworkNodesXlsx(rows: NetworkNodeExportRow[], generatedAt = new Date()) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'COTAS PERÚ S.A.C.';
  workbook.created = generatedAt;
  const sheet = workbook.addWorksheet('Nodos', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = [
    { header: 'Código', key: 'code', width: 14 },
    { header: 'Nombre del nodo', key: 'name', width: 28 },
    { header: 'Tipo de nodo', key: 'type', width: 16 },
    { header: 'Empresa responsable', key: 'company', width: 28 },
    { header: 'Estado', key: 'status', width: 20 },
    { header: 'Departamento', key: 'department', width: 16 },
    { header: 'Provincia', key: 'province', width: 16 },
    { header: 'Distrito / localidad', key: 'district', width: 22 },
    { header: 'Dirección o referencia', key: 'address', width: 36 },
    { header: 'Latitud', key: 'latitude', width: 14 },
    { header: 'Longitud', key: 'longitude', width: 14 },
    { header: 'Responsable del predio', key: 'landlord', width: 28 },
    { header: 'Fecha de registro', key: 'createdAt', width: 18 },
  ];
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0C4268' } };
  for (const row of rows) {
    sheet.addRow({
      code: row.code,
      name: row.name,
      type: row.nodeTypeLabel,
      company: row.companyName || '',
      status: row.operationalStatusLabel,
      department: row.department || '',
      province: row.province || '',
      district: row.district || '',
      address: [row.address, row.locationReference].filter(Boolean).join(' · '),
      latitude: row.latitude == null ? '' : Number(row.latitude.toFixed(7)),
      longitude: row.longitude == null ? '' : Number(row.longitude.toFixed(7)),
      landlord: row.landlordName || '',
      createdAt: formatDay(row.createdAt),
    });
  }
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    buffer,
    fileName: `nodos_HISP_${limaDay(generatedAt)}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

function formatDay(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return limaDay(date);
}
