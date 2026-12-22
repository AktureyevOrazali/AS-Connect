import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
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
import { DocumentWorkflowService } from './document-workflow.service';
import { DocumentVerificationService } from './document-verification.service';
import {
  SignDocumentDto,
  SigningVersionDto,
  SubmitDocumentDto,
  PreflightDocumentDto,
} from './dto/workflow.dto';

@UseGuards(JwtAuthGuard)
@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly workflow: DocumentWorkflowService,
    private readonly verification: DocumentVerificationService,
  ) {}

  @Get('approvers')
  approvers(@Req() req: Request & { user: RequestUser }) {
    return this.workflow.approvers(req.user);
  }

  @Get('hire-candidates')
  hireCandidates(@Req() req: Request & { user: RequestUser }) {
    return this.documentsService.hireCandidates(req.user);
  }

  @Get('hire-profile/:personId')
  hireProfile(
    @Param('personId', ParseUUIDPipe) personId: string,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.hireProfile(personId, req.user);
  }

  @Get('draft-key/:key')
  draftByKey(
    @Param('key', ParseUUIDPipe) key: string,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.draftByKey(key, req.user);
  }

  @Get()
  findAll(
    @Req() req: Request & { user: RequestUser },
    @Query('type') type?: string,
    @Query('departmentId') departmentId?: string,
    @Query('status') status?: string,
    @Query('analytics') analytics?: string,
  ) {
    return this.documentsService.findAll(
      { type, departmentId, status, analytics: analytics === 'true' },
      req.user,
    );
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.findOne(id, req.user);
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
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.update(id, dto, req.user);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.remove(id, req.user);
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
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.reject(id, dto, req.user);
  }

  @Post(':id/submit')
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitDocumentDto,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.workflow.submit(
      id,
      dto.approverId,
      req.user,
      dto.secondApproverId,
    );
  }

  @Post(':id/personnel-order')
  createPersonnelOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.documentsService.createPersonnelOrder(id, req.user);
  }

  @Post(':id/preflight')
  @HttpCode(200)
  preflight(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PreflightDocumentDto,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.workflow.preflight(
      id,
      req.user,
      dto.approverId,
      dto.secondApproverId,
    );
  }

  @Get(':id/signing')
  @Header('Cache-Control', 'no-store')
  async signing(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { user: RequestUser },
  ) {
    const payload = await this.workflow.payload(id, req.user);
    return {
      ...payload,
      verificationToken: this.verification.token(id, payload.hash),
    };
  }

  @Post(':id/sign')
  sign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SignDocumentDto,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.workflow.sign(id, dto, req.user);
  }

  @Post(':id/test-sign')
  testSign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SigningVersionDto,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.workflow.testSign(id, dto, req.user);
  }
}
