import {useEffect, useState} from 'react';

// Important Live presentations take the full width. Keep the panel closed
// afterwards until the viewer explicitly opens it again.
export function useActivityPanel(blocked: boolean) {
  const [collapsed, setCollapsed] = useState(true);
  useEffect(() => { if (blocked) setCollapsed(true); }, [blocked]);
  useEffect(() => {
    const close = () => setCollapsed(true);
    window.addEventListener('galone:bet-cancelled', close);
    return () => window.removeEventListener('galone:bet-cancelled', close);
  }, []);
  return [blocked || collapsed, setCollapsed] as const;
}
