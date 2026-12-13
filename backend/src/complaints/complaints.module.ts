import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import {
  Clarification,
  Complaint,
} from '../database/entities/complaint.entity';
import {
  Category,
  Location,
  Priority,
} from '../database/entities/reference.entity';
import {
  Assignment,
  Attachment,
  WorkNote,
} from '../database/entities/work.entity';
import { AttachmentsModule } from '../attachments/attachments.module';
import { ComplaintsController } from './complaints.controller';
import { ComplaintsService } from './complaints.service';

@Module({
  imports: [
    AttachmentsModule,
    TypeOrmModule.forFeature([
      Complaint,
      Clarification,
      Category,
      Location,
      Priority,
      Assignment,
      Attachment,
      WorkNote,
      AuditEvent,
    ]),
  ],
  controllers: [ComplaintsController],
  providers: [ComplaintsService],
})
export class ComplaintsModule {}
