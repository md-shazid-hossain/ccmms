import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Assignment, Attachment } from '../database/entities/work.entity';
import { AttachmentsController } from './attachments.controller';
import { LocalStorageService } from './local-storage.service';

@Module({
  imports: [TypeOrmModule.forFeature([Attachment, Assignment])],
  controllers: [AttachmentsController],
  providers: [LocalStorageService],
  exports: [LocalStorageService],
})
export class AttachmentsModule {}
