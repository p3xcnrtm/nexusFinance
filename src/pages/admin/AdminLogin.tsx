import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Alert, AuthFrame } from '../../components/ui';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { user, loading, login } = useAuth();

  useEffect(() => {
    if (!loading && user?.role === 'admin') {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [loading, user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Login failed');
      }

      if (data.user.role !== 'admin') {
        throw new Error('Access denied. Admin privileges required.');
      }

      login(data.user);
      localStorage.setItem('isAdminAuthenticated', 'true');
      navigate('/admin/dashboard', { replace: true });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthFrame
      kicker="Operations"
      title="Administrator sign in"
      subtitle="This entrance is limited to accounts with the admin role."
      footer={<Link to="/" className="text-nexus-gold">Return to the public site</Link>}
    >
      {error && <Alert tone="error"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</Alert>}
      <form onSubmit={handleLogin} className="mt-4 space-y-4">
        <div>
          <label className="field-label" htmlFor="admin-email">Email</label>
          <input id="admin-email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </div>
        <div>
          <label className="field-label" htmlFor="admin-password">Password</label>
          <input id="admin-password" type="password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </div>
        <button type="submit" disabled={isLoading} className="btn btn-primary w-full">
          {isLoading ? 'Checking access…' : 'Enter operations'}
        </button>
      </form>
    </AuthFrame>
  );
}
