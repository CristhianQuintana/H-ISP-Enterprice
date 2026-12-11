export class EnvironmentValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(
      issues.length > 0
        ? `Invalid environment configuration:\n${issues.map((issue) => `- ${issue}`).join('\n')}`
        : 'Invalid environment configuration.',
    );
    this.name = 'EnvironmentValidationError';
  }
}
