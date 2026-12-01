'use client';

import { useEffect, useState } from 'react';
import { BellRing, Check, LoaderCircle } from 'lucide-react';

function applicationServerKey(value: string) {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replaceAll('-', '+').replaceAll('_', '/');
  const binary = window.atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function isIosOutsideHomeScreen() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return ios && !standalone;
}

export function PushNotifications() {
  const [status, setStatus] = useState<
    'idle' | 'loading' | 'enabled' | 'unsupported'
  >('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setStatus('unsupported');
      return;
    }
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setStatus(subscription ? 'enabled' : 'idle'))
      .catch(() => setStatus('idle'));
  }, []);

  async function activate() {
    if (status === 'enabled' || status === 'loading') return;
    if (isIosOutsideHomeScreen()) {
      setMessage(
        'No iPhone, adicione o ClickAtlas à Tela de Início, abra pelo ícone e toque aqui novamente.',
      );
      return;
    }
    setStatus('loading');
    setMessage('');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        throw new Error(
          'Você precisa tocar em Permitir para receber os avisos.',
        );
      }
      const keyResponse = await fetch('/api/push/public-key', {
        cache: 'no-store',
      });
      const keyResult = (await keyResponse.json()) as {
        publicKey?: string;
        error?: string;
      };
      if (!keyResponse.ok || !keyResult.publicKey) {
        throw new Error(keyResult.error || 'Não foi possível ativar.');
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(
          keyResult.publicKey,
        ) as BufferSource,
      });
      const response = await fetch('/api/push/subscriptions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!response.ok) throw new Error('Não foi possível salvar a ativação.');
      setStatus('enabled');
      setMessage('Checkout e venda serão avisados neste aparelho.');
    } catch (error) {
      setStatus('idle');
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <div className="push-notification-control">
      <button
        className="topbar-link"
        type="button"
        onClick={activate}
        disabled={status === 'loading' || status === 'enabled'}
      >
        {status === 'loading' ? (
          <LoaderCircle className="push-spinner" />
        ) : status === 'enabled' ? (
          <Check />
        ) : (
          <BellRing />
        )}
        <span>
          {status === 'enabled' ? 'Notificações ativas' : 'Ativar notificações'}
        </span>
      </button>
      {message && <small>{message}</small>}
    </div>
  );
}
