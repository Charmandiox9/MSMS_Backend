import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import {
  ProjectsController,
  ResearchController,
  ResearchOutputsController,
} from './repository.controller';
import { RepositoryService } from './repository.service';
import { StorageModule } from '../storage/storage.module';
import { ResearchOutputAttachmentsController } from './research-output-attachments.controller';
import { ResearchOutputAttachmentsService } from './research-output-attachments.service';
import {
  RepositoryResolver,
  RepositoryListRecordResolver,
  ResearchOutputListRecordResolver,
} from './repository.resolver';
@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [
    ProjectsController,
    ResearchController,
    ResearchOutputsController,
    ResearchOutputAttachmentsController,
  ],
  providers: [
    RepositoryService,
    ResearchOutputAttachmentsService,
    RepositoryResolver,
    RepositoryListRecordResolver,
    ResearchOutputListRecordResolver,
  ],
})
export class AcademicRepositoryModule {}
