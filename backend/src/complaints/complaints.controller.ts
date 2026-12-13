import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import { ComplaintsService } from './complaints.service';
import {
  ComplaintQueryDto,
  CreateComplaintDto,
  RejectComplaintDto,
  RequestClarificationDto,
  RespondClarificationDto,
  ReviewComplaintDto,
} from './dto/complaints.dto';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('complaints')
export class ComplaintsController {
  constructor(private complaintsService: ComplaintsService) {}

  @Roles(UserRole.USER)
  @Post()
  @UseInterceptors(FilesInterceptor('files', 3))
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateComplaintDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.complaintsService.create(user.id, dto, files);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ComplaintQueryDto) {
    return this.complaintsService.list(user, query);
  }

  @Get(':id')
  getDetail(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.complaintsService.getDetail(user, id);
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id/review')
  review(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewComplaintDto,
  ) {
    return this.complaintsService.reviewAndClassify(user.id, id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Post(':id/clarifications')
  requestClarification(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestClarificationDto,
  ) {
    return this.complaintsService.requestClarification(user.id, id, dto);
  }

  @Roles(UserRole.USER)
  @Post(':id/clarifications/respond')
  @UseInterceptors(FilesInterceptor('files', 3))
  respondClarification(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondClarificationDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.complaintsService.respondClarification(user.id, id, dto, files);
  }

  @Roles(UserRole.ADMIN)
  @Post(':id/reject')
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectComplaintDto,
  ) {
    return this.complaintsService.reject(user.id, id, dto);
  }
}
