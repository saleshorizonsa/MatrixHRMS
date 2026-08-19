import { useEffect, useRef } from 'react';

/**
 * Allows a page to handle SmartSearch results contextually instead of
 * navigating away. The handler receives (result, event). Call
 * event.preventDefault() to signal that the page handled the selection
 * and SmartSearch should NOT navigate.
 *
 * @param {(result: object, event: CustomEvent) => void} handler
 */
export function useSmartSearchIntegration(handler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const listener = (e) => {
      handlerRef.current(e.detail, e);
    };
    window.addEventListener('smartSearchSelect', listener);
    return () => window.removeEventListener('smartSearchSelect', listener);
  }, []);
}