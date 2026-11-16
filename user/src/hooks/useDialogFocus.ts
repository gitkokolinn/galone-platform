import { useEffect, useRef } from 'react';

export function useDialogFocus(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const selector = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
    const controls = () => Array.from(ref.current?.querySelectorAll<HTMLElement>(selector) ?? []).filter(el => el.getClientRects().length > 0);
    const timer = requestAnimationFrame(() => controls()[0]?.focus({preventScroll:true}));
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); }
      if (event.key !== 'Tab') return;
      const all = controls(); const first = all[0]; const last = all[all.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !ref.current?.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !ref.current?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      cancelAnimationFrame(timer); document.removeEventListener('keydown', keydown);
      const canReturn = previous?.isConnected && previous !== document.body && !previous.closest('[inert], [aria-hidden="true"]');
      const target = canReturn ? previous : document.querySelector<HTMLElement>('header button[aria-controls$="-navigation"]');
      target?.focus({preventScroll:true});
    };
  }, [open]);
  return ref;
}
