import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { CheckCircle, ShieldCheck, FileText, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Alert } from '../../components/ui';

type Submission = {
  documentType: string;
  legalName: string;
  status: string;
  createdAt: string;
};

const documents = ['Passport', "Driver's license", 'National ID'];

export default function KYC() {
  const { login } = useAuth();
  const [step, setStep] = useState(1);
  const [legalName, setLegalName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [documentType, setDocumentType] = useState(documents[0]);
  const [files, setFiles] = useState<{ front: File | null; back: File | null; selfie: File | null }>({
    front: null,
    back: null,
    selfie: null,
  });
  const [status, setStatus] = useState('');
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [kycRes, meRes] = await Promise.all([
          fetch('/api/user/kyc', { cache: 'no-store' }),
          fetch('/api/auth/me', { cache: 'no-store' }),
        ]);
        if (cancelled) return;
        if (kycRes.ok) {
          const data = await kycRes.json();
          setStatus(data.status || 'Unverified');
          setSubmission(data.submission || null);
        }
        if (meRes.ok) {
          const data = await meRes.json();
          if (data.user) login(data.user);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const chooseFile = (event: React.ChangeEvent<HTMLInputElement>, key: 'front' | 'back' | 'selfie') => {
    setFiles((current) => ({ ...current, [key]: event.target.files?.[0] || null }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!files.front || !files.back || !files.selfie) {
      setError('Upload the front, the back, and the selfie.');
      return;
    }
    const body = new FormData();
    body.set('legalName', legalName);
    body.set('dateOfBirth', dateOfBirth);
    body.set('address', address);
    body.set('documentType', documentType);
    body.set('front', files.front);
    body.set('back', files.back);
    body.set('selfie', files.selfie);
    setSubmitting(true);
    try {
      const res = await fetch('/api/user/kyc', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The verification could not be submitted.');
      setStatus('Pending');
      setSubmission({ documentType, legalName, status: 'Pending', createdAt: new Date().toISOString() });
      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      if (meRes.ok) {
        const me = await meRes.json();
        if (me.user) login(me.user);
      }
      setStep(4);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-400">Loading verification...</p>;

  if (status === 'Verified') {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl text-white sm:text-3xl">Verification</h1>
        <Alert tone="success"><CheckCircle className="mt-0.5 h-4 w-4 shrink-0" />This account is verified.</Alert>
      </div>
    );
  }

  if (status === 'Pending' && step !== 4) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl text-white sm:text-3xl">Verification</h1>
        <p className="text-sm text-slate-400">
          {submission?.legalName ? `${submission.legalName} · ` : ''}{submission?.documentType || 'Documents'} submitted {submission ? new Date(submission.createdAt).toLocaleString() : ''}. An administrator reviews this before the account is verified.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl text-white sm:text-3xl">Verification</h1>
        <p className="mt-1 text-sm text-slate-400">Submit identity documents for review in the admin panel. The account stays pending until a decision is recorded.</p>
      </div>

      {status === 'Rejected' && step === 1 && (
        <Alert tone="error">The last submission was not accepted. You can send a new one.</Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="relative mb-12 flex items-center justify-between">
        <div className="absolute left-0 top-1/2 -z-10 h-1 w-full bg-white/10"></div>
        {[1, 2, 3].map((item) => (
          <div key={item} className={`flex h-10 w-10 items-center justify-center rounded-full font-bold ${step >= item ? 'bg-nexus-gold text-nexus-dark' : 'border border-white/20 bg-nexus-dark text-slate-500'}`}>
            {step > item ? <CheckCircle className="h-6 w-6" /> : item}
          </div>
        ))}
      </div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-white/5 bg-nexus-navy/50 p-4 backdrop-blur-md sm:p-8">
        {step === 1 && (
          <form className="space-y-6" onSubmit={(event) => { event.preventDefault(); setStep(2); }}>
            <h3 className="mb-4 text-xl font-bold text-white">Personal information</h3>
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs uppercase tracking-wider text-blue-300" htmlFor="legal-name">Full legal name</label>
                <input id="legal-name" required value={legalName} onChange={(event) => setLegalName(event.target.value)} className="w-full rounded-lg border border-white/10 bg-nexus-dark p-3 text-white outline-none transition-colors focus:border-nexus-gold" />
              </div>
              <div>
                <label className="mb-2 block text-xs uppercase tracking-wider text-blue-300" htmlFor="date-of-birth">Date of birth</label>
                <input id="date-of-birth" type="date" required value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} className="w-full rounded-lg border border-white/10 bg-nexus-dark p-3 text-white outline-none transition-colors focus:border-nexus-gold" />
              </div>
              <div className="md:col-span-2">
                <label className="mb-2 block text-xs uppercase tracking-wider text-blue-300" htmlFor="residential-address">Residential address</label>
                <input id="residential-address" required value={address} onChange={(event) => setAddress(event.target.value)} className="w-full rounded-lg border border-white/10 bg-nexus-dark p-3 text-white outline-none transition-colors focus:border-nexus-gold" />
              </div>
            </div>
            <button type="submit" className="mt-6 w-full rounded-lg bg-nexus-gold py-4 font-bold text-nexus-dark transition-colors hover:bg-white">Next step</button>
          </form>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <h3 className="mb-4 text-xl font-bold text-white">Document upload</h3>
            <div>
              <label className="mb-2 block text-xs uppercase tracking-wider text-blue-300" htmlFor="document-type">Document</label>
              <select id="document-type" value={documentType} onChange={(event) => setDocumentType(event.target.value)} className="w-full rounded-lg border border-white/10 bg-nexus-dark p-3 text-white outline-none">
                {documents.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {([
                ['front', 'Front of ID'],
                ['back', 'Back of ID'],
              ] as const).map(([key, label]) => (
                <div key={key} className="group relative cursor-pointer rounded-xl border-2 border-dashed border-white/10 p-8 text-center transition-colors hover:border-nexus-gold/50">
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile(event, key)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={label} />
                  <FileText className="mx-auto mb-2 h-8 w-8 text-slate-500 transition-colors group-hover:text-nexus-gold" />
                  <p className="text-sm text-slate-400">{label}</p>
                  {files[key] && <p className="mt-2 text-xs text-emerald-400">{files[key]?.name}</p>}
                </div>
              ))}
            </div>
            <div className="mt-6 flex gap-4">
              <button type="button" onClick={() => setStep(1)} className="flex-1 rounded-lg bg-white/5 py-4 font-bold text-white transition-colors hover:bg-white/10">Back</button>
              <button type="button" onClick={() => setStep(3)} disabled={!files.front || !files.back} className="flex-1 rounded-lg bg-nexus-gold py-4 font-bold text-nexus-dark transition-colors hover:bg-white disabled:opacity-50">Next step</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form className="space-y-6" onSubmit={submit}>
            <h3 className="mb-4 text-xl font-bold text-white">Liveness check</h3>
            <p className="mb-6 text-sm text-blue-200">Upload a photo of you holding the same ID.</p>
            <div className="group relative mx-auto max-w-md cursor-pointer rounded-xl border-2 border-dashed border-white/10 p-12 text-center transition-colors hover:border-nexus-gold/50">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile(event, 'selfie')} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Upload selfie" />
              <User className="mx-auto mb-4 h-12 w-12 text-slate-500 transition-colors group-hover:text-nexus-gold" />
              <p className="text-sm text-slate-400">Upload selfie</p>
              {files.selfie && <p className="mt-2 text-xs text-emerald-400">{files.selfie.name}</p>}
            </div>
            <div className="mt-8 flex gap-4">
              <button type="button" onClick={() => setStep(2)} className="flex-1 rounded-lg bg-white/5 py-4 font-bold text-white transition-colors hover:bg-white/10">Back</button>
              <button type="submit" disabled={submitting || !files.selfie} className="flex-1 rounded-lg bg-nexus-gold py-4 font-bold text-nexus-dark transition-colors hover:bg-white disabled:opacity-50">
                {submitting ? 'Submitting...' : 'Submit verification'}
              </button>
            </div>
          </form>
        )}

        {step === 4 && (
          <div className="py-12 text-center">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
              <ShieldCheck className="h-10 w-10" />
            </div>
            <h3 className="mb-4 text-2xl font-bold text-white">Submitted for review</h3>
            <p className="mx-auto mb-8 max-w-md text-blue-200">The documents are with the administrator. This account stays pending until the review is recorded.</p>
            <Link to="/dashboard" className="btn btn-secondary">Return to overview</Link>
          </div>
        )}
      </motion.div>
    </div>
  );
}
