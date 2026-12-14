import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  Controller,
  Get,
  BadRequestException,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { AssistantshipsGuard } from './assistantships.guard';
import { AssistantshipState, AssistantshipFilters } from './assistantships.dto';
import { AssistantshipsService } from './assistantships.service';
import { createXlsxWorkbook } from '../common/utils/create-xlsx-workbook';
import { academicScheduleBlocks } from '../academic/schedule-blocks';
import type { AssistantshipView } from './assistantships.dto';

const parseArray = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
};

export class AssistantshipHistoryExportQuery {
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @IsOptional()
  @IsUUID()
  teacherId?: string;

  @IsOptional()
  @IsEnum(AssistantshipState)
  state?: AssistantshipState;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @Transform(parseArray)
  @IsArray()
  @ArrayMaxSize(17)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  labels?: string[];

  @IsOptional()
  @Transform(parseArray)
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  stateLabels?: string[];

  @IsOptional()
  @Transform(parseArray)
  @IsArray()
  @ArrayMaxSize(7)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  dayLabels?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(80)
  noSchedule?: string;
}

const columnKeys = [
  'assistantName',
  'assistantEmail',
  'studentCode',
  'courseName',
  'courseCode',
  'nrc',
  'assistantshipNrc',
  'teacherName',
  'semesterName',
  'approvedOn',
  'startsOn',
  'endsOn',
  'weeklyHours',
  'tariffName',
  'estimatedAmountClp',
  'state',
  'schedule',
] as const;

function formatTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function formatSchedule(
  item: AssistantshipView,
  query: AssistantshipHistoryExportQuery,
) {
  if (!item.schedules.length) return query.noSchedule ?? '';
  return item.schedules
    .map((schedule) => {
      const block = academicScheduleBlocks.find(
        ({ startsAtMinute, endsAtMinute }) =>
          startsAtMinute === schedule.startsAtMinute &&
          endsAtMinute === schedule.endsAtMinute,
      )?.code;
      const day =
        query.dayLabels?.[schedule.weekday - 1] ?? String(schedule.weekday);
      const period = `${formatTime(schedule.startsAtMinute)}-${formatTime(schedule.endsAtMinute)}`;
      return `${day} ${block ? `${block} · ` : ''}${period}${schedule.location ? ` (${schedule.location})` : ''}`;
    })
    .join(' | ');
}

@Controller('assistantships')
@UseGuards(AssistantshipsGuard)
export class AssistantshipHistoryExportController {
  constructor(private readonly service: AssistantshipsService) {}

  @Get('export')
  async exportCsvData(@Query() query: AssistantshipHistoryExportQuery) {
    const filters = Object.assign(new AssistantshipFilters(), query);
    return { items: await this.service.export(filters) };
  }

  @Get('export.xlsx')
  async exportExcel(@Query() query: AssistantshipHistoryExportQuery) {
    const items = await this.service.export(
      Object.assign(new AssistantshipFilters(), query),
    );
    if (query.labels && query.labels.length !== columnKeys.length)
      throw new BadRequestException(
        'Las etiquetas de columnas no coinciden con el historial',
      );
    const states = [
      AssistantshipState.SCHEDULED,
      AssistantshipState.ACTIVE,
      AssistantshipState.COMPLETED,
    ];
    const rows = items.map((item) => ({
      assistantName: item.assistantName,
      assistantEmail: item.assistantEmail,
      studentCode: item.studentCode,
      courseName: item.courseName,
      courseCode: item.courseCode,
      nrc: item.nrc,
      assistantshipNrc: item.assistantshipNrc,
      teacherName: item.teacherName,
      semesterName: item.semesterName,
      approvedOn: item.approvedOn,
      startsOn: item.startsOn,
      endsOn: item.endsOn,
      weeklyHours: item.weeklyHours,
      tariffName: item.tariffName,
      estimatedAmountClp: item.estimatedAmountClp,
      state: query.stateLabels?.[states.indexOf(item.state)] ?? item.state,
      schedule: formatSchedule(item, query),
    }));
    const buffer = await createXlsxWorkbook(
      'Ayudantías',
      columnKeys.map((key, index) => ({
        key,
        label: query.labels?.[index] ?? key,
      })),
      rows,
    );
    return new StreamableFile(buffer, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="historial-ayudantias.xlsx"',
    });
  }
}
