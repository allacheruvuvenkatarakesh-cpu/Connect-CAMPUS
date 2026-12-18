import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { describe, it } from 'node:test';
import { Announcement, ErpConnection, ErpRecord, ErpSyncRun } from '../src/models/index.js';
import { toConnectionDTO } from '../src/services/erp/erpConnectionService.js';

// Phase 8 — model shapes and the secret-free DTO, checked without a database (validateSync).
const id = () => new mongoose.Types.ObjectId();

describe('ERP models', () => {
  it('ErpConnection: valid mock and REST connections; secret not selected by default', () => {
    const c = new ErpConnection({ name: 'Sample', mode: 'mock', createdBy: id() });
    assert.equal(c.validateSync(), undefined);
    const r = new ErpConnection({ name: 'ERP', mode: 'rest', baseUrl: 'https://erp.example.edu', createdBy: id(), endpoints: [{ type: 'exam', path: '/exams', fieldMap: { subject: 'course.name' } }] });
    assert.equal(r.validateSync(), undefined);
    assert.equal(r.endpoints[0].fieldMap.get('subject'), 'course.name');
    assert.equal(ErpConnection.schema.path('auth.encryptedSecret').options.select, false);
    assert.ok(new ErpConnection({ name: 'x', mode: 'soap', createdBy: id() }).validateSync().errors.mode);
    assert.ok(new ErpConnection({ name: 'Y', mode: 'mock', createdBy: id(), endpoints: [{ type: 'salaries', path: '/s' }] }).validateSync());
  });

  it('ErpRecord: unique per (connection, type, externalId)', () => {
    const rec = new ErpRecord({ connection: id(), type: 'exam', externalId: 'E1', hash: 'h', data: { subject: 'X' } });
    assert.equal(rec.validateSync(), undefined);
    assert.equal(rec.status, 'new');
    const idx = ErpRecord.schema.indexes().find(([k]) => k.connection === 1 && k.type === 1 && k.externalId === 1);
    assert.equal(idx[1].unique, true);
  });

  it('ErpSyncRun: per-type counts and failures', () => {
    const run = new ErpSyncRun({ connection: id(), mode: 'rest', trigger: 'manual', perType: [{ type: 'exam', fetched: 3, ok: false, error: 'x' }], failures: [{ type: 'exam', code: 'ERP_TIMEOUT', message: 'slow' }] });
    assert.equal(run.validateSync(), undefined);
    assert.equal(run.perType[0].type, 'exam');
    assert.equal(run.failures[0].code, 'ERP_TIMEOUT');
    assert.equal(run.counts.created, 0);
    assert.ok(new ErpSyncRun({ connection: id(), mode: 'rest', trigger: 'cron' }).validateSync().errors.trigger);
  });

  it('Announcement: ERP source, audience and departments; one announcement per record version', () => {
    const a = new Announcement({
      title: 'Exam',
      category: 'examination',
      content: { text: 'x' },
      createdBy: id(),
      audience: 'students',
      targetDepartments: [id()],
      erpSource: { connection: id(), record: id(), type: 'exam', externalId: 'E1', version: 2 },
    });
    assert.equal(a.validateSync(), undefined);
    assert.equal(new Announcement({ title: 'T', category: 'general', content: { text: 'x' }, createdBy: id() }).erpSource, null);
    assert.ok(new Announcement({ title: 'T', category: 'general', content: { text: 'x' }, createdBy: id(), audience: 'parents' }).validateSync().errors.audience);
    const idx = Announcement.schema.indexes().find(([k]) => k['erpSource.record'] === 1);
    assert.equal(idx[1].unique, true);
    assert.deepEqual(idx[1].partialFilterExpression, { 'erpSource.record': { $type: 'objectId' } });
  });

  it('the connection DTO never contains the secret or ciphertext', () => {
    const c = new ErpConnection({ name: 'ERP', mode: 'rest', baseUrl: 'https://erp.example.edu', createdBy: id(), auth: { type: 'bearer', encryptedSecret: { iv: 'aXY=', tag: 'dGFn', data: 'c2VjcmV0' }, secretUpdatedAt: new Date() } });
    const dto = toConnectionDTO(c);
    assert.ok(!JSON.stringify(dto).includes('c2VjcmV0'));
    assert.equal(dto.auth.hasStoredSecret, true);
    assert.equal(dto.state, 'not_verified');
    assert.equal(dto.verifiedLive, false);
    const mock = toConnectionDTO(new ErpConnection({ name: 'M', mode: 'mock', createdBy: id(), baseUrl: 'https://ignored', liveVerifiedAt: new Date(), lastTest: { ok: true } }));
    assert.equal(mock.verifiedLive, false, 'a MOCK connection is never a verified live ERP');
    assert.equal(mock.state, 'mock');
    assert.equal(mock.baseUrl, '');
  });
});
