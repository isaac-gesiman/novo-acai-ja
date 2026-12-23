import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getAuditContext } from '../../common/utils/request.util';
import { CustomerOrdersService } from './customer-orders.service';

@Controller('orders')
export class CustomerOrdersController {
  constructor(private readonly customerOrdersService: CustomerOrdersService) {}

  @Get()
  @RequirePermissions('orders.read_own')
  listOwnOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.customerOrdersService.listOwnOrders(user.id);
  }

  @Post('stores/:storeId/eligibility')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('orders.read_own')
  checkStoreEligibility(
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
  ) {
    return this.customerOrdersService.checkStoreOrderEligibility(storeId);
  }

  @Get(':orderId')
  @RequirePermissions('orders.read_own')
  getOwnOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Req() request: Request,
  ) {
    return this.customerOrdersService.getOwnOrder(user, orderId, getAuditContext(request));
  }
}
