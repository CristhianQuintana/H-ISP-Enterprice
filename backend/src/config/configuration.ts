import { parseAppConfig } from './env.validation';

export function configuration(): { app: ReturnType<typeof parseAppConfig> } {
  return { app: parseAppConfig(process.env) };
}
