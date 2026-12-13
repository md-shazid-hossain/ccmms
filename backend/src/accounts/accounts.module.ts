// accounts.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Account } from '../database/entities/account.entity';
import { Location } from '../database/entities/reference.entity';
import { Assignment } from '../database/entities/work.entity';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';

@Module({
  imports: [TypeOrmModule.forFeature([Account, Location, Assignment])],
  controllers: [AccountsController],
  providers: [AccountsService],
})
export class AccountsModule {}
