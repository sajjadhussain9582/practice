import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import { getSupabase, isSupabaseConfigured } from '../../lib/supabase';

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: '8+ chars', ok: password.length >= 8 },
    { label: 'Uppercase', ok: /[A-Z]/.test(password) },
    { label: 'Number', ok: /\d/.test(password) },
    { label: 'Special char', ok: /[^A-Za-z0-9]/.test(password) },
  ];
  if (!password) return null;
  const score = checks.filter(c => c.ok).length;
  const barColor = score <= 1 ? 'bg-red-400' : score === 2 ? 'bg-amber-400' : score === 3 ? 'bg-teal-400' : 'bg-teal-500';
  return (
    <div className="mt-2">
      <div className="flex gap-1 mb-1.5">
        {[1,2,3,4].map(i => (
          <div key={i} className={`h-1 flex-1 rounded-full ${i <= score ? barColor : 'bg-slate-200'}`}
            style={{ transition: 'background 0.3s' }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {checks.map(({ label, ok }) => (
          <div key={label} className="flex items-center gap-1">
            <div className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-teal-500' : 'bg-slate-300'}`} />
            <span className={`text-[10px] ${ok ? 'text-teal-600' : 'text-slate-400'}`}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [linkError, setLinkError] = useState('');
  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLinkError('Supabase is not configured.');
      setSessionChecked(true);
      return;
    }
    void getSupabase().auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        setLinkError('Open this page from the password reset link in your email.');
      }
      setSessionChecked(true);
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.password || !form.confirm) { setError('Please fill in all fields.'); return; }
    if (form.password !== form.confirm) { setError('Passwords do not match.'); return; }
    if (form.password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    setError('');
    setLoading(true);
    try {
      const { error: sbError } = await getSupabase().auth.updateUser({ password: form.password });
      if (sbError) throw new Error(sbError.message);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setLoading(false);
    }
  }

  if (!sessionChecked) {
    return (
      <AuthLayout title="Reset password" subtitle="Choose a strong new password for your account">
        <p className="text-center text-slate-500 text-sm py-8">Verifying reset link…</p>
      </AuthLayout>
    );
  }

  if (linkError) {
    return (
      <AuthLayout title="Reset password" subtitle="Choose a strong new password for your account">
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3 rounded-lg mb-4">
          <AlertCircle size={15} className="flex-shrink-0" />
          {linkError}
        </div>
        <Link to="/forgot-password" className="text-teal-600 hover:text-teal-700 text-sm font-medium block text-center">
          Request a new link
        </Link>
        <Link to="/login"
          className="flex items-center justify-center gap-2 text-slate-500 hover:text-slate-700 text-sm font-medium mt-6">
          <ArrowLeft size={15} /> Back to Sign In
        </Link>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout title="Password reset!" subtitle="Your new password has been set successfully">
        <div className="text-center py-4">
          <div className="w-14 h-14 rounded-full bg-teal-50 border-2 border-teal-200 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={28} className="text-teal-500" />
          </div>
          <p className="text-slate-500 text-sm leading-relaxed mb-6">
            Your Supabase password has been updated.<br />You can now sign in.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full py-2.5 bg-teal-500 hover:bg-teal-600 text-white font-semibold text-sm rounded-lg cursor-pointer"
            style={{ transition: 'background 0.2s' }}
          >
            Continue to Sign In
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Reset password" subtitle="Choose a strong new password for your account">
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">
            <AlertCircle size={15} className="flex-shrink-0" />
            {error}
          </div>
        )}

        <div>
          <label className="block text-slate-600 text-sm font-medium mb-1.5">New Password</label>
          <div className="relative">
            <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw ? 'text' : 'password'}
              placeholder="••••••••"
              value={form.password}
              onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
              className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            />
            <button type="button" onClick={() => setShowPw(v => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <PasswordStrength password={form.password} />
        </div>

        <div>
          <label className="block text-slate-600 text-sm font-medium mb-1.5">Confirm New Password</label>
          <div className="relative">
            <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showConfirm ? 'text' : 'password'}
              placeholder="••••••••"
              value={form.confirm}
              onChange={e => setForm(p => ({ ...p, confirm: e.target.value }))}
              className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            />
            <button type="button" onClick={() => setShowConfirm(v => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            {form.confirm && form.confirm === form.password && (
              <CheckCircle2 size={16} className="absolute right-10 top-1/2 -translate-y-1/2 text-teal-500" />
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white font-semibold text-sm rounded-lg cursor-pointer"
          style={{ transition: 'background 0.2s' }}
        >
          {loading ? 'Resetting…' : 'Reset Password'}
        </button>

        <Link to="/login"
          className="flex items-center justify-center gap-2 text-slate-500 hover:text-slate-700 text-sm font-medium">
          <ArrowLeft size={15} /> Back to Sign In
        </Link>
      </form>
    </AuthLayout>
  );
}
