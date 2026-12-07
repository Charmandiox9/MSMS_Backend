import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type ResearchOutputAttachment } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { TitulationUploadFile } from '../titulations/titulation-attachments.util';
import {
  attachmentContentDisposition,
  validateTitulationAttachment,
} from '../titulations/titulation-attachments.util';

const attachmentSummary = {
  id: true,
  originalName: true,
  contentType: true,
  size: true,
  createdAt: true,
} satisfies Prisma.ResearchOutputAttachmentSelect;

@Injectable()
export class ResearchOutputAttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async list(outputId: string) {
    await this.assertOutputExists(outputId);
    return this.prisma.researchOutputAttachment.findMany({
      where: { outputId },
      select: attachmentSummary,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
  }

  async upload(
    outputId: string,
    file: TitulationUploadFile | undefined,
    actorId: string,
  ): Promise<
    Pick<
      ResearchOutputAttachment,
      'id' | 'originalName' | 'contentType' | 'size' | 'createdAt'
    >
  > {
    await this.assertOutputExists(outputId);
    const metadata = await validateTitulationAttachment(file);
    const storageKey = await this.storage.uploadPrivateFile(
      metadata.originalName,
      metadata.contentType,
      metadata.buffer,
      'research-output-attachments',
    );

    try {
      return await this.prisma.researchOutputAttachment.create({
        data: {
          outputId,
          storageKey,
          originalName: metadata.originalName,
          contentType: metadata.contentType,
          size: metadata.size,
          createdById: actorId,
        },
        select: attachmentSummary,
      });
    } catch (error: unknown) {
      await this.storage.deleteFile(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async open(outputId: string, attachmentId: string, signal: AbortSignal) {
    const attachment = await this.prisma.researchOutputAttachment.findFirst({
      where: { id: attachmentId, outputId },
      select: { storageKey: true, originalName: true, contentType: true },
    });
    if (!attachment)
      throw new NotFoundException('El documento no pertenece a este resultado');

    const file = await this.storage.downloadFile(attachment.storageKey, signal);
    return {
      ...file,
      originalName: attachmentContentDisposition(attachment.originalName),
      contentType: attachment.contentType,
    };
  }

  async remove(outputId: string, attachmentId: string) {
    const attachment = await this.prisma.researchOutputAttachment.findFirst({
      where: { id: attachmentId, outputId },
      select: { storageKey: true },
    });
    if (!attachment)
      throw new NotFoundException('El documento no pertenece a este resultado');

    await this.storage.deleteFile(attachment.storageKey);
    await this.prisma.researchOutputAttachment.delete({
      where: { id: attachmentId },
      select: { id: true },
    });
    return true;
  }

  private async assertOutputExists(outputId: string): Promise<void> {
    const output = await this.prisma.researchOutput.findUnique({
      where: { id: outputId },
      select: { id: true },
    });
    if (!output)
      throw new NotFoundException('Resultado académico no encontrado');
  }
}
