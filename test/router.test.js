import { expect, test, vi } from 'vitest';

// Mock Fastly modules before importing router
vi.mock('fastly:fanout', () => ({
  createFanoutHandoff: vi.fn(),
}));
vi.mock('fastly:secret-store', () => ({
  SecretStore: vi.fn(),
}));
vi.mock('fastly:env', () => ({
  env: vi.fn().mockReturnValue('mock-service-id'),
}));
vi.mock('fastly:experimental', () => ({
  includeBytes: vi.fn().mockReturnValue(new Uint8Array([104, 116, 109, 108])), // 'html' string as bytes
}));

import { handleRequest } from '../src/router.js';

// Mocking Fastly built-ins
global.Response = class {
  constructor(body, init) {
    this.body = body;
    this.status = init?.status || 200;
    this.headers = new Map(Object.entries(init?.headers || {}));
  }
  static json(data, init) {
    return new Response(JSON.stringify(data), init);
  }
};

test('GET / returns 200 and index.html from includeBytes', async () => {
  const request = {
    url: 'http://localhost/',
    method: 'GET'
  };
  const event = { request };

  const response = await handleRequest(event);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
});

test('GET /stream returns 200 and GRIP headers', async () => {
  const request = {
    url: 'http://localhost/stream?channel=test',
    method: 'GET',
    headers: new Map([['Grip-Sig', 'present']])
  };
  const event = { request };

  const response = await handleRequest(event);
  expect(response.status).toBe(200);
  expect(response.headers.get('Grip-Hold')).toBe('stream');
  expect(response.headers.get('Grip-Channel')).toBe('test');
});
