import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Activity,
  ChevronRight,
  Database,
  Droplets,
  FlaskConical,
  History,
  Loader2,
  Menu,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { HistoryPage } from './components/HistoryPage';
import { ModelPage } from './components/ModelPage';
import { OverviewPage } from './components/OverviewPage';
import { SettingsPage } from './components/SettingsPage';
import { ToastContainer } from './components/ToastContainer';
import { requestPrediction, testBackendHealth } from './lib/api';
import { DEFAULT_API_URL, WATER_PRESETS } from './lib/constants';
import { simulatePrediction } from './lib/demoEngine';
import {
  clearUserScans,
  deleteUserScan,
  fetchOrCreateProfile,
  fetchUserScans,
  insertUserScan,
  isSupabaseConfigured,
  supabase,
  updateUserProfile,
} from './lib/supabase';
import type {
  AppMode,
  AppRoute,
  HealthResponse,
  PredictRequest,
  ScanRecord,
  ToastMessage,
  UserProfile,
} from './types';

const STORAGE_KEYS = {
  apiUrl: 'aquasense_api_url',
  mode: 'aquasense_mode',
  history: 'aquasense_history',
  theme: 'aquasense_theme',
};

function createInitialDemoHistory(): ScanRecord[] {
  return WATER_PRESETS.map((preset, idx) => {
    const req: PredictRequest = { ...preset.input };
    return {
      id: `demo-seed-${idx + 1}`,
      timestamp: new Date(Date.now() - (WATER_PRESETS.length - idx) * 180000).toISOString(),
      label: preset.name,
      source: 'demo' as const,
      request: req,
      response: simulatePrediction(req),
    };
  }).reverse();
}

