import {
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { DocumentVerificationService } from './document-verification.service';

@Controller('document-verification')
export class DocumentVerificationController {
  constructor(private readonly verification: DocumentVerificationService) {}

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  verify(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.verification.verify(id, authorization);
  }

  @Post(':id/recheck')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  recheck(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.verification.verify(id, authorization, true);
  }
}
