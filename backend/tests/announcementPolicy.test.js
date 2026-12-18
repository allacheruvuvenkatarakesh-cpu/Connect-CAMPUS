// Exhaustive unit tests of announcement creation and permission rules — no database needed.
// These run the exact functions the API uses (src/services/announcementPolicy.js).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ANNOUNCEMENT_STATUS_VALUES, ROLE_VALUES } from '../src/config/constants.js';
import { PERMISSIONS, effectivePermissionsFor, hasUserPermission } from '../src/config/permissions.js';
import {
  approvalDenial,
  assertCategoryAllowed,
  basicSubmissionProblems,
  canView,
  changeDenial,
  computeActions,
  normaliseAnimation,
  publishDenial,
  unassignableScreens,
  visibilityFilter,
} from '../src/services/announcementPolicy.js';

const ME = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const CSE = 'cccccccccccccccccccccccc';
const ECE = 'dddddddddddddddddddddddd';
const user = (role, extra = {}) => ({ id: ME, role, ...extra });
const ann = (status, { mine = true, isEmergency = false, ...extra } = {}) => ({ status, createdBy: mine ? ME : OTHER, isEmergency, ...extra });

/** Minimal evaluator for the filter shapes visibilityFilter() returns. */
function matches(filter, doc) {
  if (filter._id === null) return false;
  if (!filter.$or) return true;
  return filter.$or.some((c) => {
    if (c.createdBy) return String(doc.createdBy) === String(c.createdBy);
    if (c.department) return Boolean(doc.department) && String(doc.department) === String(c.department);
    if (c.status?.$in) return c.status.$in.includes(doc.status);
    if (c.audience?.$ne && doc.audience === c.audience.$ne) return false;
    return doc.status === c.status;
  });
}

// ------------------------------------------------------------------ creation
describe('who can create which announcements', () => {
  const expected = {
    super_admin: { normal: 'ok', emergency: 'ok' },
    principal: { normal: 'FORBIDDEN', emergency: 'ok' },
    staff: { normal: 'ok', emergency: 'EMERGENCY_NOT_ALLOWED' },
    led_operator: { normal: 'FORBIDDEN', emergency: 'EMERGENCY_NOT_ALLOWED' },
    viewer: { normal: 'FORBIDDEN', emergency: 'EMERGENCY_NOT_ALLOWED' },
    student: { normal: 'FORBIDDEN', emergency: 'EMERGENCY_NOT_ALLOWED' },
    hod: { normal: 'ok', emergency: 'EMERGENCY_NOT_ALLOWED' },
  };
  for (const role of ROLE_VALUES) {
    for (const [kind, category] of [['normal', 'examination'], ['emergency', 'emergency']]) {
      it(`${role} → ${kind}: ${expected[role][kind]}`, () => {
        const want = expected[role][kind];
        if (want === 'ok') assert.doesNotThrow(() => assertCategoryAllowed(user(role), category));
        else assert.throws(() => assertCategoryAllowed(user(role), category), (e) => e.statusCode === 403 && e.code === want);
      });
    }
  }
});

