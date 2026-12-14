import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import {
  birthdayAuthorId,
  CommunityService,
  directChatId,
} from './community.service';

@Injectable()
export class BirthdayAnnouncementsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BirthdayAnnouncementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly community: CommunityService,
  ) {}

  onApplicationBootstrap() {
    return this.run();
  }

  @Cron('0 */5 * * * *', {
    name: 'community-birthdays',
    timeZone: 'Asia/Qyzylorda',
    waitForCompletion: true,
  })
  async run() {
    try {
      await this.publishToday();
    } catch (error) {
      this.logger.error('Не удалось отправить личные поздравления', error);
    }
  }

  async publishToday() {
    const { date, people } = await this.community.birthdayRecipients();
    if (!people.length) return;

    await this.prisma.$transaction(async (tx) => {
      const pending = people.map((person) => ({
        ...person,
        messageId: `employee-birthday-dm:${date}:${person.personId}`,
      }));
      const sent = await tx.communityMessage.findMany({
        where: { id: { in: pending.map(({ messageId }) => messageId) } },
        select: { id: true },
      });
      const sentIds = new Set(sent.map(({ id }) => id));
      const recipients = pending.filter(
        ({ messageId }) => !sentIds.has(messageId),
      );
      if (!recipients.length) return;

      await tx.user.upsert({
        where: { id: birthdayAuthorId },
        create: {
          id: birthdayAuthorId,
          email: 'community-birthday@system.invalid',
          password: '!disabled-system-author!',
          name: 'AS Connect',
          isActive: false,
        },
        update: { name: 'AS Connect', isActive: false },
      });
      for (const { messageId, name, userId } of recipients) {
        const memberIds = [birthdayAuthorId, userId].sort();
        const channelId = directChatId(memberIds);
        await tx.communityChannel.upsert({
          where: { id: channelId },
          create: {
            id: channelId,
            name: 'AS Connect',
            type: 'CHAT',
            memberIds,
            allowedRoles: [],
          },
          update: {},
        });
        const result = await tx.communityMessage.createMany({
          data: {
            id: messageId,
            channelId,
            authorId: birthdayAuthorId,
            text: `🎉 Поздравляем с днём рождения!\n\n${name}, от всей души поздравляем Вас от имени группы компаний «Азия-Сервис»! Желаем крепкого здоровья, благополучия, вдохновения и новых профессиональных достижений!`,
          },
          skipDuplicates: true,
        });
        if (result.count) {
          await tx.communityChannel.update({
            where: { id: channelId },
            data: { updatedAt: new Date() },
          });
        }
      }
    });
  }
}
