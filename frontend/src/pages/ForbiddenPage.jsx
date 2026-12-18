import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States.jsx';

export default function ForbiddenPage() {
  return (
    <EmptyState
      title="You don't have access to this page"
      description="Your role does not include this feature. Contact the system administrator if you think this is a mistake."
      icon={ShieldAlert}
    >
      <Link to="/" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
        Go to home
      </Link>
    </EmptyState>
  );
}
