import { Capacitor } from '@capacitor/core';
import { getAppVersion } from './quranService';

const DEVICE_ID_KEY = 'bashirah_device_id';
const LEGACY_LAST_PING_DATE_KEY = 'bashirah_telemetry_last_ping_date';
const CF_ENDPOINT_OVERRIDE_KEY = 'bashirah_cf_endpoint';

export interface FeedbackPayloadInput {
  category: 'bug' | 'suggestion' | 'other';
  subject: string;
  message: string;
  contact?: string;
}

export interface TelemetryResult {
  ok: boolean;
  status?: string;
  message?: string;
  activeDays?: number;
  totalPings?: number;
}

export const getOrCreateDeviceId = (): string => {
  try {
    let deviceId = localStorage.getItem(DEVICE_ID_KEY);
    if (!deviceId) {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        deviceId = crypto.randomUUID();
      } else {
        deviceId = 'dev_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
      }
      localStorage.setItem(DEVICE_ID_KEY, deviceId);
    }
    return deviceId;
  } catch {
    return 'dev_ephemeral_' + Date.now().toString(36);
  }
};

export const getLocalDateString = (): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const isNativeOrLocalRuntime = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) return true;

  const ua = navigator.userAgent || '';
  if (ua.includes('Electron')) return true;

  const win = window as any;
  if (win.__TAURI__ || win.__TAURI_INTERNALS__) return true;

  const protocol = window.location?.protocol || '';
  if (protocol === 'file:' || protocol === 'capacitor:' || protocol === 'tauri:' || protocol === 'app:') {
    return true;
  }

  return false;
};

export const getTelemetryEndpoint = (): string | null => {
  try {
    const override = (localStorage.getItem(CF_ENDPOINT_OVERRIDE_KEY) || '').trim();
    if (override) return override;
  } catch {
    // ignore storage errors
  }

  const envEndpoint = (
    import.meta.env.VITE_TELEMETRY_ENDPOINT ||
    import.meta.env.VITE_TELEMETRY_WORKER_URL ||
    ''
  ).trim();

  if (envEndpoint) {
    return envEndpoint;
  }

  // Relative '/api/register' only resolves on Cloudflare Pages web hosting,
  // NOT inside native Capacitor (https://localhost), Electron (file://), or Tauri (tauri://localhost).
  if (isNativeOrLocalRuntime()) {
    return null;
  }

  return '/api/register';
};

const extractDeviceModel = (ua: string): string => {
  // Android UA example: Mozilla/5.0 (Linux; Android 14; SM-A546E Build/...)
  const androidMatch = ua.match(/Android\s+([\d.]+)(?:;\s*([^;)]+?))?(?:\s+Build\/|[;)])/i);
  if (androidMatch) {
    const osVer = androidMatch[1] ? `Android ${androidMatch[1]}` : 'Android';
    const model = androidMatch[2] && !/wv|Mobile/i.test(androidMatch[2]) ? androidMatch[2].trim() : '';
    return model ? `${model} (${osVer})` : osVer;
  }

  if (/iPhone/i.test(ua)) {
    const iosMatch = ua.match(/OS\s+([\d_]+)/i);
    return iosMatch ? `iPhone (iOS ${iosMatch[1].replace(/_/g, '.')})` : 'iPhone';
  }
  if (/iPad/i.test(ua)) {
    const iosMatch = ua.match(/OS\s+([\d_]+)/i);
    return iosMatch ? `iPad (iOS ${iosMatch[1].replace(/_/g, '.')})` : 'iPad';
  }
  if (/Windows NT/i.test(ua)) return 'Windows';
  if (/Mac OS X/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';

  return 'Unknown Device';
};

