'use client';

import { useCallback, useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

function userIsWorking() {
  const active = document.activeElement;
  return Boolean(
    document.hidden ||
    document.querySelector(
      'dialog[open], [role="dialog"], .modal-backdrop, .custom-period[open], [aria-busy="true"]',
    ) ||
    (active instanceof HTMLElement &&
      active.matches('input, select, textarea, [contenteditable="true"]')),
  );
}

export function BackgroundRefresh() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();

  const refresh = useCallback(
    (automatic = false) => {
      if (automatic && userIsWorking()) return;
      startTransition(() => router.refresh());
    },
    [router],
  );

  useEffect(() => {
    const interval = window.setInterval(() => refresh(true), 30_000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  return (
    <button
      className="refresh-data-button"
      type="button"
      onClick={() => refresh(false)}
      disabled={refreshing}
      title="Atualizar dados agora"
    >
      <RefreshCw className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Atualizando…' : 'Atualizar'}</span>
    </button>
  );
}
