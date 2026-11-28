import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { IsString, Matches } from 'class-validator';
import {
  CurrentUser,
  type CurrentUserPayload,
} from '../auth/decorators/current-user.decorator';
import { AssistantshipLoadService } from './assistantship-load.service';
import { AssistantshipsGuard } from './assistantships.guard';

class LoadRevisionDto {
  @IsString()
  @Matches(/^[0-9a-f]{64}$/)
  revision!: string;
}

@Controller('academic/assistantship-applications/loads/:semesterId/:studentId')
@UseGuards(AssistantshipsGuard)
export class AssistantshipLoadController {
  constructor(private readonly loads: AssistantshipLoadService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  preview(
    @Param('semesterId', ParseUUIDPipe) semesterId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.loads.preview({ semesterId, studentId });
  }

  @Post('confirm')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  confirm(
    @Param('semesterId', ParseUUIDPipe) semesterId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() input: LoadRevisionDto,
    @CurrentUser() actor: CurrentUserPayload | undefined,
  ) {
    if (!actor?.id)
      throw new UnauthorizedException('Usuario autenticado inválido');
    return this.loads.confirm(
      { semesterId, studentId },
      actor.id,
      input.revision,
    );
  }

  @Post('send')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  send(
    @Param('semesterId', ParseUUIDPipe) semesterId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() input: LoadRevisionDto,
  ) {
    return this.loads.send({ semesterId, studentId }, input.revision);
  }
}
