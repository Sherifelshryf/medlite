import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { ReferenceService } from './reference.service';

@Controller('reference')
export class ReferenceController {
  constructor(private readonly reference: ReferenceService) {}

  /**
   * No permission beyond being signed in: this is the caller's own provider
   * configuration, and every module page needs it to render labels.
   */
  @Get()
  forProvider(@CurrentUser() user: AuthUser) {
    return this.reference.forProvider(user);
  }
}
