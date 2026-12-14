// Run from repository root after the backend has compiled the new credit policy.
const fs = require('node:fs');
const path = require('node:path');
require('../node_modules/dotenv').config({ path: 'backend/.env', quiet: true });
const { PrismaClient } = require('../node_modules/@prisma/client');
const { analyzeAttendance } = require('../dist/timesheet/attendance.util');
const { attendanceCredit, creditedHours, normalizeSchedule } = require('../dist/timesheet/timesheet-credit.util');

(async () => {
  const db = new PrismaClient();
  try {
    const [settings, records] = await Promise.all([
      db.timesheetSettings.findMany(), db.timesheetRecord.findMany(),
    ]);
    const backup = path.resolve('work/local', `timesheet-credit-backup-${Date.now()}.json`);
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.writeFileSync(backup, JSON.stringify({ settings, records }));
    let changed = 0, reviewed = 0;
    for (const s of settings) {
      await db.timesheetSettings.update({ where: { id: s.id }, data: { schedule: normalizeSchedule(s.schedule || {}) } });
    }
    for (const r of records) {
      let hours = r.hours === null ? null : Math.max(0, Math.min(7, r.hours));
      if (r.source === 'hikcentral') {
        let detail;
        try { detail = JSON.parse(r.comment || '{}'); } catch { detail = {}; }
        if (Array.isArray(detail.attendance?.events)) {
          const analysis = analyzeAttendance(detail.attendance.events, {
            date: r.date.toISOString().slice(0, 10), directionMode: detail.attendance.directionMode,
          });
          hours = attendanceCredit(analysis) ?? null;
        } else {
          hours = creditedHours(r.arrival || detail.arrival, r.departure || detail.departure) ?? null;
        }
        if (hours === null) reviewed++;
      }
      if (r.hours === hours) continue;
      await db.timesheetRecord.update({ where: { id: r.id }, data: { hours } });
      changed++;
    }
    console.log(JSON.stringify({ changed, reviewed, settings: settings.length,
      aboveSeven: await db.timesheetRecord.count({where: {hours: {gt: 7}}}), backup }));
  } finally { await db.$disconnect(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
