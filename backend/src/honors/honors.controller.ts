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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { HonorsService } from './honors.service';
import {
  CreateHonorDto,
  HonorAssessmentDto,
  HonorCandidateQueryDto,
  HonorQueryDto,
} from './honors.dto';

@UseGuards(JwtAuthGuard)
@Controller('honors')
export class HonorsController {
  constructor(private readonly service: HonorsService) {}

  @Get()
  board(@Query() query: HonorQueryDto, @Req() req: { user: RequestUser }) {
    return this.service.board(query, req.user);
  }

  @Get('candidates')
  candidates(
    @Query() query: HonorCandidateQueryDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.candidates(query, req.user);
  }

  @Get('nominations')
  nominations(
    @Query() query: HonorQueryDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.nominations(query, req.user);
  }

  @Post()
  create(@Body() dto: CreateHonorDto, @Req() req: { user: RequestUser }) {
    return this.service.create(dto, req.user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HonorAssessmentDto,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.update(id, dto, req.user);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: RequestUser },
  ) {
    return this.service.remove(id, req.user);
  }
}
