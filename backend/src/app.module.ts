import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { AccountsModule } from './accounts/accounts.module';
import { SettingsModule } from './settings/settings.module';
import { AttachmentsModule } from './attachments/attachments.module';
import { ComplaintsModule } from './complaints/complaints.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { ClosureModule } from './closure/closure.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get<string>('DATABASE_URL'),
        ssl: { rejectUnauthorized: false },

        // Discover all entity classes
        entities: [__dirname + '/**/*.entity{.ts,.js}'],

        autoLoadEntities: true,
        synchronize: config.get('NODE_ENV') === 'development',
      }),
    }),

    AuthModule,
    AccountsModule,
    SettingsModule,
    AttachmentsModule,
    ComplaintsModule,
    AssignmentsModule,
    ClosureModule,
    NotificationsModule,
    ReportsModule,
  ],
})
export class AppModule {}