// ------------------------------------------------------------------ visibility
describe('who can see what (detail view and list filter agree)', () => {
  const expectVisible = (role, status, mine) => {
    switch (role) {
      case 'super_admin':
      case 'principal':
        return true;
      case 'staff':
      case 'hod': // documents here have no department; department rules are tested below
        return mine || status === 'published';
      case 'led_operator':
        return ['approved', 'scheduled', 'published'].includes(status);
      case 'viewer':
      case 'student':
        return status === 'published';
      default:
        return false;
    }
  };
  for (const role of ROLE_VALUES) {
    it(`${role}: visibility across all statuses, own and others'`, () => {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        for (const mine of [true, false]) {
          const doc = ann(status, { mine });
          const want = expectVisible(role, status, mine);
          assert.equal(canView(user(role), doc), want, `canView ${role} ${status} mine=${mine}`);
          assert.equal(matches(visibilityFilter(user(role)), doc), want, `filter ${role} ${status} mine=${mine}`);
        }
      }
    });
  }

  it('Phase 10: students never see audience "staff"; others do', () => {
    for (const audience of ['all', 'students', 'staff']) {
      const doc = ann('published', { mine: false, audience });
      const want = audience !== 'staff';
      assert.equal(canView(user('student'), doc), want, `student canView ${audience}`);
      assert.equal(matches(visibilityFilter(user('student')), doc), want, `student filter ${audience}`);
      assert.equal(canView(user('viewer'), doc), true);
      assert.equal(canView(user('staff'), doc), true);
    }
  });

  it('Phase 10: HOD sees every status of their own department, nothing extra of others', () => {
    const hod = user('hod', { department: CSE });
    for (const status of ANNOUNCEMENT_STATUS_VALUES) {
      const own = ann(status, { mine: false, department: CSE });
      const other = ann(status, { mine: false, department: ECE });
      assert.equal(canView(hod, own), true, `own dept ${status}`);
      assert.equal(matches(visibilityFilter(hod), own), true, `filter own dept ${status}`);
      assert.equal(canView(hod, other), status === 'published', `other dept ${status}`);
      assert.equal(matches(visibilityFilter(hod), other), status === 'published', `filter other dept ${status}`);
    }
    // An HOD without a department gets no department clause.
    assert.equal(canView(user('hod'), ann('pending', { mine: false, department: CSE })), false);
    // HOD review is read-only: no approve, no edit of others' items.
    const pending = { ...ann('pending', { mine: false, department: CSE }), endAt: new Date(Date.now() + 864e5) };
    assert.equal(computeActions(hod, pending).canApprove, false);
    assert.equal(computeActions(hod, { ...pending, status: 'draft' }).canEdit, false);
  });

  it('unknown roles see nothing', () => {
    assert.deepEqual(visibilityFilter(user('hacker')), { _id: null });
    assert.equal(canView(user('hacker'), ann('published')), false);
  });
});

// ------------------------------------------------------------------ edit / delete / submit
describe('who can edit, delete and submit', () => {
  const editable = ['draft', 'rejected'];
  const mayChange = (role, mine) => role === 'super_admin' || (['staff', 'hod'].includes(role) && mine);

  for (const role of ROLE_VALUES) {
    it(`${role}: edit/delete/submit only own drafts (Super Admin: any draft)`, () => {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        for (const mine of [true, false]) {
          const a = computeActions(user(role), ann(status, { mine }));
          const want = editable.includes(status) && mayChange(role, mine);
          assert.equal(a.canEdit, want, `canEdit ${role} ${status} mine=${mine}`);
          assert.equal(a.canDelete, want, `canDelete ${role} ${status} mine=${mine}`);
          assert.equal(a.canSubmit, want, `canSubmit ${role} ${status} mine=${mine}`);
          assert.equal(a.isOwner, mine);
        }
      }
    });
  }

  it('emergency drafts: Principal (owner) may change them; staff may not', () => {
    assert.equal(computeActions(user('principal'), ann('draft', { isEmergency: true })).canEdit, true);
    assert.equal(computeActions(user('principal'), ann('draft', { isEmergency: true })).canSubmit, true);
    assert.equal(computeActions(user('principal'), ann('draft', { mine: false, isEmergency: true })).canEdit, false);
    assert.equal(computeActions(user('staff'), ann('draft', { isEmergency: true })).canEdit, false);
  });

  it('approve flag: pending + Principal, or Super Admin only when explicitly authorised', () => {
    for (const role of ROLE_VALUES) {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        const doc = { ...ann(status, { mine: false }), endAt: new Date(Date.now() + 864e5) };
        const want = status === 'pending' && role === 'principal';
        assert.equal(computeActions(user(role), doc).canApprove, want, `${role} ${status}`);
        const authorisedAdmin = user('super_admin', { canApproveAnnouncements: true });
        assert.equal(computeActions(authorisedAdmin, doc).canApprove, status === 'pending', `authorised admin ${status}`);
      }
    }
  });

  it('publish flag: approved/scheduled/published WITH a recorded approval + LED Operator or Super Admin', () => {
    for (const role of ROLE_VALUES) {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        const approved = { ...ann(status, { mine: false }), approvedAt: new Date(), approvedBy: OTHER, endAt: new Date(Date.now() + 864e5) };
        const want = ['approved', 'scheduled', 'published'].includes(status) && ['led_operator', 'super_admin'].includes(role);
        assert.equal(computeActions(user(role), approved).canPublish, want, `${role} ${status}`);
        // Without a recorded approval nothing is publishable, whatever the status says.
        assert.equal(computeActions(user(role), ann(status, { mine: false })).canPublish, false, `${role} ${status} unapproved`);
      }
    }
  });
});

