import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { PERM } from './auth/permissions.js';
import { useAuth } from './auth/useAuth.js';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import { LoadingState } from './components/ui/States.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const ScreenDetailsPage = lazy(() => import('./pages/ScreenDetailsPage.jsx'));
const ScreensPage = lazy(() => import('./pages/ScreensPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'));
const UsersPage = lazy(() => import('./pages/UsersPage.jsx'));
const AnnouncementReviewPage = lazy(() => import('./pages/approvals/AnnouncementReviewPage.jsx'));
const ApprovalDashboardPage = lazy(() => import('./pages/approvals/ApprovalDashboardPage.jsx'));
const ApprovalHistoryPage = lazy(() => import('./pages/approvals/ApprovalHistoryPage.jsx'));
const PendingApprovalsPage = lazy(() => import('./pages/approvals/PendingApprovalsPage.jsx'));
const AnnouncementDetailsPage = lazy(() => import('./pages/announcements/AnnouncementDetailsPage.jsx'));
const AiAnnouncementEditorPage = lazy(() => import('./pages/announcements/AiAnnouncementEditorPage.jsx'));
const LedOperationsPage = lazy(() => import('./pages/led/LedOperationsPage.jsx'));
const ScreenHardwarePage = lazy(() => import('./pages/screens/ScreenHardwarePage.jsx'));
const ErpDashboardPage = lazy(() => import('./pages/erp/ErpDashboardPage.jsx'));
const ErpConnectionFormPage = lazy(() => import('./pages/erp/ErpConnectionFormPage.jsx'));
const ErpRecordsPage = lazy(() => import('./pages/erp/ErpRecordsPage.jsx'));
const ErpRecordDetailPage = lazy(() => import('./pages/erp/ErpRecordDetailPage.jsx'));
const ErpSyncHistoryPage = lazy(() => import('./pages/erp/ErpSyncHistoryPage.jsx'));
const AnnouncementFormPage = lazy(() => import('./pages/announcements/AnnouncementFormPage.jsx'));
const AnnouncementHistoryPage = lazy(() => import('./pages/announcements/AnnouncementHistoryPage.jsx'));
const AnnouncementsPage = lazy(() => import('./pages/announcements/AnnouncementsPage.jsx'));
const LiveDisplayPage = lazy(() => import('./pages/display/LiveDisplayPage.jsx'));
const DisplayHistoryPage = lazy(() => import('./pages/screens/DisplayHistoryPage.jsx'));
const PreviewStudioPage = lazy(() => import('./pages/screens/PreviewStudioPage.jsx'));
const ScreenControlPage = lazy(() => import('./pages/screens/ScreenControlPage.jsx'));
const ScreenFormPage = lazy(() => import('./pages/screens/ScreenFormPage.jsx'));
const ScreenMonitoringPage = lazy(() => import('./pages/screens/ScreenMonitoringPage.jsx'));
const SimulatorIndexPage = lazy(() => import('./pages/simulator/SimulatorIndexPage.jsx'));
const AlertHistoryPage = lazy(() => import('./pages/emergency/AlertHistoryPage.jsx'));
const EmergencyApprovalPage = lazy(() => import('./pages/emergency/EmergencyApprovalPage.jsx'));
const EmergencyDashboardPage = lazy(() => import('./pages/emergency/EmergencyDashboardPage.jsx'));
const EmergencyFormPage = lazy(() => import('./pages/emergency/EmergencyFormPage.jsx'));
const ScheduleCalendarPage = lazy(() => import('./pages/schedules/ScheduleCalendarPage.jsx'));
const ScheduleDetailsPage = lazy(() => import('./pages/schedules/ScheduleDetailsPage.jsx'));
const ScheduleFormPage = lazy(() => import('./pages/schedules/ScheduleFormPage.jsx'));
// Phase 10: installable mobile app under /m (loaded on demand, separate from the web screens)
const MobileApp = lazy(() => import('./pages/mobile/MobileShell.jsx').then((m) => ({ default: m.MobileApp })));
const MobileGuard = lazy(() => import('./pages/mobile/MobileShell.jsx').then((m) => ({ default: m.MobileGuard })));
const MobileLanguagePage = lazy(() => import('./pages/mobile/MobileLanguagePage.jsx'));
const MobileHomePage = lazy(() => import('./pages/mobile/MobileHomePage.jsx'));
const MobileFeedPage = lazy(() => import('./pages/mobile/MobileFeedPage.jsx'));
const MobileAnnouncementPage = lazy(() => import('./pages/mobile/MobileAnnouncementPage.jsx'));
const MobileNotificationsPage = lazy(() => import('./pages/mobile/MobileNotificationsPage.jsx'));
const MobileNotificationOpen = lazy(() => import('./pages/mobile/MobileNotificationsPage.jsx').then((m) => ({ default: m.MobileNotificationOpen })));
const MobileSettingsPage = lazy(() => import('./pages/mobile/MobileSettingsPage.jsx'));
const MobileManagePage = lazy(() => import('./pages/mobile/MobileManagePage.jsx'));
const MobileApprovalsPage = lazy(() => import('./pages/mobile/MobileApprovalsPage.jsx'));
const MobileLedPage = lazy(() => import('./pages/mobile/MobileLedPage.jsx'));

