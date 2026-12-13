import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Category,
  Location,
  Priority,
} from '../database/entities/reference.entity';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import { SettingsController } from './settings.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Category, Location, Priority, AuditEvent]),
  ],
  controllers: [SettingsController],
})
export class SettingsModule {}
