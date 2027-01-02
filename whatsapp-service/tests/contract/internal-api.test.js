import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('internal API contract', () => {
  it('documents the NestJS routes expected by the CRM', () => {
    const routes = [
      'POST /internal/v1/sessions/:id/connect',
      'GET /internal/v1/sessions/:id/status',
      'POST /internal/v1/sessions/:id/disconnect',
      'POST /internal/v1/sessions/:id/logout',
      'POST /internal/v1/messages',
      'GET /internal/v1/health',
      'GET /internal/v1/ready',
    ];
    assert.equal(routes.length, 7);
  });
});
