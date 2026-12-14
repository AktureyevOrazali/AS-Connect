import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { DepartmentsModule } from './departments/departments.module';
import { PeopleModule } from './people/people.module';
import { CatalogModule } from './catalog/catalog.module';
import { DocumentsModule } from './documents/documents.module';
import { MeetingsModule } from './meetings/meetings.module';
import { NewsModule } from './news/news.module';
import { HonorsModule } from './honors/honors.module';
import { GlobalTasksModule } from './global-tasks/global-tasks.module';
import { AuditModule } from './audit/audit.module';
import { TimesheetModule } from './timesheet/timesheet.module';
import { VacationsModule } from './vacations/vacations.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { HikcentralModule } from './hikcentral/hikcentral.module';
import { UploadModule } from './upload/upload.module';
import { CommunityModule } from './community/community.module';
import { validateEnvironment } from './config/environment';
import { backendRoot } from './common/paths';
import { join } from 'path';
import { HealthController } from './health/health.controller';
import { APP_FILTER } from '@nestjs/core';
import { OperationsModule } from './operations/operations.module';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [join(backendRoot, '.env.local'), join(backendRoot, '.env')],
      validate: validateEnvironment,
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    DepartmentsModule,
    PeopleModule,
    CatalogModule,
    DocumentsModule,
    MeetingsModule,
    NewsModule,
    HonorsModule,
    GlobalTasksModule,
    AuditModule,
    TimesheetModule,
    VacationsModule,
    IntegrationsModule,
    HikcentralModule,
    UploadModule,
    CommunityModule,
    OperationsModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
  ],
})
export class AppModule {}
