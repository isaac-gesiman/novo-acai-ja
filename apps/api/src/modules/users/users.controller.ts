import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getClientIp, getUserAgent } from '../../common/utils/request.util';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { RequestAccountClosureDto } from './dto/request-account-closure.dto';
import { RequestEmailChangeDto } from './dto/request-email-change.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMe(user.id);
  }

  @Patch('me')
  updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
    @Req() request: Request,
  ) {
    return this.usersService.updateProfile(user.id, dto, getClientIp(request), getUserAgent(request));
  }

  @Post('me/password')
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() request: Request,
  ) {
    return this.usersService.changePassword(user.id, dto, getClientIp(request), getUserAgent(request));
  }

  @Patch('me/email')
  @HttpCode(HttpStatus.ACCEPTED)
  requestEmailChange(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestEmailChangeDto,
    @Req() request: Request,
  ) {
    return this.usersService.requestEmailChange(user.id, dto, getClientIp(request), getUserAgent(request));
  }

  @Post('me/closure')
  @HttpCode(HttpStatus.ACCEPTED)
  requestAccountClosure(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestAccountClosureDto,
    @Req() request: Request,
  ) {
    return this.usersService.requestAccountClosure(
      user.id,
      dto,
      getClientIp(request),
      getUserAgent(request),
    );
  }

  @Get('me/store-invitations')
  listMyStoreInvitations(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.listStoreInvitations(user.id);
  }

  @Post('me/store-invitations/:memberId/accept')
  @HttpCode(HttpStatus.OK)
  acceptStoreInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
    @Req() request: Request,
  ) {
    return this.usersService.respondToStoreInvitation(
      user.id,
      memberId,
      true,
      getClientIp(request),
      getUserAgent(request),
    );
  }

  @Post('me/store-invitations/:memberId/decline')
  @HttpCode(HttpStatus.OK)
  declineStoreInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
    @Req() request: Request,
  ) {
    return this.usersService.respondToStoreInvitation(
      user.id,
      memberId,
      false,
      getClientIp(request),
      getUserAgent(request),
    );
  }

  @Get()
  @RequirePermissions('users.manage')
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listUsers(query);
  }

  @Put(':id/roles')
  @RequirePermissions('roles.manage')
  replaceUserRoles(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateUserRolesDto,
    @Req() request: Request,
  ) {
    return this.usersService.replaceUserRoles(
      admin.id,
      userId,
      dto.profiles,
      getClientIp(request),
      getUserAgent(request),
    );
  }

  @Patch(':id/status')
  @RequirePermissions('users.manage')
  updateUserStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateUserStatusDto,
    @Req() request: Request,
  ) {
    return this.usersService.updateUserStatus(
      admin.id,
      userId,
      dto.status,
      getClientIp(request),
      getUserAgent(request),
    );
  }
}
