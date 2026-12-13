// closure.controller.ts
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/ccmms.enums';
import { RolesGuard } from '../common/guards/roles.guard';
import { ClosureService } from './closure.service';
import {
  CloseComplaintDto,
  CreateReopenRequestDto,
  DecideReopenRequestDto,
  ReworkComplaintDto,
  SubmitFeedbackDto,
} from './dto/closure.dto';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller()
export class ClosureController {
  constructor(private closureService: ClosureService) {}

  @Roles(UserRole.ADMIN)
  @Post('complaints/:id/close')
  close(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseComplaintDto,
  ) {
    return this.closureService.closeComplaint(user.id, id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Post('complaints/:id/rework')
  rework(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReworkComplaintDto,
  ) {
    return this.closureService.returnForRework(user.id, id, dto);
  }

  @Roles(UserRole.USER)
  @Post('complaints/:id/feedback')
  feedback(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitFeedbackDto,
  ) {
    return this.closureService.submitFeedback(user.id, id, dto);
  }

  @Roles(UserRole.USER)
  @Post('complaints/:id/reopen-requests')
  requestReopen(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateReopenRequestDto,
  ) {
    return this.closureService.requestReopen(user.id, id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Get('reopen-requests/pending')
  listPendingReopens() {
    return this.closureService.listPendingReopenRequests();
  }

  @Roles(UserRole.ADMIN)
  @Post('reopen-requests/:id/decide')
  decideReopen(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideReopenRequestDto,
  ) {
    return this.closureService.decideReopen(user.id, id, dto);
  }
}
