import {useEffect, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export function NoticeHost() {
  return <div id="galone-notice-stack" className="pointer-events-none fixed inset-x-3 z-[100000000] mx-auto flex w-auto max-w-md flex-col gap-2" style={{top: 'calc(env(safe-area-inset-top, 0px) + var(--test-notice-height, 0px) + 84px)', maxHeight: 'max(88px, calc(var(--app-viewport-height, 100dvh) - 110px))', overflowY: 'auto'}}/>;
}
export default function NoticePortal({children}: {children: ReactNode}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {setHost(document.getElementById('galone-notice-stack'));}, []);
  return host ? createPortal(children, host) : null;
}
