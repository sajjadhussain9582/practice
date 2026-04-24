import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Mail, Lock, AlertCircle } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import { useAuth } from '../../context/useAuth';

export default function Login() {
  const { login, authReady } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.email || !form.password) { setError('Please fill in all fields.'); return; }
    setError('');
    setLoading(true);
    try {
      const user = await login(form.email, form.password);
      
      // Employees go straight to self-service; super admins go to dashboard, HR admins select org.
      if (user.role === 'EMPLOYEE') {
        navigate('/employee', { replace: true });
      } else if (user.role === 'SUPER_ADMIN') {
        navigate('/', { replace: true });
      } else {
        navigate('/select-organization', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
      setLoading(false);
    }
  }

  if (!authReady) {
    return (
      <AuthLayout title="Welcome Back!" subtitle="Sign in to your TeamOps account">
        <p className="text-center text-slate-500 text-sm py-8">Checking session…</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Welcome Back!" subtitle="Sign in to your TeamOps account">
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
              value={form.email}
              onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-slate-600 text-sm font-medium">Password</label>
            <Link to="/forgot-password" className="text-teal-600 hover:text-teal-700 text-xs font-medium">
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw ? 'text' : 'password'}
              placeholder="••••••••"
              value={form.password}
              onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
              className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            />
            <button
              type="button"
              onClick={() => setShowPw(v => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 rounded border-slate-300 text-teal-500 accent-teal-500 cursor-pointer" />
          <span className="text-slate-500 text-sm">Remember me for 30 days</span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white font-semibold text-sm rounded-lg cursor-pointer"
          style={{ transition: 'background 0.2s' }}
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </button>

        <p className="text-center text-slate-500 text-sm">
          <Link to="/signup" className="text-teal-600 hover:text-teal-700 font-medium">
            How do I get an account?
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
