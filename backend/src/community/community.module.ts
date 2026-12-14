import { Module } from '@nestjs/common';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';
import { CommunityCallsService } from './community-calls.service';
import { CommunityCallsController } from './community-calls.controller';
import { BirthdayAnnouncementsService } from './birthday-announcements.service';

@Module({
  controllers: [CommunityController, CommunityCallsController],
  providers: [
    CommunityService,
    CommunityCallsService,
    BirthdayAnnouncementsService,
  ],
})
export class CommunityModule {}
