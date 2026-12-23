import { Controller, Get, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { AuditService } from './audit.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto';

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermissions('audit.view')
  list(@Query() query: ListAuditLogsQueryDto) {
    return this.auditService.listLogs({
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      action: query.action,
      storeId: query.storeId,
      actorUserId: query.actorUserId,
      result: query.result,
    });
  }
}
