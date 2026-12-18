// Schema validation tests — no database connection needed (doc.validate() runs in memory).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import { Announcement, Campus, Media, Schedule, Screen } from '../src/models/index.js';

const id = () => new mongoose.Types.ObjectId();

async function validationErrors(doc) {
  try {
    await doc.validate();
    return {};
  } catch (err) {
    return err.errors || {};
  }
}

describe('Announcement model', () => {
  it('accepts a valid scrolling text announcement', async () => {
    const a = new Announcement({ title: 'Mid exams', category: 'examination', content: { text: 'Exams start Monday' }, createdBy: id() });
    assert.deepEqual(await validationErrors(a), {});
    assert.match(a.contentHash, /^[a-f0-9]{64}$/);
  });

  it('requires text for text announcements', async () => {
    const a = new Announcement({ title: 'No text', createdBy: id() });
    assert.ok((await validationErrors(a))['content.text']);
  });

  it('requires media for image announcements', async () => {
    const a = new Announcement({ title: 'Poster', contentType: 'image', createdBy: id() });
    assert.ok((await validationErrors(a))['content.media']);
  });

  it('rejects invalid colors', async () => {
    const a = new Announcement({ title: 'Colors', content: { text: 'x' }, displaySettings: { textColor: 'red' }, createdBy: id() });
    assert.ok((await validationErrors(a))['displaySettings.textColor']);
  });

  it('forces emergency category to emergency priority', async () => {
    const a = new Announcement({ title: 'Fire drill', category: 'emergency', content: { text: 'Evacuate' }, createdBy: id() });
    await a.validate();
    assert.equal(a.priority, 'emergency');
    assert.equal(a.isEmergency, true);
  });

  it('rejects emergency priority on non-emergency announcements', async () => {
    const a = new Announcement({ title: 'Sneaky', category: 'general', priority: 'emergency', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).priority);
  });

  it('rejects an end time before the start time', async () => {
    const a = new Announcement({
      title: 'Window', content: { text: 'x' }, createdBy: id(),
      startAt: new Date('2026-12-10T10:00:00Z'), endAt: new Date('2026-12-10T09:00:00Z'),
    });
    assert.ok((await validationErrors(a)).endAt);
  });

  it('rejects the removed "pending_approval" status', async () => {
    const a = new Announcement({ title: 'Old status', status: 'pending_approval', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).status);
  });

  it('requires a reason when rejected', async () => {
    const a = new Announcement({ title: 'Rejected one', status: 'rejected', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).rejectionReason);
  });

  it('produces the same hash for duplicate content regardless of case/whitespace', async () => {
    const a = new Announcement({ title: 'Holiday ', content: { text: 'Closed Friday' }, createdBy: id() });
    const b = new Announcement({ title: 'holiday', content: { text: ' closed friday' }, createdBy: id() });
    await a.validate();
    await b.validate();
    assert.equal(a.contentHash, b.contentHash);
  });
});

describe('Screen model', () => {
  const base = { name: 'Gate', code: 'GATE', campus: id(), dimensions: { widthPx: 128, heightPx: 32 } };

  it('accepts a simulated demo screen', async () => {
    assert.deepEqual(await validationErrors(new Screen({ ...base, isDemo: true })), {});
  });

  it('requires a gateway for hardware screens', async () => {
    const s = new Screen({ ...base, integrationMode: 'hardware', controller: { brand: 'other', protocol: 'lan_tcp' } });
    assert.ok((await validationErrors(s)).gateway);
  });

  it('does not allow demo screens to claim hardware integration', async () => {
    const s = new Screen({ ...base, isDemo: true, integrationMode: 'hardware', gateway: id(), controller: { brand: 'other', protocol: 'lan_tcp' } });
    assert.ok((await validationErrors(s)).isDemo);
  });

  it('does not allow hardware screens to use the simulated controller', async () => {
    const s = new Screen({ ...base, integrationMode: 'hardware', gateway: id(), controller: { brand: 'simulated', protocol: 'simulated' } });
    assert.ok((await validationErrors(s)).controller);
  });
});

describe('Campus model', () => {
  it('rejects an invalid timezone', async () => {
    const c = new Campus({ name: 'Main', code: 'MAIN', timezone: 'Mars/Olympus' });
    assert.ok((await validationErrors(c)).timezone);
  });

  it('defaults to Asia/Kolkata', () => {
    assert.equal(new Campus({ name: 'Main', code: 'MAIN' }).timezone, 'Asia/Kolkata');
  });
});

describe('Media model', () => {
  const base = { originalName: 'poster.png', storedName: `${'a'.repeat(32)}.png`, checksumSha256: 'b'.repeat(64), storage: { key: 'uploads/x' }, uploadedBy: id() };

  it('rejects executable mime types', async () => {
    const m = new Media({ ...base, mimeType: 'application/x-msdownload', kind: 'image', sizeBytes: 100 });
    assert.ok((await validationErrors(m)).mimeType);
  });

  it('rejects oversize images', async () => {
    const m = new Media({ ...base, mimeType: 'image/png', kind: 'image', sizeBytes: 50 * 1024 * 1024 });
    assert.ok((await validationErrors(m)).sizeBytes);
  });

  it('rejects mismatched kind and mime type', async () => {
    const m = new Media({ ...base, mimeType: 'video/mp4', kind: 'image', sizeBytes: 100 });
    assert.ok((await validationErrors(m)).kind);
  });
});

describe('Schedule model', () => {
  const base = { announcement: id(), screens: [id()], createdBy: id(), startTime: '09:00', endTime: '17:00' };

  it('rejects endDate before startDate', async () => {
    const s = new Schedule({ ...base, startDate: '2026-12-10', endDate: '2026-12-01' });
    assert.ok((await validationErrors(s)).endDate);
  });

  it('requires weekdays for weekly recurrence', async () => {
    const s = new Schedule({ ...base, startDate: '2026-12-01', endDate: '2026-12-31', recurrence: { type: 'weekly', daysOfWeek: [] } });
    assert.ok((await validationErrors(s))['recurrence.daysOfWeek']);
  });

  it('requires at least one screen', async () => {
    const s = new Schedule({ ...base, screens: [], startDate: '2026-12-01', endDate: '2026-12-01' });
    assert.ok((await validationErrors(s)).screens);
  });
});
