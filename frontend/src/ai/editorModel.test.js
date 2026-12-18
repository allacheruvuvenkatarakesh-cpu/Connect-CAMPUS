import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOTH_SEPARATOR, composeDisplayText, composeTitleDescription, fromSavedAnnouncement, mapServerField, screensForDepartment, toAnnouncementBody, validateEditor } from './editorModel.js';

// Phase 7 — the AI editor turns reviewed text into a NORMAL announcement body.
const en = { title: 'Internal Examination', description: 'CSE II year exam tomorrow.', displayText: 'CSE II: exam tomorrow' };
const te = { title: 'అంతర్గత పరీక్ష', description: 'రేపు CSE II పరీక్ష.', displayText: 'CSE II: రేపు పరీక్ష' };
const base = {
  versions: { en, te },
  primaryLanguage: 'both',
  category: 'examination',
  priority: 'high',
  displayType: 'scrolling_text',
  targetScreens: ['s1'],
  startAt: '2026-12-17T09:00',
  endAt: '2026-12-17T17:00',
  textColor: '#FFD400',
  backgroundColor: '#000000',
  fontSizePx: 40,
  durationSeconds: 30,
  scrollSpeed: 5,
  originalText: 'Tomorrow CSE second-year students have an internal exam',
  generatedByAI: true,
  reviewConfirmed: false,
  generation: { provider: 'openai', model: 'gpt-4o-mini', promptVersion: 'p7', warnings: ['w'], missingInformation: ['What time?'] },
  generationSaved: false,
  inputMode: 'voice',
  inputLanguage: 'en',
};

describe('composition', () => {
  it('LED text: one language, or both joined', () => {
    assert.equal(composeDisplayText({ en, te }, 'en'), en.displayText);
    assert.equal(composeDisplayText({ en, te }, 'te'), te.displayText);
    assert.equal(composeDisplayText({ en, te }, 'both'), `${en.displayText}${BOTH_SEPARATOR}${te.displayText}`);
  });

  it('title from the primary language; description holds both when bilingual', () => {
    assert.deepEqual(composeTitleDescription({ en, te }, 'te'), { title: te.title, description: te.description });
    assert.equal(composeTitleDescription({ en, te }, 'both').description, `${en.description}\n\n${te.description}`);
  });
});

describe('6–8. drafts and submission', () => {
  it('builds a normal announcement body with the AI fields', () => {
    const b = toAnnouncementBody(base);
    assert.equal(b.title, en.title);
    assert.equal(b.priority, 'high');
    assert.equal(b.generatedByAI, true);
    assert.equal(b.aiReviewConfirmed, false);
    assert.equal(b.languageVersions.te.title, te.title);
    assert.equal(b.aiGeneration.inputMode, 'voice');
    assert.ok(!('status' in b), 'the editor never sets a status');
  });

  it('metadata is sent only for a new generation; empty language versions are null', () => {
    const b = toAnnouncementBody({ ...base, generationSaved: true, primaryLanguage: 'en', versions: { en, te: { title: '', description: '', displayText: ' ' } } });
    assert.equal(b.aiGeneration, undefined);
    assert.equal(b.languageVersions.te, null);
  });

  it('manual announcements carry no AI flag', () => {
    const b = toAnnouncementBody({ ...base, generatedByAI: false });
    assert.equal(b.generatedByAI, undefined);
    assert.equal(b.aiReviewConfirmed, undefined);
  });

  it('submission requires screens, dates and the human review', () => {
    const e = validateEditor({ ...base, targetScreens: [] }, { forSubmit: true, nowInput: '2026-12-16T10:00' });
    assert.ok(e.targetScreens);
    assert.ok(e.review);
    assert.deepEqual(validateEditor({ ...base, reviewConfirmed: true }, { forSubmit: true, nowInput: '2026-12-16T10:00' }), {});
    assert.deepEqual(validateEditor(base, { forSubmit: false }), {}, 'a draft can be saved before review');
  });

  it('checks each shown language and the combined LED length', () => {
    const e = validateEditor({ ...base, versions: { en, te: { ...te, title: '', displayText: 'x'.repeat(990) } } }, { forSubmit: false });
    assert.ok(e['te.title']);
    assert.match(e.displayText, /combined/);
  });
});

describe('edit mode and helpers', () => {
  it('restores both versions and the review state', () => {
    const s = fromSavedAnnouncement({
      title: en.title,
      primaryLanguage: 'both',
      generatedByAI: true,
      originalText: 'orig',
      languageVersions: { en: { ...en, text: en.displayText }, te: { ...te, text: te.displayText } },
      aiGenerationMetadata: { provider: 'openai', humanVerifiedAt: '2026-12-16T00:00:00Z', inputMode: 'voice' },
    });
    assert.equal(s.versions.te.displayText, te.displayText);
    assert.equal(s.reviewConfirmed, true);
    assert.equal(s.inputMode, 'voice');
    assert.equal(s.generationSaved, true);
  });

  it('a pre-Phase-7 announcement opens with its single text', () => {
    const s = fromSavedAnnouncement({ title: 'Old', description: 'd', content: { text: 'old text' } });
    assert.equal(s.versions.en.displayText, 'old text');
    assert.equal(s.generatedByAI, false);
  });

  it('department selection picks that department’s screens', () => {
    const screens = [{ _id: 'a', departments: [{ _id: 'cse' }] }, { _id: 'b', departments: [{ _id: 'ece' }] }, { _id: 'c', departments: ['cse'] }];
    assert.deepEqual(screensForDepartment(screens, 'cse'), ['a', 'c']);
    assert.deepEqual(screensForDepartment(screens, ''), []);
  });

  it('maps server field errors', () => {
    assert.equal(mapServerField('languageVersions.te.title'), 'te.title');
    assert.equal(mapServerField('aiReview'), 'review');
    assert.equal(mapServerField('content.text'), 'displayText');
  });
});
