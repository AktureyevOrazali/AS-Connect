import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { CommunityCallsService } from './community-calls.service';
class StartCallDto {
  @IsIn(['audio', 'video']) mode: 'audio' | 'video';
}
class SignalDto {
  @IsIn(['offer', 'answer', 'ice']) kind: 'offer' | 'answer' | 'ice';
  @IsString() @MaxLength(30000) payload: string;
}
@Controller('community')
@UseGuards(JwtAuthGuard)
export class CommunityCallsController {
  constructor(private readonly calls: CommunityCallsService) {}
  @Get('calls/current')
  @Header('Cache-Control', 'private, no-store')
  current(@Request() req: { user: RequestUser }) {
    return this.calls.current(req.user);
  }
  @Get('calls/config')
  @Header('Cache-Control', 'private, no-store')
  config(@Request() req: { user: RequestUser }) {
    return this.calls.iceServers(req.user.userId);
  }
  @Post('channels/:id/calls') start(
    @Param('id') id: string,
    @Body() dto: StartCallDto,
    @Request() req: { user: RequestUser },
  ) {
    return this.calls.start(id, req.user, dto.mode);
  }
  @Get('calls/:id')
  @Header('Cache-Control', 'private, no-store')
  poll(
    @Param('id') id: string,
    @Request() req: { user: RequestUser },
    @Query('after') after?: string,
  ) {
    return this.calls.poll(id, req.user, Math.max(0, Number(after) || 0));
  }
  @Post('calls/:id/accept') accept(
    @Param('id') id: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.calls.accept(id, req.user);
  }
  @Post('calls/:id/end') end(
    @Param('id') id: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.calls.end(id, req.user);
  }
  @Post('calls/:id/signals') signal(
    @Param('id') id: string,
    @Body() dto: SignalDto,
    @Request() req: { user: RequestUser },
  ) {
    return this.calls.signal(id, req.user, dto.kind, dto.payload);
  }
}
