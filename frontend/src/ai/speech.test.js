import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { appendTranscript, chooseMode, detectSpeechSupport, finalTranscript, interimTranscript, pickRecorderMime, speechErrorMessage, speechLocale, unsupportedReason } from './speech.js';

// Phase 7 — voice input decisions (run with `npm test` in frontend/; no browser needed).
function FakeRecognition() {}
const chromeLike = { isSecureContext: true, webkitSpeechRecognition: FakeRecognition, MediaRecorder: function MR() {}, navigator: { mediaDevices: { getUserMedia() {} } } };
const firefoxLike = { isSecureContext: true, MediaRecorder: function MR() {}, navigator: { mediaDevices: { getUserMedia() {} } } };

describe('1–2. English and Telugu voice input', () => {
  it('uses Indian English and Telugu locales', () => {
    assert.equal(speechLocale('en'), 'en-IN');
    assert.equal(speechLocale('te'), 'te-IN');
    assert.equal(speechLocale('xx'), 'en-IN');
  });

  it('Chrome/Edge: browser recognition; the user may switch to server recognition', () => {
    const s = detectSpeechSupport(chromeLike);
    assert.equal(s.browser, true);
    assert.equal(chooseMode(s, { serverTranscription: true }), 'browser');
    assert.equal(chooseMode(s, { serverTranscription: true, preferServer: true }), 'server');
  });

  it('Firefox: server recognition when enabled, otherwise a clear message', () => {
    const s = detectSpeechSupport(firefoxLike);
    assert.equal(s.browser, false);
    assert.equal(chooseMode(s, { serverTranscription: true }), 'server');
    assert.equal(chooseMode(s, { serverTranscription: false }), 'none');
    assert.match(unsupportedReason(s, false), /type the text/);
    assert.equal(unsupportedReason(s, true), null);
  });

  it('an insecure page (plain http on a LAN address) cannot use the microphone', () => {
    const s = detectSpeechSupport({ ...chromeLike, isSecureContext: false });
    assert.equal(chooseMode(s, { serverTranscription: true }), 'none');
    assert.match(unsupportedReason(s, true), /secure page/);
  });

  it('explains permission and device errors in plain words', () => {
    assert.match(speechErrorMessage('not-allowed'), /permission/i);
    assert.match(speechErrorMessage('NotFoundError'), /No microphone/);
    assert.match(speechErrorMessage('language-not-supported'), /server recognition/);
    assert.match(speechErrorMessage('???'), /try again/);
  });
});

describe('recognised text becomes editable text', () => {
  const results = [
    Object.assign([{ transcript: 'Tomorrow CSE second-year students' }], { isFinal: true }),
    Object.assign([{ transcript: 'have an internal examination' }], { isFinal: true }),
    Object.assign([{ transcript: 'in the' }], { isFinal: false }),
  ];
  it('joins final results and keeps interim text separate', () => {
    assert.equal(finalTranscript(results), 'Tomorrow CSE second-year students have an internal examination');
    assert.equal(interimTranscript(results), 'in the');
  });

  it('appends to what the user already typed', () => {
    assert.equal(appendTranscript('Notice:', 'exam tomorrow'), 'Notice: exam tomorrow');
    assert.equal(appendTranscript('', ' రేపు పరీక్ష '), 'రేపు పరీక్ష');
    assert.equal(appendTranscript('text', ''), 'text');
  });

  it('chooses a recording format the browser supports', () => {
    assert.equal(pickRecorderMime({ isTypeSupported: (m) => m === 'audio/mp4' }), 'audio/mp4');
    assert.equal(pickRecorderMime({ isTypeSupported: (m) => m.startsWith('audio/webm') }), 'audio/webm;codecs=opus');
    assert.equal(pickRecorderMime(undefined), '');
  });
});