export const getDevicePlatformInfo = (): string => {
  const ua = navigator.userAgent || '';
  const win = window as any;
  const model = extractDeviceModel(ua);

  if (Capacitor.isNativePlatform()) {
    const platformName = Capacitor.getPlatform();
    const label = platformName === 'android' ? 'Android App (APK)' : platformName === 'ios' ? 'iOS App' : 'Native App';
    return `${model} · ${label}`;
  }

  if (ua.includes('Electron')) {
    return `${model} · Desktop (Electron)`;
  }

  if (win.__TAURI__ || win.__TAURI_INTERNALS__) {
    return `${model} · Desktop (Tauri)`;
  }

  if (window.matchMedia?.('(display-mode: standalone)').matches || win.navigator?.standalone) {
    return `${model} · PWA`;
  }

  return `${model} · Browser`;
};

const parseTelemetryResponse = async (res: Response): Promise<TelemetryResult> => {
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      ok: false,
      status: 'error',
      message: res.ok ? 'invalid_non_json_response' : `http_${res.status}`
    };
  }

  if (!res.ok || json?.status !== 'success') {
    return {
      ok: false,
      status: json?.status || 'error',
      message: json?.message || `http_${res.status}`
    };
  }

  return {
    ok: true,
    status: 'success',
    activeDays: typeof json.active_days === 'number' ? json.active_days : undefined,
    totalPings: typeof json.total_pings === 'number' ? json.total_pings : undefined
  };
};

let pingInFlight = false;
let hasPingedThisSession = false;
let lastPingDateInSession: string | null = null;

export const sendAppOpenPing = async (): Promise<TelemetryResult> => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, message: 'offline' };
  }

  const todayStr = getLocalDateString();
  // Send once per app launch/session (re-ping only if kept open across midnight)
  if (hasPingedThisSession && lastPingDateInSession === todayStr) {
    return { ok: true, status: 'already_pinged_this_session' };
  }

  const endpoint = getTelemetryEndpoint();
  if (!endpoint) {
    return { ok: false, message: 'telemetry_endpoint_not_configured' };
  }

  if (pingInFlight) {
    return { ok: false, message: 'ping_in_flight' };
  }

  pingInFlight = true;
  try {
    const payload = {
      action: 'ping',
      device_id: getOrCreateDeviceId(),
      device_type: getDevicePlatformInfo(),
      app_version: getAppVersion(),
      local_date: todayStr
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const parsed = await parseTelemetryResponse(res);
    if (parsed.ok) {
      hasPingedThisSession = true;
      lastPingDateInSession = todayStr;
      try {
        localStorage.removeItem(LEGACY_LAST_PING_DATE_KEY);
      } catch {
        // ignore
      }
    }
    return parsed;
  } catch (err: any) {
    return { ok: false, message: err?.message || 'network_error' };
  } finally {
    pingInFlight = false;
  }
};

export const submitFeedback = async (input: FeedbackPayloadInput): Promise<TelemetryResult> => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, message: 'offline' };
  }

  const endpoint = getTelemetryEndpoint();
  if (!endpoint) {
    return { ok: false, message: 'telemetry_endpoint_not_configured' };
  }

  const categoryLabels: Record<FeedbackPayloadInput['category'], string> = {
    bug: 'Bug',
    suggestion: 'Saran Fitur',
    other: 'Pesan'
  };

  try {
    const payload = {
      action: 'feedback',
      category: categoryLabels[input.category] || input.category,
      device_id: getOrCreateDeviceId(),
      device_type: getDevicePlatformInfo(),
      message: input.subject.trim()
        ? `[${input.subject.trim()}] ${input.message.trim()}`
        : input.message.trim(),
      contact: (input.contact || '').trim(),
      app_version: getAppVersion()
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const parsed = await parseTelemetryResponse(res);
    if (parsed.ok) {
      // Ensure this app open session is also recorded if initial ping had not succeeded yet
      sendAppOpenPing().catch(() => {});
    }
    return parsed;
  } catch (err: any) {
    return { ok: false, message: err?.message || 'network_error' };
  }
};
