// Phase 11: React component tests (Vitest + Testing Library, jsdom).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from './auth/AuthContext.js';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';
import { translate } from './mobile/i18n.js';
import { MobileContext } from './mobile/MobileContext.js';
import { AnnouncementCard, EmergencyLive, EmergencyUnknown, Switch } from './mobile/ui.jsx';
import LoginPage from './pages/LoginPage.jsx';

afterEach(cleanup);

const mobile = (lang = 'en') => ({ lang, t: (k, v) => translate(lang, k, v) });
const withMobile = (ui, lang) => (
  <MobileContext.Provider value={mobile(lang)}>
    <MemoryRouter>{ui}</MemoryRouter>
  </MobileContext.Provider>
);
const auth = (over = {}) => ({ status: 'authenticated', user: { name: 'Asha', permissions: [] }, sessionMessage: '', login: vi.fn(), can: (p) => (over.perms || []).includes(p), ...over });

const item = (o = {}) => ({ _id: 'a1', title: 'Exam timetable', summary: 'From 5 January', category: 'examination', priority: 'normal', isEmergency: false, isRead: false, isSaved: false, publishedAt: '2026-12-18T04:30:00Z', ...o });

describe('AnnouncementCard', () => {
  it('shows title, category and an unread marker, and links to the details', () => {
    render(withMobile(<AnnouncementCard item={item()} />));
    expect(screen.getByText('Exam timetable')).toBeTruthy();
    expect(screen.getByText('Exams')).toBeTruthy();
    expect(screen.getByLabelText('New')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/m/announcements/a1');
  });
  it('a saved copy of an emergency notice says it is NOT a live alert', () => {
    render(withMobile(<AnnouncementCard item={item({ category: 'emergency', isEmergency: true })} fromCache />));
    expect(screen.getByText(/not a live alert/)).toBeTruthy();
  });
  it('a live emergency has no "saved copy" warning', () => {
    render(withMobile(<AnnouncementCard item={item({ category: 'emergency', isEmergency: true })} />));
    expect(screen.queryByText(/not a live alert/)).toBeNull();
  });
  it('uses the Telugu version when the language is Telugu', () => {
    render(withMobile(<AnnouncementCard item={item({ te: { title: 'పరీక్షల టైమ్‌టేబుల్', summary: 'జనవరి 5 నుండి' } })} />, 'te'));
    expect(screen.getByText('పరీక్షల టైమ్‌టేబుల్')).toBeTruthy();
  });
  it('the save button reports its state and calls back', () => {
    const onToggleSave = vi.fn();
    render(withMobile(<AnnouncementCard item={item({ isSaved: true })} onToggleSave={onToggleSave} />));
    const btn = screen.getByRole('button', { name: 'Saved' });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(btn);
    expect(onToggleSave).toHaveBeenCalledWith(expect.objectContaining({ _id: 'a1' }));
  });
});

describe('Emergency components', () => {
  it('live alerts are announced assertively with their check time', () => {
    const { container } = render(withMobile(<EmergencyLive alerts={[{ _id: 'e1', title: 'Evacuate Block A', message: 'Use the east stairs', severity: 'high', endAt: '2026-12-18T11:00:00Z' }]} servedAt="2026-12-18T10:30:00Z" />));
    expect(screen.getByText('Evacuate Block A')).toBeTruthy();
    expect(screen.getByText(/EMERGENCY — LIVE/)).toBeTruthy();
    expect(container.querySelector('[aria-live="assertive"]')).toBeTruthy();
  });
  it('offline notice never shows an alert', () => {
    render(withMobile(<EmergencyUnknown />));
    expect(screen.getByRole('status').textContent).toMatch(/cannot be checked while offline/);
  });
});

describe('Switch', () => {
  it('is an accessible switch that can be locked', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch label="Exams" checked={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Exams' });
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(<Switch label="Emergency alerts" checked disabled onChange={onChange} />);
    expect(screen.getByRole('switch', { name: 'Emergency alerts' }).disabled).toBe(true);
  });
});

describe('ProtectedRoute (UI side of RBAC; the API checks again)', () => {
  const app = (value, el) => (
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/secret']}>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/profile" element={<p>profile page</p>} />
          <Route path="/secret" element={el} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
  it('signed-out users go to the login page', () => {
    render(app(auth({ status: 'anonymous', user: null }), <ProtectedRoute><p>secret</p></ProtectedRoute>));
    expect(screen.getByText('login page')).toBeTruthy();
  });
  it('a missing permission shows the access-denied page, not the content', () => {
    render(app(auth({ perms: ['announcements:read_published'] }), <ProtectedRoute permission="announcements:approve"><p>secret</p></ProtectedRoute>));
    expect(screen.queryByText('secret')).toBeNull();
    expect(screen.getByText(/don't have access/)).toBeTruthy();
  });
  it('anyOf: one matching permission is enough', () => {
    render(app(auth({ perms: ['screens:monitor'] }), <ProtectedRoute anyOf={['announcements:publish', 'screens:monitor']}><p>secret</p></ProtectedRoute>));
    expect(screen.getByText('secret')).toBeTruthy();
  });
  it('a pending password change sends the user to the profile page first', () => {
    render(app(auth({ user: { mustChangePassword: true, permissions: [] } }), <ProtectedRoute><p>secret</p></ProtectedRoute>));
    expect(screen.getByText('profile page')).toBeTruthy();
  });
});

describe('LoginPage', () => {
  it('validates the form before calling the server', async () => {
    const login = vi.fn();
    render(
      <AuthContext.Provider value={auth({ status: 'anonymous', user: null, login })}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(login).not.toHaveBeenCalled();
    expect((await screen.findAllByText(/email/i)).length).toBeGreaterThan(0);
  });
  it('shows the server error message for wrong credentials', async () => {
    const login = vi.fn().mockRejectedValue({ code: 'INVALID_CREDENTIALS', status: 401, message: 'x' });
    const { container } = render(
      <AuthContext.Provider value={auth({ status: 'anonymous', user: null, login })}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.change(container.querySelector('input[type="email"]'), { target: { value: 'staff@college.local' } });
    fireEvent.change(container.querySelector('input[type="password"]'), { target: { value: 'WrongPass#123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Invalid email or password.')).toBeTruthy();
    expect(login).toHaveBeenCalledWith('staff@college.local', 'WrongPass#123');
  });
});
