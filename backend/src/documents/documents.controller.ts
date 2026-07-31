import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { AdvanceDocumentDto } from './dto/advance-document.dto';
import { RejectDocumentDto } from './dto/reject-document.dto';

@UseGuards(JwtAuthGuard)
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  findAll(
    @Query('type') type?: string,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
  ) {
    return this.documentsService.findAll({ type, branchId, status });
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.findOne(id);
  }

  @Post()
  create(
    @Body() dto: CreateDocumentDto,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.create(dto, req.user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.documentsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.remove(id);
  }

  @Post(':id/advance')
  advance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdvanceDocumentDto,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.advance(id, req.user, dto);
  }

  @Post(':id/reject')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDocumentDto,
  ) {
    return this.documentsService.reject(id, dto);
  }
}
