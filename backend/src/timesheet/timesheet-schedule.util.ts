import { PrismaClient } from '@prisma/client';

type ScheduleDay = { isWorking?: boolean; hours?: number };

const dayNames = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

const defaultSchedule: Record<string, ScheduleDay> = {
  monday: { isWorking: true, hours: 7 },
  tuesday: { isWorking: true, hours: 7 },
  wednesday: { isWorking: true, hours: 7 },
  thursday: { isWorking: true, hours: 7 },
  friday: { isWorking: true, hours: 7 },
  saturday: { isWorking: false, hours: 0 },
  sunday: { isWorking: false, hours: 0 },
};

export async function getScheduleForDate(
  prisma: PrismaClient,
  departmentId: string | null | undefined,
  date: Date,
): Promise<{ isWorking: boolean; hours: number }> {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  let settings = departmentId
    ? await prisma.timesheetSettings.findFirst({
        where: {
          year,
          month,
          departmentId,
        },
      })
    : null;

  if (!settings) {
    settings = await prisma.timesheetSettings.findFirst({
      where: {
        year,
        month,
        departmentId: null,
      },
    });
  }

  const schedule =
    (settings?.schedule as Record<string, ScheduleDay>) || defaultSchedule;
  const dayKey = dayNames[date.getDay()];
  const daySchedule = schedule[dayKey];

  return {
    isWorking: !!daySchedule?.isWorking,
    hours: daySchedule?.isWorking ? 7 : 0,
  };
}

export async function getMaxHoursForDate(
  prisma: PrismaClient,
  departmentId: string | null | undefined,
  date: Date,
): Promise<number> {
  const day = await getScheduleForDate(prisma, departmentId, date);
  return day.isWorking ? day.hours : 0;
}
