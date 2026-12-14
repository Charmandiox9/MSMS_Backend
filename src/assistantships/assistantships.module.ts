import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AssistantshipsGuard } from './assistantships.guard';
import { AssistantshipsResolver } from './assistantships.resolver';
import { AssistantshipsService } from './assistantships.service';
import { SemesterBudgetsModule } from '../semester-budgets/semester-budgets.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { AssistantshipApplicationsController } from './assistantship-applications.controller';
import { AssistantshipApplicationReportService } from './assistantship-application-report.service';
import { AssistantshipApplicationsService } from './assistantship-applications.service';
import { AssistantshipLoadController } from './assistantship-load.controller';
import { AssistantshipLoadService } from './assistantship-load.service';
import { AssistantshipHistoryExportController } from './assistantship-history-export.controller';

@Module({
  imports: [PrismaModule, SemesterBudgetsModule, NotificationsModule, StorageModule],
  controllers: [
    AssistantshipApplicationsController,
    AssistantshipLoadController,
    AssistantshipHistoryExportController,
  ],
  providers: [
    AssistantshipsService,
    AssistantshipsGuard,
    AssistantshipsResolver,
    AssistantshipApplicationsService,
    AssistantshipApplicationReportService,
    AssistantshipLoadService,
  ],
})
export class AssistantshipsModule {}
