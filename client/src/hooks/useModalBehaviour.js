import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The keyboard contract every dialog is expected to honour: Escape closes it,
 * Tab stays inside it, focus starts in it and goes back where it came from, and
 * the page behind it doesn't scroll.
 *
 * Returns a ref to put on the dialog element.
 *
 * `onEscape` is left out (pass null) while a dialog is mid-submit, so a stray
 * keypress can't dismiss the confirmation for an action already in flight.
 */
export default function useModalBehaviour(onEscape) {
  const ref = useRef(null);
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;

  useEffect(() => {
    const node = ref.current;
    const previouslyFocused = document.activeElement;

    // Move focus in, preferring the first control over the dialog itself.
    const focusables = node?.querySelectorAll(FOCUSABLE);
    (focusables?.[0] || node)?.focus?.();

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        escapeRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !node) return;

      // Re-read on each Tab: buttons enable and disable while a dialog works.
      const items = [...node.querySelectorAll(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (!items.length) return;

      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  return ref;
}
