import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth, Role, User } from './AuthContext';

interface Props {
  children: ReactNode;
  roles?: Role[];
  /**
   * Extra gate for rules a role alone can't express — e.g. excluding
   * gorivo-flagged users from the machine work-log form. Returning false
   * redirects home, exactly like a failed role check.
   */
  allow?: (user: User) => boolean;
}

export function ProtectedRoute({ children, roles, allow }: Props) {
  const { user, loading } = useAuth();

  if (loading) return <p className="p-6 text-slate-500">Učitavanje…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  if (allow && !allow(user)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
