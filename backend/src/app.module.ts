import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { BranchesModule } from './branches/branches.module';
import { DepartmentsModule } from './departments/departments.module';
import { PeopleModule } from './people/people.module';
import { CatalogModule } from './catalog/catalog.module';
import { DocumentsModule } from './documents/documents.module';
import { MeetingsModule } from './meetings/meetings.module';
import { NewsModule } from './news/news.module';
import { GlobalTasksModule } from './global-tasks/global-tasks.module';
import { AuditModule } from './audit/audit.module';
import { TimesheetModule } from './timesheet/timesheet.module';
import { VacationsModule } from './vacations/vacations.module';
import { HikcentralModule } from './hikcentral/hikcentral.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    BranchesModule,
    DepartmentsModule,
    PeopleModule,
    CatalogModule,
    DocumentsModule,
    MeetingsModule,
    NewsModule,
    GlobalTasksModule,
    AuditModule,
    TimesheetModule,
    VacationsModule,
    HikcentralModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
