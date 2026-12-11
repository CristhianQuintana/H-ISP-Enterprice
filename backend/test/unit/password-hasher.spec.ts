import { PasswordHasher } from '../../src/platform/security/password-hasher';

const options = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher(options);

  it('stores an Argon2id hash that verifies only the original password', async () => {
    const password = 'correct horse battery staple';
    const hash = await hasher.hash(password);

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain(password);
    await expect(hasher.verify(hash, password)).resolves.toBe(true);
    await expect(hasher.verify(hash, 'another password')).resolves.toBe(false);
    expect(hasher.needsRehash(hash)).toBe(false);
  });

  it('rejects an empty password and a malformed hash', async () => {
    await expect(hasher.hash('')).rejects.toThrow(/must not be empty/);
    await expect(hasher.verify('not-a-hash', 'value')).resolves.toBe(false);
  });

  it('refuses parameters below the approved minimum', () => {
    expect(() => new PasswordHasher({ ...options, memoryCost: 1024 })).toThrow(/approved minimum/);
  });
});
