export type DependencyStatus = 'up' | 'down';

export interface ReadinessReport {
  status: 'ok' | 'unavailable';
  checks: {
    database: DependencyStatus;
    redis: DependencyStatus;
  };
}
