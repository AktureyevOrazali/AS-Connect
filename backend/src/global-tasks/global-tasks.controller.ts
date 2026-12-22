import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  ValidationPipe,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { GlobalTasksService } from './global-tasks.service';
import { CreateGlobalTaskDto } from './dto/create-global-task.dto';
import { UpdateGlobalTaskDto } from './dto/update-global-task.dto';
import { TaskStatusDto, WorkStatusDto } from './dto/task-status.dto';
import {
  boardScopes,
  SaveTaskBoardDto,
  type BoardScope,
} from './dto/task-board.dto';
const boardScopeParam = new ParseEnumPipe(
  Object.fromEntries(boardScopes.map((scope) => [scope, scope])),
);
const taskPayload = new ValidationPipe({
  expectedType: CreateGlobalTaskDto,
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

function parseTaskPayload(value: unknown): unknown {
  if (typeof value === 'string') {
    try {
      const data: unknown = JSON.parse(value);
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch {
      // Invalid JSON is handled the same way as a missing payload.
    }
  }
  throw new BadRequestException('Некорректные данные задачи');
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('global-tasks')
export class GlobalTasksController {
  constructor(private readonly service: GlobalTasksService) {}
  @Get() findAll(
    @CurrentUser() user: RequestUser,
    @Query('scope') scope?: string,
  ) {
    if (scope === 'team') return this.service.findTeam(user);
    return this.service.findAll(user, scope === 'mine');
  }
  @Get('board/:scope') getBoard(
    @Param('scope', boardScopeParam) scope: BoardScope,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.getBoard(scope, user);
  }
  @Put('board/:scope') saveBoard(
    @Param('scope', boardScopeParam) scope: BoardScope,
    @Body() dto: SaveTaskBoardDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.saveBoard(scope, dto, user);
  }
  @Get(':id') findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
    @Query('scope') scope?: string,
  ) {
    return scope === 'team'
      ? this.service.findTeamTask(id, user)
      : this.service.findOne(id, user);
  }
  @Post() @Roles('ADMIN', 'DIRECTOR', 'DEPUTY') create(
    @Body() dto: CreateGlobalTaskDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.create(dto, user);
  }
  @Post('with-attachments')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY')
  @UseInterceptors(
    FilesInterceptor('files', 5, {
      limits: { files: 5, fileSize: 10 * 1024 * 1024, fields: 1 },
    }),
  )
  async createWithAttachments(
    @Body('task', { transform: parseTaskPayload }, taskPayload)
    dto: unknown,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser() user: RequestUser,
  ) {
    if (!files?.length) throw new BadRequestException('Выберите файлы');
    return this.service.create(dto as CreateGlobalTaskDto, user, files);
  }
  @Get(':id/attachments/:fileId')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @CurrentUser() user: RequestUser,
    @Query('scope') scope: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.service.downloadAttachment(
      id,
      fileId,
      user,
      scope === 'team',
    );
    response.attachment(file.name);
    response.type('application/octet-stream');
    return new StreamableFile(file.content, {
      type: 'application/octet-stream',
      length: file.content.length,
    });
  }
  @Patch(':id/status') setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.setStatus(id, dto, user);
  }
  @Patch(':id/subtasks/:subtaskId/status') setSubtaskStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('subtaskId', ParseUUIDPipe) subtaskId: string,
    @Body() dto: WorkStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.setSubtaskStatus(id, subtaskId, dto.status, user);
  }
  @Patch(':id/created-status')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY')
  setCreatedStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.setCreatedStatus(id, dto, user);
  }
  @Patch(':id/company-status')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY')
  setCompanyStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.setCompanyStatus(id, dto, user);
  }
  @Patch(':id/team-status') setTeamStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.setTeamStatus(id, dto, user);
  }
  @Patch(':id') @Roles('ADMIN', 'DIRECTOR', 'DEPUTY') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGlobalTaskDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.update(id, dto, user);
  }
  @Delete(':id') @Roles('ADMIN', 'DIRECTOR', 'DEPUTY') remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.remove(id, user);
  }
}
