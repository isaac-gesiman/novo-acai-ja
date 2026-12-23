import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getAuditContext } from '../../common/utils/request.util';
import {
  AdminStoreActionDto,
  AdminStoreReasonRequiredDto,
  ListAdminStoresQueryDto,
} from './dto/admin-store.dto';
import { StoresService } from './stores.service';

@Controller('admin/stores')
@RequirePermissions('stores.approve')
export class AdminStoresController {
  constructor(private readonly storesService: StoresService) {}

  @Get()
  listStores(@Query() query: ListAdminStoresQueryDto) {
    return this.storesService.listAdminStores(query);
  }

  @Get(':storeId')
  getStoreDetail(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storesService.getAdminStoreDetail(storeId);
  }

  @Get(':storeId/approval-history')
  getApprovalHistory(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storesService.getApprovalHistory(storeId);
  }

  @Post(':storeId/review')
  @HttpCode(HttpStatus.OK)
  startReview(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: AdminStoreActionDto,
    @Req() request: Request,
  ) {
    return this.storesService.startReview(admin, storeId, dto, getAuditContext(request));
  }

  @Post(':storeId/approve')
  @HttpCode(HttpStatus.OK)
  approveStore(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: AdminStoreActionDto,
    @Req() request: Request,
  ) {
    return this.storesService.approveStore(admin, storeId, dto, getAuditContext(request));
  }

  @Post(':storeId/reject')
  @HttpCode(HttpStatus.OK)
  rejectStore(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: AdminStoreReasonRequiredDto,
    @Req() request: Request,
  ) {
    return this.storesService.rejectStore(admin, storeId, dto, getAuditContext(request));
  }

  @Post(':storeId/request-corrections')
  @HttpCode(HttpStatus.OK)
  requestCorrections(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: AdminStoreReasonRequiredDto,
    @Req() request: Request,
  ) {
    return this.storesService.requestCorrections(admin, storeId, dto, getAuditContext(request));
  }

  @Post(':storeId/suspend')
  @HttpCode(HttpStatus.OK)
  suspendStore(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: AdminStoreReasonRequiredDto,
    @Req() request: Request,
  ) {
    return this.storesService.suspendStore(admin, storeId, dto, getAuditContext(request));
  }

  @Post(':storeId/reactivate')
  @HttpCode(HttpStatus.OK)
  reactivateStore(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: AdminStoreActionDto,
    @Req() request: Request,
  ) {
    return this.storesService.reactivateStore(admin, storeId, dto, getAuditContext(request));
  }
}
