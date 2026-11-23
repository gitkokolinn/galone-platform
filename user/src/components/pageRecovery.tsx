import {Component, useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import {Link, useInRouterContext, useLocation} from 'react-router-dom';
import {translate, useLanguage} from '../i18n';

type RecoveryMode = 'loading' | 'error' | 'missing';
type RecoveryOptions = {onRetry?: () => void; homePath?: string};

function isChunkError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /dynamically imported module|module script|loading (?:css )?chunk|importing a module|unable to preload css/i.test(message);
}

function RecoveryCard({mode, onRetry, homePath}: {mode: RecoveryMode} & RecoveryOptions) {
  const [language] = useLanguage(), t = (key: string) => translate(key, language);
  const inRouter = useInRouterContext();
  const canGoBack = inRouter && Number(window.history.state?.idx) > 0;
  const home = homePath ?? (window.location.pathname === '/' ? '/preview' : '/');
  const [slow, setSlow] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 12000);
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    // The connection may change between the initial render and subscription.
    update();
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const retry = () => {
    // Keep the recovery view instead of navigating to the browser's offline page.
    if (navigator.onLine === false) return;
    if (onRetry) onRetry();
    else window.location.reload();
  };
  return <main className="page-recovery" data-page-recovery={mode} aria-busy={mode === 'loading'}>
    <section role={mode === 'error' ? 'alert' : 'status'}>
      {mode === 'loading' && <span className="page-recovery-spinner" aria-hidden="true"/>}
      <h1>{t(!online && mode !== 'missing' ? 'app_recovery_offline_title' : 'page_' + mode + '_title')}</h1>
      <p>{t(!online && mode !== 'missing' ? 'app_recovery_offline_help' : mode === 'loading' && slow ? 'page_loading_slow' : 'page_' + mode + '_help')}</p>
      <div>
        {mode !== 'missing' && (mode !== 'loading' || slow || !online) && <button type="button" data-page-retry disabled={!online} onClick={retry}>{t('page_retry')}</button>}
        {canGoBack && <button type="button" data-page-back onClick={() => window.history.back()}>{t('page_back')}</button>}
        {inRouter ? <Link data-page-home to={home}>{t('page_home')}</Link> : <a data-page-home href={home} aria-disabled={!online || undefined} onClick={event => {if (navigator.onLine === false) event.preventDefault();}}>{t('page_home')}</a>}
      </div>
    </section>
  </main>;
}

// This boundary also works above the router/providers, so an initialization or
// provider render error cannot remove every recovery control from the root.
export class AppBoundary extends Component<{children: ReactNode; resetKey?: string}, {failed: boolean; error: unknown}> {
  state: {failed: boolean; error: unknown} = {failed: false, error: null};
  static getDerivedStateFromError(error: unknown) { return {failed: true, error}; }
  componentDidUpdate(previous: Readonly<{children: ReactNode; resetKey?: string}>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({failed: false, error: null});
    }
  }
  private retry = () => {
    // Browsers/React cache rejected lazy imports. An explicit online retry gets
    // the current manifest; ordinary render failures can recover locally.
    if (isChunkError(this.state.error)) window.location.reload();
    else this.setState({failed: false, error: null});
  };
  render() {
    return this.state.failed ? <RecoveryCard mode="error" onRetry={this.retry}/> : this.props.children;
  }
}

export function PageBoundary({children}: {children: ReactNode}) {
  const location = useLocation();
  return <AppBoundary resetKey={location.pathname}>{children}</AppBoundary>;
}
export const PageLoading = (props: RecoveryOptions) => <RecoveryCard mode="loading" {...props}/>;
export const PageError = (props: RecoveryOptions) => <RecoveryCard mode="error" {...props}/>;
export const PageNotFound = () => <RecoveryCard mode="missing"/>;
