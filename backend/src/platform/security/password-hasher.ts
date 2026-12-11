import * as argon2 from 'argon2';
import type { Argon2Config } from '../../config/config.types';

const MIN_MEMORY_COST = 19_456;
const MIN_TIME_COST = 2;
const MIN_PARALLELISM = 1;

export class PasswordHasher {
  constructor(private readonly options: Argon2Config) {
    if (
      options.memoryCost < MIN_MEMORY_COST ||
      options.timeCost < MIN_TIME_COST ||
      options.parallelism < MIN_PARALLELISM
    ) {
      throw new Error('Argon2id parameters are below the approved minimum.');
    }
  }

  async hash(password: string): Promise<string> {
    if (password.length === 0) {
      throw new Error('Password must not be empty.');
    }
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: this.options.memoryCost,
      timeCost: this.options.timeCost,
      parallelism: this.options.parallelism,
    });
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  needsRehash(passwordHash: string): boolean {
    return argon2.needsRehash(passwordHash, {
      memoryCost: this.options.memoryCost,
      timeCost: this.options.timeCost,
      parallelism: this.options.parallelism,
    });
  }
}