describe('error returned when a change is refused', () => {
  const code = (role, status, mine, action = 'edit') => {
    const err = changeDenial(user(role), ann(status, { mine }), action);
    return err ? `${err.statusCode} ${err.code}` : 'allowed';
  };

  it('owner staff: drafts allowed, submitted items locked (409)', () => {
    assert.equal(code('staff', 'draft', true), 'allowed');
    assert.equal(code('staff', 'rejected', true), 'allowed');
    assert.equal(code('staff', 'pending', true), '409 NOT_EDITABLE');
    assert.equal(code('staff', 'published', true, 'delete'), '409 NOT_EDITABLE');
  });

  it("another staff member's draft is invisible (404), not just forbidden", () => {
    assert.equal(code('staff', 'draft', false), '404 NOT_FOUND');
    assert.equal(code('staff', 'draft', false, 'delete'), '404 NOT_FOUND');
    assert.equal(code('staff', 'draft', false, 'submit'), '404 NOT_FOUND');
  });

  it('principal can see staff drafts but not change them (403 NOT_OWNER)', () => {
    assert.equal(code('principal', 'draft', false), '403 NOT_OWNER');
    assert.equal(code('principal', 'draft', false, 'delete'), '403 NOT_OWNER');
  });

  it('operator and viewer cannot change anything', () => {
    assert.equal(code('led_operator', 'draft', false), '404 NOT_FOUND');
    assert.equal(code('led_operator', 'approved', false), '409 NOT_EDITABLE');
    assert.equal(code('viewer', 'draft', false), '404 NOT_FOUND');
    assert.equal(code('viewer', 'published', false), '409 NOT_EDITABLE');
  });

  it('super admin may change any draft but not submitted items', () => {
    assert.equal(code('super_admin', 'draft', false), 'allowed');
    assert.equal(code('super_admin', 'pending', false), '409 NOT_EDITABLE');
  });

  it('missing announcement → 404', () => {
    assert.equal(changeDenial(user('staff'), null, 'edit').statusCode, 404);
  });
});

// ------------------------------------------------------------------ screens
describe('screen targeting rules', () => {
  const screens = [
    { name: 'CSE LED', departments: [CSE] },
    { name: 'ECE LED', departments: [ECE] },
    { name: 'Auditorium', departments: [CSE, ECE] },
    { name: 'Main Gate', departments: [] },
  ];
  const names = (list) => list.map((s) => s.name).sort();

  it('staff may target only screens assigned to their department', () => {
    assert.deepEqual(names(unassignableScreens(user('staff', { department: CSE }), screens)), ['ECE LED', 'Main Gate']);
    assert.deepEqual(names(unassignableScreens(user('staff', { department: ECE }), screens)), ['CSE LED', 'Main Gate']);
  });

  it('staff without a department may target nothing', () => {
    assert.equal(unassignableScreens(user('staff'), screens).length, 4);
  });

  it('Principal and Super Admin may target every screen', () => {
    assert.deepEqual(unassignableScreens(user('principal'), screens), []);
    assert.deepEqual(unassignableScreens(user('super_admin'), screens), []);
  });
});

