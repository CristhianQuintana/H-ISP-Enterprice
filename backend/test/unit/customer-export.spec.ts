import {
  customerExportFileName,
  resolveExportColumns,
  resolveExportCustomerType,
  resolveExportStatus,
} from '../../src/modules/commercial/customer-export';

describe('customer export', () => {
  it('keeps only known unique columns in catalog order', () => {
    expect(resolveExportColumns(['email', 'code', 'email', 'csv', 'name']).map((column) => column.id)).toEqual(['code', 'name', 'email']);
    expect(resolveExportColumns([])).toEqual([]);
  });

  it('intersects modal and listing filters without mixing incompatible values', () => {
    expect(resolveExportCustomerType('all', 'DOMESTIC')).toBe('DOMESTIC');
    expect(resolveExportCustomerType('corporate', '')).toBe('CORPORATE');
    expect(resolveExportCustomerType('domestic', 'CORPORATE')).toBe('none');
    expect(resolveExportStatus('all', 'ACTIVE')).toBe('ACTIVE');
    expect(resolveExportStatus('inactive', 'ACTIVE')).toBe('none');
    expect(resolveExportStatus('all', 'SUSPENDED')).toBe('SUSPENDED');
    expect(resolveExportStatus('active', 'SUSPENDED')).toBe('none');
  });

  it('builds descriptive filenames with Lima date and category', () => {
    const at = new Date('2026-12-19T20:00:00.000Z');
    expect(customerExportFileName('xlsx', 'all', at)).toBe('clientes_2026-12-19.xlsx');
    expect(customerExportFileName('docx', 'domestic', at)).toBe('clientes_domesticos_2026-12-19.docx');
    expect(customerExportFileName('pdf', 'corporate', at)).toBe('clientes_corporativos_2026-12-19.pdf');
  });
});
