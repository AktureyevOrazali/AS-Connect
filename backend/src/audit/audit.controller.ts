import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuditService } from './audit.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PageQueryDto } from '../common/page-query.dto';

@UseGuards(JwtAuthGuard)
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('page')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY')
  findPage(@Query() query: PageQueryDto) {
    return this.auditService.findPage(query);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY')
  findAll(
    @Query('type') type?: string,
    @Query('userId') userId?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    return this.auditService.findAll({ type, userId, departmentId });
  }
}