// ------------------------------------------------------------------ submission & display
describe('submission requirements', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  const complete = {
    content: { text: 'Exams Monday' },
    targetScreens: [CSE],
    startAt: new Date('2026-12-07T03:30:00Z'),
    endAt: new Date('2026-12-08T12:00:00Z'),
  };
  const fields = (a) => basicSubmissionProblems(a, now).map((p) => p.field);

  it('a complete announcement has no problems', () => {
    assert.deepEqual(basicSubmissionProblems(complete, now), []);
  });

  it('requires message, screens, start and end', () => {
    assert.deepEqual(fields({}).sort(), ['content.text', 'endAt', 'startAt', 'targetScreens']);
  });

  it('rejects an end time in the past, before the start, or more than 366 days later', () => {
    assert.ok(fields({ ...complete, startAt: new Date('2026-12-01'), endAt: new Date('2026-12-05') }).includes('endAt'));
    assert.ok(fields({ ...complete, endAt: complete.startAt }).includes('endAt'));
    assert.ok(fields({ ...complete, endAt: new Date('2028-01-01') }).includes('endAt'));
  });
});

describe('display animation follows the display type', () => {
  it('scrolling text always scrolls; static text never does', () => {
    assert.equal(normaliseAnimation('scrolling_text', undefined), 'scroll_left');
    assert.equal(normaliseAnimation('scrolling_text', 'fade'), 'scroll_left');
    assert.equal(normaliseAnimation('scrolling_text', 'scroll_right'), 'scroll_right');
    assert.equal(normaliseAnimation('static_text', 'scroll_left'), 'none');
    assert.equal(normaliseAnimation('static_text', undefined), 'none');
    assert.equal(normaliseAnimation('static_text', 'blink'), 'blink');
  });
});

