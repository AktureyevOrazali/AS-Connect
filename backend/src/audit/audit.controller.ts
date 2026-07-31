import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { AuditService } from './audit.service';
import { CreateAuditLogDto } from './dto/create-audit-log.dto';

@UseGuards(JwtAuthGuard)
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  findAll(
    @Query('type') type?: string,
    @Query('userId') userId?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.auditService.findAll({ type, userId, branchId });
  }

  @Post()
  create(
    @Body() dto: CreateAuditLogDto,
    @Req() req: Request & { user: RequestUser },
  ) {
    return this.auditService.create(dto, req.user);
  }
}
