import {
  Body,
  Controller,
  Delete,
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
import { CouriersService } from './couriers.service';
import {
  AdminCourierActionDto,
  AdminCourierReasonRequiredDto,
  LinkCourierStoreDto,
  ListAdminCouriersQueryDto,
} from './dto/admin-courier.dto';

@Controller('admin/couriers')
@RequirePermissions('couriers.approve')
export class AdminCouriersController {
  constructor(private readonly couriersService: CouriersService) {}

  @Get()
  listCouriers(@Query() query: ListAdminCouriersQueryDto) {
    return this.couriersService.listAdminCouriers(query);
  }

  @Get(':courierId')
  getCourierDetail(
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
  ) {
    return this.couriersService.getAdminCourierDetail(courierId);
  }

  @Get(':courierId/approval-history')
  getApprovalHistory(
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
  ) {
    return this.couriersService.getApprovalHistory(courierId);
  }

  @Post(':courierId/review')
  @HttpCode(HttpStatus.OK)
  startReview(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Body() dto: AdminCourierActionDto,
    @Req() request: Request,
  ) {
    return this.couriersService.startReview(admin, courierId, dto, getAuditContext(request));
  }

  @Post(':courierId/approve')
  @HttpCode(HttpStatus.OK)
  approveCourier(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Body() dto: AdminCourierActionDto,
    @Req() request: Request,
  ) {
    return this.couriersService.approveCourier(
      admin,
      courierId,
      dto,
      getAuditContext(request),
    );
  }

  @Post(':courierId/reject')
  @HttpCode(HttpStatus.OK)
  rejectCourier(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Body() dto: AdminCourierReasonRequiredDto,
    @Req() request: Request,
  ) {
    return this.couriersService.rejectCourier(admin, courierId, dto, getAuditContext(request));
  }

  @Post(':courierId/request-corrections')
  @HttpCode(HttpStatus.OK)
  requestCorrections(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Body() dto: AdminCourierReasonRequiredDto,
    @Req() request: Request,
  ) {
    return this.couriersService.requestCorrections(
      admin,
      courierId,
      dto,
      getAuditContext(request),
    );
  }

  @Post(':courierId/suspend')
  @HttpCode(HttpStatus.OK)
  suspendCourier(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Body() dto: AdminCourierReasonRequiredDto,
    @Req() request: Request,
  ) {
    return this.couriersService.suspendCourier(
      admin,
      courierId,
      dto,
      getAuditContext(request),
    );
  }

  @Post(':courierId/reactivate')
  @HttpCode(HttpStatus.OK)
  reactivateCourier(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Body() dto: AdminCourierActionDto,
    @Req() request: Request,
  ) {
    return this.couriersService.reactivateCourier(
      admin,
      courierId,
      dto,
      getAuditContext(request),
    );
  }

  @Post(':courierId/documents/:documentId/verify')
  @HttpCode(HttpStatus.OK)
  verifyDocument(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Param('documentId', new ParseUUIDPipe({ version: '4' })) documentId: string,
    @Req() request: Request,
  ) {
    return this.couriersService.verifyDocument(
      admin,
      courierId,
      documentId,
      getAuditContext(request),
    );
  }

  @Post(':courierId/stores')
  @HttpCode(HttpStatus.OK)
  linkStore(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Body() dto: LinkCourierStoreDto,
    @Req() request: Request,
  ) {
    return this.couriersService.linkStoreToCourier(
      admin,
      courierId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete(':courierId/stores/:storeId')
  @HttpCode(HttpStatus.OK)
  unlinkStore(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('courierId', new ParseUUIDPipe({ version: '4' })) courierId: string,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Req() request: Request,
  ) {
    return this.couriersService.unlinkStoreFromCourier(
      admin,
      courierId,
      storeId,
      getAuditContext(request),
    );
  }
}
