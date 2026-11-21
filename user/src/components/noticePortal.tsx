import {useEffect, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export function NoticeHost() {
  return <div id="galone-notice-stack" className="notice-stack pointer-events-none fixed inset-x-3 z-[100000000] mx-auto flex w-auto max-w-sm flex-col gap-1.5"/>;
}
export default function NoticePortal({children}: {children: ReactNode}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {setHost(document.getElementById('galone-notice-stack'));}, []);
  return host ? createPortal(children, host) : null;
}
