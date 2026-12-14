import { Controller, Get } from '@nestjs/common';
import { OPENAPI_DOCUMENT } from './openapi-document';

@Controller('openapi')
export class OpenApiController {
  @Get()
  getDocument() {
    return OPENAPI_DOCUMENT;
  }
}
