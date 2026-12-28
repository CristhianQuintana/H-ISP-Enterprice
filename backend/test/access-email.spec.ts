import { resolveAccessEmail } from '../src/modules/identity/domain/access-email';

describe('resolveAccessEmail', () => {
  it('prefiere el correo corporativo cuando ambos existen', () => {
    expect(resolveAccessEmail('ana@empresa.com', 'ana@gmail.com')).toEqual({
      email: 'ana@empresa.com',
      source: 'corporate',
    });
  });

  it('usa el corporativo si el personal está vacío', () => {
    expect(resolveAccessEmail('ana@empresa.com', '  ')).toEqual({
      email: 'ana@empresa.com',
      source: 'corporate',
    });
  });

  it('usa el personal cuando no hay corporativo', () => {
    expect(resolveAccessEmail(null, 'ana@gmail.com')).toEqual({
      email: 'ana@gmail.com',
      source: 'personal',
    });
  });

  it('deja el correo vacío cuando la ficha no tiene correos válidos', () => {
    expect(resolveAccessEmail('', null)).toEqual({ email: '', source: 'manual' });
  });

  it('descarta un corporativo malformado y usa el personal válido', () => {
    expect(resolveAccessEmail('  correo-invalido  ', 'ana@gmail.com')).toEqual({
      email: 'ana@gmail.com',
      source: 'personal',
    });
  });

  it('no sustituye un corporativo válido por el personal', () => {
    const resolved = resolveAccessEmail('ana@empresa.com', 'ana@gmail.com');
    expect(resolved.email).toBe('ana@empresa.com');
    expect(resolved.source).not.toBe('personal');
  });
});
