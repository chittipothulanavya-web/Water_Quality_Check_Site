import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cpu,
  Loader2,
  LogOut,
  PlugZap,
  Server,
  ShieldAlert,
  User,
} from 'lucide-react';
import { deriveHealthUrl, testBackendHealth } from '../lib/api';
import { DEFAULT_API_URL, HARDWARE_PINOUT } from '../lib/constants';
import type { AppMode, HealthResponse, UserProfile } from '../types';

interface SettingsPageProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  apiUrl: string;
  onApiUrlChange: (url: string) => void;
  health: HealthResponse | null;
  onHealthUpdate: (health: HealthResponse | null) => void;
  profile: UserProfile;
  onProfileUpdate: (profile: UserProfile) => void;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => void;
}

export function SettingsPage({
  mode,
  onModeChange,
  apiUrl,
  onApiUrlChange,
  health,
  onHealthUpdate,
  profile,
  onProfileUpdate,
  onLogout,
  onNotify,
}: SettingsPageProps) {
  const [urlDraft, setUrlDraft] = useState(apiUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    healthUrl: string;
    latencyMs?: number;
  } | null>(null);

  const [name, setName] = useState(profile.name);
  const [organization, setOrganization] = useState(profile.organization);
  const [role, setRole] = useState(profile.role);

  const handleSaveUrl = () => {
    const cleaned = urlDraft.trim() || DEFAULT_API_URL;
    setUrlDraft(cleaned);
    onApiUrlChange(cleaned);
    onNotify('info', 'API endpoint updated', `Target set to ${cleaned}`);
  };

  const handleTestConnection = async () => {
    const target = urlDraft.trim() || DEFAULT_API_URL;
    onApiUrlChange(target);
    setTesting(true);
    setTestResult(null);

    try {
      const { health: data, url, latencyMs } = await testBackendHealth(target);
      onHealthUpdate(data);
      setTestResult({
        ok: true,
        healthUrl: url,
        latencyMs,
        message: `Connected (${latencyMs} ms). Loaded models: ${data.models_loaded.join(', ')}.`,
      });
      onNotify(
        'success',
        'FastAPI Backend Connected',
        `${data.models_loaded.length} PyTorch models ready (${latencyMs} ms).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach FastAPI /health endpoint.';
      onHealthUpdate(null);
      setTestResult({
        ok: false,
        healthUrl: deriveHealthUrl(target),
        message: msg,
      });
      onNotify('error', 'Connection Test Failed', msg);
    } finally {
      setTesting(false);
    }
  };

  const handleProfileSave = (e: FormEvent) => {
    e.preventDefault();
    onProfileUpdate({
      ...profile,
      name: name.trim() || profile.name,
      organization: organization.trim() || profile.organization,
      role: role.trim() || profile.role,
    });
    onNotify('success', 'Profile saved', 'Updated local operator profile.');
  };

  return (
    <div className="animate-fade-up grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left column: Backend & Metrics */}
      <div className="space-y-6 xl:col-span-7">
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-cyan-500/12 p-2 text-cyan-600 dark:text-cyan-300">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Backend Inference &amp; Mode
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between Live PyTorch FastAPI and offline simulation
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onModeChange('live')}
              className={`rounded-2xl border p-4 text-left transition ${
                mode === 'live'
                  ? 'border-emerald-400/60 bg-emerald-500/12 shadow-sm'
                  : 'border-slate-200/80 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50'
              }`}
            >
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Live PyTorch FastAPI Mode
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Calls POST /predict on FastAPI. Shows explicit errors if backend is offline.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onModeChange('demo')}
              className={`rounded-2xl border p-4 text-left transition ${
                mode === 'demo'
                  ? 'border-sky-400/60 bg-sky-500/12 shadow-sm'
                  : 'border-slate-200/80 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50'
              }`}
            >
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Demo Mode (Offline Simulation)
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Deterministic local simulation using the exact 12-tier priority ladder.
              </p>
            </button>
          </div>

          <div className="mt-5 space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              FastAPI Predict URL (accepts base URL{' '}
              <code className="font-mono text-cyan-600 dark:text-cyan-300">http://localhost:8000</code>{' '}
              or full <code className="font-mono text-cyan-600 dark:text-cyan-300">/predict</code> URL)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleSaveUrl}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Save URL
              </button>
              <button
                type="button"
                onClick={() => void handleTestConnection()}
                disabled={testing}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-md transition hover:brightness-110 disabled:opacity-60"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
                Test Connection
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Derived health check: <code className="font-mono">{deriveHealthUrl(urlDraft)}</code>
            </p>
          </div>

          {testResult ? (
            <div
              className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                testResult.ok
                  ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-400/40 bg-rose-500/12 text-rose-800 dark:text-rose-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div>
                <p className="font-bold">
                  {testResult.ok ? 'Health Check Passed' : 'Health Check Failed'}
                </p>
                <p className="mt-0.5">{testResult.message}</p>
              </div>
            </div>
          ) : null}

          {health ? (
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/60">
              <p className="font-bold text-slate-900 dark:text-white">Active Model Feature Schemas</p>
              <div className="mt-2 space-y-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                {Object.entries(health.features).map(([modelName, cols]) => (
                  <p key={modelName}>
                    <span className="font-bold text-teal-600 dark:text-cyan-300">{modelName}:</span>{' '}
                    [{cols.join(', ')}]
                  </p>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Verified Colab Metrics */}
        <div className="glass-card rounded-2xl p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Verified Colab Test Metrics
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Synced from <code className="font-mono">/health.metrics</code> (file:{' '}
            <code className="font-mono">backend/metrics.json</code>). Never invented.
          </p>

          {health?.metrics ? (
            <pre className="mt-3 max-h-56 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-[11px] text-emerald-300">
              {JSON.stringify(health.metrics, null, 2)}
            </pre>
          ) : (
            <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
              <span className="font-mono font-bold text-amber-600 dark:text-amber-300">
                Not loaded
              </span>{' '}
              — Export verified R² / RMSE / F1 metrics from your Colab notebook to{' '}
              <code className="font-mono">backend/metrics.json</code> to display them here.
            </div>
          )}
        </div>
      </div>

      {/* Right column: Profile + Hardware Spec Card */}
      <div className="space-y-6 xl:col-span-5">
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-teal-500/12 p-2 text-teal-600 dark:text-teal-300">
                <User className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Operator Profile</h2>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>

          <form onSubmit={handleProfileSave} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email (read-only)
              </label>
              <input
                type="text"
                disabled
                value={profile.email}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Role
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Organization
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-gradient-to-r dark:from-cyan-500 dark:to-teal-500 dark:text-slate-950"
            >
              Save Profile
            </button>
          </form>
        </div>

        {/* Hardware Blueprint Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-xl">
          <div className="relative h-36 overflow-hidden">
            <img
              src="/images/water-sensor-iot.jpg"
              alt="Industrial water sensor hardware"
              className="h-full w-full object-cover opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-transparent" />
            <div className="absolute bottom-3 left-5 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-300" />
              <h3 className="text-sm font-bold text-white">Sourya 2.0 Hardware Blueprint</h3>
            </div>
          </div>
          <div className="divide-y divide-slate-800/80 px-5 py-3 text-xs">
            {HARDWARE_PINOUT.map((row) => (
              <div key={row.pin} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold text-slate-100">{row.component}</p>
                  <p className="text-[11px] text-slate-400">{row.role}</p>
                </div>
                <span className="shrink-0 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                  {row.pin}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
