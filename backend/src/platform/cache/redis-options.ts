export interface RedisConnectionOptions {
  host: string;
  port: number;
  username?: string;
  password: string;
  db: number;
  tls?: Record<string, never>;
  lazyConnect: true;
  enableOfflineQueue: false;
  connectTimeout: number;
  maxRetriesPerRequest: number | null;
}

export function redisOptionsFromUrl(redisUrl: string, forBullMq: boolean): RedisConnectionOptions {
  const url = new URL(redisUrl);
  const database = url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0;

  return {
    host: url.hostname,
    port: url.port === '' ? 6379 : Number(url.port),
    username: url.username === '' ? undefined : decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    db: Number.isInteger(database) ? database : 0,
    tls: url.protocol === 'rediss:' ? {} : undefined,
    lazyConnect: true,
    enableOfflineQueue: false,
    connectTimeout: 5_000,
    maxRetriesPerRequest: forBullMq ? null : 1,
  };
}
