import { describe, expect, it } from 'vitest'
import { addContractValidity } from '../../src/features/commercial/contract-validity.ts'

describe('cálculo de vigencia contractual', () => {
  it('calcula 12 meses desde el inicio de 2027', () => {
    expect(addContractValidity('2027-01-01', 12, 'MONTHS')).toBe('2028-01-01')
  })

  it('suma días y respeta febrero bisiesto', () => {
    expect(addContractValidity('2027-01-01', 10, 'DAYS')).toBe('2027-01-11')
    expect(addContractValidity('2024-01-31', 1, 'MONTHS')).toBe('2024-02-29')
  })
})
