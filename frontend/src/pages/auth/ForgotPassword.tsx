import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import { getSupabase, isSupabaseConfigured } from '../../lib/supabase';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) { setError('Please enter your email address.'); return; }
    if (!isSupabaseConfigured()) {
      setError('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { error: sbError } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (sbError) throw new Error(sbError.message);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Forgot password?" subtitle="No worries — we'll send you reset instructions">
      {sent ? (
        <div className="text-center py-4">
          <div className="w-14 h-14 rounded-full bg-teal-50 border-2 border-teal-200 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={28} className="text-teal-500" />
          </div>
          <h3 className="text-slate-800 font-semibold text-base mb-2">Check your email</h3>
          <p className="text-slate-500 text-sm leading-relaxed mb-6">
            If an account exists for<br />
            <span className="text-teal-600 font-medium">{email}</span>
            , Supabase sent a reset link.
          </p>
          <p className="text-slate-400 text-xs mb-4">
            Didn't receive the email?{' '}
            <button
              type="button"
              onClick={() => setSent(false)}
              className="text-teal-600 hover:text-teal-700 font-medium cursor-pointer"
            >
              Click to resend
            </button>
          </p>
          <Link to="/login"
            className="flex items-center justify-center gap-2 text-slate-500 hover:text-slate-700 text-sm font-medium">
            <ArrowLeft size={15} /> Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">
              <AlertCircle size={15} className="flex-shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">Email address</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                placeholder="john@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
            <p className="text-slate-400 text-xs mt-1.5">Uses Supabase Auth password recovery.</p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white font-semibold text-sm rounded-lg cursor-pointer"
            style={{ transition: 'background 0.2s' }}
          >
            {loading ? 'Sending…' : 'Send Reset Link'}
          </button>

          <Link to="/login"
            className="flex items-center justify-center gap-2 text-slate-500 hover:text-slate-700 text-sm font-medium">
            <ArrowLeft size={15} /> Back to Sign In
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
