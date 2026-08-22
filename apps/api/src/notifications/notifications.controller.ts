import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** No permission beyond being signed in: the contents are already scoped. */
  @Get()
  forUser(@CurrentUser() user: AuthUser) {
    return this.notifications.forUser(user);
  }
}
