import { useEffect, useState } from 'react';
import { createSimulator } from './simulator';

const wantsFirebase = import.meta.env.VITE_DATA_SOURCE === 'firebase';

export function useTonight() {
  const [snap, setSnap] = useState(null);
  const [actions, setActions] = useState(null);
  const [loadBlows, setLoadBlows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let source;
    let unsub = () => {};
    let cancelled = false;
    (async () => {
      try {
        if (wantsFirebase) {
          const { createFirebaseSource } = await import('./firebaseSource');
          source = createFirebaseSource();
        } else {
          source = createSimulator();
        }
        if (cancelled) return source.stop();
        unsub = source.subscribe(setSnap);
        setActions(source.actions);
        if (source.loadBlows) setLoadBlows(() => source.loadBlows);
      } catch (e) {
        setError(e);
      }
    })();
    return () => {
      cancelled = true;
      unsub();
      source?.stop();
    };
  }, []);

  return { snap, actions, loadBlows, error };
}
