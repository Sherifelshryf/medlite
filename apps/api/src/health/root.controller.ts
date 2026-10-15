import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';

/**
 * Answers the bare domain. It deliberately touches nothing (no database, no
 * version details): it only tells whoever opened the URL where the API is.
 */
@Controller()
export class RootController {
  @Public()
  @Get()
  index() {
    return { service: 'medlite-api', api: '/v1', health: '/v1/health' };
  }
}
