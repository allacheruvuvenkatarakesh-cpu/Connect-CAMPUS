import { Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States.jsx';

export default function ComingSoonPage({ title, phase, description }) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
      <EmptyState title={`Arrives in Phase ${phase}`} description={description} icon={Construction}>
        <Link to="/" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
          Back to dashboard
        </Link>
      </EmptyState>
    </div>
  );
}
