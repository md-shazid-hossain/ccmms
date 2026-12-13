import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import { In, Repository } from 'typeorm';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { JobState, UserRole, Visibility } from '../common/enums/ccmms.enums';
import { Assignment, Attachment } from '../database/entities/work.entity';
import { LocalStorageService } from './local-storage.service';

@UseGuards(AuthGuard('jwt'))
@Controller('attachments')
export class AttachmentsController {
  constructor(
    private storage: LocalStorageService,
    @InjectRepository(Attachment)
    private attachmentRepo: Repository<Attachment>,
    @InjectRepository(Assignment)
    private assignmentRepo: Repository<Assignment>,
  ) {}

  @Get(':id/download')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const attachment = await this.attachmentRepo.findOne({
      where: { id },
      relations: { complaint: true },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');

    if (user.role === UserRole.USER) {
      if (
        attachment.complaint.userId !== user.id ||
        attachment.visibility !== Visibility.RESIDENT_VISIBLE
      ) {
        throw new ForbiddenException('Access denied');
      }
    } else if (user.role === UserRole.TECHNICIAN) {
      const hasActiveJob = await this.assignmentRepo.exists({
        where: {
          complaintId: attachment.complaintId,
          technicianId: user.id,
          jobState: In([JobState.PENDING, JobState.ACTIVE]),
        },
      });
      if (!hasActiveJob) throw new ForbiddenException('Access denied');
    }

    const safeFileName = attachment.fileName.replace(/["\r\n]/g, '_');
    res.set({
      'Content-Type': attachment.mediaType,
      'Content-Disposition': `inline; filename="${safeFileName}"`,
      'X-Content-Type-Options': 'nosniff',
    });

    return new StreamableFile(
      this.storage.createReadStream(attachment.storageKey),
    );
  }
}
