'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FlaskConical, LoaderCircle } from 'lucide-react';

export function TestCheckoutButton() {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');

  async function runTest() {
    setRunning(true);
    setMessage('');
    try {
      const response = await fetch('/api/checkout-test/run', {
        method: 'POST',
      });
      const result = (await response.json()) as {
        telegramSent?: boolean;
        pushSent?: boolean;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || 'Não foi possível executar o teste.');
      }
      setMessage(
        result.telegramSent || result.pushSent
          ? 'Teste enviado. Confira o aplicativo e o Telegram.'
          : 'Nenhuma notificação foi enviada. Confira as configurações.',
      );
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="checkout-test-action">
      <button
        className="primary-button"
        type="button"
        onClick={runTest}
        disabled={running}
      >
        {running ? <LoaderCircle className="push-spinner" /> : <FlaskConical />}
        {running ? 'Testando...' : 'Testar agora'}
      </button>
      {message && <small>{message}</small>}
    </div>
  );
}
