import { BadRequestException, StreamableFile } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AssistantshipFilters, AssistantshipState } from './assistantships.dto';
import {
  AssistantshipHistoryExportController,
  AssistantshipHistoryExportQuery,
} from './assistantship-history-export.controller';
import { AssistantshipsService } from './assistantships.service';

describe('AssistantshipHistoryExportController', () => {
  const service = { export: jest.fn() };
  let controller: AssistantshipHistoryExportController;

  beforeEach(() => {
    jest.resetAllMocks();
    service.export.mockResolvedValue([]);
    controller = new AssistantshipHistoryExportController(
      service as unknown as AssistantshipsService,
    );
  });

  it('exports complete filtered rows for the existing CSV formatter', async () => {
    const query = plainToInstance(AssistantshipHistoryExportQuery, {
      semesterId: '11111111-1111-4111-8111-111111111111',
      teacherId: '22222222-2222-4222-8222-222222222222',
      state: AssistantshipState.ACTIVE,
      search: ' BIO ',
    });

    expect(validateSync(query)).toHaveLength(0);
    await expect(controller.exportCsvData(query)).resolves.toEqual({
      items: [],
    });
    expect(service.export).toHaveBeenCalledWith(
      expect.objectContaining({
        semesterId: query.semesterId,
        teacherId: query.teacherId,
        state: AssistantshipState.ACTIVE,
        search: ' BIO ',
      } satisfies Partial<AssistantshipFilters>),
    );
  });

  it('converts translated labels and returns an Excel attachment', async () => {
    const labels = Array.from(
      { length: 17 },
      (_, index) => `Column ${index + 1}`,
    );
    const query = plainToInstance(AssistantshipHistoryExportQuery, {
      labels: JSON.stringify(labels),
      stateLabels: '["Scheduled","Active","Completed"]',
      dayLabels: '["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]',
    });

    expect(validateSync(query)).toHaveLength(0);
    await expect(controller.exportExcel(query)).resolves.toBeInstanceOf(
      StreamableFile,
    );
  });

  it('rejects a label list that does not match the workbook columns', async () => {
    const query = plainToInstance(AssistantshipHistoryExportQuery, {
      labels: '["Only one"]',
    });

    await expect(controller.exportExcel(query)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
