import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth.js';
import ForbiddenPage from '../../pages/ForbiddenPage.jsx';
import { LoadingState } from '../ui/States.jsx';

/**
 * Guards routes in the UI:
 *  - while the session is being restored → spinner
 *  - not signed in                       → /login (remembers where you were going)
 *  - password change pending             → /profile
 *  - missing permission (`permission` = all required, `anyOf` = one of) → 403 page
 * The backend enforces the same rules; this only keeps the UI consistent.
 */
export default function ProtectedRoute({ permission, anyOf, children }) {
  const { status, user, can } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex h-full items-center justify-center">
        <LoadingState label="Checking your session…" />
      </div>
    );
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user?.mustChangePassword && location.pathname !== '/profile') {
    return <Navigate to="/profile" replace state={{ forcePasswordChange: true }} />;
  }

  if ((permission && !can(permission)) || (anyOf && !anyOf.some((p) => can(p)))) {
    return <ForbiddenPage />;
  }

  return children ?? <Outlet />;
}
