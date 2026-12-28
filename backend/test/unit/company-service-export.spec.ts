import {
  classifyServiceType,
  companyServiceExportFileName,
  resolveServiceExportColumns,
  resolveServiceExportPayment,
} from '../../src/modules/commercial/company-service-export';

describe('company service export', () => {
  it('keeps only known unique columns in catalog order', () => {
    expect(resolveServiceExportColumns(['status', 'code', 'status', 'csv', 'name']).map((column) => column.id)).toEqual([
      'code',
      'name',
      'status',
    ]);
    expect(resolveServiceExportColumns([])).toEqual([]);
  });

  it('classifies service descriptions without inventing catalog rows', () => {
    expect(classifyServiceType('Internet fibra 200 Mbps')).toBe('internet');
    expect(classifyServiceType('Telefonía SIP')).toBe('telephony');
    expect(classifyServiceType('Mantenimiento de equipos')).toBe('other');
  });

  it('intersects pending modal filter with listing payment status', () => {
    expect(resolveServiceExportPayment('all', 'PAID')).toBe('PAID');
    expect(resolveServiceExportPayment('pending', 'PAID')).toBe('none');
    expect(resolveServiceExportPayment('pending', 'PENDING')).toBe('PENDING');
  });

  it('builds descriptive filenames with Lima date and filters', () => {
    const at = new Date('2026-12-19T20:00:00.000Z');
    expect(companyServiceExportFileName('xlsx', 'all', 'all', 'all', at)).toBe('servicios_2026-12-19.xlsx');
    expect(companyServiceExportFileName('pdf', 'internet', 'all', 'all', at)).toBe('servicios_internet_2026-12-19.pdf');
    expect(companyServiceExportFileName('xlsx', 'all', 'expired', 'external', at)).toBe(
      'servicios_vencidos_proveedores_externos_2026-12-19.xlsx',
    );
  });
});
