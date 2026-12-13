// closure.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReopenRequest } from '../database/entities/complaint.entity';
import { ClosureController } from './closure.controller';
import { ClosureService } from './closure.service';

@Module({
  imports: [TypeOrmModule.forFeature([ReopenRequest])],
  controllers: [ClosureController],
  providers: [ClosureService],
})
export class ClosureModule {}
