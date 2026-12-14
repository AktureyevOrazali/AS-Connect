import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { ApprovalDelegationDto } from './dto/approval-delegation.dto';
import { ApprovalDelegationsService } from './approval-delegations.service';
import { PageQueryDto } from '../common/page-query.dto';

@UseGuards(JwtAuthGuard)
@Controller('approval-delegations')
export class ApprovalDelegationsController {
  constructor(private readonly service: ApprovalDelegationsService) {}
  @Get() list(@CurrentUser() user: RequestUser, @Query() query: PageQueryDto) {
    return this.service.list(user, query);
  }
  @Get('candidates') candidates(@CurrentUser() user: RequestUser) {
    return this.service.candidates(user);
  }
  @Post() create(
    @Body() dto: ApprovalDelegationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.create(dto, user);
  }
  @Post(':id/revoke') revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.revoke(id, user);
  }
}
