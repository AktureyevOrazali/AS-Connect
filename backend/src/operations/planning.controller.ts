import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { PlanningService } from './planning.service';
import {
  CalendarEventDto,
  UpdateCalendarEventDto,
  ScheduleDto,
  ExpenseDto,
  ExpenseDecisionDto,
  ExpenseSigningPayloadDto,
  SignExpenseDto,
  TestSignExpenseDto,
} from './planning.dto';
@UseGuards(JwtAuthGuard)
@Controller('operations')
export class PlanningController {
  constructor(private readonly service: PlanningService) {}
  @Get('calendar-events') calendarEvents(
    @Query('week') week: string | undefined,
    @Query('month') month: string | undefined,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.calendarEvents(req.user.userId, week, month);
  }
  @Get('calendar-events/preceding') calendarPredecessors(
    @Query('day') day: string,
    @Query('eventId', new ParseUUIDPipe({ optional: true }))
    eventId: string | undefined,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.calendarPredecessors(req.user.userId, day, eventId);
  }
  @Post('calendar-events') createCalendarEvent(
    @Body() dto: CalendarEventDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.createCalendarEvent(dto, req.user.userId);
  }
  @Patch('calendar-events/:id') updateCalendarEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCalendarEventDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.updateCalendarEvent(id, dto, req.user.userId);
  }
  @Delete('calendar-events/:id') deleteCalendarEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('revision', ParseIntPipe) revision: number,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.deleteCalendarEvent(id, revision, req.user.userId);
  }
  @Get('my-calendar') myCalendar(
    @Query('month') month: string,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.myCalendar(month, req.user);
  }
  @Get('schedules') schedules(
    @Query('month') month: string,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.schedules(month, req.user);
  }
  @Post('schedules') saveSchedule(
    @Body() dto: ScheduleDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.saveSchedule(dto, req.user);
  }
  @Get('approval-metrics') metrics(@Req() req: { user: RequestUser }) {
    return this.service.metrics(req.user);
  }
  @Get('advances/:id/expenses') expenses(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.expenses(id, req.user);
  }
  @Post('advances/:id/expenses') submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExpenseDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.submitExpense(id, dto, req.user);
  }
  @Post('expenses/:id/decision') decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExpenseDecisionDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.decideExpense(id, dto, req.user);
  }
  @Post('expenses/:id/signing') signing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExpenseSigningPayloadDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.expenseSigningPayload(id, dto, req.user);
  }
  @Post('expenses/:id/sign') sign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SignExpenseDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.signExpense(id, dto, req.user);
  }
  @Post('expenses/:id/test-sign') testSign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestSignExpenseDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.testSignExpense(id, dto, req.user);
  }
  @Get('expenses/:id/signature') signature(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.expenseSignature(id, req.user);
  }
}
