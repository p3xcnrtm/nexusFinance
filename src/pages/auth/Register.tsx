import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Alert, AuthFrame } from '../../components/ui';

const countries = [
  ['US', 'United States'],
  ['UK', 'United Kingdom'],
  ['CA', 'Canada'],
  ['AU', 'Australia'],
  ['DE', 'Germany'],
  ['FR', 'France'],
  ['JP', 'Japan'],
  ['SG', 'Singapore'],
  ['AE', 'UAE'],
];

export default function Register() {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    country: '',
    password: '',
    confirmPassword: '',
    agreeToTerms: false
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [otp, setOtp] = useState('');
  const [shownCode, setShownCode] = useState('');
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.agreeToTerms) {
      setError('You must agree to the Terms and Investment Policy.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: formData.fullName,
          email: formData.email,
          phone: formData.phone,
          country: formData.country,
          password: formData.password
        })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Registration failed');
      }

      if (data.requireOtp) {
        setShownCode(data.code || '');
        setOtp(data.code || '');
        setShowOtp(true);
      } else {
        login(data.user);
        navigate('/dashboard');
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
        body: JSON.stringify({ email: formData.email, otp })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'OTP verification failed');
      }

      login(data.user);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthFrame
      kicker="Open an account"
      title={showOtp ? 'Confirm your email' : 'Create your account'}
      subtitle={showOtp ? (shownCode ? 'Email delivery is unavailable, so the code is shown here.' : 'Enter the one-time code sent to your email.') : 'We use these details to open the account and reach you about activity.'}
      footer={<>Already registered? <Link to="/login" className="text-nexus-gold">Sign in</Link></>}
    >
      {error && <Alert tone="error"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</Alert>}

      {showOtp ? (
        <form onSubmit={handleVerifyOtp} className="mt-4 space-y-4">
          {shownCode && (
            <p className="rounded-md border border-[#e3d3b4] bg-[#fffaf2] px-3 py-3 text-sm text-[#2c2416]">
              Your verification code is <strong className="tracking-[0.2em]">{shownCode}</strong>
            </p>
          )}
          <div>
            <label className="field-label" htmlFor="otp">One-time password</label>
            <input id="otp" className="field" value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" autoComplete="one-time-code" required />
          </div>
          <button type="submit" disabled={isLoading} className="btn btn-primary w-full">{isLoading ? 'Verifying…' : 'Verify account'}</button>
        </form>
      ) : (
        <form onSubmit={handleRegister} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="fullName">Full name</label>
            <input id="fullName" name="fullName" className="field" value={formData.fullName} onChange={handleChange} autoComplete="name" required />
          </div>
          <div>
            <label className="field-label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" className="field" value={formData.email} onChange={handleChange} autoComplete="email" required />
          </div>
          <div>
            <label className="field-label" htmlFor="phone">Phone</label>
            <input id="phone" name="phone" type="tel" className="field" value={formData.phone} onChange={handleChange} autoComplete="tel" required />
          </div>
          <div>
            <label className="field-label" htmlFor="country">Country</label>
            <select id="country" name="country" className="field" value={formData.country} onChange={handleChange} required>
              <option value="">Select country</option>
              {countries.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className="field" value={formData.password} onChange={handleChange} autoComplete="new-password" required />
          </div>
          <div>
            <label className="field-label" htmlFor="confirmPassword">Confirm password</label>
            <input id="confirmPassword" name="confirmPassword" type="password" className="field" value={formData.confirmPassword} onChange={handleChange} autoComplete="new-password" required />
          </div>
          <label className="flex items-start gap-3 text-sm text-slate-300 sm:col-span-2">
            <input type="checkbox" name="agreeToTerms" checked={formData.agreeToTerms} onChange={handleChange} className="mt-1" />
            <span>
              I agree to the <Link to="/terms-of-service" className="text-nexus-gold">Terms of Service</Link> and <Link to="/risk-disclosure" className="text-nexus-gold">Risk Disclosure</Link>.
            </span>
          </label>
          <button type="submit" disabled={isLoading} className="btn btn-primary sm:col-span-2">
            {isLoading ? 'Creating account…' : 'Create account'}
          </button>
        </form>
      )}
    </AuthFrame>
  );
}
