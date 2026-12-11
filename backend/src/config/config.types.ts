export type NodeEnvironment = 'development' | 'test' | 'production';

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';

export interface Argon2Config {
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}

export interface OutboxConfig {
  enabled: boolean;
  pollIntervalMs: number;
  batchSize: number;
  maxAttempts: number;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
  fromEmail: string;
}

export interface VerificationConfig {
  ttlSeconds: number;
  maxAttempts: number;
  maxResends: number;
  pepper: string;
}

export interface SessionConfig {
  absoluteTimeoutMs: number;
}

export interface AppConfig {
  nodeEnv: NodeEnvironment;
  port: number;
  apiPrefix: string;
  apiVersion: string;
  databaseUrl: string;
  redisUrl: string;
  corsOrigins: string[];
  logLevel: LogLevel;
  trustProxy: boolean;
  rateLimitMax: number;
  rateLimitWindowSeconds: number;
  argon2: Argon2Config;
  outbox: OutboxConfig;
  smtp: SmtpConfig;
  verification: VerificationConfig;
  session: SessionConfig;
}
