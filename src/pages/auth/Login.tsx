import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Alert, AuthFrame } from '../../components/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [otp, setOtp] = useState('');
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please enter both email and password.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.requireOtp) {
          setOtp('');
          setShowOtp(true);
          return;
        }
        throw new Error(data.error || 'Login failed');
      }

      login(data.user);

      if (data.user.role === 'admin') {
        localStorage.setItem('isAdminAuthenticated', 'true');
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err: any) {
      const message = err?.message === 'Load failed' || err?.message === 'Failed to fetch'
        ? 'The account service did not respond. Try again.'
        : err.message;
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'OTP verification failed');
      }

      login(data.user);

      if (data.user.role === 'admin') {
        localStorage.setItem('isAdminAuthenticated', 'true');
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthFrame
      kicker="Existing members"
      title={showOtp ? 'Confirm your email' : 'Welcome back to Nexus Edge.'}
      subtitle={showOtp ? 'Enter the one-time code sent to your email.' : 'Your portfolio, investment activity, and account information, brought together in one place.'}
      footer={<>New to Nexus Edge? <Link to="/register" className="text-nexus-gold">Create account</Link></>}
    >
      {error && <Alert tone="error"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</Alert>}

      {showOtp ? (
        <form onSubmit={handleVerifyOtp} className="mt-4 space-y-4">
          <div>
            <label className="field-label" htmlFor="otp">One-time password</label>
            <input id="otp" className="field" value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" autoComplete="one-time-code" required />
          </div>
          <button type="submit" disabled={isLoading} className="btn btn-primary w-full">
            {isLoading ? 'Verifying…' : 'Verify account'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="mt-4 space-y-4">
          <div>
            <label className="field-label" htmlFor="email">Email</label>
            <input id="email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="name@email.com" required />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="field-label mb-0" htmlFor="password">Password</label>
              <Link to="/#contact" className="text-xs text-nexus-gold">Need help signing in?</Link>
            </div>
            <input id="password" type="password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <button type="submit" disabled={isLoading} className="btn btn-primary w-full">
            {isLoading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      )}
    </AuthFrame>
  );
}
