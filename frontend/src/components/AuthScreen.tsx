import { useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  Droplets,
  KeyRound,
  Layers,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

type AuthView = 'login' | 'signup' | 'forgot';

interface AuthScreenProps {
  onDemoAuthenticate: (profile: UserProfile) => void;
}

export function AuthScreen({ onDemoAuthenticate }: AuthScreenProps) {
  const [view, setView] = useState<AuthView>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('AquaSense Field Lab');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleEnterLocalDemo = () => {
    onDemoAuthenticate({
      name: 'Demo Operator',
      email: 'demo@aquasense.local',
      role: 'Water Quality Operator (Local)',
      organization: 'AquaSense Field Lab',
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!isSupabaseConfigured || !supabase) {
      setError(
        'Supabase env vars are missing (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Use Local Demo Mode below or add frontend/.env.local.'
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      if (view === 'forgot') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo: window.location.origin,
        });
        if (resetError) throw resetError;
        setMessage(
          `Password reset email sent to ${trimmedEmail}. Check your inbox (and spam folder).`
        );
        return;
      }

      if (password.length < 6) {
        setError('Password must be at least 6 characters for Supabase Auth.');
        return;
      }

      if (view === 'signup') {
        const displayName =
          name.trim() ||
          trimmedEmail
            .split('@')[0]
            .replace(/[._-]/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase());

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: displayName,
              organization: organization.trim() || 'AquaSense Field Lab',
            },
          },
        });
        if (signUpError) throw signUpError;

        if (!data.session) {
          setMessage(
            `Account created for ${trimmedEmail}! Check your email to confirm your address before signing in (or disable "Confirm email" in Supabase Auth settings for instant login).`
          );
          setView('login');
        }
        return;
      }

      // Sign in
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (signInError) throw signInError;
      // onAuthStateChange listener in App.tsx handles session transition automatically
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full overflow-hidden bg-slate-950">
      <img
        src="/images/hero-water-lab.jpg"
        alt="Modern water quality research laboratory"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover object-center opacity-55"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-br from-slate-950/92 via-slate-950/75 to-cyan-950/70" />
      <div className="bg-telemetry-grid pointer-events-none fixed inset-0 opacity-60" />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col items-center justify-center gap-8 px-4 py-10 lg:flex-row lg:gap-12 lg:px-8">
        {/* Left editorial showcase */}
        <div className="flex flex-1 flex-col justify-between text-white">
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 text-slate-950 shadow-lg shadow-cyan-500/30">
                <Droplets className="h-5 w-5" />
              </div>
              <div className="pr-1">
                <p className="text-sm font-extrabold tracking-tight text-white">AquaSense AI</p>
                <p className="text-[10px] font-semibold tracking-wider text-cyan-300 uppercase">
                  Environmental ML Telemetry
                </p>
              </div>
            </div>

            <h1 className="mt-8 text-4xl leading-[1.08] font-extrabold tracking-tight text-white sm:text-5xl">
              Real-Time Water Intelligence &amp;{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-teal-300 to-emerald-300 bg-clip-text text-transparent">
                Single-Best-Use
              </span>{' '}
              Control.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
              Fuses live IoT sensor streams (DS18B20, pH, TDS/EC) with three PyTorch MLP models,
              secured by Supabase Authentication and Postgres Row Level Security.
            </p>

            <div className="mt-8 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/8 p-4 backdrop-blur-md">
                <Cpu className="h-5 w-5 text-cyan-300" />
                <p className="mt-2 font-mono text-lg font-bold text-white">3 MLPs</p>
                <p className="text-xs text-slate-300">PyTorch live ensemble</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/8 p-4 backdrop-blur-md">
                <Layers className="h-5 w-5 text-teal-300" />
                <p className="mt-2 font-mono text-lg font-bold text-white">12 Tiers</p>
                <p className="text-xs text-slate-300">Deterministic safety ladder</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/8 p-4 backdrop-blur-md">
                <Activity className="h-5 w-5 text-emerald-300" />
                <p className="mt-2 font-mono text-lg font-bold text-white">Supabase</p>
                <p className="text-xs text-slate-300">Auth &amp; Postgres RLS</p>
              </div>
            </div>
          </div>

          <div className="mt-8 hidden items-center gap-2.5 text-xs text-slate-400 lg:flex">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>
              {isSupabaseConfigured
                ? 'Connected to Supabase Auth & Postgres cloud database.'
                : 'Supabase not configured — local demo mode available.'}
            </span>
          </div>
        </div>

        {/* Right glassmorphic auth card */}
        <div className="animate-fade-up w-full max-w-md rounded-3xl border border-white/15 bg-slate-950/75 p-7 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-8">
          <div className="mb-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
              <Database className="h-3 w-3" />
              {isSupabaseConfigured ? 'Supabase Auth Ready' : 'Offline Mode'}
            </span>
          </div>

          <div className="flex gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setView('login');
                setError(null);
                setMessage(null);
              }}
              className={`flex-1 rounded-lg py-2.5 transition ${
                view === 'login'
                  ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setView('signup');
                setError(null);
                setMessage(null);
              }}
              className={`flex-1 rounded-lg py-2.5 transition ${
                view === 'signup'
                  ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-white">
            {view === 'login'
              ? 'Operator Sign In'
              : view === 'signup'
                ? 'Register Account'
                : 'Reset Password'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {view === 'login'
              ? 'Sign in to sync water scan history with Supabase Postgres.'
              : view === 'signup'
                ? 'Create a secure account backed by Supabase Auth.'
                : 'Receive a password recovery link via Supabase Auth.'}
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {view === 'signup' ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Nair"
                    className="w-full rounded-xl border border-white/15 bg-white/8 py-2.5 pr-3 pl-10 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@example.com"
                  className="w-full rounded-xl border border-white/15 bg-white/8 py-2.5 pr-3 pl-10 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
                />
              </div>
            </div>

            {view !== 'forgot' ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Password <span className="font-normal text-slate-500">(min 6 chars)</span>
                </label>
                <div className="relative">
                  <KeyRound className="absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/15 bg-white/8 py-2.5 pr-3 pl-10 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
                  />
                </div>
              </div>
            ) : null}

            {view === 'signup' ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Organization / Lab
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="AquaSense Field Lab"
                  className="w-full rounded-xl border border-white/15 bg-white/8 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
                />
              </div>
            ) : null}

            {error ? (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            ) : null}
            {message ? (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-200">
                {message}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              <span>
                {loading
                  ? 'Please wait…'
                  : view === 'login'
                    ? 'Sign In'
                    : view === 'signup'
                      ? 'Create Account'
                      : 'Send Reset Email'}
              </span>
              {!loading ? (
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              ) : null}
            </button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs">
            <button
              type="button"
              onClick={handleEnterLocalDemo}
              className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Continue as Local Guest
            </button>
            <button
              type="button"
              onClick={() => {
                setView(view === 'forgot' ? 'login' : 'forgot');
                setError(null);
                setMessage(null);
              }}
              className="text-slate-400 hover:text-white"
            >
              {view === 'forgot' ? 'Back to Sign In' : 'Forgot password?'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
