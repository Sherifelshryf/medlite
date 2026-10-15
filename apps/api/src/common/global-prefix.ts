import { INestApplication, RequestMethod } from '@nestjs/common';

/**
 * Every route lives under /v1 except GET /, so a bare visit to the API's
 * domain gets a pointer instead of a 404. Shared with the e2e suites so they
 * route exactly as main.ts does.
 */
export function applyGlobalPrefix(app: INestApplication): void {
  app.setGlobalPrefix('v1', { exclude: [{ path: '/', method: RequestMethod.GET }] });
}
