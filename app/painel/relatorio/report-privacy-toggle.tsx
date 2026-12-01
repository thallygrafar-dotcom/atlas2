'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';

const VISIBLE_CLASS = 'report-data-visible';

export function ReportPrivacyToggle() {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle(VISIBLE_CLASS, revealed);

    return () => {
      document.documentElement.classList.remove(VISIBLE_CLASS);
    };
  }, [revealed]);

  return (
    <button
      className="report-privacy-toggle"
      type="button"
      aria-pressed={revealed}
      aria-label={
        revealed ? 'Ocultar dados sensíveis' : 'Mostrar dados sensíveis'
      }
      onClick={() => setRevealed((current) => !current)}
    >
      {revealed ? <EyeOff /> : <Eye />}
      <span>{revealed ? 'Ocultar dados' : 'Mostrar dados'}</span>
    </button>
  );
}
