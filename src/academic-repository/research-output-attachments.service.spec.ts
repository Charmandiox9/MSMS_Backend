import { NotFoundException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { TitulationUploadFile } from '../titulations/titulation-attachments.util';
import { ResearchOutputAttachmentsService } from './research-output-attachments.service';

const outputId = '11111111-1111-4111-8111-111111111111';
const attachmentId = '22222222-2222-4222-8222-222222222222';
const storageKey = 'research-output-attachments/random.pdf';
const content = Buffer.from('%PDF-1.7\nreport');
const upload: TitulationUploadFile = {
  originalname: 'respaldo académico.pdf',
  mimetype: 'application/pdf',
  buffer: content,
  size: content.length,
};
const summary = {
  id: attachmentId,
  originalName: upload.originalname,
  contentType: upload.mimetype,
  size: content.length,
  createdAt: new Date('2026-12-01T12:00:00Z'),
};

describe('ResearchOutputAttachmentsService', () => {
  const prisma = {
    researchOutput: { findUnique: jest.fn() },
    researchOutputAttachment: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
  };
  const storage = {
    uploadPrivateFile: jest.fn(),
    downloadFile: jest.fn(),
    deleteFile: jest.fn(),
  };
  let service: ResearchOutputAttachmentsService;

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.researchOutput.findUnique.mockResolvedValue({ id: outputId });
    prisma.researchOutputAttachment.findMany.mockResolvedValue([summary]);
    prisma.researchOutputAttachment.findFirst.mockResolvedValue({
      storageKey,
      originalName: upload.originalname,
      contentType: upload.mimetype,
    });
    prisma.researchOutputAttachment.create.mockResolvedValue(summary);
    prisma.researchOutputAttachment.delete.mockResolvedValue({
      id: attachmentId,
    });
    storage.uploadPrivateFile.mockResolvedValue(storageKey);
    storage.downloadFile.mockResolvedValue({
      body: Readable.from([content]),
      length: content.length,
    });
    storage.deleteFile.mockResolvedValue(undefined);
    service = new ResearchOutputAttachmentsService(
      prisma as unknown as PrismaService,
      storage as unknown as StorageService,
    );
  });

  it('lists safe metadata for documents associated with a research output', async () => {
    await expect(service.list(outputId)).resolves.toEqual([summary]);
    expect(prisma.researchOutputAttachment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { outputId },
        select: expect.not.objectContaining({ storageKey: true }),
      }),
    );
  });

  it('validates, privately stores, and associates an uploaded PDF', async () => {
    await expect(service.upload(outputId, upload, 'actor')).resolves.toEqual(
      summary,
    );
    expect(storage.uploadPrivateFile).toHaveBeenCalledWith(
      upload.originalname,
      upload.mimetype,
      content,
      'research-output-attachments',
    );
    expect(prisma.researchOutputAttachment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          outputId,
          storageKey,
          createdById: 'actor',
        }),
      }),
    );
  });

  it('rejects a file that does not match the document signature', async () => {
    await expect(
      service.upload(
        outputId,
        { ...upload, buffer: Buffer.from('invalid'), size: 7 },
        'actor',
      ),
    ).rejects.toThrow('El archivo no es un documento válido');
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled();
  });

  it('opens only a document belonging to the requested output', async () => {
    const file = await service.open(
      outputId,
      attachmentId,
      new AbortController().signal,
    );
    expect(file).toMatchObject({
      contentType: 'application/pdf',
      originalName: expect.stringContaining('attachment;'),
    });
    expect(storage.downloadFile).toHaveBeenCalledWith(
      storageKey,
      expect.any(AbortSignal),
    );
    prisma.researchOutputAttachment.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.open(outputId, attachmentId, new AbortController().signal),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes the private object before deleting its metadata', async () => {
    await expect(service.remove(outputId, attachmentId)).resolves.toBe(true);
    expect(storage.deleteFile.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.researchOutputAttachment.delete.mock.invocationCallOrder[0],
    );
  });

  it('rejects uploads for a missing research output', async () => {
    prisma.researchOutput.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.upload(outputId, upload, 'actor'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled();
  });
});
