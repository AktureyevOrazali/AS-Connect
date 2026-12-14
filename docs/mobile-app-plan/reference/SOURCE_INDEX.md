# SRC01. Указатель исходников и контрольный снимок

Снимок26.11.2026. Это не полный контракт и не подтверждение live API. Хеши помогают заметить изменения перед конкретным шагом. Читать только секцию нужного источника. Символы/строки с ключами среды сюда не копируются.

## README.md

[Открыть исходник](../../../README.md) · SHA256 9a4af7d2501d4a3c2229bb69d843003010e1a3f096a1c031371e14306186934f

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## backend/prisma/schema.prisma

[Открыть исходник](../../../backend/prisma/schema.prisma) · SHA256 8183ba2188622438caa364c5b29f1b45d31d3e62951ff414838b65d100be2846

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## backend/src/app.controller.ts

[Открыть исходник](../../../backend/src/app.controller.ts) · SHA256 3469c5aa62e1ba5b183d9bb9d40193e91aa761fc5734d332650b0bd49c346266

- Строка4: @Controller()
- Строка5: export class AppController {
- Строка8: @Get()

## backend/src/audit/audit.controller.ts

[Открыть исходник](../../../backend/src/audit/audit.controller.ts) · SHA256 edbd1267ee6141ed785fc3a639d53569925b8e0b1bb0bfcb5c2d10473fa2a058

- Строка9: @Controller('audit')
- Строка10: export class AuditController {
- Строка13: @Get('page')
- Строка20: @Get()

## backend/src/auth/auth.controller.ts

[Открыть исходник](../../../backend/src/auth/auth.controller.ts) · SHA256 c18a604fc5377d0efe3f24dfdcf72dd4375a9c339a37d4362cf1885603ff6caf

- Строка9: @Controller('auth')
- Строка10: export class AuthController {
- Строка13: @Post('login')
- Строка18: @Post('signup')
- Строка23: @Get('registration-options')
- Строка29: @Post('change-password')
- Строка38: @Get('me')

## backend/src/auth/auth.module.ts

[Открыть исходник](../../../backend/src/auth/auth.module.ts) · SHA256 91c6193dd651f06b5b6d680f687ab84ee944a7c65383cf4a3713c104de72fc70

- Строка19: useFactory: (configService: ConfigService) => ({
- Строка34: export class AuthModule {}

## backend/src/auth/auth.service.ts

[Открыть исходник](../../../backend/src/auth/auth.service.ts) · SHA256 ae4477e00122dec38073e32df1329e271a6543e5311cf817aac8bb4b50abda8b

- Строка22: export class AuthService implements OnModuleInit {

## backend/src/auth/data-scope.ts

[Открыть исходник](../../../backend/src/auth/data-scope.ts) · SHA256 17a1503995c6240e0b5bafd30add3560eff43a71d22f41c304052956d35820de

- Строка4: export type ScopeUser = {
- Строка11: export type DepartmentNode = { id: string; parentId: string | null };
- Строка12: export type AccessScope =
- Строка18: export function dataScopeForUser(user: ScopeUser): AccessScope {
- Строка30: export function departmentIdsForScope(

## backend/src/auth/dto/change-password.dto.ts

[Открыть исходник](../../../backend/src/auth/dto/change-password.dto.ts) · SHA256 0502c5a0d1b1f94ebd4d36bcdfa1f2368e045e06ee8851ec4436f84395d6d3a3

- Строка3: export class ChangePasswordDto {

## backend/src/auth/dto/login.dto.ts

[Открыть исходник](../../../backend/src/auth/dto/login.dto.ts) · SHA256 ce570c854cdaedc0a1cbb64710c368220d31ad60a4555382d28266e0bb21449a

- Строка9: export class LoginDto {

## backend/src/auth/dto/register.dto.ts

[Открыть исходник](../../../backend/src/auth/dto/register.dto.ts) · SHA256 8368606724d295b748166f3ed9e24bf7bc04e1ec269ca72cd40a48095af1ca0c

- Строка10: export class RegisterDto {

## backend/src/auth/role-policy.ts

[Открыть исходник](../../../backend/src/auth/role-policy.ts) · SHA256 da911e12dd5222d8fe1a1030381ba7e910dac46491ca5994e2a208ebf3bf2c09

- Строка3: export const PORTAL_PERMISSIONS = [
- Строка34: export type PortalPermission = (typeof PORTAL_PERMISSIONS)[number];
- Строка141: export function permissionsForRole(
- Строка152: export function hasPermission(

## backend/src/auth/strategies/jwt.strategy.ts

[Открыть исходник](../../../backend/src/auth/strategies/jwt.strategy.ts) · SHA256 277a4b2c9df41e3a0197d1cfcb4d3c7a33ed8777ee5e201d05374c8c53f78823

- Строка15: export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {

## backend/src/catalog/catalog.controller.ts

[Открыть исходник](../../../backend/src/catalog/catalog.controller.ts) · SHA256 b71515086adb8b0fb5a2740f506a8c1acee50ede93e89adf9c512db0522a3f9e

- Строка20: @Controller('catalog')
- Строка21: export class CatalogController {
- Строка24: @Get()
- Строка29: @Get(':id')
- Строка34: @Post()
- Строка41: @Patch(':id')
- Строка51: @Delete(':id')

## backend/src/community/community-calls.controller.ts

[Открыть исходник](../../../backend/src/community/community-calls.controller.ts) · SHA256 8c3b84ebf28256f324d2b3e8c87c4aa11b2677189d7889a282b5630d584f2e31

- Строка23: @Controller('community')
- Строка25: export class CommunityCallsController {
- Строка27: @Get('calls/current') current(@Request() req: { user: RequestUser }) {
- Строка30: @Get('calls/config')
- Строка35: @Post('channels/:id/calls') start(
- Строка42: @Get('calls/:id') poll(
- Строка49: @Post('calls/:id/accept') accept(
- Строка55: @Post('calls/:id/end') end(
- Строка61: @Post('calls/:id/signals') signal(

## backend/src/community/community-calls.service.ts

[Открыть исходник](../../../backend/src/community/community-calls.service.ts) · SHA256 0fad59d22623f8189661b5b84c0761d647ced4823868baf7a8b3ab4f39a2c72e

- Строка14: export interface CallSignal {
- Строка20: export interface CallSession {
- Строка35: export class CommunityCallsService {

## backend/src/community/community-permissions.spec.ts

[Открыть исходник](../../../backend/src/community/community-permissions.spec.ts) · SHA256 6d8c35509f7457c11b6864c8d2c6b036d5e71dae39bb3beb49e32e98c8712a8a

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## backend/src/community/community.controller.ts

[Открыть исходник](../../../backend/src/community/community.controller.ts) · SHA256 0aeca531b4f880a81a31f1e8c5f5e0d41979389fc71ced7fe23498da0ac7e602

- Строка58: @Controller('community')
- Строка60: export class CommunityController {
- Строка63: @Get('channels')
- Строка68: @Post('channels')
- Строка76: @Get('directory')
- Строка81: @Get('newcomers')
- Строка86: @Get('birthdays')
- Строка91: @Get('welcome')
- Строка96: @Post('welcome/:documentId/seen')
- Строка104: @Patch('channels/:id/publishers')
- Строка115: @Delete('channels/:id')
- Строка123: @Get('channels/:id/messages')
- Строка132: @Get('messages/:id/comments')
- Строка137: @Get('media/:fileName')
- Строка153: @Post('channels/:id/messages')
- Строка162: @Delete('messages/:id')
- Строка170: @Post('messages/:id/reactions')
- Строка179: @Post('upload')
- Строка183: destination: (_req, _file, cb) => {
- Строка187: filename: (_req, file, cb) => {
- Строка199: fileFilter: (_req, file, cb) => {

## backend/src/community/community.service.ts

[Открыть исходник](../../../backend/src/community/community.service.ts) · SHA256 cd735dfedc74a1a82fc9c2aaa3c74a87d72fb83f08ca7b3d029eee822146525d

- Строка33: export class CommunityService implements OnModuleInit {

## backend/src/community/employee-events.ts

[Открыть исходник](../../../backend/src/community/employee-events.ts) · SHA256 513d809f25c66a35f959e4defdb65cdbda64de47284c51cda4b216bf71173f91

- Строка1: export function companyDay(now = new Date()) {
- Строка5: export function birthdayToday(value: string | null, now = new Date()) {

## backend/src/departments/departments.controller.ts

[Открыть исходник](../../../backend/src/departments/departments.controller.ts) · SHA256 0a3464ab6540a386162eccd9e969a3b0cb0020cd0e08907c33358e49ec96e851

- Строка22: @Controller('departments')
- Строка23: export class DepartmentsController {
- Строка26: @Get()
- Строка31: @Get('tree')
- Строка36: @Get(':id')
- Строка44: @Post()
- Строка51: @Patch(':id')
- Строка61: @Delete(':id')

## backend/src/documents/approval-delegations.controller.ts

[Открыть исходник](../../../backend/src/documents/approval-delegations.controller.ts) · SHA256 75b43f53138837a6980d22ec224f66d7a5b187b1d1e1b654d8805adcbd172950

- Строка19: @Controller('approval-delegations')
- Строка20: export class ApprovalDelegationsController {
- Строка22: @Get() list(@CurrentUser() user: RequestUser, @Query() query: PageQueryDto) {
- Строка25: @Get('candidates') candidates(@CurrentUser() user: RequestUser) {
- Строка28: @Post() create(
- Строка34: @Post(':id/revoke') revoke(

## backend/src/documents/automatic-route.ts

[Открыть исходник](../../../backend/src/documents/automatic-route.ts) · SHA256 9b38b2ae5ddc9874489ba53fc0b022d7ab610ca8e449d1ce6f130bb0ff6662ed

- Строка3: export type RoutePerson = {
- Строка9: export type RouteDepartment = {
- Строка16: export function finalApprovalRole(
- Строка33: export function automaticRoute(
- Строка114: export function branchDirector(

## backend/src/documents/documents.controller.ts

[Открыть исходник](../../../backend/src/documents/documents.controller.ts) · SHA256 50728192f17c629a960f804f551a68fb62eede655c60e0a9c10c9eb276479b77

- Строка31: @Controller('documents')
- Строка32: export class DocumentsController {
- Строка38: @Get('approvers')
- Строка43: @Get('hire-candidates')
- Строка48: @Get('hire-profile/:personId')
- Строка56: @Get('draft-key/:key')
- Строка64: @Get()
- Строка78: @Get(':id')
- Строка86: @Post()
- Строка94: @Patch(':id')
- Строка103: @Delete(':id')
- Строка111: @Post(':id/advance')
- Строка120: @Post(':id/reject')
- Строка129: @Post(':id/submit')
- Строка143: @Post(':id/personnel-order')
- Строка151: @Post(':id/preflight')
- Строка166: @Get(':id/signing')
- Строка174: @Post(':id/sign')

## backend/src/documents/dto/create-document.dto.ts

[Открыть исходник](../../../backend/src/documents/dto/create-document.dto.ts) · SHA256 d8a1ff04e0a7556e97eb208c280919c076c6c4fa4f9b7f907fdbec6e7014930d

- Строка20: export class CreateDocumentDto {

## backend/src/documents/employee-admission.ts

[Открыть исходник](../../../backend/src/documents/employee-admission.ts) · SHA256 69a6298ed3cb5486d7bb4abca4bc56dfb846b5eb0f51c0dcb0fa6ea548970724

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## backend/src/documents/personnel-workflow.ts

[Открыть исходник](../../../backend/src/documents/personnel-workflow.ts) · SHA256 ad51bcc51c3ba38b144146644ddbc11fb6d24b65dee69438deefda5aed4188c3

- Строка1: export const jsonFields = (value: unknown): Record<string, unknown> =>
- Строка6: export function personnelKind(doc: { type: string; data?: unknown }) {
- Строка13: export function orderBasisIssues(

## backend/src/documents/signature-verifier.service.ts

[Открыть исходник](../../../backend/src/documents/signature-verifier.service.ts) · SHA256 de3e275b56eb2cf780020f21926a71f15188c23d8daed73734f599c2ea3cef47

- Строка38: export class SignatureVerifierService {

## backend/src/global-tasks/dto/create-global-task.dto.ts

[Открыть исходник](../../../backend/src/global-tasks/dto/create-global-task.dto.ts) · SHA256 30addde63923c1f75151a34e5f2c352f4a6c39c2941220e4ed02e70ee2e6a63b

- Строка13: export class CreateGlobalTaskDto {

## backend/src/global-tasks/global-tasks.controller.ts

[Открыть исходник](../../../backend/src/global-tasks/global-tasks.controller.ts) · SHA256 4ce41388f8c1e5cac8687c537e29e64abb7bf75312f207e061f6738096a44dd7

- Строка23: @Controller('global-tasks')
- Строка24: export class GlobalTasksController {
- Строка26: @Get() findAll(
- Строка32: @Get(':id') findOne(
- Строка38: @Post() @Roles('ADMIN', 'DIRECTOR', 'DEPUTY') create(
- Строка44: @Patch(':id/status') setStatus(
- Строка51: @Patch(':id') @Roles('ADMIN', 'DIRECTOR', 'DEPUTY') update(
- Строка58: @Delete(':id') @Roles('ADMIN', 'DIRECTOR', 'DEPUTY') remove(

## backend/src/health/health.controller.ts

[Открыть исходник](../../../backend/src/health/health.controller.ts) · SHA256 1329677b8b94a9734ced52b6d93768ea882cb519f304da2f8873c41389e5af37

- Строка4: @Controller('health')
- Строка5: export class HealthController {
- Строка8: @Get()

## backend/src/hikcentral/hikcentral.controller.ts

[Открыть исходник](../../../backend/src/hikcentral/hikcentral.controller.ts) · SHA256 49fae710af6265f9f871723f292f07c568c28f129d57e3ee62939aec48139929

- Строка9: @Controller('hikcentral')
- Строка10: export class HikcentralController {
- Строка13: @Get('config')
- Строка18: @Get('live-events')
- Строка23: @Post('sync')
- Строка28: @Get('events')
- Строка36: @Get('events/db')
- Строка44: @Get('persons')
- Строка49: @Get('persons/db')
- Строка54: @Get('timesheet')
- Строка62: @Post('sync-attendance')
- Строка75: @Post('sync-attendance-report')
- Строка88: @Post('sync-attendance-db')

## backend/src/integrations/integrations.controller.ts

[Открыть исходник](../../../backend/src/integrations/integrations.controller.ts) · SHA256 a53297cf9b39aeecf139cac68dfefb1f011971cbb0d2aa3b8bf5f0b727cbe9ba

- Строка24: @Controller('integrations')
- Строка25: export class IntegrationsController {
- Строка32: @Get()
- Строка37: @Post(':type/csv-jobs')
- Строка42: @Get('csv-jobs/:id')
- Строка47: @Get(':type')
- Строка52: @Put(':type')
- Строка64: @Post(':type/test')
- Строка69: @Post(':type/scan-csv')
- Строка78: @Post(':type/scan-csv-now')

## backend/src/main.ts

[Открыть исходник](../../../backend/src/main.ts) · SHA256 db08c3bcdbeb620ccdd0063a3e38a5c4f82c69cd685310daedd0439229281714

- Строка40: setHeaders: (res) => {

## backend/src/meetings/meetings.controller.ts

[Открыть исходник](../../../backend/src/meetings/meetings.controller.ts) · SHA256 bf594c88dccd74019380db7c69e0aaeadd596c2e205d5417a924eb23ea36c44c

- Строка22: @Controller('meetings')
- Строка23: export class MeetingsController {
- Строка26: @Get()
- Строка31: @Get(':id')
- Строка36: @Post()
- Строка41: @Patch(':id')
- Строка49: @Delete(':id')
- Строка54: @Post(':id/approve')
- Строка59: @Post(':id/cancel')
- Строка64: @Post(':id/tasks/:index/toggle')

## backend/src/news/news.controller.ts

[Открыть исходник](../../../backend/src/news/news.controller.ts) · SHA256 8cf81817013d38c9e442feeb51a177d9911a748247db1668dfce53816e7be17e

- Строка20: @Controller('news')
- Строка21: export class NewsController {
- Строка24: @Get()
- Строка29: @Get(':id')
- Строка34: @Post()
- Строка41: @Patch(':id')
- Строка48: @Delete(':id')

## backend/src/operations/approval-metrics.ts

[Открыть исходник](../../../backend/src/operations/approval-metrics.ts) · SHA256 6006dff3d9777c3614cb3fd02bee22f6b500ecc27bf466770cd9a625573c32f3

- Строка2: export interface MetricStep {
- Строка22: export function approvalMetricRows(

## backend/src/operations/attention.util.ts

[Открыть исходник](../../../backend/src/operations/attention.util.ts) · SHA256 aaad54f16c17fb82d2e919e4553269ae52159038a317dd88dba15c0dff308e11

- Строка3: export interface ActionDeadline {
- Строка12: export function orderActions<

## backend/src/operations/notifications.spec.ts

[Открыть исходник](../../../backend/src/operations/notifications.spec.ts) · SHA256 200151fd6c45ac9a20ab6c529f6b580fe4b2b9483c234b99771ffa38439281cd

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## backend/src/operations/operations.controller.ts

[Открыть исходник](../../../backend/src/operations/operations.controller.ts) · SHA256 2e59bea66c1a95bac43dedcb6b3a9fb0c81b214ee0d08f7a054f2e42972e8b03

- Строка25: @Controller('operations')
- Строка26: export class OperationsController {
- Строка28: @Get('attention') attention(@Req() req: AuthRequest) {
- Строка31: @Get('notifications') notifications(@Req() req: AuthRequest) {
- Строка34: @Post('notifications/:id/read') read(
- Строка40: @Get('reviews') reviews(
- Строка47: @Post('reviews') review(@Body() dto: ReviewDayDto, @Req() req: AuthRequest) {
- Строка50: @Get('closures') closures(@Req() req: AuthRequest) {
- Строка53: @Post('closures') close(@Body() dto: CloseMonthDto, @Req() req: AuthRequest) {
- Строка56: @Get('closures/:key/versions/:revision') version(
- Строка63: @Post('closures/:key/reopen') reopen(
- Строка70: @Get('advances') advances(
- Строка76: @Post('advances/:id/entries') entry(
- Строка83: @Get('approval-rules') rules(@Req() req: AuthRequest) {
- Строка86: @Post('approval-rules') rule(
- Строка92: @Post('approval-rules/:id/disable') disable(
- Строка98: @Get('employees/:id') employee(

## backend/src/operations/operations.dto.ts

[Открыть исходник](../../../backend/src/operations/operations.dto.ts) · SHA256 d9cfe04f9c076260690c0587c2c7cee70e42c0f97f5a55211dd0b1e6ee281dc7

- Строка21: export class ReviewDayDto {
- Строка28: export class CloseMonthDto {
- Строка33: export class ReopenMonthDto {
- Строка36: export class AdvanceEntryDto {
- Строка44: export class ApprovalRuleDto {

## backend/src/operations/operations.service.ts

[Открыть исходник](../../../backend/src/operations/operations.service.ts) · SHA256 8e8f3fc0d1f91bfa501a47f1708f9993fd5cf0fea4cd3ad548ae42c65ccdd547

- Строка49: export interface AttentionItem extends ActionDeadline {
- Строка59: export class OperationsService {

## backend/src/operations/personal-calendar.spec.ts

[Открыть исходник](../../../backend/src/operations/personal-calendar.spec.ts) · SHA256 32220f1aa4e4fc17dc42c7bc6013ef66f0559396b4ece29c116af3039737ac91

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## backend/src/operations/planning.controller.ts

[Открыть исходник](../../../backend/src/operations/planning.controller.ts) · SHA256 e94ecfc6f06ea09f3616f0114a372aa1b83098e6a33a471f74f58ba28f25b381

- Строка17: @Controller('operations')
- Строка18: export class PlanningController {
- Строка20: @Get('my-calendar') myCalendar(
- Строка26: @Get('schedules') schedules(
- Строка32: @Post('schedules') saveSchedule(
- Строка38: @Get('approval-metrics') metrics(@Req() req: { user: RequestUser }) {
- Строка41: @Get('advances/:id/expenses') expenses(
- Строка47: @Post('advances/:id/expenses') submit(
- Строка54: @Post('expenses/:id/decision') decide(

## backend/src/operations/planning.dto.ts

[Открыть исходник](../../../backend/src/operations/planning.dto.ts) · SHA256 e24bcc65fac965e800fa2724d27c5c0fcb1c4d2f12502b60d357f4b8d1438380

- Строка21: export class ScheduleDto {
- Строка46: export class ExpenseDto {
- Строка59: export class ExpenseDecisionDto {

## backend/src/operations/planning.service.ts

[Открыть исходник](../../../backend/src/operations/planning.service.ts) · SHA256 81fd88af37a5631fff3b10ab8c1976e099a793ef024db73e2e9faed534af57ea

- Строка26: export class PlanningService {

## backend/src/organizations/organizations.controller.ts

[Открыть исходник](../../../backend/src/organizations/organizations.controller.ts) · SHA256 f84b8d8b98b45563042dbf46ab3e0e7240aff5b79bb6faebe4a6ad763b98927f

- Строка23: @Controller('organizations')
- Строка24: export class OrganizationsController {
- Строка27: @Get()
- Строка32: @Get('lookup-bin')
- Строка37: @Get(':id')
- Строка45: @Post()
- Строка52: @Patch(':id')
- Строка62: @Delete(':id')

## backend/src/people/dto/create-person.dto.ts

[Открыть исходник](../../../backend/src/people/dto/create-person.dto.ts) · SHA256 38b3b8b4379acfef4dcf463e227ae398444974a714cf95de86e76c969bdd6adb

- Строка11: export class CreatePersonDto {

## backend/src/people/dto/update-person.dto.ts

[Открыть исходник](../../../backend/src/people/dto/update-person.dto.ts) · SHA256 ea40da7ea94fdbff924b5924fbd5c5f4f070156f13e7172faf0643b3eebb0cb0

- Строка11: export class UpdatePersonDto {

## backend/src/people/people.controller.ts

[Открыть исходник](../../../backend/src/people/people.controller.ts) · SHA256 c4a30d3b44dfeb960274409cf73981de8c088dac0807d7dba23a4298dcc0c862

- Строка32: @Controller('people')
- Строка33: export class PeopleController {
- Строка39: @Get()
- Строка47: @Get('page')
- Строка52: @Get('fired')
- Строка57: @Get(':id')
- Строка65: @Patch(':id/status')
- Строка76: @Patch(':id/notes')
- Строка87: @Post()
- Строка94: @Patch(':id')
- Строка105: @Delete(':id')
- Строка115: @Post('import-csv')
- Строка129: @Post('import-skud')
- Строка139: @Post('import-skud-csv')

## backend/src/timesheet/timesheet.controller.ts

[Открыть исходник](../../../backend/src/timesheet/timesheet.controller.ts) · SHA256 d19b38060db48bb4efea44763a639d321f81deba85b802b503b26278d4b42df5

- Строка32: @Controller('timesheet')
- Строка33: export class TimesheetController {
- Строка39: @Get('settings')
- Строка52: @Get('holidays')
- Строка57: @Post('settings')
- Строка63: @Patch('settings/:id')
- Строка72: @Delete('settings/:id')
- Строка78: @Get('records')
- Строка92: @Get('data-status')
- Строка106: @Get('summary')
- Строка125: @Get('breaks-report')
- Строка146: @Get('attendance-report')
- Строка176: @Post('records/bulk')
- Строка184: @Patch('records/:id')
- Строка193: @Delete('records/:id')
- Строка201: @Post('import-csv')

## backend/src/upload/upload.controller.ts

[Открыть исходник](../../../backend/src/upload/upload.controller.ts) · SHA256 da2d95b549a4de88c16c5d22b968452468b9b779c2b412848e6008912131d5cb

- Строка18: @Controller('upload')
- Строка20: export class UploadController {
- Строка21: @Post()
- Строка26: filename: (_req, file, cb) => {
- Строка35: fileFilter: (_req, file, cb) => {

## backend/src/users/users.controller.ts

[Открыть исходник](../../../backend/src/users/users.controller.ts) · SHA256 ab32d998e66f98a3e17834f70f762a73cfa984f3013abea2cbb1ea17c5a2a3fb

- Строка23: @Controller('users')
- Строка24: export class UsersController {
- Строка27: @Get()
- Строка34: @Get('assignable')
- Строка39: @Get(':id')
- Строка49: @Post()
- Строка56: @Patch(':id')
- Строка67: @Delete(':id')
- Строка77: @Post(':id/reset-password')

## backend/src/vacations/vacations.controller.ts

[Открыть исходник](../../../backend/src/vacations/vacations.controller.ts) · SHA256 d858323fcb2958ff15acd0955405c681293f546a955933d42bd0eddbb58465a7

- Строка26: @Controller('vacations')
- Строка27: export class VacationsController {
- Строка30: @Get()
- Строка39: @Get(':id')
- Строка47: @Post()
- Строка53: @Patch(':id')
- Строка63: @Delete(':id')

## docs/community.md

[Открыть исходник](../../../docs/community.md) · SHA256 8ba3dd2bb18ccbcadb12c662b07a203a8b239ddb01b20d6fe74c68c885f0c57f

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## docs/document-signing.md

[Открыть исходник](../../../docs/document-signing.md) · SHA256 b3a3156180913052751d64bc7090f8a940265410d7ba52af7658c2bd01ed9202

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## frontend/public/brand/as-connect-mark.svg

[Открыть исходник](../../../frontend/public/brand/as-connect-mark.svg) · SHA256 7e83ffcef92a4b5cee918e5667ae17954a24865913b19f4b0b1b47b1cd6d9be3

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## frontend/src/api/approvalDelegations.ts

[Открыть исходник](../../../frontend/src/api/approvalDelegations.ts) · SHA256 60b38fea94e6d4a2784e066959bec10ea187dd07bdb9b7c9ea5dd352fd63d1ab

- Строка2: export interface DelegationPerson { id: string; name: string; role: string; isActive: boolean }
- Строка3: export interface ApprovalDelegation {
- Строка7: export const approvalDelegationsApi = {
- Строка8: list: (page = 1) => api.get<{ items: ApprovalDelegation[]; total: number; page: number; limit: number }>('/approval-delegations', { params: { page, limit: 20 } }).then(res => res.data),
- Строка9: candidates: () => api.get<DelegationPerson[]>('/approval-delegations/candidates').then(res => res.data),
- Строка10: create: (data: { principalId: string; deputyId: string; startDate: string; endDate: string; reason: string }) => api.post<ApprovalDelegation>('/approval-delegations', data).then(res => res.data),
- Строка11: revoke: (id: string) => api.post(`/approval-delegations/${id}/revoke`).then(res => res.data),

## frontend/src/api/auth.ts

[Открыть исходник](../../../frontend/src/api/auth.ts) · SHA256 5e3329d030ef9e20dc3076269f4a2a8629cbe636b790979463122ed329c60101

- Строка4: export const authApi = {
- Строка5: login: (credentials: LoginCredentials) =>
- Строка8: me: () => api.get<User>('/auth/me').then((res) => res.data),
- Строка9: changePassword: (data: { currentPassword: string; newPassword: string }) =>
- Строка12: registrationOptions: () => api.get<{ id: string; name: string; organization: { id: string; name: string } }[]>('/auth/registration-options').then(res => res.data),
- Строка13: signup: (data: { email: string; password: string; name: string; departmentId: string; position?: string }) =>

## frontend/src/api/axios.ts

[Открыть исходник](../../../frontend/src/api/axios.ts) · SHA256 403400b072434144a8a7bccd127ccacfae6e06eddbb9a776a1402935cc1eab1a

- Строка8: export const api = axios.create({

## frontend/src/api/catalog.ts

[Открыть исходник](../../../frontend/src/api/catalog.ts) · SHA256 89b9b6b96eb62f05efbeff798c400cc8011bd8e01452b54809630eb33552328f

- Строка4: export interface CreateCatalogItemDto {
- Строка11: export const catalogApi = {
- Строка12: getAll: () => api.get<CatalogItem[]>('/catalog').then((res) => res.data),
- Строка13: getById: (id: string) => api.get<CatalogItem>(`/catalog/${id}`).then((res) => res.data),
- Строка14: create: (data: CreateCatalogItemDto) => api.post<CatalogItem>('/catalog', data).then((res) => res.data),
- Строка15: update: (id: string, data: CreateCatalogItemDto) => api.patch<CatalogItem>(`/catalog/${id}`, data).then((res) => res.data),
- Строка16: delete: (id: string) => api.delete(`/catalog/${id}`).then((res) => res.data),

## frontend/src/api/community.ts

[Открыть исходник](../../../frontend/src/api/community.ts) · SHA256 def63711f872c0fcf8ab46e5dce714173c42fe119eeb2131720fd63e2bcd6ac0

- Строка4: export type CommunityChannelType = 'GLOBAL' | 'BRANCH' | 'CHAT';
- Строка6: export type CommunityMessageType = 'TEXT' | 'STICKER' | 'GIF' | 'VOICE' | 'FILE';
- Строка8: export interface CommunityChannel {
- Строка26: export interface CommunityReaction {
- Строка35: export interface CommunityAttachment {
- Строка47: export interface CommunityMessage {
- Строка67: export interface CreateChannelDto {
- Строка76: export interface CreateAttachmentDto {
- Строка84: export interface CreateMessageDto {
- Строка96: export interface UploadResult {
- Строка104: export interface CommunityNewcomer {
- Строка113: export const communityApi = {
- Строка114: birthdays: () => api.get<{ date: string; people: { personId: string; name: string; position: string | null; department: string | null }[] }>('/community/birthdays').then(res => res.data),
- Строка115: welcome: () => api.get<{ documentId: string; name: string; position: string | null; department: string | null } | null>('/community/welcome').then(res => res.data),
- Строка116: acknowledgeWelcome: (documentId: string) => api.post(`/community/welcome/${documentId}/seen`),
- Строка117: newcomers: () => api.get<CommunityNewcomer[]>('/community/newcomers').then(res => res.data),
- Строка118: getChannels: () => api.get<CommunityChannel[]>('/community/channels').then((res) => res.data),
- Строка120: createChannel: (dto: CreateChannelDto) =>
- Строка123: deleteChannel: (id: string) =>
- Строка126: getMessages: (channelId: string, before?: string) =>
- Строка129: getComments: (messageId: string) =>
- Строка132: directory: () => api.get<(Pick<User, 'id' | 'name' | 'role'> & { personId?: string | null; organization?: { id: string; name: string } | null })[]>('/community/directory').then((res) => res.data),
- Строка134: updatePublishers: (id: string, publisherIds: string[]) =>
- Строка137: media: (path: string, signal?: AbortSignal) =>
- Строка140: sendMessage: (channelId: string, dto: CreateMessageDto) =>
- Строка143: deleteMessage: (id: string) =>
- Строка146: toggleReaction: (messageId: string, emoji: string) =>
- Строка149: uploadFile: (file: File) => {

## frontend/src/api/communityCalls.ts

[Открыть исходник](../../../frontend/src/api/communityCalls.ts) · SHA256 18f11a5a68ff207838d38f498faa86a5cc0b8fb9adf10d1de6d2dad79c3fb378

- Строка4: export interface CommunityCall {
- Строка8: export interface CallSignal { seq: number; kind: 'offer' | 'answer' | 'ice'; payload: string }
- Строка9: export const communityCallsApi = {
- Строка10: current: () => queryClient.fetchQuery({ queryKey: ['current-call', useAuthStore.getState().user?.id], queryFn: () => api.get<CommunityCall | null>('/community/calls/current').then(result => result.data), staleTime: 500, retry: false }),
- Строка11: start: (channelId: string, mode: 'audio' | 'video') => api.post<CommunityCall>(`/community/channels/${channelId}/calls`, { mode }).then(result => result.data),
- Строка12: poll: (id: string, after: number) => api.get<CommunityCall & { signals: CallSignal[] }>(`/community/calls/${id}`, { params: { after } }).then(result => result.data),
- Строка13: accept: (id: string) => api.post(`/community/calls/${id}/accept`),
- Строка14: end: (id: string) => api.post(`/community/calls/${id}/end`),
- Строка15: signal: (id: string, kind: CallSignal['kind'], payload: unknown) => api.post(`/community/calls/${id}/signals`, { kind, payload: JSON.stringify(payload) }),
- Строка16: config: () => api.get<RTCConfiguration>('/community/calls/config').then(result => result.data),

## frontend/src/api/departments.ts

[Открыть исходник](../../../frontend/src/api/departments.ts) · SHA256 9ca0b1f0e614c97bd4509e6c6b49d31d7f1213397be96d9988fb4dec1cf5bca6

- Строка5: export interface CreateDepartmentDto {
- Строка12: export const departmentsApi = {
- Строка13: getAll: () => referenceData('departments', () => api.get<Department[]>('/departments').then((res) => res.data)),
- Строка14: getById: (id: string) => api.get<Department>(`/departments/${id}`).then((res) => res.data),
- Строка15: create: (data: CreateDepartmentDto) => api.post<Department>('/departments', data).then((res) => res.data),
- Строка16: update: (id: string, data: CreateDepartmentDto) => api.patch<Department>(`/departments/${id}`, data).then((res) => res.data),
- Строка17: delete: (id: string) => api.delete(`/departments/${id}`).then((res) => res.data),

## frontend/src/api/documents.ts

[Открыть исходник](../../../frontend/src/api/documents.ts) · SHA256 489d73cb48a47be2a9010d056bb5515dd5681da45da48253a83d38dac976dca0

- Строка5: export type DocumentType = 'LETTER' | 'ADVANCE' | 'LEAVE' | 'TRIP' | 'HR_CHANGE';
- Строка6: export type DocumentLineType = 'ITEM' | 'PERSON';
- Строка8: export interface DocumentLine {
- Строка23: export interface DocumentAttachment {
- Строка35: export interface Document {
- Строка82: export interface CreateDocumentLineDto {
- Строка92: export interface CreateDocumentAttachmentDto {
- Строка100: export interface CreateDocumentDto {
- Строка122: export interface AdvanceDocumentDto {
- Строка129: export interface RejectDocumentDto {
- Строка134: export interface SubmissionIssue { code: string; field: string; message: string }
- Строка135: export interface DocumentApprover { id: string; name: string; role: string; firstForDepartmentIds?: string[]; higherThanIds?: string[]; person?: { departmentId: string | null; department?: {name:string} | null } | null }
- Строка136: export interface SubmissionCheck { ready: boolean; issues: SubmissionIssue[]; checkedAt: string; documentUpdatedAt: string; route: { id: string; name: string }[] }
- Строка138: export const documentsApi = {
- Строка139: hireCandidates: () => api.get<{ id: string; name: string; position: string | null; departmentId: string | null; department: { name: string } | null; documents: { id: string; status: string }[] }[]>('/documents/hire-candidates').then(res => res.data),
- Строка140: hireProfile: (personId: string) => api.get<Record<string, string | null> | null>(`/documents/hire-profile/${personId}`).then(res => res.data),
- Строка141: createPersonnelOrder: (id: string) => api.post<Document>(`/documents/${id}/personnel-order`).then(res => res.data),
- Строка142: draftByKey: (key: string) => api.get<Pick<Document, 'id' | 'authorId' | 'type' | 'status' | 'updatedAt'> | null>(`/documents/draft-key/${key}`).then(res => res.data),
- Строка143: preflight: (id: string, approverId?: string, secondApproverId?: string, signal?: AbortSignal) => api.post<SubmissionCheck>(`/documents/${id}/preflight`, { approverId: approverId || undefined, secondApproverId: secondApproverId || undefined }, { signal }).then(res => res.data),
- Строка144: approvers: () => api.get<DocumentApprover[]>('/documents/approvers').then(res => res.data),
- Строка145: submit: (id: string, approverId?: string, secondApproverId?: string) => api.post<Document>(`/documents/${id}/submit`, { approverId, secondApproverId }).then(res => res.data),
- Строка146: signing: (id: string) => api.get<{ content: string; hash: string; fileName: string; cms?: string | null; verificationConfigured: boolean }>(`/documents/${id}/signing`).then(res => res.data),
- Строка147: sign: (id: string, cms: string, hash: string) => api.post<Document>(`/documents/${id}/sign`, { cms: normalizeCms(cms), hash }).then(res => res.data),
- Строка148: getAll: (filters?: { type?: string; departmentId?: string; status?: string; analytics?: boolean }) =>
- Строка150: getById: (id: string) => api.get<Document>(`/documents/${id}`).then((res) => res.data),
- Строка151: create: (data: CreateDocumentDto) => api.post<Document>('/documents', data).then((res) => res.data),
- Строка152: update: (id: string, data: Partial<CreateDocumentDto> & { expectedUpdatedAt?: string }) =>
- Строка154: delete: (id: string) => api.delete(`/documents/${id}`).then((res) => res.data),
- Строка155: advance: (id: string, data: AdvanceDocumentDto) =>
- Строка157: reject: (id: string, data: RejectDocumentDto) =>

## frontend/src/api/globalTasks.ts

[Открыть исходник](../../../frontend/src/api/globalTasks.ts) · SHA256 4d7ba9f50e5e233d889df6df058aeace314f0dd3ab1bb2a703860b35743dbbb3

- Строка4: export interface CreateGlobalTaskDto {
- Строка15: export interface UpdateGlobalTaskDto extends Partial<CreateGlobalTaskDto> {}
- Строка17: export const globalTasksApi = {
- Строка18: getMine: () => api.get<GlobalTask[]>('/global-tasks', { params: { scope: 'mine' } }).then(res => res.data),
- Строка19: getAll: () => api.get<GlobalTask[]>('/global-tasks').then((res) => res.data),
- Строка20: getById: (id: string) => api.get<GlobalTask>(`/global-tasks/${id}`).then((res) => res.data),
- Строка21: setStatus: (id: string, status: 'В работе' | 'Выполнено') => api.patch<GlobalTask>(`/global-tasks/${id}/status`, { status }).then(res => res.data),
- Строка22: create: (data: CreateGlobalTaskDto) => api.post<GlobalTask>('/global-tasks', data).then((res) => res.data),
- Строка23: update: (id: string, data: UpdateGlobalTaskDto) =>
- Строка25: delete: (id: string) => api.delete(`/global-tasks/${id}`).then((res) => res.data),

## frontend/src/api/hikcentral.ts

[Открыть исходник](../../../frontend/src/api/hikcentral.ts) · SHA256 6e1d9e0d807431a7b3da44dd9b60f2ef45f04464872e1229f6e3501cff0718d1

- Строка4: export interface HikCentralConfig {
- Строка16: export const hikcentralApi = {
- Строка17: getLiveEvents: () => api.get<LiveSkudFeed>('/hikcentral/live-events', { timeout: 60000 }).then(res => res.data),
- Строка18: getConfig: () => api.get<HikCentralConfig>('/hikcentral/config').then((res) => res.data),
- Строка20: syncPeopleAndDepartments: () =>
- Строка31: getEvents: (startDate?: string, endDate?: string) =>
- Строка37: getPersons: () =>
- Строка44: getTimesheet: (startDate?: string, endDate?: string) =>
- Строка54: syncAttendance: (startDate?: string, endDate?: string, mode: 'merge' | 'overwrite' = 'merge') =>
- Строка81: export interface LiveSkudEvent { id: string; time: string; personName: string; device: string; type: 'passage'; detail: string }
- Строка82: export interface LiveSkudFeed { events: LiveSkudEvent[]; checkedAt: string; source: string; doorStateSupported: boolean }

## frontend/src/api/integrations.ts

[Открыть исходник](../../../frontend/src/api/integrations.ts) · SHA256 979ebc478a17dfdc1783dd23c0c00a35467f2814795592d7b38d9a0a0130da10

- Строка3: export interface CsvWatcherConfig {
- Строка12: export interface PgSyncConfig {
- Строка25: export interface IntegrationConfig {
- Строка44: export interface Integration {
- Строка54: export interface IntegrationStatus {
- Строка62: export interface UpsertIntegrationDto {
- Строка68: export const integrationsApi = {
- Строка69: getAll: () => api.get<Integration[]>('/integrations').then((res) => res.data),
- Строка70: getByType: (type: string) =>
- Строка72: upsert: (type: string, data: UpsertIntegrationDto) =>
- Строка74: test: (type: string, data?: { enabled?: boolean; mockMode?: boolean; config?: IntegrationConfig }) =>
- Строка76: scanCsv: (type: string) =>
- Строка78: scanCsvNow: (type: string) =>
- Строка80: enqueueCsvScan: (type: string) => api.post<{ jobId: string | null; message: string }>(`/integrations/${type}/csv-jobs`).then(res => res.data),
- Строка81: csvJob: (id: string) => api.get<{ state: string; result?: { message: string }; message?: string }>(`/integrations/csv-jobs/${id}`).then(res => res.data),

## frontend/src/api/meetings.ts

[Открыть исходник](../../../frontend/src/api/meetings.ts) · SHA256 0892f1cc11e3cec250374b404a201744038198030afe2a2f233529b3c980d772

- Строка4: export interface CreateMeetingDto {
- Строка16: export const meetingsApi = {
- Строка17: getAll: () => api.get<Meeting[]>('/meetings').then((res) => res.data),
- Строка18: create: (data: CreateMeetingDto) => api.post<Meeting>('/meetings', data).then((res) => res.data),
- Строка19: delete: (id: string) => api.delete(`/meetings/${id}`).then((res) => res.data),

## frontend/src/api/news.ts

[Открыть исходник](../../../frontend/src/api/news.ts) · SHA256 8618cc5fd2ff891f398896641bcb82e60fab046b1f11bcb29c3a9beb5f4dbae1

- Строка4: export interface CreateNewsDto {
- Строка12: export interface UpdateNewsDto extends Partial<CreateNewsDto> {}
- Строка14: export const newsApi = {
- Строка15: getAll: () => api.get<News[]>('/news').then((res) => res.data),
- Строка16: getById: (id: string) => api.get<News>(`/news/${id}`).then((res) => res.data),
- Строка17: create: (data: CreateNewsDto) => api.post<News>('/news', data).then((res) => res.data),
- Строка18: update: (id: string, data: UpdateNewsDto) => api.patch<News>(`/news/${id}`, data).then((res) => res.data),
- Строка19: delete: (id: string) => api.delete(`/news/${id}`).then((res) => res.data),

## frontend/src/api/operations.ts

[Открыть исходник](../../../frontend/src/api/operations.ts) · SHA256 211d80fbe93b24a2c70aef72e8e5a8b92eea78d78b8389bd6a91593b8eded8ac

- Строка6: export interface AttentionItem {
- Строка20: export interface NotificationItem extends AttentionItem {
- Строка23: export interface ReviewDay extends AttendanceDay {
- Строка30: export interface ReviewReport extends Omit<AttendanceReport, "days"> {
- Строка35: export interface Closure {
- Строка55: export interface AdvanceEntry {
- Строка66: export interface AdvanceLedger {
- Строка76: export interface ApprovalRule {
- Строка86: export const operationsApi = {
- Строка87: attention: () =>
- Строка93: notifications: () =>
- Строка97: readNotification: (id: string) =>
- Строка101: reviews: (month: string, departmentId?: string) =>
- Строка114: closures: () =>
- Строка116: closureVersion: (key: string, revision: number) =>
- Строка122: close: (data: { year: number; month: number; departmentId?: string }) =>
- Строка124: reopen: (key: string, reason: string) =>
- Строка130: advances: () =>
- Строка132: advanceAnalytics: () => api.get<AdvanceLedger[]>('/operations/advances', { params: { analytics: true } }).then(r => r.data),
- Строка144: rules: () =>
- Строка149: disableRule: (id: string) =>
- Строка151: employee: (id: string) =>

## frontend/src/api/organizations.ts

[Открыть исходник](../../../frontend/src/api/organizations.ts) · SHA256 0af927e86a976ccc8a8aa3061cfe31e9396ab8ec78fa17c74f7711c80dc42d03

- Строка5: export interface CreateOrganizationDto {
- Строка11: export interface BinLookupResult {
- Строка18: export const organizationsApi = {
- Строка19: getAll: () => referenceData('organizations', () => api.get<Organization[]>('/organizations').then((res) => res.data)),
- Строка20: getById: (id: string) => api.get<Organization>(`/organizations/${id}`).then((res) => res.data),
- Строка21: lookupBin: (bin: string) =>
- Строка23: create: (data: CreateOrganizationDto) => api.post<Organization>('/organizations', data).then((res) => res.data),
- Строка24: update: (id: string, data: CreateOrganizationDto) =>
- Строка26: delete: (id: string) => api.delete(`/organizations/${id}`).then((res) => res.data),

## frontend/src/api/people.ts

[Открыть исходник](../../../frontend/src/api/people.ts) · SHA256 3ea81854a3ed95ae742e6529bf0f97d6f27d2a5d00394ced91c2eb0fa73b0793

- Строка5: export interface CreatePersonDto {
- Строка16: export interface SkudPerson {
- Строка23: export const peopleApi = {
- Строка24: getPage: (params: { page: number; limit: number; search?: string; status?: string; departmentId?: string; organizationId?: string }, signal?: AbortSignal) => api.get<{ items: Person[]; total: number; page: number; limit: number }>('/people/page', { params, signal }).then(res => res.data),
- Строка25: getAll: () => referenceData('people', () => api.get<Person[]>('/people', { params: { compact: true } }).then((res) => res.data)),
- Строка26: getWithPhotos: () => referenceData('people-with-photos', () => api.get<Person[]>('/people').then((res) => res.data)),
- Строка27: getFired: () => api.get<Person[]>('/people/fired').then((res) => res.data),
- Строка28: getById: (id: string) => api.get<Person>(`/people/${id}`).then((res) => res.data),
- Строка29: updateNotes: (id: string, notes: string) => api.patch<{ notes: string }>(`/people/${id}/notes`, { notes }).then(res => res.data),
- Строка30: create: (data: CreatePersonDto) => api.post<Person & { accountAccess?: { login: string; temporaryPassword: string } }>('/people', data).then((res) => res.data),
- Строка31: update: (id: string, data: CreatePersonDto) => api.patch<Person & { accountAccess?: { login: string; temporaryPassword: string } }>(`/people/${id}`, data).then((res) => res.data),
- Строка32: updateStatus: (id: string, status: 'active' | 'fired') =>
- Строка34: delete: (id: string) => api.delete(`/people/${id}`).then((res) => res.data),
- Строка35: importCsv: (file: File) => {
- Строка44: importSkud: (people: SkudPerson[], defaultDepartmentId?: string) =>
- Строка51: importSkudCsv: (file: File, defaultDepartmentId?: string) => {

## frontend/src/api/planning.ts

[Открыть исходник](../../../frontend/src/api/planning.ts) · SHA256 78758ebc31704adc4c04f40db6f712878500e1d366dcfc569876ca6becb0a915

- Строка4: export interface DayPlan {
- Строка16: export interface Receipt {
- Строка21: export interface ExpenseClaim {
- Строка34: export interface ApprovalMetric {
- Строка53: export const planningApi = {
- Строка54: myCalendar: (month: string) => api.get<{
- Строка61: schedules: (month: string) =>
- Строка84: metrics: () =>
- Строка88: expenses: (id: string) =>
- Строка106: decide: (id: string, state: string, reason: string) =>

## frontend/src/api/timesheet.ts

[Открыть исходник](../../../frontend/src/api/timesheet.ts) · SHA256 c537ae3b9a993db8179a4c3565fd9fcff2bceda5bd0d989ed7f48d3499691b16

- Строка5: export interface BreakInterval {
- Строка13: export interface BreakDayReport {
- Строка24: export interface BreaksReport {
- Строка32: export interface CreateTimesheetSettingsDto {
- Строка43: export interface CreateTimesheetRecordDto {
- Строка51: export const timesheetApi = {
- Строка52: getAttendanceReport: (filters: { year: number; month: number; organizationId?: string; departmentId?: string; personId?: string }) => api.get<AttendanceReport>('/timesheet/attendance-report', { params: filters }).then(res => res.data),
- Строка53: getDataStatus: () => api.get<{latestDate: string | null; updatedAt: string | null; count: number}>('/timesheet/data-status').then(res => res.data),
- Строка54: getSettings: (filters?: { year?: number; month?: number; departmentId?: string }) =>
- Строка56: getHolidays: (year: number) =>
- Строка58: createSettings: (data: CreateTimesheetSettingsDto) =>
- Строка60: updateSettings: (id: string, data: Partial<CreateTimesheetSettingsDto>) =>
- Строка62: deleteSettings: (id: string) => api.delete(`/timesheet/settings/${id}`).then((res) => res.data),
- Строка64: getRecords: (filters?: { personId?: string; start?: string; end?: string }) =>
- Строка66: createBulkRecords: (records: CreateTimesheetRecordDto[]) =>
- Строка68: updateRecord: (id: string, data: Partial<CreateTimesheetRecordDto>) =>
- Строка70: deleteRecord: (id: string) => api.delete(`/timesheet/records/${id}`).then((res) => res.data),
- Строка93: importCsv: (file: File) => {

## frontend/src/api/upload.ts

[Открыть исходник](../../../frontend/src/api/upload.ts) · SHA256 0ff6fa996d902aeec04f17a58e648490f0ae3790e3b1173f5d8b2629e1434e94

- Строка3: export interface UploadResponse {
- Строка11: export const uploadApi = {
- Строка12: upload: (file: File): Promise<UploadResponse> => {

## frontend/src/api/users.ts

[Открыть исходник](../../../frontend/src/api/users.ts) · SHA256 3fd0021a9f7efc554707b22cc5fe839243d8cf19db0aa842b3d7d6ad2d512fe0

- Строка4: export type AssignableUser = Pick<User, 'id' | 'name' | 'role'>;
- Строка6: export const usersApi = {
- Строка7: resetPassword: (id: string) => api.post<{ temporaryPassword: string }>(`/users/${id}/reset-password`).then(res => res.data),
- Строка8: getAll: () => api.get<User[]>('/users').then((res) => res.data),
- Строка9: getAssignable: () => api.get<AssignableUser[]>('/users/assignable').then((res) => res.data),
- Строка10: update: (id: string, data: Partial<Pick<User, 'role' | 'isActive' | 'personId'>> & { departmentId?: string }) => api.patch<User>(`/users/${id}`, data).then((res) => res.data),

## frontend/src/api/vacations.ts

[Открыть исходник](../../../frontend/src/api/vacations.ts) · SHA256 e9605430475fc46d821e678c2de7e8be8adc6a86ad0681fb4be34cae50b95e88

- Строка4: export interface Vacation {
- Строка18: export interface CreateVacationDto {
- Строка26: export const vacationsApi = {
- Строка27: getAll: (filters?: { departmentId?: string; status?: string }) =>
- Строка29: getById: (id: string) => api.get<Vacation>(`/vacations/${id}`).then((res) => res.data),
- Строка30: create: (data: CreateVacationDto) => api.post<Vacation>('/vacations', data).then((res) => res.data),
- Строка31: update: (id: string, data: Partial<CreateVacationDto>) =>
- Строка33: delete: (id: string) => api.delete(`/vacations/${id}`).then((res) => res.data),

## frontend/src/components/ApprovalDelegations.tsx

[Открыть исходник](../../../frontend/src/components/ApprovalDelegations.tsx) · SHA256 047e6828b0fa047a49c362383df2dbecbcc0196ad8c75447df3b8809a1bafa8b

- Строка11: export function ApprovalDelegations() {

## frontend/src/components/CommunityCalls.tsx

[Открыть исходник](../../../frontend/src/components/CommunityCalls.tsx) · SHA256 a5e7fa03bca8fdf61997efac84530a72e7e3abbcd29cb01d4b6bb6a2282b226f

- Строка158: export function GlobalCommunityCalls() {

## frontend/src/components/CommunityComposer.tsx

[Открыть исходник](../../../frontend/src/components/CommunityComposer.tsx) · SHA256 424c5339ab6555503c32af9170f88011b60eb11d0749a01648a7eac831074a1e

- Строка14: export function CommunityComposer({ onSend, placeholder = 'Сообщение', publication = false, onPendingChange }: { onSend: (dto: CreateMessageDto) => Promise<void>; placeholder?: string; publication?: boolean; onPendingChange?: (pending: boolean) => void }) {

## frontend/src/components/CommunityMedia.tsx

[Открыть исходник](../../../frontend/src/components/CommunityMedia.tsx) · SHA256 9851761faaf7578cc273854661ffa77a5133b40a2909ff21f616b401b08c5271

- Строка5: export function CommunityMedia({ path, mimeType, name = 'Вложение' }: { path: string; mimeType?: string | null; name?: string }) {

## frontend/src/components/DocumentApprovalProgress.tsx

[Открыть исходник](../../../frontend/src/components/DocumentApprovalProgress.tsx) · SHA256 fe09192fde666ad3197a58ae108f50cb26a6fb1de2f599a4564c81dd4a1eb09d

- Строка5: export function DocumentApprovalProgress({ document: doc }: { document: Document }) {

## frontend/src/components/DocumentDetailModal.tsx

[Открыть исходник](../../../frontend/src/components/DocumentDetailModal.tsx) · SHA256 c5c8da39eabe65a920a54474208999db6f60f995eca697ff69ef6c895b6ddf3d

- Строка35: onClose: () => void;
- Строка36: onSaved: () => void;
- Строка64: export function DocumentDetailModal({

## frontend/src/components/DocumentRequestModal.tsx

[Открыть исходник](../../../frontend/src/components/DocumentRequestModal.tsx) · SHA256 ec97bcd5214a5d0a685a57e7005141a2da28d108ebea388f50836e6c4558c723

- Строка68: export function DocumentRequestModal({
- Строка78: onClose: () => void;
- Строка79: onSaved: (document: Document) => void;

## frontend/src/components/EmployeeCard.tsx

[Открыть исходник](../../../frontend/src/components/EmployeeCard.tsx) · SHA256 f73298d789cc5ba167311d00f8094461266d8ffef3a660880f01f2b4a5614d55

- Строка21: export function EmployeeCard({ personId, initialMonth, onClose }: { personId: string; initialMonth?: string; onClose: () => void }) {

## frontend/src/components/EmployeeWelcome.tsx

[Открыть исходник](../../../frontend/src/components/EmployeeWelcome.tsx) · SHA256 53ac8586ee67a3c6bb8de3c70499ffc8d9d9446dcf097d4a7e0b0e24193c6569

- Строка10: export function EmployeeWelcome() {

## frontend/src/components/EmployeeWorkProfile.tsx

[Открыть исходник](../../../frontend/src/components/EmployeeWorkProfile.tsx) · SHA256 fe26db87c131bcde69905744b27126d4d7ad4528c8e9042637903ab9e0b87e2c

- Строка8: export function EmployeeWorkProfile({
- Строка13: onNavigate: () => void;
- Строка20: queryFn: () => operationsApi.employee(personId),

## frontend/src/components/ExpenseReport.tsx

[Открыть исходник](../../../frontend/src/components/ExpenseReport.tsx) · SHA256 1be3992341244ee5957f9ec10cf54595fcb3b4f1349254646d4b5072fc52d5e2

- Строка19: export function ExpenseReport({ documentId }: { documentId: string }) {
- Строка24: queryFn: () => planningApi.expenses(documentId),

## frontend/src/components/FinanceMovement.tsx

[Открыть исходник](../../../frontend/src/components/FinanceMovement.tsx) · SHA256 778a93a60ccdcc993d8a78c247237056b885793750add1f56321760d99dee5fe

- Строка4: export function FinanceMovement({ rows }: { rows: AdvanceLedger[] }) {

## frontend/src/components/GlobalTaskModal.tsx

[Открыть исходник](../../../frontend/src/components/GlobalTaskModal.tsx) · SHA256 aa486871c33bea6e82fc18a0fe70f19b9990da2e73888e7e59887cfe2155533c

- Строка14: onClose: () => void;
- Строка15: onSaved: () => void;
- Строка18: export function GlobalTaskModal({ isOpen, onClose, onSaved, defaultSelf = true }: GlobalTaskModalProps) {

## frontend/src/components/HrOrderModal.tsx

[Открыть исходник](../../../frontend/src/components/HrOrderModal.tsx) · SHA256 951face6b740315482afe60d332f3d5a4ed0b9f2f2a6acb83aab2726bad41615

- Строка23: export function HrOrderModal({
- Строка33: onClose: () => void;
- Строка34: onSaved: (doc: Document) => void;

## frontend/src/components/MeetingModal.tsx

[Открыть исходник](../../../frontend/src/components/MeetingModal.tsx) · SHA256 c934ba040fc07ee4f38542f933c7d5d1f979f41d4e162c607900965e7270977d

- Строка13: onClose: () => void;
- Строка14: onSaved: () => void;
- Строка17: export function MeetingModal({ isOpen, onClose, onSaved }: MeetingModalProps) {

## frontend/src/components/TasksPanel.tsx

[Открыть исходник](../../../frontend/src/components/TasksPanel.tsx) · SHA256 e2a13d314fabfc3d440340a13a46e1a890283bc384f926397e1136c2352eb704

- Строка24: export function TasksPanel({ compact = false }: { compact?: boolean }) {
- Строка46: queryFn: () => globalTasksApi.getById(id!),

## frontend/src/components/TimesheetRecordModal.tsx

[Открыть исходник](../../../frontend/src/components/TimesheetRecordModal.tsx) · SHA256 09a9b63135b7ba7b64f1528109b4ea1876261f62ff861ed516e062dcfe4e6ea5

- Строка14: export type TimesheetRecordModalMode = 'arrival' | 'departure' | 'break';
- Строка18: onClose: () => void;
- Строка19: onSaved: () => void;
- Строка56: export function TimesheetRecordModal({

## frontend/src/components/TimesheetSkudModal.tsx

[Открыть исходник](../../../frontend/src/components/TimesheetSkudModal.tsx) · SHA256 dbeb6eadafc54d9a0b49fa727851465abe2a08dc51e28bc9061d5416a75109db

- Строка14: onClose: () => void;
- Строка15: onSaved: () => void;
- Строка28: export function TimesheetSkudModal({ isOpen, onClose, onSaved, year, month }: TimesheetSkudModalProps) {

## frontend/src/components/TripCalendar.tsx

[Открыть исходник](../../../frontend/src/components/TripCalendar.tsx) · SHA256 d54a68a1f88a4babf442e9150e841437146770e0c8d526b174cccc3d90038b04

- Строка10: export function TripCalendar({ documents, onOpen }: { documents: Document[]; onOpen: (document: Document) => void }) {

## frontend/src/components/VacationModal.tsx

[Открыть исходник](../../../frontend/src/components/VacationModal.tsx) · SHA256 7a9f4013665e68b206109667b08145fa180c61648799e402677083e7cae0f4d3

- Строка13: onClose: () => void;
- Строка14: onSaved: () => void;
- Строка20: export function VacationModal({ isOpen, onClose, onSaved, vacation }: VacationModalProps) {

## frontend/src/hooks/useSelfProfile.ts

[Открыть исходник](../../../frontend/src/hooks/useSelfProfile.ts) · SHA256 070118863addd973c7d569ed22ea714cd5117d80ae158bf9c36f1541697179a0

- Строка5: export const roleNames: Record<string, string> = {
- Строка11: export function useSelfProfile() {
- Строка15: queryFn: () => peopleApi.getById(user!.personId!),
- Строка21: export function initials(name = '') {

## frontend/src/pages/About.tsx

[Открыть исходник](../../../frontend/src/pages/About.tsx) · SHA256 bde97c93f61b04f0dc9ddcc2f17a7085b4e80b8b78d030acb5b0d07675467648

- Строка1: export function AboutPage() {

## frontend/src/pages/Audit.tsx

[Открыть исходник](../../../frontend/src/pages/Audit.tsx) · SHA256 ee81f0c21c664cb250143bd4e195825385164eb001a21eda6ace43d3189a8edf

- Строка17: export function AuditPage() {

## frontend/src/pages/Catalog.tsx

[Открыть исходник](../../../frontend/src/pages/Catalog.tsx) · SHA256 46a432a62bf8a5a22960412613617dd7a0cbdf689c31053129112a04f3dfe8dc

- Строка12: export function CatalogPage() {

## frontend/src/pages/ChangePassword.tsx

[Открыть исходник](../../../frontend/src/pages/ChangePassword.tsx) · SHA256 3a2beed4c5052587175d30f33cf0f031139d1e6794908f5811c7999d00307cf5

- Строка8: export function ChangePasswordPage() {

## frontend/src/pages/Community.tsx

[Открыть исходник](../../../frontend/src/pages/Community.tsx) · SHA256 e9aa6a04a70cc2e04e5e3f2c2a8bb45eb23e80314c5eecc033350884b4d85b65

- Строка94: export function CommunityPage() {
- Строка129: queryFn: ({ pageParam }) => communityApi.getMessages(channel!.id, pageParam), enabled: !!channel,

## frontend/src/pages/Dashboard.tsx

[Открыть исходник](../../../frontend/src/pages/Dashboard.tsx) · SHA256 0176ab526365f06d595e91d2f9898f47f729f8f52efbf8477cff0e82bb61eccc

- Строка27: export function DashboardPage() {

## frontend/src/pages/Departments.tsx

[Открыть исходник](../../../frontend/src/pages/Departments.tsx) · SHA256 94da8a901d9f9378d9d1dbe938b17260d361c556026399d8e97f5682d740adcd

- Строка46: export function DepartmentsPage() {

## frontend/src/pages/DocumentCompose.tsx

[Открыть исходник](../../../frontend/src/pages/DocumentCompose.tsx) · SHA256 8ef8372c19a1c343f6152f1cb0854e9938a429637454a54f9a5da3c157e78fb9

- Строка7: export function DocumentComposePage() {

## frontend/src/pages/Finance.tsx

[Открыть исходник](../../../frontend/src/pages/Finance.tsx) · SHA256 2a422634fa902a5301c0568b56a0e1a174c2cc5b76b02c4959a5859da7e75972

- Строка16: export function FinancePage() {

## frontend/src/pages/Integrations.tsx

[Открыть исходник](../../../frontend/src/pages/Integrations.tsx) · SHA256 840ea5335d45e3bcc1994715ca1ab600fd0ce44d880925b2260ccf62fa275702

- Строка69: export function IntegrationsPage() {

## frontend/src/pages/Login.tsx

[Открыть исходник](../../../frontend/src/pages/Login.tsx) · SHA256 1e3843152dc844f3132caad1428925c535500eed2abc0f5c6eda7c5f7a96d7b3

- Строка9: export function LoginPage() {

## frontend/src/pages/Meetings.tsx

[Открыть исходник](../../../frontend/src/pages/Meetings.tsx) · SHA256 cc2f98434a864e55c629b3839e06d3c3660f3b6fdc4e37a4b4ab2ba864b1d8e8

- Строка16: export function MeetingsPage() {

## frontend/src/pages/MyCalendar.tsx

[Открыть исходник](../../../frontend/src/pages/MyCalendar.tsx) · SHA256 277fe69b2e0ee250d5bb2de47ba6905dcb8d284b99b3f1fe66ce08a266485c9a

- Строка12: export function MyCalendarPage() {

## frontend/src/pages/Organizations.tsx

[Открыть исходник](../../../frontend/src/pages/Organizations.tsx) · SHA256 202d7881f195710a9fd710329951463f1c1d641c229560647af9e1294bfff463

- Строка14: export function OrganizationsPage() {

## frontend/src/pages/People.tsx

[Открыть исходник](../../../frontend/src/pages/People.tsx) · SHA256 04075091fd24b6d2bbbd8dae0b2e3cf62d6a545b91a871cd5e720b98af51c378

- Строка47: export function PeoplePage() {

## frontend/src/pages/Planning.tsx

[Открыть исходник](../../../frontend/src/pages/Planning.tsx) · SHA256 c94991211c6a0f6105550366317769214efccdb2607010d572a70613547be53a

- Строка18: export function WorkSchedulesPage() {
- Строка41: queryFn: () => planningApi.schedules(month),
- Строка343: export function ApprovalMetricsPage() {

## frontend/src/pages/Profile.tsx

[Открыть исходник](../../../frontend/src/pages/Profile.tsx) · SHA256 686f5cd32f1d354088bea34a038861aceb197b5f053ca9f64d4b7aaa1253d0b8

- Строка6: export function ProfilePage() {

## frontend/src/pages/Register.tsx

[Открыть исходник](../../../frontend/src/pages/Register.tsx) · SHA256 78157be1440ed2b845714e81ac13030d2b51bf646744c18efd542c774b015e0d

- Строка8: export function RegisterPage() {

## frontend/src/pages/Reports.tsx

[Открыть исходник](../../../frontend/src/pages/Reports.tsx) · SHA256 d69a7bceed04772884c7e460a0d726513d0fda8436263682441e920e46ac7f3e

- Строка38: export function ReportsPage() {
- Строка53: queryFn: () =>

## frontend/src/pages/ServiceDocs.tsx

[Открыть исходник](../../../frontend/src/pages/ServiceDocs.tsx) · SHA256 076de2334a8aa2f3950cbb009162bc9c77c804b10426138ee9a9a7230674c879

- Строка59: export function ServiceDocsPage() {
- Строка91: queryFn: () => documentsApi.getAll(),
- Строка134: predicate: (query) =>

## frontend/src/pages/Spending.tsx

[Открыть исходник](../../../frontend/src/pages/Spending.tsx) · SHA256 094146ba4f2ee374539f2a056d155c81d6390a5ecd5fb3a22b49fa4c86c6a64e

- Строка19: export function SpendingPage() {

## frontend/src/pages/Tasks.tsx

[Открыть исходник](../../../frontend/src/pages/Tasks.tsx) · SHA256 2d53ec7ea5770144fa3d7b52a4cf1e504d59e953415d265ffe11201e2dc8aa45

- Строка2: export function TasksPage() { return <TasksPanel />; }

## frontend/src/pages/Timesheet.tsx

[Открыть исходник](../../../frontend/src/pages/Timesheet.tsx) · SHA256 0027bd2199f7fd0166497f07a0fbbc0841a1c1ed0ddb36b648af27d6ef6c30cd

- Строка57: export function TimesheetPage() {
- Строка87: queryFn: () => timesheetApi.getAttendanceReport({ year, month, organizationId: organizationId || undefined, departmentId: departmentId || undefined, personId: personId || undefined }),

## frontend/src/pages/TimesheetSettings.tsx

[Открыть исходник](../../../frontend/src/pages/TimesheetSettings.tsx) · SHA256 d99e2789e228c4d800f7a4046c24ab17e601d802caa5ff5a7d3a03db16078258

- Строка30: export function TimesheetSettingsPage() {

## frontend/src/pages/UserAdmin.tsx

[Открыть исходник](../../../frontend/src/pages/UserAdmin.tsx) · SHA256 1577f3fd70b314671189d02c13f83c438ec81a8f046148004c7c1c6dcf978feb

- Строка3: export function UserAdminPage() { return <Navigate to="/people" replace />; }

## frontend/src/pages/Vacations.tsx

[Открыть исходник](../../../frontend/src/pages/Vacations.tsx) · SHA256 57f5fd58f96bafa82217b80d1737ac03dde68d2ec52589bff0c31e5638043e10

- Строка18: export function VacationsPage() {

## frontend/src/pages/operations/AdvanceLedger.tsx

[Открыть исходник](../../../frontend/src/pages/operations/AdvanceLedger.tsx) · SHA256 5261dc8460c7554b4b040e998f56ee2d98dc24ff322a1aa078f9a2b010d274f5

- Строка29: refresh: () => unknown;
- Строка227: export function AdvanceLedgerPage() {

## frontend/src/pages/operations/ApprovalRoutes.tsx

[Открыть исходник](../../../frontend/src/pages/operations/ApprovalRoutes.tsx) · SHA256 6a08cb523780888feb196ca7a529c731218562957096675c6ce00d3b7acab7d2

- Строка16: export function ApprovalRoutesPage() {

## frontend/src/pages/operations/AttendanceReview.tsx

[Открыть исходник](../../../frontend/src/pages/operations/AttendanceReview.tsx) · SHA256 662fc65c4214dc07bef9debd3cc0f6288a3612fbe6614e5c8b0b705c5ac24691

- Строка26: refresh: () => unknown;
- Строка145: export function AttendanceReviewPage() {
- Строка161: queryFn: () => operationsApi.reviews(month, department || undefined),

## frontend/src/pages/operations/Attention.tsx

[Открыть исходник](../../../frontend/src/pages/operations/Attention.tsx) · SHA256 7f1a33a8ff7f59c8c3d10f7ca7d6511cbe09586ebcec515569804b065f53aeaf

- Строка15: export function AttentionPage() {

## frontend/src/pages/operations/Notifications.tsx

[Открыть исходник](../../../frontend/src/pages/operations/Notifications.tsx) · SHA256 2cd6f579b89a787da46483303935d95421884b06335a8844547159b003b1ee9f

- Строка14: export function NotificationsPage() {

## frontend/src/router/sections.ts

[Открыть исходник](../../../frontend/src/router/sections.ts) · SHA256 5346fca992eb1f15f75cba36277ba934f35ffe80dd426f10d0be6586ca185c56

- Строка1: export interface PortalPage {
- Строка9: export interface PortalSection {
- Строка17: export const portalSections: PortalSection[] = [
- Строка86: export function canAccessPath(pathname: string, permissions: readonly string[] = []): boolean {
- Строка94: export function visiblePages(section: PortalSection, permissions: readonly string[] = []): PortalPage[] {
- Строка98: export function sectionForPath(pathname: string) {

## frontend/src/store/auth.ts

[Открыть исходник](../../../frontend/src/store/auth.ts) · SHA256 5168095c6e3163946fdd24f49b620350ca8e9cfc5c9d90a0b2302acd6ada0086

- Строка9: setUser: (user: User | null) => void;
- Строка10: setLoading: (loading: boolean) => void;
- Строка11: login: (token: string, user: User) => void;
- Строка12: logout: () => void;
- Строка15: export const useAuthStore = create<AuthState>((set) => ({
- Строка19: setUser: (user) => set({ user, isAuthenticated: !!user }),
- Строка20: setLoading: (isLoading) => set({ isLoading }),
- Строка21: login: (token, user) => {
- Строка26: logout: () => {

## frontend/src/store/theme.ts

[Открыть исходник](../../../frontend/src/store/theme.ts) · SHA256 a3086f368e8030878dd4c4d86eef320d5ec87152d4e1e471cd3aea86e24ec5b8

- Строка7: toggleTheme: () => void;
- Строка8: setTheme: (theme: Theme) => void;
- Строка20: export const useThemeStore = create<ThemeState>((set) => ({
- Строка22: toggleTheme: () =>
- Строка27: setTheme: (theme) => set({ theme }),

## frontend/src/styles/refined.css

[Открыть исходник](../../../frontend/src/styles/refined.css) · SHA256 6c0e801de93bb05884dd72817a2c0b294d7a901d4fc46699082f2876072585c5

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## frontend/src/types/attendance.ts

[Открыть исходник](../../../frontend/src/types/attendance.ts) · SHA256 dd32d255436eda636da55bb3d0120788bd64e5d02e165cde48f4e4d3e14cfc8d

- Строка1: export interface AttendanceEvent { time: string; direction: 'entry' | 'exit' | 'unknown'; device?: string }
- Строка2: export interface AttendanceFlag { code: string; label: string; severity: 'info' | 'warning' | 'critical' }
- Строка3: export interface AttendanceDay {
- Строка17: export interface AttendanceReport {

## frontend/src/utils/cms.ts

[Открыть исходник](../../../frontend/src/utils/cms.ts) · SHA256 a3868fdd370c05bf0a6233e927d4008fe3bb491b85dd57d25580c20e8f162f8b

- Строка4: export function normalizeCms(value: string): string {
- Строка20: export function cmsFromFile(bytes: Uint8Array): string {

## frontend/src/utils/documentDocx.ts

[Открыть исходник](../../../frontend/src/utils/documentDocx.ts) · SHA256 1c072d8facdcfbd663a53802244edb54a315149b6c91556bd283e9b27b5bfe91

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## frontend/src/utils/documentExport.ts

[Открыть исходник](../../../frontend/src/utils/documentExport.ts) · SHA256 8117bed95e03c1cad3df0a6269852a4fa6e1cbd9ba80a389981cc586f778cf12

- Строка6: export function documentExport(documents: Document[]): ExportSheet {
- Строка17: export function documentSheets(documents: Document[]): ExportSheet[] {

## frontend/src/utils/documentProgress.ts

[Открыть исходник](../../../frontend/src/utils/documentProgress.ts) · SHA256 0101a4b4a580ce70eb81117f52543c712c1a9292ca535d07c69a38a0ff08eb64

- Строка5: export const workflowDateTime = (value?: string | null) => value && validDate(value)
- Строка8: export interface WorkflowEvent {
- Строка22: export function documentProgress(doc: Document, now = new Date()) {

## frontend/src/utils/documentRegister.ts

[Открыть исходник](../../../frontend/src/utils/documentRegister.ts) · SHA256 8ef1459255bb4c8a276378a42d90d03fb0c3d46b55260ddf0a2579106d3b9f4f

- Строка4: export const documentTypes: Record<DocumentType, string> = {
- Строка11: export type DocumentScope = "all" | "mine" | "queue" | "drafts";
- Строка12: export const canManageHrDocuments = (
- Строка15: export const isDocumentDraft = (doc: Document) =>
- Строка17: export const isDocumentPending = (doc: Document) =>
- Строка20: export const isDocumentComplete = (doc: Document) =>
- Строка22: export const canSignDocument = (doc: Document, userId?: string) =>
- Строка26: export function inDocumentScope(
- Строка49: export function documentAccessDescription(role?: string) {
- Строка59: export function legacyDocumentUrl(type: DocumentType, search: string) {

## frontend/src/utils/documentSubmission.ts

[Открыть исходник](../../../frontend/src/utils/documentSubmission.ts) · SHA256 5968450f54c08ab190c0e73ca1bff2a2d9308c31371e51a82547793a8d69b74f

- Строка3: export function localSubmissionIssues(input: { type: string; personId: string; departmentId: string; subject: string; comment: string; amount: string; startDate: string; endDate: string; kind: string; route: string[]; authorId?: string; lines: { name: string; lineType?: string; personId?: string }[]; attachments: unknown[]; payment: boolean; missingFields: { key: string; label: string }[] }): SubmissionIssue[] {
- Строка23: export function submissionFocusTarget(field: string) {

## frontend/src/utils/documentTemplates.ts

[Открыть исходник](../../../frontend/src/utils/documentTemplates.ts) · SHA256 1b5cf367fbd5cc9f3f24e7818944eff5b5abeb649dea7d2e3e4adcd78c6ac29f

- Строка1: export interface TemplateField {
- Строка6: export interface LetterTemplate {
- Строка15: export const letterTemplates: LetterTemplate[] = [
- Строка87: export function renderTemplate(content: string, values: Record<string, string>): string {
- Строка94: export function getMissingTemplateFields(

## frontend/src/utils/draftRecovery.ts

[Открыть исходник](../../../frontend/src/utils/draftRecovery.ts) · SHA256 8f1c18321c5563f3f164cafbdb3c3d9ae71ff57913895a079b827b5f1b78a7e1

- Строка5: export class DraftVersionConflict extends Error {

## frontend/src/utils/formDrafts.ts

[Открыть исходник](../../../frontend/src/utils/formDrafts.ts) · SHA256 89ed2450559c12f3ddf1201e83e7f4e59a810c3a9701b1d67b152aea14f01ec3

- Строка3: export interface FormDraft<T = unknown> {
- Строка7: export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
- Строка8: export const draftLifetime = 30 * 86400000;
- Строка9: export const formDraftKey = (owner: string, scope: string) => `as-connect:form-draft:v1:${encodeURIComponent(owner)}:${encodeURIComponent(scope)}`;
- Строка11: export function readFormDraft(storage: DraftStorage, owner: string, scope: string, now = Date.now()): FormDraft | null {
- Строка18: export function writeFormDraft(storage: DraftStorage, draft: FormDraft, expectedRevision: string | null) {
- Строка24: export function removeFormDraft(storage: DraftStorage, owner: string, scope: string, expectedRevision: string | null) {
- Строка29: export interface RequestDraft {
- Строка34: export function isRequestDraft(value: unknown): value is RequestDraft {
- Строка39: export interface TripDraft { departmentId: string; destination: string; region: string; activePerson: string; purpose: string; startDate: string; endDate: string; comment: string; legacyAmount: number; employees: { personId: string; daily: number; stay: number; transport: number; taxi: number; fuel: number; office: number }[] }
- Строка40: export function isTripDraft(value: unknown): value is TripDraft {

## frontend/src/utils/hrDocuments.ts

[Открыть исходник](../../../frontend/src/utils/hrDocuments.ts) · SHA256 15686197aa3b8ad5d126123eb30f0ad78a6eb9fdc902ee71ffe402b853b30275

- Строка3: export const hrKinds = {
- Строка10: export type HrKind = keyof typeof hrKinds;
- Строка11: export const hrKind = (doc: Pick<Document, 'data'>): HrKind =>
- Строка13: export const hrTitle = (kind: HrKind) => `Приказ: ${hrKinds[kind].toLocaleLowerCase('ru')}`;
- Строка15: export const calendarDays = (start?: string, end?: string) => {
- Строка20: export function personnelRequestText(kind: string, start: string, end: string, extra: string) {
- Строка27: export function personnelOrderTexts(kind: HrKind, values: Record<string, string>) {
- Строка55: export function hrOrderText(kind: HrKind, values: Record<string, string>): string {

## frontend/src/utils/mediaAccess.ts

[Открыть исходник](../../../frontend/src/utils/mediaAccess.ts) · SHA256 7657c28867f957a419e64bb646bb2dd6397af09990139d5b46beb09c7f58040b

- Строка1: export function mediaEnvironmentError() {
- Строка7: export function mediaAccessError(error: unknown) {

## frontend/src/utils/reportAttendance.ts

[Открыть исходник](../../../frontend/src/utils/reportAttendance.ts) · SHA256 5ba7e72554df30bbaf95e440d7508bf5461dfdc54ad0f6be3c77555d047bde77

- Строка3: export type ReportMetric = 'all' | 'people' | 'late' | 'early' | 'unclosed';
- Строка4: export const reportGroupKey = (d: AttendanceDay) =>
- Строка6: export const isLateDay = (d: AttendanceDay) =>
- Строка8: export const isEarlyDay = (d: AttendanceDay) =>
- Строка13: export const isUnclosedDay = (d: AttendanceDay) =>
- Строка15: export const matchesReportMetric = (d: AttendanceDay, m: ReportMetric) =>
- Строка23: export const reportPercent = (n: number, base: number) =>
- Строка26: export function buildAttendanceReport(

## frontend/src/utils/spending.ts

[Открыть исходник](../../../frontend/src/utils/spending.ts) · SHA256 ed1e9590444ad20a024e43e4af9d20b9f2abafed6553a5112d4a54f66ec74577

- Строка4: export const spendingTypes = { TRIP: 'Командировки', LETTER: 'Служебные письма', ADVANCE: 'Авансы' };
- Строка5: export const tripCosts = { daily: 'Суточные', stay: 'Проживание', transport: 'Проезд', taxi: 'Такси', fuel: 'ГСМ', office: 'Канцтовары' };
- Строка6: export const money = (value: unknown): number => Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) / 100 : 0;
- Строка7: export const documentRegion = (doc: Document) => String(doc.data?.region || '').trim() || 'Не указан';
- Строка8: export const documentDay = (doc: Document) => (doc.date || doc.createdAt).slice(0, 10);
- Строка9: export function spendingTrend(docs: Document[], endDay: string) {
- Строка19: export function isApprovedSpending(doc: Document) {
- Строка24: export function spendingArticles(docs: Document[]) {
- Строка45: export function inPeriod(day: string, from: string, to: string) { return (!from || day >= from) && (!to || day <= to); }
- Строка46: export function requested(doc: Document) {
- Строка49: export function groupSpending(docs: Document[], key: (doc: Document) => string, identity: (doc: Document) => string = key) {
- Строка62: export function departmentSpending(docs: Document[]) {
- Строка78: export function periodOperations(ledgers: AdvanceLedger[], from: string, to: string) {
- Строка90: export function expenseDocuments(ledgers: AdvanceLedger[], from: string, to: string): Document[] {

## frontend/src/utils/tableExport.ts

[Открыть исходник](../../../frontend/src/utils/tableExport.ts) · SHA256 390628226a9176ac06a1a7bfe4b6f546aded8596f8e91ee9e100a0b2bdaad7f5

- Строка1: export type ExportCell = string | number | boolean | null | undefined;
- Строка2: export type ExportFormat = 'text' | 'number' | 'integer' | 'money' | 'percent' | 'date' | 'datetime' | 'time';
- Строка3: export interface ExportSheet {
- Строка14: export const exportTimeZone = 'Asia/Qyzylorda';
- Строка15: export const exportDateTime = (date: Date) => new Intl.DateTimeFormat('ru-RU', { timeZone: exportTimeZone, dateStyle: 'short', timeStyle: 'short' }).format(date);
- Строка16: export const exportFileName = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().replace(/[. ]+$/g, '').slice(0, 180) || 'Отчёт'; // oxlint-disable-line no-control-regex
- Строка18: export function downloadBlob(blob: Blob, name: string) {
- Строка27: export function createCsv(sheet: ExportSheet): string {
- Строка38: export function exportCsv(sheet: ExportSheet, name: string) {

## frontend/src/utils/tripCalendar.ts

[Открыть исходник](../../../frontend/src/utils/tripCalendar.ts) · SHA256 b3efa99983986d5d88e076fc02c6d4a1ef1e6e2a4acf7fe991c7af7fd86b6c8e

- Строка3: export function tripPeriod(trip: Pick<Document, 'startDate' | 'endDate'>) {
- Строка10: export function tripCalendarDays(month: string) {
- Строка21: export function shiftTripMonth(month: string, offset: number) {

## frontend/vite.config.ts

[Открыть исходник](../../../frontend/vite.config.ts) · SHA256 ebe6c49d116fee9d603f6f8e942bb19be97c9c6f710ad396d36ade6e8dcfdb7a

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.

## package.json

[Открыть исходник](../../../package.json) · SHA256 56f195b81141acfa5ecab0107eeb27d6744dbef5fa8097edf0ff13a90428c80a

- Читать целевые объявления и используемые поля; автоматический указатель символов отсутствует.