export default function App() {
  const [authChecking, setAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [route, setRoute] = useState<AppRoute>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [apiUrl, setApiUrl] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEYS.apiUrl) || DEFAULT_API_URL;
  });

  const [mode, setMode] = useState<AppMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.mode);
    return saved === 'demo' ? 'demo' : 'live';
  });

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [isPredicting, setIsPredicting] = useState(false);

  const [history, setHistory] = useState<ScanRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.history);
      if (saved) {
        const parsed = JSON.parse(saved) as ScanRecord[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore corrupt storage
    }
    return createInitialDemoHistory();
  });

  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      window.setTimeout(() => dismissToast(id), 5000);
    },
    [dismissToast]
  );

  // Sync Supabase auth session
  useEffect(() => {
    if (!supabase) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        setAuthChecking(false);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthChecking(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        setIsGuestMode(false);
      } else {
        setProfile(null);
        setDbError(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load user profile & scan history from Supabase Postgres after sign-in
  useEffect(() => {
    if (!session?.user || !supabase) return;
    let active = true;

    const loadUserData = async () => {
      try {
        setDbError(null);
        const [loadedProfile, loadedScans] = await Promise.all([
          fetchOrCreateProfile(session.user),
          fetchUserScans(session.user.id),
        ]);
        if (!active) return;
        setProfile(loadedProfile);
        setHistory(loadedScans);
        setSelectedScanId(loadedScans[0]?.id ?? null);
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Database tables not found. Run supabase/schema.sql in Supabase SQL Editor.';
        setDbError(msg);
        // Fallback profile display so authenticated user can see the error banner cleanly
        setProfile({
          name: session.user.email?.split('@')[0] || 'Operator',
          email: session.user.email || '',
          role: 'Water Quality Operator',
          organization: 'AquaSense Field Lab',
        });
        notify(
          'warning',
          'Supabase Database Sync Warning',
          'Signed in! Run supabase/schema.sql in Supabase SQL Editor to enable cloud history.'
        );
      }
    };

    void loadUserData();
    return () => {
      active = false;
    };
  }, [session, notify]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.apiUrl, apiUrl);
  }, [apiUrl]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.mode, mode);
  }, [mode]);

  // Cache local guest history only (Supabase users load from Postgres)
  useEffect(() => {
    if (isGuestMode) {
      try {
        localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 100)));
      } catch {
        // Ignore quota errors
      }
    }
  }, [history, isGuestMode]);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    testBackendHealth(apiUrl)
      .then(({ health: data }) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, [apiUrl, profile]);

  const handleDemoAuthenticate = (guestProfile: UserProfile) => {
    setIsGuestMode(true);
    setProfile(guestProfile);
    setHistory(createInitialDemoHistory());
    notify('info', 'Local Guest Session', 'Data is stored only in this browser (not Supabase).');
  };

  const handleProfileUpdate = async (nextProfile: UserProfile) => {
    setProfile(nextProfile);
    if (session?.user && supabase) {
      try {
        await updateUserProfile(session.user.id, nextProfile);
        notify('success', 'Profile saved', 'Synced to Supabase Postgres.');
      } catch (err) {
        notify(
          'error',
          'Profile sync failed',
          err instanceof Error ? err.message : 'Could not update profiles table.'
        );
      }
    } else {
      notify('success', 'Profile updated', 'Saved locally for guest session.');
    }
  };

  const handleLogout = async () => {
    if (session && supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setIsGuestMode(false);
    setProfile(null);
    setDbError(null);
    setRoute('overview');
  };

  const handleRunPrediction = async (payload: PredictRequest, label: string) => {
    setIsPredicting(true);
    try {
      const response =
        mode === 'live'
          ? (await requestPrediction(apiUrl, payload)).response
          : simulatePrediction(payload);

      const newScanData: Omit<ScanRecord, 'id'> = {
        timestamp: new Date().toISOString(),
        label,
        source: mode,
        request: payload,
        response,
      };

      if (session?.user && supabase && !dbError) {
        try {
          const savedScan = await insertUserScan(session.user.id, newScanData);
          setHistory((prev) => [savedScan, ...prev]);
          setSelectedScanId(savedScan.id);
          notify(
            response.led_alert === 'RED' ? 'warning' : 'success',
            `Verdict: ${response.best_suitable_use}`,
            `Saved to Supabase Postgres (${response.led_alert}).`
          );
          return;
        } catch (dbErr) {
          notify(
            'warning',
            'Saved Locally (Supabase insert failed)',
            dbErr instanceof Error ? dbErr.message : 'Run supabase/schema.sql to enable DB writes.'
          );
        }
      }

      const localScan: ScanRecord = {
        id: `${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...newScanData,
      };
      setHistory((prev) => [localScan, ...prev]);
      setSelectedScanId(localScan.id);
      notify(
        response.led_alert === 'RED' ? 'warning' : mode === 'live' ? 'success' : 'info',
        `${mode === 'live' ? 'Verdict' : 'Demo Verdict'}: ${response.best_suitable_use}`,
        mode === 'live'
          ? `Live PyTorch prediction (${response.led_alert}).`
          : 'Generated via offline Demo Mode simulation.'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to fetch prediction from FastAPI backend.';
      notify('error', 'Live Prediction Failed', msg);
    } finally {
      setIsPredicting(false);
    }
  };

  const handleDeleteScan = async (id: string) => {
    setHistory((prev) => prev.filter((s) => s.id !== id));
    if (selectedScanId === id) setSelectedScanId(null);

    if (session?.user && supabase && !dbError && !id.startsWith('demo-') && !id.startsWith('live-')) {
      try {
        await deleteUserScan(session.user.id, id);
      } catch (err) {
        notify('error', 'Delete sync failed', err instanceof Error ? err.message : undefined);
        return;
      }
    }
    notify('info', 'Scan removed');
  };

  const handleClearHistory = async () => {
    setHistory([]);
    setSelectedScanId(null);
    if (session?.user && supabase && !dbError) {
      try {
        await clearUserScans(session.user.id);
      } catch (err) {
        notify('error', 'Clear sync failed', err instanceof Error ? err.message : undefined);
        return;
      }
    }
    notify('info', 'Scan history cleared');
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
          <p className="text-sm font-medium text-slate-300">Checking Supabase session…</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <>
        <AuthScreen onDemoAuthenticate={handleDemoAuthenticate} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const latestScan =
    (selectedScanId ? history.find((s) => s.id === selectedScanId) : null) ??
    history[0] ??
    null;

  const navItems: { id: AppRoute; label: string; desc: string; icon: typeof Activity }[] = [
    { id: 'overview', label: 'Overview', desc: 'Telemetry & verdicts', icon: Activity },
    { id: 'model', label: 'Model Studio', desc: 'PyTorch inference', icon: FlaskConical },
    { id: 'history', label: 'Reports', desc: 'Compare & export', icon: History },
    { id: 'settings', label: 'Settings', desc: 'API, DB & hardware', icon: Settings },
  ];

  const pageMeta: Record<AppRoute, { title: string; subtitle: string }> = {
    overview: {
      title: 'Overview Dashboard',
      subtitle: 'Real-time water telemetry, radar diagnostics & actuator mirror',
    },
    model: {
      title: 'Model Inference Studio',
      subtitle: '3-model PyTorch MLP pipeline & 12-tier decision ladder',
    },
    history: {
      title: 'Reports & History',
      subtitle: 'Filter, compare scans side-by-side, and export PDF / CSV / JSON',
    },
    settings: {
      title: 'Settings & Profile',
      subtitle: 'Backend endpoint, Supabase status, metrics & hardware pinout',
    },
  };

  const initials = profile.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="bg-aqua-mesh bg-telemetry-grid min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-72 shrink-0 flex-col border-r border-slate-200/80 bg-white/85 backdrop-blur-xl lg:flex dark:border-slate-800/80 dark:bg-slate-950/85">
          <div className="flex items-center gap-3 border-b border-slate-200/80 px-5 py-5 dark:border-slate-800/80">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 via-teal-500 to-emerald-500 text-slate-950 shadow-lg shadow-cyan-500/25">
              <Droplets className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                AquaSense AI
              </h1>
              <p className="text-[10px] font-bold tracking-[0.14em] text-teal-600 uppercase dark:text-cyan-400">
                Single-Best-Use ML
              </p>
            </div>
          </div>

          <div className="px-4 pt-5 pb-2">
            <p className="px-2 text-[10px] font-bold tracking-[0.16em] text-slate-400 uppercase">
              Command Console
            </p>
          </div>

          <nav className="flex-1 space-y-1.5 px-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  className={`group flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left transition ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500/15 via-teal-500/12 to-transparent text-teal-800 ring-1 ring-teal-500/30 dark:from-cyan-500/20 dark:via-teal-500/10 dark:text-cyan-200 dark:ring-cyan-400/30'
                      : 'text-slate-600 hover:bg-slate-100/80 dark:text-slate-300 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`rounded-xl p-2 transition ${
                        active
                          ? 'bg-gradient-to-br from-cyan-500 to-teal-500 text-slate-950 shadow-sm'
                          : 'bg-slate-100 text-slate-500 group-hover:text-slate-800 dark:bg-slate-800 dark:text-slate-400 dark:group-hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold leading-tight">{item.label}</p>
                      <p className="text-[11px] opacity-70">{item.desc}</p>
                    </div>
                  </div>
                  {active ? <ChevronRight className="h-4 w-4 opacity-70" /> : null}
                </button>
              );
            })}
          </nav>

          {/* Bottom live status card */}
          <div className="space-y-3 border-t border-slate-200/80 p-4 dark:border-slate-800/80">
            <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 p-3.5 text-white">
              <img
                src="/images/water-sensor-iot.jpg"
                alt="Water sensor probes"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-950/40" />
              <div className="relative z-10">
                <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase">
                  <span className="text-cyan-300">Cloud &amp; Model</span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      mode === 'live' && health
                        ? 'pulse-green bg-emerald-400'
                        : mode === 'live'
                          ? 'pulse-red bg-rose-500'
                          : 'bg-sky-400'
                    }`}
                  />
                </div>
                <p className="mt-1.5 text-xs font-bold text-white">
                  {session
                    ? dbError
                      ? 'DB Schema Missing'
                      : 'Supabase Synced'
                    : 'Local Guest Mode'}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-slate-300">
                  {health ? `${health.models_loaded.length} PyTorch models ready` : 'FastAPI offline'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRoute('settings')}
              className="flex w-full items-center gap-3 rounded-2xl bg-slate-100/80 p-2.5 text-left transition hover:bg-slate-200/70 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-teal-500 text-xs font-extrabold text-slate-950">
                {initials || 'OP'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  {profile.name}
                </p>
                <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                  {profile.email}
                </p>
              </div>
            </button>
          </div>
        </aside>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen ? (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-50 flex w-72 flex-col bg-white p-4 shadow-2xl dark:bg-slate-950">
              <div className="flex items-center justify-between pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 text-slate-950">
                    <Droplets className="h-5 w-5" />
                  </div>
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    AquaSense AI
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close navigation"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setRoute(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                        active
                          ? 'bg-teal-500/15 text-teal-800 dark:text-cyan-200'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
        ) : null}

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/80 px-4 py-3.5 backdrop-blur-xl sm:px-6 dark:border-slate-800/80 dark:bg-slate-950/75">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {pageMeta[route].title}
                </h2>
                <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                  {pageMeta[route].subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {session ? (
                <span className="hidden items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold text-cyan-700 sm:inline-flex dark:text-cyan-300">
                  <Database className="h-3 w-3" />
                  {dbError ? 'SQL Setup Needed' : 'Supabase DB'}
                </span>
              ) : null}

              <button
                type="button"
                onClick={() => setMode((m) => (m === 'live' ? 'demo' : 'live'))}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  mode === 'live'
                    ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                    : 'border-sky-400/40 bg-sky-500/12 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300'
                }`}
                title="Click to toggle Live FastAPI vs Demo Mode"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    mode === 'live'
                      ? health
                        ? 'pulse-green bg-emerald-400'
                        : 'bg-rose-400'
                      : 'bg-sky-400'
                  }`}
                />
                {mode === 'live' ? 'Live FastAPI' : 'Demo Mode'}
              </button>

              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="rounded-xl border border-slate-200 bg-white/80 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            </div>
          </header>

          {dbError ? (
            <div className="mx-4 mt-4 rounded-xl border border-amber-400/40 bg-amber-500/12 px-4 py-3 text-xs text-amber-800 sm:mx-6 dark:text-amber-200">
              <strong>Supabase setup step remaining:</strong> {dbError} — paste{' '}
              <code className="font-mono font-bold">supabase/schema.sql</code> into your Supabase
              Dashboard → SQL Editor and run it once, then refresh.
            </div>
          ) : null}

          <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
            {route === 'overview' ? (
              <OverviewPage
                latestScan={latestScan}
                history={history}
                onNavigate={setRoute}
                onSelectScan={(scan) => {
                  setSelectedScanId(scan.id);
                  setRoute('model');
                }}
              />
            ) : null}

            {route === 'model' ? (
              <ModelPage
                mode={mode}
                apiUrl={apiUrl}
                latestScan={latestScan}
                isPredicting={isPredicting}
                onRunPrediction={handleRunPrediction}
                onCopySuccess={(msg) => notify('success', msg)}
              />
            ) : null}

            {route === 'history' ? (
              <HistoryPage
                history={history}
                onDeleteScan={(id) => void handleDeleteScan(id)}
                onClearHistory={() => void handleClearHistory()}
              />
            ) : null}

            {route === 'settings' ? (
              <SettingsPage
                mode={mode}
                onModeChange={setMode}
                apiUrl={apiUrl}
                onApiUrlChange={setApiUrl}
                health={health}
                onHealthUpdate={setHealth}
                profile={profile}
                onProfileUpdate={(next) => void handleProfileUpdate(next)}
                onLogout={() => void handleLogout()}
                onNotify={notify}
              />
            ) : null}
          </main>
        </div>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
