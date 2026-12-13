// reports.controller.ts
import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ComplaintStatus, UserRole } from '../common/enums/ccmms.enums';
import { RolesGuard } from '../common/guards/roles.guard';
import { ReportsService } from './reports.service';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('reports')
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Get('dashboard')
  dashboard(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('categoryId') categoryId?: string,
    @Query('priorityId') priorityId?: string,
    @Query('status') status?: ComplaintStatus,
  ) {
    return this.reportsService.getDashboard({
      from,
      to,
      categoryId,
      priorityId,
      status,
    });
  }

  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="ccmms-complaints-report.csv"',
  )
  exportCsv(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('categoryId') categoryId?: string,
    @Query('priorityId') priorityId?: string,
    @Query('status') status?: ComplaintStatus,
  ) {
    return this.reportsService.exportCsv(user.id, {
      from,
      to,
      categoryId,
      priorityId,
      status,
    });
  }

  @Get('audit')
  audit(
    @Query('actorId') actorId?: string,
    @Query('eventType') eventType?: string,
    @Query('complaintId') complaintId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.reportsService.listAuditHistory({
      actorId,
      eventType,
      complaintId,
      from,
      to,
      page,
      limit,
    });
  }
}
