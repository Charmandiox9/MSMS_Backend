import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  BadRequestException,
  Controller,
  Get,
  StreamableFile,
  Query,
  UseGuards,
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { getRequestFromContext } from '../common/utils/execution-context.util';
import { AcademicReportsService } from './academic-reports.service';
import { AcademicReportQuery } from './academic-reports.graphql';
import { createXlsxWorkbook } from '../common/utils/create-xlsx-workbook';
export { AcademicReportQuery } from './academic-reports.graphql';

export class AcademicReportExcelQuery extends AcademicReportQuery {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  })
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  labels?: string[];
}

@Injectable()
export class AcademicReportsGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const user = getRequestFromContext(context).user;
    if (!user?.id) throw new UnauthorizedException();
    const permission = ['exportReport', 'exportExcelReport'].includes(
      context.getHandler().name,
    )
      ? 'REPORTS_EXPORT'
      : 'REPORTS_VIEW';
    const allowed = await this.prisma.user.findFirst({
      where: {
        id: user.id,
        isActive: true,
        userRoles: {
          some: {
            role: {
              permissions: { some: { permission: { code: permission } } },
            },
          },
        },
      },
      select: { id: true },
    });
    if (!allowed) throw new ForbiddenException();
    return true;
  }
}

@Controller('academic/reports')
@UseGuards(AcademicReportsGuard)
export class AcademicReportsController {
  constructor(private readonly reports: AcademicReportsService) {}
  @Get()
  list(@Query() query: AcademicReportQuery) {
    return this.reports.data(
      query.dataset,
      query.semesterId,
      query.search,
      query.reportingYear,
      query.startsOn,
      query.endsOn,
      query.page,
      query.pageSize,
    );
  }
  @Get('export')
  exportReport(@Query() query: AcademicReportQuery) {
    return this.reports.data(
      query.dataset,
      query.semesterId,
      query.search,
      query.reportingYear,
      query.startsOn,
      query.endsOn,
    );
  }

  @Get('export.xlsx')
  async exportExcelReport(@Query() query: AcademicReportExcelQuery) {
    const report = await this.reports.data(
      query.dataset,
      query.semesterId,
      query.search,
      query.reportingYear,
      query.startsOn,
      query.endsOn,
    );
    if (query.labels && query.labels.length !== report.columns.length)
      throw new BadRequestException(
        'Las etiquetas de columnas no coinciden con el informe solicitado',
      );
    const columns = report.columns.map((key, index) => ({
      key,
      label: query.labels?.[index] ?? key,
    }));
    const buffer = await createXlsxWorkbook('Reporte', columns, report.rows);
    return new StreamableFile(buffer, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="informe-academico.xlsx"',
    });
  }
}
