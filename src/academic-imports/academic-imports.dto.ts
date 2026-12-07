import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Base64WorkbookDto } from '../common/dto/base64-workbook.dto';

export class TeacherImportEmailDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.replace(/[.\s]/g, '').toUpperCase()
      : value,
  )
  @IsString()
  @Matches(/^\d{7,8}-[\dKk]$/)
  rut!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class WorkbookImportDto extends Base64WorkbookDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TeacherImportEmailDto)
  teacherEmails?: TeacherImportEmailDto[];
}
