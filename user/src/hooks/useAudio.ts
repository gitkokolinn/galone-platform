import { useEffect, useRef, useCallback, useState } from 'react';

export type SoundEffect =
  | 'start'
  | 'close'
  | 'end'
  | 'resultsOpened'
  | 'cancelled'
  | 'congratulations'
  | 'nowon';

export interface UseAudioReturn {
  isMuted: boolean;
  audioUnlocked: boolean;
  setMuted: (muted: boolean) => void;
  setBgVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  playEffect: (effect: SoundEffect) => void;
  stopBgMusic: () => void;
}

const SFX_FILES: Record<SoundEffect, string> = {
  start:           '/songs/start.mp3',
  close:           '/songs/close.mp3',
  end:             '/songs/end.mp3',
  resultsOpened:   '/songs/resultsOpened.mp3',
  cancelled:       '/songs/cancelled.mp3',
  congratulations: '/songs/congratulations.mp3',
  nowon:           '/songs/nowon.mp3',
};

const BG_TRACKS = ['/songs/beat1.mp3', '/songs/beat2.mp3'];

export const useAudio = ({
  bgVolume:  initialBg  = 0.4,
  sfxVolume: initialSfx = 0.9,
}: {
  bgVolume?:  number;
  sfxVolume?: number;
} = {}): UseAudioReturn => {

  const [isMuted,       setIsMutedState]  = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  const isMutedRef      = useRef(false);
  const bgVolRef        = useRef(initialBg);
  const sfxVolRef       = useRef(initialSfx);
  const unlockedRef     = useRef(false);
  const bgAudioRef      = useRef<HTMLAudioElement | null>(null);
  const sfxAudioRef     = useRef<HTMLAudioElement | null>(null);
  const currentTrackRef = useRef(0);
  const bgStartedRef    = useRef(false);

  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);

  const playNextTrack = useCallback(() => {
    const src   = BG_TRACKS[currentTrackRef.current % BG_TRACKS.length];
    const audio = new Audio(src);
    audio.volume = isMutedRef.current ? 0 : bgVolRef.current;

    audio.onerror = () =>
      console.error('[useAudio] Cannot load BG track:', src, '— check /public/songs/');

    audio.onended = () => {
      currentTrackRef.current = (currentTrackRef.current + 1) % BG_TRACKS.length;
      playNextTrack();
    };

    bgAudioRef.current?.pause();
    bgAudioRef.current = audio;
    audio.play().catch((e) => console.warn('[useAudio] BG play failed:', e.message));
  }, []);

  const startBgMusic = useCallback(() => {
    if (bgStartedRef.current) {
      if (bgAudioRef.current?.paused) bgAudioRef.current.play().catch(() => {});
      return;
    }
    bgStartedRef.current = true;
    playNextTrack();
  }, [playNextTrack]);

  const stopBgMusic = useCallback(() => {
    bgAudioRef.current?.pause();
    bgStartedRef.current = false;
  }, []);

  useEffect(() => {
    if (unlockedRef.current) return;

    const unlock = () => {
      if (unlockedRef.current) return;
      unlockedRef.current = true;
      setAudioUnlocked(true);
      startBgMusic();
      window.removeEventListener('click',      unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown',    unlock);
    };

    unlock();

    window.addEventListener('click',      unlock);
    window.addEventListener('touchstart', unlock);
    window.addEventListener('keydown',    unlock);

    return () => {
      window.removeEventListener('click',      unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown',    unlock);
    };
  }, [startBgMusic]);

  const playEffect = useCallback((effect: SoundEffect) => {
    if (!unlockedRef.current) return;

    if (sfxAudioRef.current) {
      sfxAudioRef.current.pause();
      sfxAudioRef.current.currentTime = 0;
    }

    const audio = new Audio(SFX_FILES[effect]);
    audio.volume = isMutedRef.current ? 0 : sfxVolRef.current;
    audio.onerror = () => console.error('[useAudio] Cannot load SFX:', SFX_FILES[effect]);
    sfxAudioRef.current = audio;
    audio.play().catch((e) => console.warn('[useAudio] SFX failed:', e.message));
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    setIsMutedState(muted);
    isMutedRef.current = muted;
    if (bgAudioRef.current)  bgAudioRef.current.volume  = muted ? 0 : bgVolRef.current;
    if (sfxAudioRef.current) sfxAudioRef.current.volume = muted ? 0 : sfxVolRef.current;
  }, []);

  const setBgVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    bgVolRef.current = clamped;
    if (bgAudioRef.current && !isMutedRef.current) bgAudioRef.current.volume = clamped;
  }, []);

  const setSfxVolume = useCallback((v: number) => {
    sfxVolRef.current = Math.max(0, Math.min(1, v));
  }, []);

  useEffect(() => {
    const handle = () => {
      if (!bgAudioRef.current || !bgStartedRef.current) return;
      if (document.hidden) {
        bgAudioRef.current.pause();
      } else if (!isMutedRef.current) {
        bgAudioRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handle);
    return () => document.removeEventListener('visibilitychange', handle);
  }, []);

  useEffect(() => {
    return () => {
      bgAudioRef.current?.pause();
      sfxAudioRef.current?.pause();
    };
  }, []);

  return {
    isMuted,
    audioUnlocked,
    setMuted,
    setBgVolume,
    setSfxVolume,
    playEffect,
    stopBgMusic,
  };
};

export const useGameAudio = (
  audio:          UseAudioReturn,
  drawingStatus:  string | undefined,
  personalResult: { has_won: boolean } | null,
) => {
  const prevStatusRef         = useRef<string | undefined>(undefined);
  const prevPersonalResultRef = useRef<{ has_won: boolean } | null>(null);

  useEffect(() => {
    if (!drawingStatus) return;
    if (drawingStatus === prevStatusRef.current) return;
    const prev = prevStatusRef.current;
    prevStatusRef.current = drawingStatus;
    if (prev === undefined) return;

    switch (drawingStatus) {
      case 'betting_open':      audio.playEffect('start');         break;
      case 'betting_closed':    audio.playEffect('close');         break;
      case 'results_announced': audio.playEffect('resultsOpened'); break;
      case 'closed_for_today':  audio.playEffect('end');           break;
      case 'drawing_cancelled': audio.playEffect('cancelled');     break;
    }
  }, [drawingStatus, audio]);

  useEffect(() => {
    if (!personalResult) return;
    if (personalResult === prevPersonalResultRef.current) return;
    prevPersonalResultRef.current = personalResult;
  }, [personalResult, audio]);
};
