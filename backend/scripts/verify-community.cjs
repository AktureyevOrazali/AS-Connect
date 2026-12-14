// HTTP + real PostgreSQL, isolated synthetic users, always rolled back.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { unlink } = require('node:fs/promises');
const { resolve, sep } = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { Test } = require('@nestjs/testing');
const { ConfigService } = require('@nestjs/config');
const { ValidationPipe, UnauthorizedException } = require('@nestjs/common');
const request = require('supertest');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { CommunityController } = require('../dist/community/community.controller');
const { CommunityCallsController } = require('../dist/community/community-calls.controller');
const { CommunityService } = require('../dist/community/community.service');
const { CommunityCallsService } = require('../dist/community/community-calls.service');
const { JwtAuthGuard } = require('../dist/auth/guards/jwt-auth.guard');
const { uploadsRoot } = require('../dist/common/paths');

async function main() {
  const db = new PrismaClient();
  const runId = randomUUID();
  const rollback = new Error('COMMUNITY_QA_ROLLBACK');
  const files = [];
  const userIds = [];
  try {
    try {
      await db.$transaction(async tx => {
        const users = await Promise.all(['sender', 'recipient', 'outsider'].map(name => tx.user.create({ data: {
          email: `qa-community-${name}-${runId}@test.invalid`, name: `QA ${name}`, password: 'not-a-login-password', role: 'NONE', isActive: true,
        } })));
        userIds.push(...users.map(user => user.id));
        const identities = new Map(users.map(user => [user.id, { userId: user.id, email: user.email, role: user.role }]));
        const module = await Test.createTestingModule({
          controllers: [CommunityController, CommunityCallsController],
          providers: [CommunityService, CommunityCallsService, { provide: PrismaService, useValue: tx }, { provide: ConfigService, useValue: new ConfigService({}) }],
        }).overrideGuard(JwtAuthGuard).useValue({ canActivate(context) {
          const req = context.switchToHttp().getRequest();
          req.user = identities.get(req.headers['x-qa-user']);
          if (!req.user) throw new UnauthorizedException();
          return true;
        } }).compile();
        const app = module.createNestApplication({ logger: false });
        app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
        await app.init();
        const http = request(app.getHttpServer());
        const [sender, recipient, outsider] = users;
        try {
          await http.get('/community/channels').expect(401);
          const contacts = (await http.get('/community/chat-contacts').set('x-qa-user', sender.id).expect(200)).body;
          assert.equal(contacts.some(contact => contact.id === sender.id), false);
          const recipientContact = contacts.find(contact => contact.id === recipient.id);
          assert.deepEqual(Object.keys(recipientContact).sort(), ['id', 'name', 'organization']);
          const created = await http.post('/community/channels').set('x-qa-user', sender.id).send({ name: 'QA isolated chat', type: 'CHAT', memberIds: [recipient.id] }).expect(201);
          const chat = created.body;
          const same = await http.post('/community/channels').set('x-qa-user', recipient.id).send({ name: 'Same pair', type: 'CHAT', memberIds: [sender.id] }).expect(201);
          assert.equal(same.body.id, chat.id, 'Direct chats are deduplicated');
          const text = await http.post(`/community/channels/${chat.id}/messages`).set('x-qa-user', sender.id).send({ type: 'TEXT', text: 'Synthetic message, no personal data' }).expect(201);
          const preview = (await http.get('/community/channels').set('x-qa-user', recipient.id).expect(200)).body.find(channel => channel.id === chat.id).messages[0];
          assert.deepEqual([preview.id, preview.authorId], [text.body.id, sender.id]);
          const history = await http.get(`/community/channels/${chat.id}/messages`).set('x-qa-user', recipient.id).expect(200);
          assert(history.body.some(message => message.id === text.body.id));
          await http.get(`/community/channels/${chat.id}/messages`).set('x-qa-user', outsider.id).expect(403);
          const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
          const upload = await http.post('/community/upload').set('x-qa-user', sender.id).attach('file', photo, { filename: 'qa-photo.png', contentType: 'image/png' }).expect(201);
          files.push(upload.body.fileName);
          const imageMessage = await http.post(`/community/channels/${chat.id}/messages`).set('x-qa-user', sender.id).send({ type: 'FILE', text: 'QA photo', attachments: [upload.body] }).expect(201);
          assert.equal(imageMessage.body.attachments.length, 1);
          const downloaded = await http.get(`/community/media/${upload.body.fileName}`).set('x-qa-user', recipient.id).expect(200);
          assert.deepEqual(downloaded.body, photo);
          await http.get(`/community/media/${upload.body.fileName}`).set('x-qa-user', outsider.id).expect(403);
          const outsiderChat = (await http.post('/community/channels').set('x-qa-user', outsider.id).send({name:'QA own chat',type:'CHAT',memberIds:[recipient.id]}).expect(201)).body;
          await http.post(`/community/channels/${outsiderChat.id}/messages`).set('x-qa-user', outsider.id).send({type:'FILE',attachments:[upload.body]}).expect(403);
          await http.get(`/community/media/${upload.body.fileName}`).set('x-qa-user', outsider.id).expect(403);
          const wav=Buffer.alloc(16044);wav.write('RIFF');wav.writeUInt32LE(16036,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40);
          const voice = (await http.post('/community/upload').set('x-qa-user',sender.id).attach('file',wav,{filename:'qa-voice.wav',contentType:'audio/wav'}).expect(201)).body;
          files.push(voice.fileName);
          const voiceMessage = (await http.post(`/community/channels/${chat.id}/messages`).set('x-qa-user',sender.id).send({type:'VOICE',contentUrl:voice.path,mimeType:'audio/wav',duration:1}).expect(201)).body;
          assert((await http.get(`/community/channels/${chat.id}/messages`).set('x-qa-user',recipient.id).expect(200)).body.some(message=>message.id===voiceMessage.id));
          assert.deepEqual((await http.get(`/community/media/${voice.fileName}`).set('x-qa-user',recipient.id).expect(200)).body,wav);
          await http.post(`/community/channels/${outsiderChat.id}/messages`).set('x-qa-user',outsider.id).send({type:'VOICE',contentUrl:voice.path,mimeType:'audio/wav',duration:1}).expect(403);
          await http.get(`/community/media/${voice.fileName}`).set('x-qa-user',outsider.id).expect(403);
          const call = (await http.post(`/community/channels/${chat.id}/calls`).set('x-qa-user', sender.id).send({ mode: 'audio' }).expect(201)).body;
          assert.equal((await http.get('/community/calls/current').set('x-qa-user', recipient.id).expect(200)).body.id, call.id);
          await http.get(`/community/calls/${call.id}`).set('x-qa-user', outsider.id).expect(403);
          await http.post(`/community/calls/${call.id}/accept`).set('x-qa-user', recipient.id).expect(201);
          await http.post(`/community/calls/${call.id}/signals`).set('x-qa-user', sender.id).send({ kind: 'offer', payload: JSON.stringify({ type: 'offer', sdp: 'synthetic-signaling-test' }) }).expect(201);
          const state = await http.get(`/community/calls/${call.id}?after=0`).set('x-qa-user', recipient.id).expect(200);
          assert.equal(state.body.signals[0].kind, 'offer');
          await http.post(`/community/calls/${call.id}/end`).set('x-qa-user', recipient.id).expect(201);
          assert.equal((await http.get(`/community/calls/${call.id}`).set('x-qa-user', sender.id).expect(200)).body.status, 'ended');
          console.log('PASS: two-user text and voice, PNG and audio upload/download, private file rebinding denied, incoming call and signaling over HTTP.');
        } finally { await app.close(); }
        throw rollback;
      }, { timeout: 30000 });
    } catch (error) { if (error !== rollback) throw error; }
    assert.equal(await db.user.count({ where: { id: { in: userIds } } }), 0);
    console.log('PASS: database transaction rolled back; no QA accounts or messages persisted.');
  } finally {
    for (const fileName of files) {
      const directory = resolve(uploadsRoot, 'community');
      const target = resolve(directory, fileName);
      if (!/^[a-f0-9-]+\.(png|wav)$/i.test(fileName) || !target.startsWith(directory + sep)) throw new Error('Unexpected QA file path');
      await unlink(target);
    }
    await db.$disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
