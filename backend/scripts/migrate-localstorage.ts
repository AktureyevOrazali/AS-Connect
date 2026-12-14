import { PrismaClient, UserRole, DocumentType } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

interface LegacyState {
  organizations?: any[];
  branches?: any[];
  departments?: any[];
  people?: any[];
  catalog?: any[];
  letters?: any[];
  advances?: any[];
  leaves?: any[];
  trips?: any[];
  hrChanges?: any[];
  vacations?: any[];
  meetings?: any[];
  news?: any[];
  globalTasks?: any[];
  audit?: any[];
  timesheetSettings?: any;
  timesheetRecords?: any[];
  qualificationStages?: any[];
}

function parseRole(role: string): UserRole {
  const map: Record<string, UserRole> = {
    'Директор': UserRole.DIRECTOR,
    'Заместитель директора': UserRole.DEPUTY,
    'Директор филиала': UserRole.BRANCH_DIRECTOR,
    'Менеджер филиала': UserRole.MANAGER,
    'Бухгалтерия': UserRole.ACCOUNTING,
    'HR': UserRole.HR,
    'Без доступа': UserRole.NONE,
  };
  return map[role] || UserRole.NONE;
}

function toDate(value: string | undefined | null): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d;
}

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: npx ts-node scripts/migrate-localstorage.ts <path-to-export.json>');
    process.exit(1);
  }

  const raw = fs.readFileSync(path.resolve(filePath), 'utf-8');
  const state: LegacyState = JSON.parse(raw);

  console.log('Starting migration...');

  await prisma.$transaction(async (tx) => {
    // 1. Organizations
    const orgMap = new Map<string, string>();
    for (const org of state.organizations || []) {
      const created = await tx.organization.create({
        data: {
          legacyId: org.id,
          name: org.name,
          bin: org.bin,
          city: org.city,
        },
      });
      orgMap.set(org.id, created.id);
      console.log('Created organization:', created.name);
    }

    // 2. Branches become root departments
    const branchMap = new Map<string, string>();
    const branchNameMap = new Map<string, string>();
    for (const branch of state.branches || []) {
      const created = await tx.department.create({
        data: {
          legacyId: branch.id,
          name: branch.name,
          parentId: branch.parent ? branchMap.get(branch.parent) : undefined,
          organizationId: orgMap.get(branch.org) || orgMap.values().next().value,
        },
      });
      branchMap.set(branch.id, created.id);
      branchNameMap.set(branch.name, created.id);
      console.log('Created root department:', created.name);
    }

    // 3. Departments become child departments
    const deptMap = new Map<string, string>();
    for (const dept of state.departments || []) {
      const parentId = branchMap.get(dept.branch) || branchNameMap.get(dept.branch);
      if (!parentId) {
        console.warn('Skipping department, parent not found:', dept.name, dept.branch);
        continue;
      }
      const parent = await tx.department.findUnique({ where: { id: parentId } });
      const created = await tx.department.create({
        data: {
          legacyId: dept.id,
          name: dept.name,
          parentId,
          organizationId: parent?.organizationId || orgMap.values().next().value,
        },
      });
      deptMap.set(dept.id, created.id);
      console.log('Created department:', created.name);
    }

    // 4. People
    const peopleMap = new Map<string, string>();
    for (const person of state.people || []) {
      const departmentId = deptMap.get(person.department) || branchMap.get(person.branch) || branchNameMap.get(person.branch);
      if (!departmentId) {
        console.warn('Skipping person, department not found:', person.name, person.branch);
        continue;
      }

      const created = await tx.person.create({
        data: {
          legacyId: person.id,
          name: person.name,
          iin: person.iin,
          position: person.position,
          cardNumber: person.cardNumber,
          portal: person.portal || false,
          departmentId,
        },
      });
      peopleMap.set(person.id, created.id);
      console.log('Created person:', created.name);

      // Dossier
      if (person.dossier && typeof person.dossier === 'object') {
        const d = person.dossier;
        await tx.dossier.create({
          data: {
            personId: created.id,
            totalExp: d.totalExp,
            companyExp: d.companyExp,
            birthDate: d.birthDate,
            birthPlace: d.birthPlace,
            citizenship: d.citizenship,
            marital: d.marital,
            address: d.address,
            phone: d.phone,
            email: d.email,
            about: d.about,
            skills: d.skills,
            notes: d.notes,
            languages: d.languages || [],
            workExperience: d.workExperience || [],
            education: d.education || [],
            certificates: d.certificates || [],
          },
        });
      }
    }

    // 5. Users for portal people
    for (const person of state.people || []) {
      if (!person.portal) continue;
      const personId = peopleMap.get(person.id);
      if (!personId) continue;

      await tx.user.create({
        data: {
          email: person.iin ? `${person.iin}@azia.local` : `${person.id.toLowerCase()}@azia.local`,
          password: person.password || 'changeme',
          name: person.name,
          role: parseRole(person.role),
          personId,
        },
      });
    }

    // 6. Catalog
    const catalogMap = new Map<string, string>();
    for (const item of state.catalog || []) {
      const created = await tx.catalogItem.create({
        data: {
          legacyId: item.id,
          code: item.code,
          name: item.name,
          group: item.group,
          limit: item.limit || 0,
        },
      });
      catalogMap.set(item.id, created.id);
      console.log('Created catalog item:', created.name);
    }

    // 7. Qualification stages
    const stageMap = new Map<string, string>();
    for (const stage of state.qualificationStages || []) {
      const created = await tx.qualificationStage.create({
        data: {
          legacyId: stage.id,
          title: stage.title,
          subtitle: stage.subtitle,
          level: stage.level,
          icon: stage.icon,
          color: stage.color,
        },
      });
      stageMap.set(stage.id, created.id);
    }

    // 8. News
    for (const news of state.news || []) {
      await tx.news.create({
        data: {
          legacyId: news.id,
          title: news.title,
          date: toDate(news.date) || new Date(),
          type: news.type,
          text: news.text,
        },
      });
    }

    // 9. Global tasks
    for (const task of state.globalTasks || []) {
      await tx.globalTask.create({
        data: {
          legacyId: task.id,
          title: task.title,
          dueDate: toDate(task.due),
          priority: task.priority,
          owners: task.owners,
          text: task.text,
          status: task.status,
        },
      });
    }

    // 10. Meetings
    for (const meeting of state.meetings || []) {
      const departmentId = branchMap.get(meeting.branch) || branchNameMap.get(meeting.branch);
      if (!departmentId) continue;

      const chairId = peopleMap.get(meeting.chair);
      const secretaryId = peopleMap.get(meeting.secretary);

      if (!chairId || !secretaryId) {
        console.warn('Skipping meeting, missing chair/secretary:', meeting.number);
        continue;
      }

      // Find users for chair and secretary or create placeholders
      const chairUser = await tx.user.findFirst({ where: { personId: chairId } });
      const secretaryUser = await tx.user.findFirst({ where: { personId: secretaryId } });

      if (!chairUser || !secretaryUser) {
        console.warn('Skipping meeting, missing user for chair/secretary:', meeting.number);
        continue;
      }

      await tx.meeting.create({
        data: {
          legacyId: meeting.id,
          number: meeting.number,
          date: toDate(meeting.date) || new Date(),
          place: meeting.place,
          subject: meeting.subject,
          status: meeting.status,
          departmentId,
          chairId: chairUser.id,
          secretaryId: secretaryUser.id,
          participants: meeting.participants?.map((p: string) => peopleMap.get(p)).filter(Boolean) as string[] || [],
          agenda: meeting.agenda || [],
        },
      });
    }

    // 11. Vacations
    for (const vacation of state.vacations || []) {
      const departmentId = branchMap.get(vacation.branch) || branchNameMap.get(vacation.branch);
      const personId = peopleMap.get(vacation.person);
      if (!departmentId || !personId) continue;

      await tx.vacation.create({
        data: {
          legacyId: vacation.id,
          personId,
          departmentId,
          startDate: toDate(vacation.start) || new Date(),
          endDate: toDate(vacation.end) || new Date(),
          status: vacation.status,
        },
      });
    }

    // 12. Documents
    const docTypes: { key: keyof LegacyState; type: DocumentType; personField?: string }[] = [
      { key: 'letters', type: DocumentType.LETTER, personField: 'person' },
      { key: 'advances', type: DocumentType.ADVANCE, personField: 'person' },
      { key: 'leaves', type: DocumentType.LEAVE, personField: 'person' },
      { key: 'trips', type: DocumentType.TRIP },
      { key: 'hrChanges', type: DocumentType.HR_CHANGE, personField: 'person' },
    ];

    for (const { key, type, personField } of docTypes) {
      for (const doc of (state[key] as any[]) || []) {
        const departmentId = branchMap.get(doc.branch) || branchNameMap.get(doc.branch);
        const personId = personField ? peopleMap.get(doc[personField]) : undefined;
        if (!departmentId) continue;

        const authorUser = await tx.user.findFirst();
        if (!authorUser) continue;

        const data: any = {
          legacyId: doc.id,
          type,
          number: doc.number,
          date: toDate(doc.date),
          status: (state as any).workflows?.[key]?.[doc.stage] || 'Создано',
          stage: doc.stage || 0,
          rejected: doc.rejected || false,
          departmentId,
          personId: personId || peopleMap.values().next().value,
          authorId: authorUser.id,
          signatures: doc.signatures || [],
          data: {},
        };

        if (type === DocumentType.LETTER || type === DocumentType.ADVANCE) {
          data.subject = doc.subject;
          data.amount = doc.amount;
          data.used = doc.used;
          data.data = { catId: catalogMap.get(doc.cat) };
        }

        if (type === DocumentType.LEAVE) {
          data.startDate = toDate(doc.start);
          data.endDate = toDate(doc.end);
          data.data = { leaveType: doc.type };
        }

        if (type === DocumentType.TRIP) {
          data.destination = doc.destination;
          data.subject = doc.title;
          data.comment = doc.comment;
          data.startDate = toDate(doc.start);
          data.endDate = toDate(doc.end);
          data.data = { people: doc.people, costs: doc.costs };
        }

        if (type === DocumentType.HR_CHANGE) {
          data.data = {
            oldSalary: doc.oldSalary,
            oldBonus: doc.oldBonus,
            newSalary: doc.newSalary,
            newBonus: doc.newBonus,
            effective: doc.effective,
            reason: doc.reason,
          };
        }

        await tx.document.create({ data });
      }
    }

    // 13. Audit
    for (const log of state.audit || []) {
      const user = await tx.user.findFirst();
      if (!user) continue;

      await tx.auditLog.create({
        data: {
          date: toDate(log.date) || new Date(),
          userId: user.id,
          role: log.role,
          type: log.type,
          object: log.object,
          action: log.action,
          departmentId: branchMap.get(log.branch) || branchNameMap.get(log.branch) || undefined,
        },
      });
    }

    // 14. Timesheet settings
    if (state.timesheetSettings) {
      await tx.timesheetSettings.create({
        data: {
          year: new Date().getFullYear(),
          month: new Date().getMonth() + 1,
          workDays: state.timesheetSettings.workDays,
          weekStart: state.timesheetSettings.weekStart,
          schedule: state.timesheetSettings.schedule || {},
          transfers: state.timesheetSettings.transfers || [],
          holidays: state.timesheetSettings.holidays || [],
        },
      });
    }

    // 15. Timesheet records
    for (const record of state.timesheetRecords || []) {
      const personId = peopleMap.get(record.personId || record.person);
      if (!personId) continue;

      await tx.timesheetRecord.create({
        data: {
          personId,
          date: toDate(record.date) || new Date(),
          hours: record.hours,
          type: record.type,
          comment: record.comment,
        },
      });
    }
  });

  console.log('Migration completed.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
