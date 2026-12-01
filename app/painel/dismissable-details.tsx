'use client';

import {
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

export function DismissableDetails({
  children,
  ...props
}: ComponentPropsWithoutRef<'details'>) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function closeWhenClickingOutside(event: PointerEvent) {
      const details = detailsRef.current;
      if (
        details?.open &&
        event.target instanceof Node &&
        !details.contains(event.target)
      ) {
        details.open = false;
      }
    }

    document.addEventListener('pointerdown', closeWhenClickingOutside);
    return () =>
      document.removeEventListener('pointerdown', closeWhenClickingOutside);
  }, []);

  function closeWithEscape(event: ReactKeyboardEvent<HTMLDetailsElement>) {
    if (event.key === 'Escape' && detailsRef.current?.open) {
      detailsRef.current.open = false;
      detailsRef.current.querySelector<HTMLElement>('summary')?.focus();
    }
  }

  return (
    <details ref={detailsRef} onKeyDown={closeWithEscape} {...props}>
      {children}
    </details>
  );
}
