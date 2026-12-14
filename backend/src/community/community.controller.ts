import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Patch,
  Query,
  Res,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { unlink } from 'fs/promises';
import { CommunityService } from './community.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  CreateChannelDto,
  CreateMessageDto,
  ReactionDto,
  PublishersDto,
} from './dto';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { uploadsRoot } from '../common/paths';
import type { Response } from 'express';

const COMMUNITY_UPLOAD_DIR = join(uploadsRoot, 'community');

const ALLOWED_MIMETYPES = [
  'audio/',
  'video/',
  'image/',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml',
  'text/plain',
];

function ensureUploadDir() {
  if (!existsSync(COMMUNITY_UPLOAD_DIR)) {
    mkdirSync(COMMUNITY_UPLOAD_DIR, { recursive: true });
  }
}

@Controller('community')
@UseGuards(JwtAuthGuard)
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Get('channels')
  getChannels(@Request() req: { user: RequestUser }) {
    return this.communityService.findChannels(req.user);
  }

  @Post('channels')
  createChannel(
    @Body() dto: CreateChannelDto,
    @Request() req: { user: RequestUser },
  ) {
    return this.communityService.createChannel(dto, req.user);
  }

  @Get('directory')
  directory(@CurrentUser() user: RequestUser) {
    return this.communityService.directory(user);
  }

  @Get('chat-contacts')
  chatContacts(@CurrentUser() user: RequestUser) {
    return this.communityService.chatContacts(user.userId);
  }

  @Get('newcomers')
  newcomers(@CurrentUser() user: RequestUser) {
    return this.communityService.newcomers(user);
  }

  @Get('employee-events')
  employeeEvents(@CurrentUser() user: RequestUser) {
    return this.communityService.employeeEvents(user);
  }

  @Post('employee-events/welcome/seen')
  acknowledgeWelcome(@CurrentUser() user: RequestUser) {
    return this.communityService.acknowledgeWelcome(user);
  }

  @Post('employee-events/birthday/:day/seen')
  acknowledgeBirthday(
    @Param('day') day: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.communityService.acknowledgeBirthday(day, user);
  }

  @Patch('channels/:id/publishers')
  @Roles('DIRECTOR', 'DEPUTY')
  @UseGuards(RolesGuard)
  publishers(
    @Param('id') id: string,
    @Body() dto: PublishersDto,
    @Request() req: { user: RequestUser },
  ) {
    return this.communityService.updatePublishers(id, dto, req.user);
  }

  @Delete('channels/:id')
  deleteChannel(
    @Param('id') id: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.communityService.deleteChannel(id, req.user);
  }

  @Get('channels/:id/messages')
  getMessages(
    @Param('id') channelId: string,
    @Request() req: { user: RequestUser },
    @Query('before') before?: string,
  ) {
    return this.communityService.findMessages(channelId, req.user, before);
  }

  @Get('messages/:id/comments')
  comments(@Param('id') id: string, @Request() req: { user: RequestUser }) {
    return this.communityService.findComments(id, req.user);
  }

  @Get('media/:fileName')
  async media(
    @Param('fileName') fileName: string,
    @Request() req: { user: RequestUser },
    @Res() response: Response,
  ) {
    await this.communityService.mediaAccess(fileName, req.user);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; sandbox",
    );
    return response.sendFile(fileName, { root: COMMUNITY_UPLOAD_DIR });
  }

  @Post('channels/:id/messages')
  createMessage(
    @Request() req: { user: RequestUser },
    @Param('id') channelId: string,
    @Body() dto: CreateMessageDto,
  ) {
    return this.communityService.createMessage(channelId, req.user, dto);
  }

  @Delete('messages/:id')
  deleteMessage(
    @Request() req: { user: RequestUser },
    @Param('id') id: string,
  ) {
    return this.communityService.deleteMessage(id, req.user);
  }

  @Post('messages/:id/reactions')
  toggleReaction(
    @Request() req: { user: RequestUser },
    @Param('id') messageId: string,
    @Body() dto: ReactionDto,
  ) {
    return this.communityService.toggleReaction(messageId, req.user, dto);
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          ensureUploadDir();
          cb(null, COMMUNITY_UPLOAD_DIR);
        },
        filename: (_req, file, cb) => {
          const unique = randomUUID();
          const originalExt = extname(file.originalname);
          const ext = /^\.[a-z0-9]{1,10}$/i.test(originalExt)
            ? originalExt
            : '.bin';
          cb(null, `${unique}${ext}`);
        },
      }),
      limits: {
        fileSize: 50 * 1024 * 1024,
      },
      fileFilter: (_req, file, cb) => {
        if (!file.originalname) {
          return cb(new BadRequestException('Файл не выбран'), false);
        }
        const allowed = ALLOWED_MIMETYPES.some((prefix) =>
          file.mimetype.startsWith(prefix),
        );
        if (!allowed) {
          return cb(
            new BadRequestException(
              'Недопустимый тип файла. Разрешены аудио, видео, изображения, GIF и документы',
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: { user: RequestUser },
  ) {
    if (!file) {
      throw new BadRequestException('Файл не загружен');
    }
    try {
      await this.communityService.registerUpload(file, req.user);
    } catch (error) {
      await unlink(file.path).catch(() => undefined);
      throw error;
    }
    return {
      originalName: file.originalname,
      fileName: file.filename,
      path: `/uploads/community/${file.filename}`,
      mimeType: file.mimetype,
      size: file.size,
    };
  }
}
