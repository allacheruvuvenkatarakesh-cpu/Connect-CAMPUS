/**
 * MOCK ERP sample data (Phase 8). Used by:
 *   - connections in "mock" mode (no network at all), and
 *   - scripts/mock-erp-server.js (a local REST server, to try the real REST client).
 *
 * This is NOT data from any real college ERP, and it does not imitate any vendor's API.
 * Dates are relative to "today" so the samples always look current. A few items are
 * deliberately broken (and one is duplicated) to show validation and duplicate handling.
 */

const pad = (n) => String(n).padStart(2, '0');
/** College-date string `days` from `now`, in DD-MM-YYYY (day-first, a common ERP format). */
function dayFirst(now, days) {
  const d = new Date(now.getTime() + days * 86400e3);
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}
function iso(now, days) {
  const d = new Date(now.getTime() + days * 86400e3);
  return d.toISOString().slice(0, 10);
}

export const MOCK_PATHS = {
  exam: '/api/v1/exams',
  calendar: '/api/v1/academic-calendar',
  holiday: '/api/v1/holidays',
  placement: '/api/v1/placements',
  department: '/api/v1/departments',
  event: '/api/v1/events',
  announcement: '/api/v1/notices',
};

/** Sample items per type, in OUR field names (the mock needs no field mapping). */
export function mockItems(type, now = new Date()) {
  switch (type) {
    case 'exam':
      return [
        { externalId: 'EXM-2026-CSE-201', subject: 'Data Structures', courseCode: 'CS201', examType: 'Internal Examination', department: 'CSE', semester: 'III', date: dayFirst(now, 3), startTime: '10:00', endTime: '12:00', venue: 'Block A, Room 101' },
        { externalId: 'EXM-2026-ECE-305', subject: 'Signals and Systems', courseCode: 'EC305', examType: 'Internal Examination', department: 'ECE', semester: 'V', date: dayFirst(now, 4), startTime: '2:00 PM', endTime: '4:00 PM' },
        // deliberately invalid: impossible date
        { externalId: 'EXM-2026-ME-110', subject: 'Engineering Drawing', department: 'ME', date: '31-02-2027' },
      ];
    case 'calendar':
      return [
        { externalId: 'CAL-2026-SEM-END', title: 'Last instruction day of the odd semester', startDate: iso(now, 20), category: 'Academic' },
        { externalId: 'CAL-2027-SEM-START', title: 'Even semester classes begin', startDate: iso(now, 35), category: 'Academic' },
      ];
    case 'holiday':
      return [
        { externalId: 'HOL-2026-PONGAL', name: 'Sankranti / Pongal', date: iso(now, 25), endDate: iso(now, 27) },
        { externalId: 'HOL-2027-REPUBLIC', name: 'Republic Day', date: iso(now, 38) },
        // deliberate duplicate of the first holiday (same externalId) — imported once
        { externalId: 'HOL-2026-PONGAL', name: 'Sankranti / Pongal', date: iso(now, 25), endDate: iso(now, 27) },
      ];
    case 'placement':
      return [
        { externalId: 'PLC-2026-014', company: 'Example Infotech Pvt Ltd', role: 'Graduate Engineer Trainee', driveDate: iso(now, 10), registrationDeadline: iso(now, 6), eligibleDepartments: ['CSE', 'ECE'], eligibility: 'Final-year B.Tech, 60% aggregate, no active backlogs.', venue: 'Seminar Hall 2' },
        // deliberately invalid: deadline after the drive
        { externalId: 'PLC-2026-015', company: 'Sample Analytics', driveDate: iso(now, 12), registrationDeadline: iso(now, 14) },
      ];
    case 'department':
      return [
        { externalId: 'DEPT-CSE', code: 'CSE', name: 'Computer Science and Engineering', hod: 'Dr. A. Rao' },
        { externalId: 'DEPT-ECE', code: 'ECE', name: 'Electronics and Communication Engineering' },
        { externalId: 'DEPT-CIVIL', code: 'CIVIL', name: 'Civil Engineering' },
      ];
    case 'event':
      return [
        { externalId: 'EVT-2026-TECHFEST', title: 'Annual Technical Symposium', date: iso(now, 15), endDate: iso(now, 16), startTime: '09:30', venue: 'Main Auditorium', organizer: 'CSE Association', description: 'Paper presentations, project expo and coding contest.' },
        { externalId: 'EVT-2026-BLOOD', title: 'Blood Donation Camp', date: iso(now, 8), startTime: '9:00 AM', endTime: '1:00 PM', organizer: 'NSS Unit' },
      ];
    case 'announcement':
      return [
        { externalId: 'NTC-2026-118', title: 'Semester fee payment reminder', body: 'Students must pay the semester fee through the college portal before the due date shown there.', audience: 'students', validUntil: iso(now, 14) },
        { externalId: 'NTC-2026-119', title: 'Faculty development programme', body: 'Faculty members of ECE are invited to the FDP on signal processing tools.', audience: 'faculty', department: 'ECE', validFrom: iso(now, 1), validUntil: iso(now, 9) },
        // deliberately incomplete: no audience
        { externalId: 'NTC-2026-120', title: 'Library timings', body: 'The library will work extended hours.' },
      ];
    default:
      return [];
  }
}

/** Shape a mock HTTP response like a typical paginated REST API: { data: [...], meta }. */
export function mockResponse(type, now = new Date()) {
  const data = mockItems(type, now);
  return { data, meta: { count: data.length, source: 'CampusConnect MOCK ERP (sample data)' } };
}
