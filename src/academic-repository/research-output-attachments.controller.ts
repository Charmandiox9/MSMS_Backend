import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { ACADEMIC_REPOSITORY_ROLES } from '../academic/repository-access';
import { MAX_STORAGE_UPLOAD_BYTES } from '../storage/storage-transfer-token';
import {
  isAllowedTitulationAttachmentType,
  type TitulationUploadFile,
} from '../titulations/titulation-attachments.util';
import { ResearchOutputAttachmentsService } from './research-output-attachments.service';

@Controller('academic/research-outputs/:id/attachments')
@Roles(...ACADEMIC_REPOSITORY_ROLES)
export class ResearchOutputAttachmentsController {
  constructor(private readonly attachments: ResearchOutputAttachmentsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Param('id', ParseUUIDPipe) outputId: string) {
    return this.attachments.list(outputId);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_STORAGE_UPLOAD_BYTES },
      fileFilter: (_request, file, callback) => {
        const allowed = isAllowedTitulationAttachmentType(
          file.originalname,
          file.mimetype,
        );
        callback(
          allowed
            ? null
            : new BadRequestException('Adjunta un archivo PDF o Word (.docx)'),
          allowed,
        );
      },
    }),
  )
  upload(
    @Param('id', ParseUUIDPipe) outputId: string,
    @UploadedFile() file: TitulationUploadFile | undefined,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.attachments.upload(outputId, file, user.id);
  }

  @Get(':attachmentId/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', "sandbox; default-src 'none'")
  async download(
    @Param('id', ParseUUIDPipe) outputId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const abort = new AbortController();
    const onClose = () => {
      if (!response.writableFinished) abort.abort();
    };
    response.once('close', onClose);
    try {
      const file = await this.attachments.open(
        outputId,
        attachmentId,
        abort.signal,
      );
      file.body.once('close', () => response.off('close', onClose));
      return new StreamableFile(file.body, {
        type: file.contentType,
        disposition: file.originalName,
        length: file.length,
      })
        .setErrorHandler(() => {
          if (response.destroyed) return;
          if (response.headersSent) {
            response.destroy();
            return;
          }
          response.removeHeader('Content-Length');
          response.status(503).end('No se pudo obtener el documento');
        })
        .setErrorLogger(() => undefined);
    } catch (error: unknown) {
      response.off('close', onClose);
      throw error;
    }
  }

  @Delete(':attachmentId')
  @Header('Cache-Control', 'private, no-store')
  remove(
    @Param('id', ParseUUIDPipe) outputId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.attachments.remove(outputId, attachmentId);
  }
}
