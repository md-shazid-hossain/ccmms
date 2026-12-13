// accounts.controller.ts
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/ccmms.enums';
import { RolesGuard } from '../common/guards/roles.guard';
import { AccountsService } from './accounts.service';
import {
  AdminCreateAccountDto,
  AdminUpdateAccountDto,
  ChangePasswordDto,
  UpdateOwnProfileDto,
} from './dto/accounts.dto';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('accounts')
export class AccountsController {
  constructor(private accountsService: AccountsService) {}

  @Get('me')
  getMe(@CurrentUser() user: AuthUser) {
    return this.accountsService.getOwnProfile(user.id);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateOwnProfileDto) {
    return this.accountsService.updateOwnProfile(user.id, dto);
  }

  @Patch('me/password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.accountsService.changeOwnPassword(user.id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Get()
  list(@Query('role') role?: UserRole) {
    return this.accountsService.listAccounts(role);
  }

  @Roles(UserRole.ADMIN)
  @Post()
  createStaff(
    @CurrentUser() user: AuthUser,
    @Body() dto: AdminCreateAccountDto,
  ) {
    return this.accountsService.adminCreateStaff(user.id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id')
  updateAccount(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateAccountDto,
  ) {
    return this.accountsService.adminUpdateAccount(user.id, id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Post(':id/reset-credential')
  issueReset(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accountsService.issueTemporaryReset(user.id, id);
  }
}