// ------------------------------------------------------------------ Phase 4: approval
describe('Phase 4: who may approve or reject', () => {
  const pending = (over = {}) => ({ status: 'pending', createdBy: OTHER, isEmergency: false, endAt: new Date(Date.now() + 864e5), ...over });
  const code = (u, a) => {
    const err = approvalDenial(u, a);
    return err ? `${err.statusCode} ${err.code}` : 'allowed';
  };

  it('Principal may approve pending announcements of others', () => {
    assert.equal(code(user('principal'), pending()), 'allowed');
  });

  it('staff, operator and viewer can never approve (even their own)', () => {
    for (const role of ['staff', 'led_operator', 'viewer']) {
      assert.equal(code(user(role), pending()), '403 NOT_AUTHORIZED_APPROVER', role);
      assert.equal(code(user(role), pending({ createdBy: ME })), '403 NOT_AUTHORIZED_APPROVER', `${role} own`);
    }
  });

  it('Super Admin needs explicit authorisation', () => {
    assert.equal(code(user('super_admin'), pending()), '403 NOT_AUTHORIZED_APPROVER');
    assert.equal(code(user('super_admin', { canApproveAnnouncements: false }), pending()), '403 NOT_AUTHORIZED_APPROVER');
    assert.equal(code(user('super_admin', { canApproveAnnouncements: true }), pending()), 'allowed');
  });

  it('nobody approves their own announcement (four-eyes rule)', () => {
    assert.equal(code(user('principal'), pending({ createdBy: ME })), '403 SELF_APPROVAL_FORBIDDEN');
    assert.equal(code(user('super_admin', { canApproveAnnouncements: true }), pending({ createdBy: ME })), '403 SELF_APPROVAL_FORBIDDEN');
  });

  it("…except a Principal authorising their own EMERGENCY alert", () => {
    assert.equal(code(user('principal'), pending({ createdBy: ME, isEmergency: true })), 'allowed');
    assert.equal(
      code(user('super_admin', { canApproveAnnouncements: true }), pending({ createdBy: ME, isEmergency: true })),
      '403 SELF_APPROVAL_FORBIDDEN',
    );
  });

  it('only PENDING announcements can be reviewed', () => {
    for (const status of ANNOUNCEMENT_STATUS_VALUES.filter((x) => x !== 'pending')) {
      assert.equal(code(user('principal'), pending({ status })), '409 NOT_PENDING', status);
    }
  });

  it('expired display windows cannot be approved', () => {
    assert.equal(code(user('principal'), pending({ endAt: new Date(Date.now() - 1000) })), '409 EXPIRED');
  });

  it('missing announcement → 404 (after the role check)', () => {
    assert.equal(code(user('principal'), null), '404 NOT_FOUND');
    assert.equal(code(user('staff'), null), '403 NOT_AUTHORIZED_APPROVER');
  });

  it('effective permissions hide approval powers from unauthorised Super Admins', () => {
    const plain = effectivePermissionsFor(user('super_admin'));
    assert.ok(!plain.includes(PERMISSIONS.ANN_APPROVE) && !plain.includes(PERMISSIONS.EMERGENCY_AUTHORIZE));
    assert.ok(plain.includes(PERMISSIONS.USERS_MANAGE)); // everything else intact
    const authorised = effectivePermissionsFor(user('super_admin', { canApproveAnnouncements: true }));
    assert.ok(authorised.includes(PERMISSIONS.ANN_APPROVE));
    // The flag means nothing for other roles
    assert.equal(hasUserPermission(user('staff', { canApproveAnnouncements: true }), PERMISSIONS.ANN_APPROVE), false);
    assert.equal(hasUserPermission(user('principal'), PERMISSIONS.ANN_APPROVE), true);
  });
});

describe('Phase 4: who may publish what (enforced now, endpoint in Phase 5)', () => {
  const approvedAnn = (over = {}) => ({
    status: 'approved', createdBy: OTHER, approvedAt: new Date(), approvedBy: OTHER, endAt: new Date(Date.now() + 864e5), ...over,
  });
  const code = (u, a) => {
    const err = publishDenial(u, a);
    return err ? `${err.statusCode} ${err.code}` : 'allowed';
  };

  it('LED operator publishes approved content', () => {
    assert.equal(code(user('led_operator'), approvedAnn()), 'allowed');
  });

  it('operator cannot publish REJECTED content', () => {
    assert.equal(code(user('led_operator'), approvedAnn({ status: 'rejected', approvedAt: null, approvedBy: null })), '409 REJECTED_NOT_PUBLISHABLE');
    // even if stale approval fields were somehow present
    assert.equal(code(user('led_operator'), approvedAnn({ status: 'rejected' })), '409 REJECTED_NOT_PUBLISHABLE');
  });

  it('operator cannot publish drafts, pending or unapproved content', () => {
    for (const status of ['draft', 'pending']) assert.equal(code(user('led_operator'), approvedAnn({ status })), '409 NOT_APPROVED', status);
    assert.equal(code(user('led_operator'), approvedAnn({ approvedAt: null })), '409 NOT_APPROVED');
  });

  it('operator cannot publish expired content', () => {
    assert.equal(code(user('led_operator'), approvedAnn({ endAt: new Date(Date.now() - 1000) })), '409 EXPIRED');
    assert.equal(code(user('led_operator'), approvedAnn({ status: 'expired' })), '409 NOT_APPROVED');
  });

  it('only LED operators (and Super Admin) may publish at all', () => {
    for (const role of ['principal', 'staff', 'viewer']) assert.equal(code(user(role), approvedAnn()), '403 FORBIDDEN', role);
    assert.equal(code(user('super_admin'), approvedAnn()), 'allowed');
  });
});
