import { Link } from 'react-router-dom';
import AuthLayout from '../../components/AuthLayout';

/**
 * Self-service registration is disabled. Super admins provision orgs and HR admins;
 * HR admins add employees (and Supabase Auth users are created by your admin process).
 */
export default function Signup() {
  return (
    <AuthLayout title="Organization access" subtitle="Accounts are created by your administrators">
      <p className="text-slate-600 text-sm leading-relaxed text-center mb-6">
        Super admins set up organizations and invite HR leads. HR admins add people to the team.
        Use the sign-in page with the email and password your administrator gave you.
      </p>
      <Link
        to="/login"
        className="block w-full py-2.5 bg-teal-500 hover:bg-teal-600 text-white font-semibold text-sm rounded-lg text-center"
      >
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
