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
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { createReadStream } from 'fs';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getAuditContext } from '../../common/utils/request.util';
import { CouriersService } from './couriers.service';
import {
  RegisterCourierCoreDto,
  RegisterPublicCourierDto,
} from './dto/register-courier.dto';
import {
  ResubmitCourierDto,
  UpdateCourierAvailabilityDto,
  UpdateCourierProfileDto,
} from './dto/update-courier.dto';
import { UploadCourierDocumentDto } from './dto/upload-courier-document.dto';

@Controller('couriers')
export class CouriersController {
  constructor(private readonly couriersService: CouriersService) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  registerPublic(@Body() dto: RegisterPublicCourierDto, @Req() request: Request) {
    return this.couriersService.registerPublicCourier(dto, getAuditContext(request));
  }

  @Post('register-authenticated')
  @HttpCode(HttpStatus.CREATED)
  registerAuthenticated(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterCourierCoreDto,
    @Req() request: Request,
  ) {
    return this.couriersService.registerCourierForExistingUser(
      user,
      dto,
      getAuditContext(request),
    );
  }

  @Get('me')
  @RequirePermissions('couriers.manage_own')
  getOwnProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.getOwnProfile(user.id);
  }

  @Patch('me')
  @RequirePermissions('couriers.manage_own')
  updateOwnProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateCourierProfileDto,
    @Req() request: Request,
  ) {
    return this.couriersService.updateOwnProfile(user, dto, getAuditContext(request));
  }

  @Get('me/approval')
  @RequirePermissions('couriers.manage_own')
  getApprovalStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.getApprovalStatus(user.id);
  }

  @Patch('me/availability')
  @RequirePermissions('couriers.manage_own')
  updateAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateCourierAvailabilityDto,
    @Req() request: Request,
  ) {
    return this.couriersService.updateAvailability(user, dto, getAuditContext(request));
  }

  @Post('me/resubmit')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('couriers.manage_own')
  resubmit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ResubmitCourierDto,
    @Req() request: Request,
  ) {
    return this.couriersService.resubmitRegistration(user, dto, getAuditContext(request));
  }

  @Get('me/offers')
  @RequirePermissions('courier_deliveries.manage_own')
  listOffers(@CurrentUser() user: AuthenticatedUser, @Req() request: Request) {
    return this.couriersService.listOffers(user.id, getAuditContext(request));
  }

  @Post('me/offers/:offerId/accept')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('courier_deliveries.manage_own')
  acceptOffer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', new ParseUUIDPipe({ version: '4' })) offerId: string,
    @Req() request: Request,
  ) {
    return this.couriersService.respondToOffer(user, offerId, true, getAuditContext(request));
  }

  @Post('me/offers/:offerId/decline')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('courier_deliveries.manage_own')
  declineOffer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', new ParseUUIDPipe({ version: '4' })) offerId: string,
    @Req() request: Request,
  ) {
    return this.couriersService.respondToOffer(user, offerId, false, getAuditContext(request));
  }

  @Get('me/deliveries')
  @RequirePermissions('courier_deliveries.manage_own')
  listDeliveries(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.listDeliveries(user.id);
  }

  @Get('me/deliveries/current')
  @RequirePermissions('courier_deliveries.manage_own')
  getCurrentDelivery(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.getCurrentDelivery(user.id);
  }

  @Get('me/deliveries/:deliveryId')
  @RequirePermissions('courier_deliveries.manage_own')
  getDelivery(
    @CurrentUser() user: AuthenticatedUser,
    @Param('deliveryId', new ParseUUIDPipe({ version: '4' })) deliveryId: string,
    @Req() request: Request,
  ) {
    return this.couriersService.getDelivery(user, deliveryId, getAuditContext(request));
  }

  @Get('me/earnings')
  @RequirePermissions('courier_deliveries.manage_own')
  getEarnings(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.getEarnings(user.id);
  }

  @Get('me/history')
  @RequirePermissions('courier_deliveries.manage_own')
  getHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.getHistory(user.id);
  }

  @Get('me/reviews')
  @RequirePermissions('courier_deliveries.manage_own')
  getOwnReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.getOwnReviews(user.id);
  }

  @Get('me/stores')
  @RequirePermissions('couriers.manage_own')
  listLinkedStores(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.listLinkedStores(user.id);
  }

  @Get('me/store-invitations')
  @RequirePermissions('couriers.manage_own')
  listStoreInvitations(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.listStoreInvitations(user.id);
  }

  @Post('me/store-invitations/:linkId/accept')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('couriers.manage_own')
  acceptStoreInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('linkId', new ParseUUIDPipe({ version: '4' })) linkId: string,
    @Req() request: Request,
  ) {
    return this.couriersService.respondToStoreInvitation(
      user,
      linkId,
      true,
      getAuditContext(request),
    );
  }

  @Post('me/store-invitations/:linkId/decline')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('couriers.manage_own')
  declineStoreInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('linkId', new ParseUUIDPipe({ version: '4' })) linkId: string,
    @Req() request: Request,
  ) {
    return this.couriersService.respondToStoreInvitation(
      user,
      linkId,
      false,
      getAuditContext(request),
    );
  }

  @Get('me/documents')
  @RequirePermissions('courier_documents.read_own')
  listOwnDocuments(@CurrentUser() user: AuthenticatedUser) {
    return this.couriersService.listOwnDocuments(user.id);
  }

  @Post('me/documents')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions('couriers.manage_own')
  uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UploadCourierDocumentDto,
    @Req() request: Request,
  ) {
    return this.couriersService.uploadDocument(user, dto, getAuditContext(request));
  }

  @Get('documents/:documentId/download')
  async downloadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', new ParseUUIDPipe({ version: '4' })) documentId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.couriersService.getDocumentForDownload(
      user,
      documentId,
      getAuditContext(request),
    );
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(createReadStream(file.fullPath), {
      length: file.sizeBytes,
      type: file.mimeType,
    });
  }
}
