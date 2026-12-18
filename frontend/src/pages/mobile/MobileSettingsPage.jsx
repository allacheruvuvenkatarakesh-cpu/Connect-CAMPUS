import { BellOff, BellRing, ChevronRight, ExternalLink, Laptop, LogOut, Moon, Smartphone, Sun, SunMoon, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi, notificationsApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { formatWhen, LANGUAGES } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { initials } from '../../mobile/mobileMeta.js';
import { disablePush, enablePush, pushStatus } from '../../mobile/pushClient.js';
import { PageHeader, Spinner, Switch, btnDanger, btnPrimary, btnSecondary, card, input } from '../../mobile/ui.jsx';

/** Which push topics matter for this user's role (others stay stored but are not shown). */
function visibleTopics(can) {
  const list = ['examination', 'holidays', 'placements', 'college_events', 'department_notices', 'general', 'important'];
  if (can('announcements:create') || can('announcements:approve') || can('emergency:create')) list.push('approvals');
  if (can('screens:monitor')) list.push('led_operations');
  return [...list, 'emergency'];
}

/** Phase 10: profile, language, appearance, push notifications, devices, sign-out. */
export default function MobileSettingsPage() {
  const { user, setUser, logout, can } = useAuth();
  const toast = useToast();
  const { t, lang, theme, setTheme, online, pushConfig } = useMobile();

  // ---- profile
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      const { data } = await authApi.updateProfile({ name: form.name.trim(), phone: form.phone.trim() });
      setUser((u) => ({ ...u, ...data }));
      setEditing(false);
      toast.success(t('saved'));
    } catch (err) {
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    }
  };

  // ---- push
  const [phoneState, setPhoneState] = useState('loading');
  const [prefs, setPrefs] = useState(null);
  const [devices, setDevices] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!online) return;
    setPhoneState(await pushStatus());
    try {
      const sub = await navigator.serviceWorker?.ready.then((r) => r.pushManager.getSubscription()).catch(() => null);
      const [{ data: p }, { data: d }] = await Promise.all([notificationsApi.preferences(), notificationsApi.devices(sub?.endpoint)]);
      setPrefs(p.preferences);
      setDevices(d);
    } catch {
      // shown as unavailable below
    }
  }, [online]);
  useEffect(() => {
    load();
  }, [load]);

  const turnOn = async () => {
    setBusy(true);
    try {
      await enablePush({ vapidPublicKey: pushConfig?.vapidPublicKey, language: lang });
      toast.success(t('pushEnabled'));
    } catch (err) {
      const msg = { PUSH_BLOCKED: t('pushBlocked'), PUSH_UNSUPPORTED: t('pushUnsupported'), PUSH_NOT_CONFIGURED: t('pushNotConfigured') }[err?.code];
      if (err?.code !== 'PUSH_DISMISSED') toast.error(msg || err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
      load();
    }
  };
  const turnOff = async () => {
    setBusy(true);
    try {
      await disablePush();
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
      load();
    }
  };
  const update = async (patch) => {
    const before = prefs;
    setPrefs((p) => ({ ...p, ...patch, topics: { ...p.topics, ...(patch.topics || {}) }, quietHours: { ...p.quietHours, ...(patch.quietHours || {}) } }));
    try {
      const { data } = await notificationsApi.updatePreferences(patch);
      setPrefs(data.preferences);
    } catch (err) {
      setPrefs(before);
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    }
  };
  const removeDevice = async (d) => {
    try {
      if (d.current) await disablePush();
      else await notificationsApi.unregisterDevice({ deviceId: d._id });
      load();
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const test = async () => {
    try {
      await notificationsApi.testPush();
      toast.success(t('pushTestSent'));
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const signOut = async () => {
    if (window.confirm(t('signOutConfirm'))) await logout();
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t('settings')} />

      {/* Profile */}
      <section className={`${card} p-4`}>
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-100 text-lg font-bold text-navy-800 dark:bg-sky-500/20 dark:text-sky-300" aria-hidden>
            {initials(user?.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{user?.name}</p>
            <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user?.roleLabel}
              {user?.department?.name ? ` · ${user.department.name}` : ''}
            </p>
          </div>
        </div>
        {editing ? (
          <form onSubmit={saveProfile} className="mt-4 space-y-3">
            <label className="block text-sm font-medium">
              {t('name')}
              <input className={`${input} mt-1`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} minLength={2} maxLength={100} required />
            </label>
            <label className="block text-sm font-medium">
              {t('phone')}
              <input className={`${input} mt-1`} type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={20} />
            </label>
            <div className="flex gap-2">
              <button type="submit" className={`${btnPrimary} flex-1`} disabled={!online}>{t('save')}</button>
              <button type="button" className={`${btnSecondary} flex-1`} onClick={() => setEditing(false)}>{t('cancel')}</button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className={`${btnSecondary} mt-4 w-full`} disabled={!online}>
            {t('editProfile')}
          </button>
        )}
      </section>

      {/* Language and appearance */}
      <section className={`${card} divide-y divide-slate-100 dark:divide-slate-800`}>
        <Link to="/m/language" className="flex min-h-14 items-center gap-3 px-4">
          <span className="flex-1 text-[15px]">{t('language')}</span>
          <span className="text-sm text-slate-500 dark:text-slate-400">{LANGUAGES.find((l) => l.code === lang)?.native}</span>
          <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden />
        </Link>
        <div className="px-4 py-3">
          <p className="mb-2 text-[15px]">{t('appearance')}</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('appearance')}>
            {[
              ['system', SunMoon, t('themeSystem')],
              ['light', Sun, t('themeLight')],
              ['dark', Moon, t('themeDark')],
            ].map(([v, Icon, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={theme === v}
                onClick={() => setTheme(v)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium ring-1 ${theme === v ? 'bg-navy-900 text-white ring-navy-900 dark:bg-sky-500 dark:text-slate-950 dark:ring-sky-500' : 'ring-slate-200 dark:ring-slate-700'}`}
              >
                <Icon className="h-5 w-5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Push notifications */}
      <section className={`${card} p-4`} aria-labelledby="push-h">
        <h2 id="push-h" className="text-base font-semibold">{t('pushTitle')}</h2>
        {!online ? (
          <p className="mt-2 text-sm text-slate-500">{t('offline')}</p>
        ) : !pushConfig ? (
          <Spinner label={t('loading')} />
        ) : !pushConfig.enabled ? (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('pushNotConfigured')}</p>
        ) : (
          <>
            {pushConfig.simulated && <p className="mt-2 rounded-lg bg-violet-50 p-2.5 text-xs text-violet-800 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-200">{t('pushSimulated')}</p>}
            <div className="mt-3 flex items-center gap-3">
              {phoneState === 'on' ? <BellRing className="h-6 w-6 text-emerald-600" aria-hidden /> : <BellOff className="h-6 w-6 text-slate-400" aria-hidden />}
              <div className="flex-1">
                <p className="text-[15px]">{t('pushOnThisPhone')}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {phoneState === 'on' ? t('pushEnabled') : phoneState === 'blocked' ? t('pushBlocked') : phoneState === 'unsupported' ? t('pushUnsupported') : ''}
                </p>
              </div>
            </div>
            {phoneState === 'off' && (
              <button type="button" onClick={turnOn} disabled={busy} className={`${btnPrimary} mt-3 w-full`}>
                {t('pushEnable')}
              </button>
            )}
            {phoneState === 'on' && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={test} className={btnSecondary}>{t('pushTest')}</button>
                <button type="button" onClick={turnOff} disabled={busy} className={btnSecondary}>{t('pushDisable')}</button>
              </div>
            )}

            {prefs && (
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <Switch label={t('allPush')} checked={prefs.pushEnabled} onChange={(v) => update({ pushEnabled: v })} />
                <p className="mt-3 text-sm font-semibold text-slate-500 dark:text-slate-400">{t('topicsTitle')}</p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleTopics(can).map((topic) => (
                    <Switch
                      key={topic}
                      label={t(`topic_${topic}`)}
                      checked={topic === 'emergency' ? true : prefs.topics[topic]}
                      disabled={topic === 'emergency' || (!prefs.pushEnabled && topic !== 'emergency')}
                      onChange={(v) => update({ topics: { [topic]: v } })}
                    />
                  ))}
                </div>
                <div className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <Switch label={t('quietHours')} description={t('quietHoursHelp')} checked={prefs.quietHours.enabled} onChange={(v) => update({ quietHours: { enabled: v } })} />
                  {prefs.quietHours.enabled && (
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <label className="text-sm">
                        {t('from')}
                        <input type="time" className={`${input} mt-1`} defaultValue={prefs.quietHours.start} onBlur={(e) => e.target.value !== prefs.quietHours.start && update({ quietHours: { start: e.target.value } })} />
                      </label>
                      <label className="text-sm">
                        {t('to')}
                        <input type="time" className={`${input} mt-1`} defaultValue={prefs.quietHours.end} onBlur={(e) => e.target.value !== prefs.quietHours.end && update({ quietHours: { end: e.target.value } })} />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t('devices')}</p>
              {devices.length === 0 && <p className="mt-2 text-sm text-slate-500">{t('noDevices')}</p>}
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
                {devices.map((d) => (
                  <li key={d._id} className="flex items-center gap-3 py-2.5">
                    {d.platform === 'desktop' ? <Laptop className="h-5 w-5 text-slate-500" aria-hidden /> : <Smartphone className="h-5 w-5 text-slate-500" aria-hidden />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {d.label}
                        {d.current && <span className="ml-1.5 rounded bg-emerald-100 px-1.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">{t('thisDevice')}</span>}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {d.isActive ? formatWhen(d.lastSuccessAt || d.lastSeenAt, lang) : d.disabledReason}
                      </p>
                    </div>
                    <button type="button" onClick={() => removeDevice(d)} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-500 active:bg-slate-100 dark:active:bg-slate-800" aria-label={`${t('remove')} ${d.label}`}>
                      <Trash2 className="h-5 w-5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </section>

      <section className="space-y-2">
        <a href="/" className={`${btnSecondary} w-full`}>
          <ExternalLink className="h-4 w-4" aria-hidden /> {t('fullSite')}
        </a>
        <button type="button" onClick={signOut} className={`${btnDanger} w-full`}>
          <LogOut className="h-4 w-4" aria-hidden /> {t('signOut')}
        </button>
      </section>
    </div>
  );
}
