// Read-only consistency audit. Emits counts and schema metadata, never personal records.
require('dotenv').config({path:require('node:path').join(__dirname,'../.env'),quiet:true});
const {PrismaClient,Prisma}=require('@prisma/client');
const {readFile,readdir,mkdir,writeFile,stat}=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {uploadsRoot}=require('../dist/common/paths');
const db=new PrismaClient();
const quote=name=>'"'+name.replaceAll('"','""')+'"';
const checks=[
 ['duplicate_employee_days','SELECT count(*) AS n FROM (SELECT "personId",date::date FROM "TimesheetRecord" GROUP BY 1,2 HAVING count(*)>1) x'],
 ['non_midnight_timesheet_dates','SELECT count(*) AS n FROM "TimesheetRecord" WHERE date<>date_trunc(\'day\',date)'],
 ['invalid_timesheet_hours','SELECT count(*) AS n FROM "TimesheetRecord" WHERE hours<0 OR hours>7 OR hours=\'NaN\'::float8'],
 ['negative_breaks','SELECT count(*) AS n FROM "TimesheetRecord" WHERE breaks<0'],
 ['missing_timesheet_department','SELECT count(*) AS n FROM "TimesheetRecord" t JOIN "Person" p ON p.id=t."personId" WHERE t."departmentId" IS NULL AND p."departmentId" IS NOT NULL'],
 ['different_timesheet_department','SELECT count(*) AS n FROM "TimesheetRecord" t JOIN "Person" p ON p.id=t."personId" WHERE t."departmentId" IS NOT NULL AND p."departmentId" IS NOT NULL AND t."departmentId"<>p."departmentId"'],
 ['duplicate_settings_scopes','SELECT count(*) AS n FROM (SELECT year,month,"departmentId" FROM "TimesheetSettings" GROUP BY 1,2,3 HAVING count(*)>1) x'],
 ['invalid_settings_month','SELECT count(*) AS n FROM "TimesheetSettings" WHERE month<1 OR month>12'],
 ['cross_organization_parent','SELECT count(*) AS n FROM "Department" d JOIN "Department" p ON p.id=d."parentId" WHERE d."organizationId"<>p."organizationId"'],
 ['department_cycles','WITH RECURSIVE tree AS (SELECT id,"parentId",ARRAY[id] AS trail,false AS cycle FROM "Department" UNION ALL SELECT p.id,p."parentId",t.trail||p.id,p.id=ANY(t.trail) FROM tree t JOIN "Department" p ON p.id=t."parentId" WHERE NOT t.cycle) SELECT count(*) AS n FROM tree WHERE cycle'],
 ['duplicate_nonempty_iin','SELECT count(*) AS n FROM (SELECT trim(iin) FROM "Person" WHERE nullif(trim(iin),\'\') IS NOT NULL GROUP BY 1 HAVING count(*)>1) x'],
 ['invalid_iin_format','SELECT count(*) AS n FROM "Person" WHERE nullif(trim(iin),\'\') IS NOT NULL AND trim(iin)!~\'^[0-9]{12}$\''],
 ['people_without_department','SELECT count(*) AS n FROM "Person" WHERE "departmentId" IS NULL'],
 ['duplicate_nonempty_cards','SELECT count(*) AS n FROM (SELECT trim("cardNumber") FROM "Person" WHERE nullif(trim("cardNumber"),\'\') IS NOT NULL GROUP BY 1 HAVING count(*)>1) x'],
 ['duplicate_casefolded_emails','SELECT count(*) AS n FROM (SELECT lower(trim(email)) FROM "User" GROUP BY 1 HAVING count(*)>1) x'],
 ['invalid_document_periods','SELECT count(*) AS n FROM "Document" WHERE "endDate"<"startDate"'],
 ['nonpositive_advance_documents','SELECT count(*) AS n FROM "Document" WHERE type=\'ADVANCE\' AND (amount IS NULL OR amount<=0)'],
 ['invalid_vacation_periods','SELECT count(*) AS n FROM "Vacation" WHERE "endDate"<"startDate"'],
 ['document_department_differs_from_current_person','SELECT count(*) AS n FROM "Document" d JOIN "Person" p ON p.id=d."personId" WHERE p."departmentId" IS DISTINCT FROM d."departmentId"'],
 ['signed_without_verified_signing','SELECT count(*) AS n FROM "Document" d LEFT JOIN "DocumentSigning" s ON s."documentId"=d.id WHERE d.status=\'Подписан\' AND (s."verifiedAt" IS NULL OR s.cms IS NULL)'],
 ['nonpositive_advance_entries','SELECT count(*) AS n FROM "AdvanceEntry" WHERE amount<=0'],
 ['nonpositive_expenses','SELECT count(*) AS n FROM "AdvanceExpense" WHERE amount<=0'],
 ['invalid_advance_entry_kinds','SELECT count(*) AS n FROM "AdvanceEntry" WHERE kind NOT IN (\'ISSUE\',\'EXPENSE\',\'RETURN\')'],
 ['entries_for_other_document_types','SELECT count(*) AS n FROM "AdvanceEntry" e JOIN "Document" d ON d.id=e."documentId" WHERE d.type<>\'ADVANCE\''],
 ['negative_advance_balances','SELECT count(*) AS n FROM (SELECT "documentId",sum(CASE WHEN kind=\'ISSUE\' THEN amount ELSE -amount END) AS balance FROM "AdvanceEntry" GROUP BY 1) x WHERE balance<0'],
 ['issue_above_approved_amount','SELECT count(*) AS n FROM (SELECT e."documentId",sum(e.amount) AS issued,max(d.amount) AS approved FROM "AdvanceEntry" e JOIN "Document" d ON d.id=e."documentId" WHERE e.kind=\'ISSUE\' GROUP BY 1) x WHERE issued>round(approved::numeric,2)'],
 ['accepted_expense_entry_mismatch','SELECT count(*) AS n FROM "AdvanceExpense" x LEFT JOIN "AdvanceEntry" e ON e.id=x."entryId" WHERE x.state=\'accepted\' AND (e.id IS NULL OR e.kind<>\'EXPENSE\' OR e.amount<>x.amount OR e."documentId"<>x."documentId")'],
 ['entry_attachment_mismatch','SELECT count(*) AS n FROM "AdvanceEntry" e LEFT JOIN "DocumentAttachment" a ON a.id=e."attachmentId" WHERE e."attachmentId" IS NOT NULL AND (a.id IS NULL OR a."documentId"<>e."documentId")'],
 ['duplicate_raw_passages','SELECT count(*) AS n FROM (SELECT coalesce("employeeId","cardNo","personName"),"eventTime","eventDate","eventTimeOnly","deviceName",direction FROM skud_events GROUP BY 1,2,3,4,5,6 HAVING count(*)>1) x'],
 ['community_parent_other_channel','SELECT count(*) AS n FROM "CommunityMessage" c JOIN "CommunityMessage" p ON p.id=c."parentId" WHERE c."channelId"<>p."channelId"'],
];
const softReferences=[
 ['TimesheetReview','personId','Person'],['TimesheetReview','reviewedBy','User'],
 ['TimesheetSettings','departmentId','Department'],['TimesheetClosure','departmentId','Department'],['TimesheetClosure','closedBy','User'],
 ['TimesheetClosureVersion','actorId','User'],['ApprovalRule','departmentId','Department'],['ApprovalRule','createdBy','User'],
 ['EmployeeSchedule','createdBy','User'],['AdvanceEntry','createdBy','User'],['AdvanceExpense','claimantId','User'],['AdvanceExpense','reviewedBy','User'],
 ['NotificationRead','userId','User'],['AuditLog','departmentId','Department'],['CommunityChannel','createdById','User'],
];
async function main(){
 const report=await db.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '15s'");
  const scalar=async sql=>Number((await tx.$queryRawUnsafe(sql))[0].n);
  const models=Prisma.dmmf.datamodel.models;
  const result={at:new Date().toISOString(),readOnly:true,counts:{},checks:{},foreignKeyOrphans:{},softReferenceOrphans:{}};
  for(const model of models)result.counts[model.name]=await scalar(`SELECT count(*) AS n FROM ${quote(model.dbName||model.name)}`);
  for(const [name,sql]of checks)result.checks[name]=await scalar(sql);
  result.duplicateDays=await tx.$queryRawUnsafe(`WITH days AS (SELECT "personId",date::date AS day,count(*) AS rows,count(DISTINCT hours) AS hour_variants FROM "TimesheetRecord" GROUP BY 1,2 HAVING count(*)>1) SELECT count(*)::int AS groups,coalesce(sum(rows-1),0)::int AS extra_rows,count(*) FILTER (WHERE hour_variants>1)::int AS differing_hours FROM days`);
  result.duplicateSources=await tx.$queryRawUnsafe(`WITH days AS (SELECT "personId",date::date AS day FROM "TimesheetRecord" GROUP BY 1,2 HAVING count(*)>1) SELECT coalesce(source,'(null)') AS source,count(*)::int AS rows FROM "TimesheetRecord" t JOIN days d ON t."personId"=d."personId" AND t.date::date=d.day GROUP BY 1 ORDER BY 1`);
  result.nonMidnightSources=await tx.$queryRawUnsafe(`SELECT source,count(*)::int AS rows FROM "TimesheetRecord" WHERE date<>date_trunc('day',date) GROUP BY 1`);
  result.missingDepartmentSources=await tx.$queryRawUnsafe(`SELECT source,count(*)::int AS rows FROM "TimesheetRecord" WHERE "departmentId" IS NULL GROUP BY 1`);
  for(const model of models)for(const field of model.fields){if(!field.relationFromFields?.length)continue;const target=models.find(m=>m.name===field.type);const join=field.relationFromFields.map((from,i)=>`c.${quote(from)}=p.${quote(field.relationToFields[i])}`).join(' AND ');const notNull=field.relationFromFields.map(from=>`c.${quote(from)} IS NOT NULL`).join(' AND ');result.foreignKeyOrphans[`${model.name}.${field.name}`]=await scalar(`SELECT count(*) AS n FROM ${quote(model.dbName||model.name)} c LEFT JOIN ${quote(target.dbName||target.name)} p ON ${join} WHERE ${notNull} AND p.${quote(field.relationToFields[0])} IS NULL`);}
  for(const [table,column,parent]of softReferences)result.softReferenceOrphans[`${table}.${column}`]=await scalar(`SELECT count(*) AS n FROM ${quote(table)} c LEFT JOIN ${quote(parent)} p ON p.id=c.${quote(column)} WHERE c.${quote(column)} IS NOT NULL AND p.id IS NULL`);
  for(const column of ['approverIds'])result.softReferenceOrphans[`ApprovalRule.${column}`]=await scalar(`SELECT count(*) AS n FROM "ApprovalRule" c CROSS JOIN LATERAL unnest(c.${quote(column)}) member LEFT JOIN "User" u ON u.id=member WHERE u.id IS NULL`);
  for(const column of ['memberIds','publisherIds'])result.softReferenceOrphans[`CommunityChannel.${column}`]=await scalar(`SELECT count(*) AS n FROM "CommunityChannel" c CROSS JOIN LATERAL unnest(c.${quote(column)}) member LEFT JOIN "User" u ON u.id=member WHERE u.id IS NULL`);
  result.constraints=await tx.$queryRawUnsafe("SELECT c.conname AS name,c.conrelid::regclass::text AS table_name,c.contype AS type,c.convalidated AS validated FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public' ORDER BY 2,1");
  result.triggers=await tx.$queryRawUnsafe("SELECT event_object_table AS table_name,trigger_name,action_timing,event_manipulation FROM information_schema.triggers WHERE trigger_schema='public' ORDER BY 1,2,4");
  result.moneyColumns=await tx.$queryRawUnsafe("SELECT table_name,column_name,data_type,numeric_precision,numeric_scale FROM information_schema.columns WHERE table_schema='public' AND column_name IN ('amount','used','unitPrice','totalAmount','limit','minAmount') ORDER BY 1,2");
  const applied=await tx.$queryRawUnsafe('SELECT migration_name,checksum,finished_at,rolled_back_at FROM _prisma_migrations ORDER BY started_at');
  const migrationRoot=path.join(__dirname,'../prisma/migrations');
  result.migrations=[];
  for(const migration of applied){let content;try{content=await readFile(path.join(migrationRoot,migration.migration_name,'migration.sql'));}catch(error){if(error.code!=='ENOENT')throw error;}const hashes=content?[content.toString(),content.toString().replaceAll('\r\n','\n')].map(value=>createHash('sha256').update(value).digest('hex')):[];result.migrations.push({name:migration.migration_name,finished:!!migration.finished_at,rolledBack:!!migration.rolled_back_at,filePresent:!!content,checksumMatches:hashes.includes(migration.checksum)});}
  const signings=await tx.documentSigning.findMany({select:{content:true,hash:true}});
  result.checks.signing_hash_mismatch=signings.filter(s=>createHash('sha256').update(s.content).digest('hex')!==s.hash).length;
  const attachments=[...await tx.documentAttachment.findMany({select:{fileName:true}}),...await tx.communityMessageAttachment.findMany({select:{fileName:true}})];
  result.checks.missing_attachment_files=0;result.checks.unsafe_attachment_filenames=0;
  for(const attachment of attachments){if(path.basename(attachment.fileName)!==attachment.fileName){result.checks.unsafe_attachment_filenames++;continue;}try{await stat(path.join(uploadsRoot,attachment.fileName));}catch(error){if(error.code==='ENOENT')result.checks.missing_attachment_files++;else throw error;}}
  result.coverage={models:models.length,appliedMigrations:applied.length,localMigrationDirectories:(await readdir(migrationRoot,{withFileTypes:true})).filter(e=>e.isDirectory()).length,signingSnapshots:signings.length,attachmentRecords:attachments.length};
  return result;
 },{isolationLevel:'RepeatableRead',timeout:60000});
 const output=path.join(__dirname,'../../outputs/database-audit.json');await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2));
 const nonzero=Object.fromEntries(Object.entries(report.checks).filter(([,count])=>count));
 console.log(JSON.stringify({output,coverage:report.coverage,counts:report.counts,nonzero,foreignKeyOrphans:Object.values(report.foreignKeyOrphans).reduce((a,b)=>a+b,0),softReferenceOrphans:Object.fromEntries(Object.entries(report.softReferenceOrphans).filter(([,n])=>n)),migrationIssues:report.migrations.filter(m=>!m.checksumMatches||!m.finished||m.rolledBack)},null,2));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>db.$disconnect());