/** Redirect that keeps the "come back to" page, so sign-in returns the user where they started. */
function ForwardTo({ to }) {
  const location = useLocation();
  return <Navigate to={to} replace state={location.state} />;
}

/** Roles without a dashboard (students, viewers) use the mobile app (Phase 10). */
function Home() {
  const { can } = useAuth();
  return can(PERM.DASHBOARD_READ) ? <DashboardPage /> : <Navigate to="/m" replace />;
}

// Pages load on demand (smaller first download on phones); login and dashboard load at once.
export default function App() {
  return (
    <Suspense fallback={<LoadingState label="Loading page…" />}>
    <Routes>
      {/* Public */}
      {/* One screen for everyone: sign in (all roles, admins included) and student sign-up */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<LoginPage initialMode="signup" />} />
      {/* Full-screen SIMULATED display pages: run on a TV/monitor without a user session.
          /display/main-gate, /display/cse, /display/auditorium …  (old /simulator/:id links still work) */}
      <Route path="/display/:slug" element={<LiveDisplayPage />} />
      <Route path="/simulator/:screenId" element={<LiveDisplayPage />} />

      {/* Phase 10: mobile app (PWA start URL). Role screens are guarded again by the API. */}
      <Route path="/m" element={<MobileApp />}>
        {/* Old mobile links go to the shared sign-in / sign-up screen */}
        <Route path="login" element={<ForwardTo to="/login" />} />
        <Route path="signup" element={<ForwardTo to="/signup" />} />
        <Route element={<MobileGuard />}>
          <Route index element={<MobileHomePage />} />
          <Route path="language" element={<MobileLanguagePage />} />
          <Route path="feed" element={<MobileFeedPage />} />
          <Route path="saved" element={<MobileFeedPage saved />} />
          <Route path="announcements/:id" element={<MobileAnnouncementPage />} />
          <Route path="notifications" element={<MobileNotificationsPage />} />
          <Route path="n/:id" element={<MobileNotificationOpen />} />
          <Route path="settings" element={<MobileSettingsPage />} />
          <Route element={<ProtectedRoute anyOf={[PERM.ANN_CREATE]} />}>
            <Route path="manage" element={<MobileManagePage />} />
          </Route>
          <Route element={<ProtectedRoute permission={PERM.ANN_APPROVE} />}>
            <Route path="approvals" element={<MobileApprovalsPage />} />
          </Route>
          <Route element={<ProtectedRoute anyOf={[PERM.SCREENS_MONITOR, PERM.ANN_PUBLISH]} />}>
            <Route path="led" element={<MobileLedPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/m" replace />} />
        </Route>
      </Route>

      {/* Signed-in area */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Home />} />
        <Route element={<ProtectedRoute permission={PERM.SCREENS_READ} />}>
          <Route path="screens" element={<ScreensPage />} />
          <Route path="screens/:id" element={<ScreenDetailsPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SCREENS_MANAGE} />}>
          <Route path="screens/new" element={<ScreenFormPage />} />
          <Route path="screens/:id/edit" element={<ScreenFormPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SCREENS_MONITOR} />}>
          <Route path="screens/monitoring" element={<ScreenMonitoringPage />} />
          <Route path="screens/history" element={<DisplayHistoryPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ANN_PUBLISH} />}>
          <Route path="screens/control" element={<ScreenControlPage />} />
        </Route>
        <Route element={<ProtectedRoute anyOf={[PERM.ANN_CREATE, PERM.EMERGENCY_CREATE]} />}>
          <Route path="studio" element={<PreviewStudioPage />} />
        </Route>
        {/* Phase 6: scheduling and emergency alerts */}
        <Route element={<ProtectedRoute permission={PERM.SCHEDULES_READ} />}>
          <Route path="schedules" element={<ScheduleCalendarPage />} />
          <Route path="schedules/:id" element={<ScheduleDetailsPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SCHEDULES_MANAGE} />}>
          <Route path="schedules/new" element={<ScheduleFormPage />} />
          <Route path="schedules/:id/edit" element={<ScheduleFormPage />} />
        </Route>
        <Route element={<ProtectedRoute anyOf={[PERM.EMERGENCY_READ, PERM.EMERGENCY_CREATE]} />}>
          <Route path="emergency" element={<EmergencyDashboardPage />} />
          <Route path="emergency/history" element={<AlertHistoryPage />} />
          <Route path="emergency/:id" element={<EmergencyApprovalPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.EMERGENCY_CREATE} />}>
          <Route path="emergency/new" element={<EmergencyFormPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SIMULATOR_VIEW} />}>
          <Route path="simulator" element={<SimulatorIndexPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.USERS_READ} />}>
          <Route path="users" element={<UsersPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ANN_READ_PUBLISHED} />}>
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="announcements/history" element={<AnnouncementHistoryPage />} />
          <Route path="announcements/:id" element={<AnnouncementDetailsPage />} />
        </Route>
        <Route element={<ProtectedRoute anyOf={[PERM.ANN_CREATE, PERM.EMERGENCY_CREATE]} />}>
          <Route path="announcements/new" element={<AnnouncementFormPage />} />
          <Route path="announcements/:id/edit" element={<AnnouncementFormPage />} />
        </Route>
        {/* Phase 7 — AI assistant (Staff / Super Admin); must come before announcements/:id */}
        <Route element={<ProtectedRoute permission={[PERM.AI_USE, PERM.ANN_CREATE]} />}>
          <Route path="announcements/ai" element={<AiAnnouncementEditorPage />} />
        </Route>
        {/* Phase 9 — LED operations and hardware discovery */}
        <Route element={<ProtectedRoute anyOf={[PERM.SCREENS_MONITOR, PERM.ANN_PUBLISH]} />}>
          <Route path="led" element={<LedOperationsPage />} />
          <Route path="screens/:id/hardware" element={<ScreenHardwarePage />} />
        </Route>
        {/* Phase 8 — ERP integration (read: Super Admin, Principal; settings: Super Admin) */}
        <Route element={<ProtectedRoute permission={PERM.ERP_READ} />}>
          <Route path="erp" element={<ErpDashboardPage />} />
          <Route path="erp/records" element={<ErpRecordsPage />} />
          <Route path="erp/records/:id" element={<ErpRecordDetailPage />} />
          <Route path="erp/history" element={<ErpSyncHistoryPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ERP_MANAGE} />}>
          <Route path="erp/connections/new" element={<ErpConnectionFormPage />} />
          <Route path="erp/connections/:id/edit" element={<ErpConnectionFormPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ANN_APPROVE} />}>
          <Route path="approvals" element={<ApprovalDashboardPage />} />
          <Route path="approvals/pending" element={<PendingApprovalsPage />} />
          <Route path="approvals/history" element={<ApprovalHistoryPage />} />
          <Route path="approvals/:id" element={<AnnouncementReviewPage />} />
        </Route>
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
