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
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { VacationsService } from './vacations.service';
import {
  CreateVacationDto,
  UpdateVacationDto,
} from './dto/create-vacation.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR', 'MANAGER', 'HR')
@Controller('vacations')
export class VacationsController {
  constructor(private readonly vacationsService: VacationsService) {}

  @Get()
  findAll(
    @Query('departmentId') departmentId?: string,
    @Query('status') status?: string,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.vacationsService.findAll({ departmentId, status }, user!);
  }

  @Get('balances')
  @Roles('DIRECTOR', 'HR')
  balances() {
    return this.vacationsService.balances();
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.vacationsService.findOne(id, user);
  }

  @Post()
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR', 'MANAGER', 'HR')
  create(@Body() dto: CreateVacationDto, @CurrentUser() user: RequestUser) {
    return this.vacationsService.create(dto, user);
  }

  @Patch(':id')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR', 'MANAGER', 'HR')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVacationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.vacationsService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR', 'MANAGER', 'HR')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.vacationsService.remove(id, user);
  }
}
