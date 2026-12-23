import {
  BadRequestException,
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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createReadStream } from 'fs';
import { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RequireStorePermission } from '../../common/decorators/require-store-permission.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { getAuditContext } from '../../common/utils/request.util';
import { PublicMediaService } from '../storage/public-media.service';
import { RegisterPublicStoreDto, RegisterStoreCoreDto } from './dto/register-store.dto';
import { ResubmitStoreDto, UpdateStoreByOwnerDto } from './dto/update-store.dto';
import { StoresService } from './stores.service';

@Controller('stores')
export class StoresController {
  constructor(
    private readonly storesService: StoresService,
    private readonly publicMediaService: PublicMediaService,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  registerPublic(@Body() dto: RegisterPublicStoreDto, @Req() request: Request) {
    return this.storesService.registerPublicStore(dto, getAuditContext(request));
  }

  @Post('register-authenticated')
  @HttpCode(HttpStatus.CREATED)
  registerAuthenticated(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterStoreCoreDto,
    @Req() request: Request,
  ) {
    return this.storesService.registerStoreForUser(user, dto, getAuditContext(request));
  }

  @Public()
  @Get('public')
  listPublic() {
    return this.storesService.listPublicStores();
  }

  @Public()
  @Get('public/:slug')
  getPublicBySlug(@Param('slug') slug: string) {
    return this.storesService.getPublicStoreBySlug(slug);
  }

  @Public()
  @Get('media/:category/:fileName')
  async getPublicMedia(
    @Param('category') category: string,
    @Param('fileName') fileName: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const info = await this.publicMediaService.getImageInfo(category, fileName);
    response.setHeader('Content-Type', info.mimeType);
    response.setHeader('Cache-Control', 'public, max-age=86400');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(createReadStream(info.fullPath), {
      length: info.sizeBytes,
      type: info.mimeType,
    });
  }

  @Get('my')
  listMyStores(@CurrentUser() user: AuthenticatedUser) {
    return this.storesService.listMyStores(user.id);
  }

  @Get(':storeId')
  @RequireStorePermission('stores.manage_own')
  getStoreForOwner(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storesService.getStoreForOwner(storeId);
  }

  @Patch(':storeId')
  @RequireStorePermission('stores.manage_own')
  updateStoreByOwner(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: UpdateStoreByOwnerDto,
    @Req() request: Request,
  ) {
    return this.storesService.updateStoreByOwner(user, storeId, dto, getAuditContext(request));
  }

  @Post(':storeId/resubmit')
  @HttpCode(HttpStatus.OK)
  @RequireStorePermission('stores.manage_own')
  resubmitStore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @Body() dto: ResubmitStoreDto,
    @Req() request: Request,
  ) {
    return this.storesService.resubmitStore(user, storeId, dto, getAuditContext(request));
  }

  @Post(':storeId/logo')
  @HttpCode(HttpStatus.OK)
  @RequireStorePermission('stores.manage_own')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadLogo(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Req() request: Request,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('Arquivo da logo é obrigatório.');
    }
    return this.storesService.uploadStoreMedia(
      user,
      storeId,
      'logo',
      file.buffer,
      getAuditContext(request),
    );
  }

  @Post(':storeId/cover')
  @HttpCode(HttpStatus.OK)
  @RequireStorePermission('stores.manage_own')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadCover(
    @CurrentUser() user: AuthenticatedUser,
    @Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Req() request: Request,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('Arquivo da imagem de capa é obrigatório.');
    }
    return this.storesService.uploadStoreMedia(
      user,
      storeId,
      'cover',
      file.buffer,
      getAuditContext(request),
    );
  }

  @Get(':storeId/approval-history')
  @RequireStorePermission('stores.manage_own')
  getApprovalHistory(@Param('storeId', new ParseUUIDPipe({ version: '4' })) storeId: string) {
    return this.storesService.getApprovalHistory(storeId);
  }
}
