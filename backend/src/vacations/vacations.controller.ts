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
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { VacationsService } from './vacations.service';
import { CreateVacationDto, UpdateVacationDto } from './dto/create-vacation.dto';

@UseGuards(JwtAuthGuard)
@Controller('vacations')
export class VacationsController {
  constructor(private readonly vacationsService: VacationsService) {}

  @Get()
  findAll(@Query('branchId') branchId?: string, @Query('status') status?: string) {
    return this.vacationsService.findAll({ branchId, status });
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.vacationsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateVacationDto) {
    return this.vacationsService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVacationDto,
  ) {
    return this.vacationsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.vacationsService.remove(id);
  }
}
