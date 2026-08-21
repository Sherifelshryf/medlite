import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import type { AuthUser } from '../common/types/auth-user';
import {
  AdjustDto,
  CreateCategoryDto,
  CreateInventoryItemDto,
  ListInventoryDto,
  RestockDto,
  UpdateInventoryItemDto,
  UsageQueryDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @RequirePermissions('inventory:view')
  list(@CurrentUser() user: AuthUser, @Query() query: ListInventoryDto) {
    return this.inventory.list(user, query);
  }

  @Get('categories')
  @RequirePermissions('inventory:view')
  categories(@CurrentUser() user: AuthUser) {
    return this.inventory.categories(user);
  }

  @Post('categories')
  @RequirePermissions('inventory:manage')
  createCategory(@CurrentUser() user: AuthUser, @Body() dto: CreateCategoryDto) {
    return this.inventory.createCategory(user, dto);
  }

  @Get(':id')
  @RequirePermissions('inventory:view')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.findOne(user, id);
  }

  @Get(':id/usage')
  @RequirePermissions('inventory:view')
  usage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: UsageQueryDto,
  ) {
    return this.inventory.usage(user, id, query);
  }

  @Post()
  @RequirePermissions('inventory:manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateInventoryItemDto) {
    return this.inventory.create(user, dto);
  }

  @Patch(':id')
  @RequirePermissions('inventory:manage')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInventoryItemDto,
  ) {
    return this.inventory.update(user, id, dto);
  }

  @Post(':id/restock')
  @RequirePermissions('inventory:manage')
  restock(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RestockDto,
  ) {
    return this.inventory.restock(user, id, dto);
  }

  @Post(':id/adjust')
  @RequirePermissions('inventory:manage')
  adjust(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustDto,
  ) {
    return this.inventory.adjust(user, id, dto);
  }

  @Post(':id/archive')
  @RequirePermissions('inventory:manage')
  archive(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.setArchived(user, id, true);
  }

  @Post(':id/restore')
  @RequirePermissions('inventory:manage')
  restore(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.setArchived(user, id, false);
  }
}
