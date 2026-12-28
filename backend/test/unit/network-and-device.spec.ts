import { cciError, networkFieldError } from '../../src/modules/commercial/network-address';
import { enrollmentDecision } from '../../src/modules/identity/application/device-policy';

describe('direcciones de red', () => {
  it('acepta IPv4 y rechaza texto arbitrario', () => {
    expect(networkFieldError('10.0.0.1', 'ip')).toBeNull();
    expect(networkFieldError('sede principal', 'ip')).toMatch(/IP válida/);
  });

  it('valida CIDR y CCI', () => {
    expect(networkFieldError('192.168.1.0/24', 'cidr')).toBeNull();
    expect(networkFieldError('192.168.1.0/40', 'cidr')).toMatch(/CIDR/);
    expect(cciError('123')).toMatch(/interbancaria/);
    expect(cciError('00212345678901234567')).toBeNull();
  });
});

describe('enrolamiento', () => {
  it('permite el mismo dispositivo y bloquea un segundo cuando el máximo es uno', () => {
    expect(enrollmentDecision(['abc'], 'abc', 1)).toBe('same');
    expect(enrollmentDecision(['abc'], 'xyz', 1)).toBe('blocked');
    expect(enrollmentDecision([], 'xyz', 1)).toBe('allowed');
  });
});
