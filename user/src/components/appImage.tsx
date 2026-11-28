import {useEffect, useRef, useState} from 'react';
import type {ImgHTMLAttributes} from 'react';
import './appImage.css';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> & {src: string; alt: string};

function retrySource(src: string, attempt: number) {
  if (!attempt || /^(?:data|blob):/i.test(src)) return src;
  const url = new URL(src, window.location.href);
  url.searchParams.set('image-retry', String(attempt));
  return url.href;
}

function ImageAttempt({src, srcSet, sizes, className = '', style, onLoad, onError, ...props}: Props) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const target = useRef(src), automaticRetries = useRef(0);

  useEffect(() => {
    if (status !== 'error') return;
    const retry = () => {
      if (navigator.onLine === false || document.hidden) return false;
      setStatus('loading');
      setAttempt(value => value + 1);
      return true;
    };
    const automatic = () => {if (automaticRetries.current < 2 && retry()) automaticRetries.current++;};
    const reconnect = () => {automaticRetries.current = 0; retry();};
    const resume = () => {if (!document.hidden) automatic();};
    let timer: number | undefined;
    if (navigator.onLine !== false && !document.hidden && automaticRetries.current < 2) {
      timer = window.setTimeout(automatic, automaticRetries.current === 0 ? 750 : 2000);
    }
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [status, attempt]);

  return <span className={`app-image ${className}`} style={style} data-image-state={status}>
    {status !== 'loaded' && <span className="app-image-placeholder" aria-hidden="true"/>}
    <img {...props} key={attempt} src={attempt ? retrySource(target.current, attempt) : src} srcSet={attempt ? undefined : srcSet} sizes={sizes}
      className="app-image-content" data-image-attempt={attempt}
      onLoad={event => {automaticRetries.current = 0; setStatus('loaded'); onLoad?.(event);}}
      onError={event => {target.current = event.currentTarget.currentSrc || src; setStatus('error'); onError?.(event);}}/>
  </span>;
}

// A changed artwork/language starts a new lifecycle and cancels the old retry.
export default function AppImage(props: Props) {
  return <ImageAttempt key={`${props.src}|${props.srcSet ?? ''}`} {...props}/>;
}
