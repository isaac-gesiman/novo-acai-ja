import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireStorePermission } from '../../common/decorators/require-store-permission.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getAuditContext } from '../../common/utils/request.util';
import {
  CreateProductDto,
  OrderTransitionDto,
  UpdateProductAvailabilityDto,
  UpdateProductDto,
} from './dto/product.dto';
import {
  AddStoreMemberDto,
  CreateStoreRoleDto,
  InviteStoreCourierDto,
  InviteStoreMemberDto,
  RegisterStoreEmployeeDto,
  StoreActivityQueryDto,
  UpdateMemberPermissionsDto,
  UpdateStoreCourierStatusDto,
  UpdateStoreMemberDto,
  UpdateStoreRoleDto,
} from './dto/store-team.dto';
import { StorePanelService } from './store-panel.service';

@Controller('stores/:storeId')
export class StorePanelController {
  constructor(private readonly storePanelService: StorePanelService) {}

  @Get('panel')
  @RequireStorePermission('store_orders.view')
  getPanel(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.getPanel(storeId);
  }

  // Pedidos
  @Get('orders')
  @RequireStorePermission('store_orders.view')
  listOrders(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.listOrders(storeId);
  }

  @Get('orders/:orderId')
  @RequireStorePermission('store_orders.view')
  getOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.getOrder(user, storeId, orderId, getAuditContext(request));
  }

  @Post('orders/:orderId/accept')
  @HttpCode(HttpStatus.OK)
  @RequireStorePermission('store_orders.accept')
  acceptOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() dto: OrderTransitionDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.acceptOrder(
      user,
      storeId,
      orderId,
      dto,
      getAuditContext(request),
    );
  }

  @Post('orders/:orderId/prepare')
  @HttpCode(HttpStatus.OK)
  @RequireStorePermission('store_orders.prepare')
  prepareOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() dto: OrderTransitionDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.prepareOrder(
      user,
      storeId,
      orderId,
      dto,
      getAuditContext(request),
    );
  }

  @Post('orders/:orderId/ready')
  @HttpCode(HttpStatus.OK)
  @RequireStorePermission('store_orders.ready')
  readyOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() dto: OrderTransitionDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.readyOrder(
      user,
      storeId,
      orderId,
      dto,
      getAuditContext(request),
    );
  }

  // Produtos
  @Get('products')
  @RequireStorePermission('store_catalog.view')
  listProducts(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.listProducts(storeId);
  }

  @Get('products/:productId')
  @RequireStorePermission('store_catalog.view')
  getProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.getProduct(user, storeId, productId, getAuditContext(request));
  }

  @Post('products')
  @RequireStorePermission('store_catalog.manage')
  createProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: CreateProductDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.createProduct(user, storeId, dto, getAuditContext(request));
  }

  @Patch('products/:productId')
  @RequireStorePermission('store_catalog.manage')
  updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Body() dto: UpdateProductDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.updateProduct(
      user,
      storeId,
      productId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch('products/:productId/availability')
  @RequireStorePermission('store_products.availability')
  updateProductAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Body() dto: UpdateProductAvailabilityDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.updateProductAvailability(
      user,
      storeId,
      productId,
      dto.isAvailable,
      getAuditContext(request),
    );
  }

  @Delete('products/:productId')
  @RequireStorePermission('store_catalog.manage')
  deleteProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.deleteProduct(
      user,
      storeId,
      productId,
      getAuditContext(request),
    );
  }

  // Funções e funcionários
  @Get('roles')
  @RequireStorePermission('store_roles.manage')
  listRoles(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.listRoles(storeId);
  }

  @Post('roles')
  @RequireStorePermission('store_roles.manage')
  createRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: CreateStoreRoleDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.createRole(user, storeId, dto, getAuditContext(request));
  }

  @Patch('roles/:roleId')
  @RequireStorePermission('store_roles.manage')
  updateRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('roleId', new ParseUUIDPipe({ version: '4' })) roleId: string,
    @Body() dto: UpdateStoreRoleDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.updateRole(
      user,
      storeId,
      roleId,
      dto,
      getAuditContext(request),
    );
  }

  @Get('members')
  @RequireStorePermission('store_members.manage')
  listMembers(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.listMembers(storeId);
  }

  @Post('members')
  @RequireStorePermission('store_members.manage')
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: AddStoreMemberDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.addMember(user, storeId, dto, getAuditContext(request));
  }

  @Post('members/invite')
  @RequireStorePermission('store_members.manage')
  inviteMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: InviteStoreMemberDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.inviteMember(user, storeId, dto, getAuditContext(request));
  }

  @Post('members/register')
  @RequireStorePermission('store_members.manage')
  registerEmployee(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: RegisterStoreEmployeeDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.registerEmployee(user, storeId, dto, getAuditContext(request));
  }

  @Patch('members/:memberId')
  @RequireStorePermission('store_members.manage')
  updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
    @Body() dto: UpdateStoreMemberDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.updateMember(
      user,
      storeId,
      memberId,
      dto,
      getAuditContext(request),
    );
  }

  @Patch('members/:memberId/permissions')
  @RequireStorePermission('store_members.manage')
  updateMemberPermissions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
    @Body() dto: UpdateMemberPermissionsDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.updateMemberPermissions(
      user,
      storeId,
      memberId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete('members/:memberId')
  @RequireStorePermission('store_members.manage')
  removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.removeMember(
      user,
      storeId,
      memberId,
      getAuditContext(request),
    );
  }

  @Get('activity-history')
  @RequireStorePermission('store_members.manage')
  getActivityHistory(
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Query() query: StoreActivityQueryDto,
  ) {
    return this.storePanelService.getActivityHistory(storeId, query);
  }

  // Entregadores e entregas
  @Get('couriers')
  @RequireStorePermission('store_couriers.manage')
  listCouriers(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.listCouriers(storeId);
  }

  @Post('couriers/invite')
  @RequireStorePermission('store_couriers.manage')
  inviteCourier(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: InviteStoreCourierDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.inviteCourier(user, storeId, dto, getAuditContext(request));
  }

  @Patch('couriers/:linkId/status')
  @RequireStorePermission('store_couriers.manage')
  updateCourierLinkStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('linkId', new ParseUUIDPipe({ version: '4' })) linkId: string,
    @Body() dto: UpdateStoreCourierStatusDto,
    @Req() request: Request,
  ) {
    return this.storePanelService.updateCourierLinkStatus(
      user,
      storeId,
      linkId,
      dto,
      getAuditContext(request),
    );
  }

  @Delete('couriers/:linkId')
  @RequireStorePermission('store_couriers.manage')
  removeCourierLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Param('linkId', new ParseUUIDPipe({ version: '4' })) linkId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.removeCourierLink(
      user,
      storeId,
      linkId,
      getAuditContext(request),
    );
  }

  @Get('deliveries')
  @RequireStorePermission('store_deliveries.view')
  listDeliveries(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.listDeliveries(storeId);
  }

  @Get('deliveries/history')
  @RequireStorePermission('store_deliveries.view')
  listDeliveriesHistory(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.listDeliveriesHistory(storeId);
  }

  // Relatórios e financeiro
  @Get('reports/summary')
  @RequireStorePermission('store_reports.view')
  getReportSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.getReportSummary(user, storeId, getAuditContext(request));
  }

  @Get('finance/summary')
  @RequireStorePermission('store_finance.view')
  getFinanceSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.getFinanceSummary(user, storeId, getAuditContext(request));
  }

  @Get('finance/receivables')
  @RequireStorePermission('store_finance.receivables.view')
  getReceivables(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.getFinanceSummary(user, storeId, getAuditContext(request));
  }

  @Get('finance/bank-accounts')
  @RequireStorePermission('store_finance.bank_data.view')
  listBankAccounts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.listBankAccounts(user, storeId, getAuditContext(request));
  }

  @Get('subscription')
  @RequireStorePermission('store_subscriptions.view')
  getSubscription(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Req() request: Request,
  ) {
    return this.storePanelService.getSubscription(user, storeId, getAuditContext(request));
  }

  @Get('settings')
  @RequireStorePermission('store_settings.manage')
  getSettings(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storePanelService.getSettings(storeId);
  }
}
