import { api } from './api.js';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function getPushEnvironmentInfo() {
  const isSecure = window.isSecureContext;
  const hasSw = 'serviceWorker' in navigator;
  const hasPush = 'PushManager' in window;
  const hasNotification = 'Notification' in window;
  const permission = hasNotification ? Notification.permission : 'unsupported';
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  return {
    supported: isSecure && hasSw && hasPush && hasNotification,
    isSecure,
    hasSw,
    hasPush,
    permission,
    isIos,
    isStandalone,
  };
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch (err) {
    console.warn('SW register error:', err);
    return null;
  }
}

export async function getCurrentSubscription() {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  if (!reg?.pushManager) return null;
  return reg.pushManager.getSubscription();
}

export async function subscribeDevicePush() {
  const env = getPushEnvironmentInfo();
  if (!env.isSecure) {
    throw new Error(
      'Web Push требует HTTPS (или localhost). Откройте сайт по https:// или используйте ntfy / Telegram.'
    );
  }
  if (!env.supported) {
    throw new Error('Этот браузер не поддерживает Web Push уведомления.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Браузер отклонил разрешение на показ уведомлений.');
  }

  await registerServiceWorker();
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api.getVapidPublicKey();

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await api.subscribePush(sub.toJSON());
  return sub;
}

export async function syncExistingPushSubscription() {
  try {
    const env = getPushEnvironmentInfo();
    if (!env.supported || env.permission !== 'granted') return false;
    const sub = await getCurrentSubscription();
    if (!sub) return false;
    await api.subscribePush(sub.toJSON());
    return true;
  } catch {
    return false;
  }
}

export async function unsubscribeDevicePush() {
  const sub = await getCurrentSubscription();
  if (!sub) return false;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  await api.unsubscribePush(endpoint);
  return true;
}
