import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GlobalTasksService } from './global-tasks.service';
import { CreateGlobalTaskDto } from './dto/create-global-task.dto';
import { UpdateGlobalTaskDto } from './dto/update-global-task.dto';

@UseGuards(JwtAuthGuard)
@Controller('global-tasks')
export class GlobalTasksController {
  constructor(private readonly globalTasksService: GlobalTasksService) {}

  @Get()
  findAll() {
    return this.globalTasksService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.globalTasksService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateGlobalTaskDto) {
    return this.globalTasksService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGlobalTaskDto,
  ) {
    return this.globalTasksService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.globalTasksService.remove(id);
  }
}
