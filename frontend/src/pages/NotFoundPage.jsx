import { SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States.jsx';

export default function NotFoundPage() {
  return (
    <EmptyState title="Page not found" description="The page you are looking for does not exist." icon={SearchX}>
      <Link to="/" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
        Go to dashboard
      </Link>
    </EmptyState>
  );
}
