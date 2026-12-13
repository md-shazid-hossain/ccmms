// assignments.controller.ts
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/ccmms.enums';
import { RolesGuard } from '../common/guards/roles.guard';
import { AssignmentsService } from './assignments.service';
import {
  AddWorkNoteDto,
  AssignJobDto,
  CompleteJobDto,
  DeclineJobDto,
  HoldJobDto,
  ResumeJobDto,
  UnassignJobDto,
} from './dto/assignments.dto';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller()
export class AssignmentsController {
  constructor(private assignmentsService: AssignmentsService) {}

  @Roles(UserRole.ADMIN)
  @Post('complaints/:id/assign')
  assign(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) complaintId: string,
    @Body() dto: AssignJobDto,
  ) {
    return this.assignmentsService.assignOrReassign(user.id, complaintId, dto);
  }

  @Roles(UserRole.ADMIN)
  @Post('complaints/:id/unassign')
  unassign(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) complaintId: string,
    @Body() dto: UnassignJobDto,
  ) {
    return this.assignmentsService.unassign(user.id, complaintId, dto);
  }

  @Roles(UserRole.TECHNICIAN)
  @Get('assignments/mine')
  myJobs(@CurrentUser() user: AuthUser) {
    return this.assignmentsService.listTechnicianJobs(user.id);
  }

  @Roles(UserRole.TECHNICIAN)
  @Post('assignments/:id/accept')
  accept(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assignmentsService.acceptJob(user.id, id);
  }

  @Roles(UserRole.TECHNICIAN)
  @Post('assignments/:id/decline')
  decline(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeclineJobDto,
  ) {
    return this.assignmentsService.declineJob(user.id, id, dto);
  }

  @Roles(UserRole.TECHNICIAN)
  @Post('assignments/:id/notes')
  addNote(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddWorkNoteDto,
  ) {
    return this.assignmentsService.addWorkNote(user.id, id, dto);
  }

  @Roles(UserRole.TECHNICIAN)
  @Post('assignments/:id/hold')
  hold(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HoldJobDto,
  ) {
    return this.assignmentsService.holdJob(user.id, id, dto);
  }

  @Roles(UserRole.TECHNICIAN)
  @Post('assignments/:id/resume')
  resume(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResumeJobDto,
  ) {
    return this.assignmentsService.resumeJob(user.id, id, dto);
  }

  @Roles(UserRole.TECHNICIAN)
  @Post('assignments/:id/complete')
  @UseInterceptors(FilesInterceptor('files', 3))
  complete(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteJobDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.assignmentsService.submitCompletion(user.id, id, dto, files);
  }
}
