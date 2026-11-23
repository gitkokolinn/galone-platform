import {Suspense, useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {Outlet, Route, Routes} from 'react-router-dom';
import {PageBoundary, PageLoading} from './pageRecovery';

function HomeContext({value}: {value: unknown}) {
  return <Outlet context={value}/>;
}

// Keep a visited home mounted in its own route/context. Its fresh context still
// receives server updates while another page occupies the opaque foreground.
// A direct visit to another page does not create a player in the background.
export default function PersistentHome({active, ownerKey, homePath, context, children}: {
  active: boolean;
  ownerKey: string;
  homePath: string;
  context: unknown;
  children: ReactNode;
}) {
  const [visitedOwner, setVisitedOwner] = useState<string | null>(() => active ? ownerKey : null);
  const host = useRef<HTMLElement | null>(null);
  useEffect(() => {if (active) setVisitedOwner(ownerKey);}, [active, ownerKey]);
  useLayoutEffect(() => {
    if (!active && document.fullscreenElement && host.current?.contains(document.fullscreenElement)) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, [active]);
  if (!active && visitedOwner !== ownerKey) return null;
  return <main
    ref={host}
    key={ownerKey}
    id={active ? 'main-content' : undefined}
    tabIndex={active ? -1 : undefined}
    data-persistent-home
    data-home-active={active ? 'true' : 'false'}
    aria-hidden={!active || undefined}
    inert={!active}
    className={`persistent-home ${active ? 'persistent-home-active' : 'persistent-home-background'}`}
  >
    <PageBoundary><Suspense fallback={<PageLoading/>}>
      <Routes location={homePath}>
        <Route element={<HomeContext value={context}/>}>
          <Route index element={children}/>
        </Route>
      </Routes>
    </Suspense></PageBoundary>
  </main>;
}
