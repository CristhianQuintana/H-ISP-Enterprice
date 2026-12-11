const CREDENTIAL_URL = /\b(?:postgres(?:ql)?|redis|rediss):\/\/[^\s]+/gi;

export function sanitizeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unexpected failure.';
  return message.replace(CREDENTIAL_URL, '[redacted-url]').slice(0, 500);
}
