import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  playCheckClick,
  playStepTransition,
  playTypeTick,
  playVerifiedChime,
  unlockAudio,
} from '../utils/soundEffects';

interface WelcomeIntroViewProps {
  onDone: () => void;
}

const HERO_VIDEO_SRC =
  '/assets/aistudio/From_Klickpin.com-_42_Fresh_Sleep_Routine_Tips_for_Spring-pin-id-1032802127028509570_4251e99a.mp4';

const LINE_1 = 'Welcome to qxInfo.net Community';
const LINE_2 =
  'Thank you for joining our community. Get ready to complete your registration, review our agreement terms, and verify your authorized account.';

export function WelcomeIntroView({ onDone }: WelcomeIntroViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [line1Shown, setLine1Shown] = useState('');
  const [line2Shown, setLine2Shown] = useState('');
  const [finishedTyping, setFinishedTyping] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const applySlowMotion = () => {
      video.defaultPlaybackRate = 0.45;
      video.playbackRate = 0.45;
    };

    applySlowMotion();
    video.addEventListener('loadedmetadata', applySlowMotion);
    video.addEventListener('play', applySlowMotion);
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // autoplay handled by browser policy
      });
    }

    return () => {
      video.removeEventListener('loadedmetadata', applySlowMotion);
      video.removeEventListener('play', applySlowMotion);
    };
  }, []);

  useEffect(() => {
    void unlockAudio();
    const handlePointer = () => void unlockAudio();
    window.addEventListener('pointerdown', handlePointer, { once: true });
    return () => window.removeEventListener('pointerdown', handlePointer);
  }, []);

  // Dedicated auto-typing welcome sequence with VFX sounds -> auto-hide to Member Registration
  useEffect(() => {
    let cancelled = false;
    let timerId = 0;
    let i1 = 0;
    let i2 = 0;

    const typeLine1 = () => {
      if (cancelled) return;
      i1 += 1;
      setLine1Shown(LINE_1.slice(0, i1));
      if (LINE_1[i1 - 1] !== ' ') playTypeTick(mutedRef.current);
      if (i1 < LINE_1.length) {
        timerId = window.setTimeout(typeLine1, 46);
      } else {
        timerId = window.setTimeout(typeLine2, 240);
      }
    };

    const typeLine2 = () => {
      if (cancelled) return;
      i2 += 1;
      setLine2Shown(LINE_2.slice(0, i2));
      if (i2 % 2 === 0 && LINE_2[i2 - 1] !== ' ') playTypeTick(mutedRef.current);
      if (i2 < LINE_2.length) {
        timerId = window.setTimeout(typeLine2, 22);
      } else {
        setFinishedTyping(true);
        playVerifiedChime(mutedRef.current);
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          setLeaving(true);
          playStepTransition(mutedRef.current);
          timerId = window.setTimeout(() => {
            if (cancelled) return;
            onDoneRef.current();
          }, 300);
        }, 1450);
      }
    };

    timerId = window.setTimeout(typeLine1, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, []);

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    if (!next) {
      await unlockAudio();
      playCheckClick(false);
    }
  };

  const handleSkip = () => {
    void unlockAudio();
    playStepTransition(mutedRef.current);
    setLeaving(true);
    window.setTimeout(() => {
      onDoneRef.current();
    }, 220);
  };

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-[#040614] text-white">
      <video
        ref={videoRef}
        src={HERO_VIDEO_SRC}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none blur-[8px] scale-105 transform-gpu will-change-transform"
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-b from-[#040614]/70 via-[#040614]/56 to-[#040614]/88 pointer-events-none"
      />

      <div className="relative z-10 h-full w-full max-w-4xl mx-auto px-6 py-6 flex flex-col justify-between">
        <header className="flex items-center justify-between">
          <span className="text-xl font-bold tracking-tight text-white">qxInfo.net</span>
          <button
            type="button"
            onClick={() => void toggleMute()}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
            <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound On'}</span>
          </button>
        </header>

        <main
          className={`my-auto flex flex-col items-center text-center space-y-6 ${
            leaving ? 'animate-step-out' : 'animate-step-in'
          }`}
        >
          <div className="h-20 flex items-center justify-center">
            {finishedTyping ? (
              <div className="animate-verified-pop w-18 h-18 rounded-2xl bg-emerald-400/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shadow-lg shadow-emerald-500/15">
                <BadgeCheck className="w-10 h-10" />
              </div>
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-cyan-400/15 border border-cyan-400/30 text-cyan-300 flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
            )}
          </div>

          <div className="space-y-4 max-w-2xl">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight text-white min-h-[1.25em]">
              {line1Shown}
              {line1Shown.length < LINE_1.length && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[3px] h-[0.88em] bg-cyan-300 ml-1 align-middle animate-typing-caret"
                />
              )}
            </h1>
            <p className="text-sm sm:text-lg text-slate-200/90 leading-relaxed min-h-[3.2em]">
              {line2Shown}
              {line1Shown.length >= LINE_1.length && !finishedTyping && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[2px] h-[0.95em] bg-cyan-300 ml-0.5 align-middle animate-typing-caret"
                />
              )}
            </p>
          </div>

          {finishedTyping ? (
            <p className="text-xs sm:text-sm font-medium text-emerald-300 animate-step-in">
              Opening Member Registration...
            </p>
          ) : (
            <button
              type="button"
              onClick={handleSkip}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 underline-offset-4 hover:underline cursor-pointer pt-2"
            >
              Skip
            </button>
          )}
        </main>

        <div className="h-4" />
      </div>
    </div>
  );
}
