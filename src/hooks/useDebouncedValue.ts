import { useEffect, useState } from 'react';
import { SEARCH_DEBOUNCE_MS } from '../constants/config';

/**
 * Returns a debounced copy of `value` that only updates after `delayMs` of inactivity.
 * Used to avoid redundant filter and search recomputations on rapid typing.
 */
export function useDebouncedValue<T>(value: T, delayMs = SEARCH_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
