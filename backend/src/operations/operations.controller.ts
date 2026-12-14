import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { OperationsService } from './operations.service';
import { WorkOverviewService } from './work-overview.service';
import {
  AdvanceEntryDto,
  ApprovalRuleDto,
  CloseMonthDto,
  ReopenMonthDto,
  ReviewDayDto,
} from './operations.dto';
type AuthRequest = Request & { user: RequestUser };
@UseGuards(JwtAuthGuard)
@Controller('operations')
export class OperationsController {
  constructor(
    private readonly operations: OperationsService,
    private readonly workOverview: WorkOverviewService,
  ) {}
  @Get('work-overview') overview(
    @Req() req: AuthRequest,
    @Query('month') month?: string,
  ) {
    return this.workOverview.overview(req.user, month);
  }
  @Get('attention') attention(@Req() req: AuthRequest) {
    return this.operations.attention(req.user);
  }
  @Get('notifications') notifications(@Req() req: AuthRequest) {
    return this.operations.notifications(req.user);
  }
  @Post('notifications/:id/read') read(
    @Param('id') id: string,
    @Req() req: AuthRequest,
  ) {
    return this.operations.markRead(id, req.user);
  }
  @Get('reviews') reviews(
    @Query('month') month: string,
    @Query('departmentId') departmentId: string | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.operations.reviews(month, departmentId, req.user);
  }
  @Post('reviews') review(@Body() dto: ReviewDayDto, @Req() req: AuthRequest) {
    return this.operations.review(dto, req.user);
  }
  @Get('closures') closures(@Req() req: AuthRequest) {
    return this.operations.closures(req.user);
  }
  @Post('closures') close(@Body() dto: CloseMonthDto, @Req() req: AuthRequest) {
    return this.operations.close(dto, req.user);
  }
  @Get('closures/:key/versions/:revision') version(
    @Param('key') key: string,
    @Param('revision') revision: string,
    @Req() req: AuthRequest,
  ) {
    return this.operations.closureVersion(key, Number(revision), req.user);
  }
  @Post('closures/:key/reopen') reopen(
    @Param('key') key: string,
    @Body() dto: ReopenMonthDto,
    @Req() req: AuthRequest,
  ) {
    return this.operations.reopen(key, dto.reason, req.user);
  }
  @Get('advances') advances(
    @Req() req: AuthRequest,
    @Query('analytics') analytics?: string,
  ) {
    return this.operations.advances(req.user, analytics === 'true');
  }
  @Post('advances/:id/entries') entry(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdvanceEntryDto,
    @Req() req: AuthRequest,
  ) {
    return this.operations.addAdvanceEntry(id, dto, req.user);
  }
  @Get('approval-rules') rules(@Req() req: AuthRequest) {
    return this.operations.rules(req.user);
  }
  @Post('approval-rules') rule(
    @Body() dto: ApprovalRuleDto,
    @Req() req: AuthRequest,
  ) {
    return this.operations.saveRule(dto, req.user);
  }
  @Post('approval-rules/:id/disable') disable(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.operations.disableRule(id, req.user);
  }
  @Get('employees/:id') employee(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.operations.employee(id, req.user);
  }
}
