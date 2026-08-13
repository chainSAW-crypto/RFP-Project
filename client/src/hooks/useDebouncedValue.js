import { useEffect, useState } from 'react';

/**
 * Trails a fast-changing value (a search box) so it can be used as a query key
 * without firing a request per keystroke.
 */
export default function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return debounced;
}
