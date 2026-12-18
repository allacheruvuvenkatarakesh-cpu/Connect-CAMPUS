// Real-time notifications over a real Socket.IO server + client (in-memory MongoDB).
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { io as connect } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Campus, Department, Screen } from '../src/models/index.js';
import { signAccessToken } from '../src/services/tokenService.js';
import { closeSocket, initSocket } from '../src/socket/index.js';
import { toZonedInputValue } from '../src/utils/datetime.js';
import { bearer, createUser, startDb, stopDb } from './helpers/testUtils.js';

let server;
let url;
const u = {};
const sockets = [];
let screenId;

function open(user, token = signAccessToken(user)) {
  const s = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(s);
  return s;
}

function once(socket, event, predicate = () => true, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, ms);
    function handler(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

/** Resolve if the event does NOT arrive within ms. */
function never(socket, event, predicate = () => true, ms = 800) {
  return new Promise((resolve, reject) => {
    const handler = (p) => predicate(p) && reject(new Error(`Unexpected "${event}"`));
    socket.on(event, handler);
    setTimeout(() => {
      socket.off(event, handler);
      resolve();
    }, ms);
  });
}

before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initSocket(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;

  const campus = await Campus.create({ name: 'Main', code: 'MAIN' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  screenId = String((await Screen.create({ name: 'CSE LED', code: 'CSE-1', campus: campus._id, departments: [cse._id], dimensions: { widthPx: 256, heightPx: 64 } }))._id);
  u.principal = await createUser({ role: 'principal', email: 'p@rt.local' });
  u.staff = await createUser({ role: 'staff', email: 's@rt.local', department: cse._id });
  u.staff2 = await createUser({ role: 'staff', email: 's2@rt.local', department: cse._id });
  u.operator = await createUser({ role: 'led_operator', email: 'o@rt.local' });
});

after(async () => {
  for (const s of sockets) s.disconnect();
  await closeSocket(); // also closes the HTTP server
  await stopDb();
});

let seq = 0;
async function submit(author) {
  seq += 1;
  const body = {
    title: `Realtime ${seq}`,
    content: { text: `Live message ${seq}` },
    category: 'general',
    targetScreens: [screenId],
    startAt: toZonedInputValue(new Date(Date.now() + 3600e3), 'Asia/Kolkata'),
    endAt: toZonedInputValue(new Date(Date.now() + 48 * 3600e3), 'Asia/Kolkata'),
  };
  const c = await request(server).post('/api/announcements').set(bearer(author)).send(body).expect(201);
  await request(server).post(`/api/announcements/${c.body.data._id}/submit`).set(bearer(author)).expect(200);
  return c.body.data;
}

describe('Socket.IO authentication', () => {
  it('refuses connections without a token', async () => {
    const s = connect(url, { transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(s);
    const err = await once(s, 'connect_error');
    assert.equal(err.data?.code, 'UNAUTHORIZED');
  });

  it('refuses invalid tokens', async () => {
    const s = open(u.staff, 'not-a-real-token');
    const err = await once(s, 'connect_error');
    assert.equal(err.data?.code, 'INVALID_TOKEN');
  });

  it('accepts a valid token and confirms the session', async () => {
    const s = open(u.staff);
    const ready = await once(s, 'session:ready');
    assert.equal(ready.userId, String(u.staff._id));
  });
});

describe('live notifications', () => {
  let principalSocket;
  let staffSocket;
  let staff2Socket;
  let operatorSocket;

  before(async () => {
    principalSocket = open(u.principal);
    staffSocket = open(u.staff);
    staff2Socket = open(u.staff2);
    operatorSocket = open(u.operator);
    await Promise.all([principalSocket, staffSocket, staff2Socket, operatorSocket].map((s) => once(s, 'session:ready')));
  });

  it('Principal receives a live notification when an announcement is submitted', async () => {
    const waitNote = once(principalSocket, 'notification:new', (n) => n.type === 'announcement_submitted');
    const waitEvent = once(principalSocket, 'announcement:submitted');
    const ann = await submit(u.staff);
    const note = await waitNote;
    const evt = await waitEvent;
    assert.match(note.message, new RegExp(ann.title));
    assert.equal(evt.id, String(ann._id));
  });

  it('author receives a live "approved" notification; operators get "ready to publish"', async () => {
    const ann = await submit(u.staff);
    const staffNote = once(staffSocket, 'notification:new', (n) => n.type === 'announcement_approved' && n.entityId === String(ann._id));
    const staffEvent = once(staffSocket, 'announcement:approved', (e) => e.id === String(ann._id));
    const opNote = once(operatorSocket, 'notification:new', (n) => n.type === 'announcement_ready_to_publish');
    const opEvent = once(operatorSocket, 'announcement:approved', (e) => e.id === String(ann._id));
    // Another staff member must NOT receive the author's notification
    const privacy = never(staff2Socket, 'notification:new', (n) => n.entityId === String(ann._id));

    await request(server).post(`/api/approvals/${ann._id}/approve`).set(bearer(u.principal)).send({}).expect(200);
    await Promise.all([staffNote, staffEvent, opNote, opEvent, privacy]);
  });

  it('author receives a live "rejected" notification with the reason', async () => {
    const ann = await submit(u.staff);
    const note = once(staffSocket, 'notification:new', (n) => n.type === 'announcement_rejected' && n.entityId === String(ann._id));
    const evt = once(staffSocket, 'announcement:rejected', (e) => e.id === String(ann._id));
    await request(server).post(`/api/approvals/${ann._id}/reject`).set(bearer(u.principal)).send({ reason: 'Wrong venue listed' }).expect(200);
    assert.match((await note).message, /Wrong venue listed/);
    assert.equal((await evt).reason, 'Wrong venue listed');
  });

  it('live notifications are also stored (notification history)', async () => {
    const res = await request(server).get('/api/notifications?limit=50').set(bearer(u.staff)).expect(200);
    const types = res.body.data.map((n) => n.type);
    assert.ok(types.includes('announcement_approved') && types.includes('announcement_rejected'));
  });
});
