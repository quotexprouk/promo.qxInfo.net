import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, LogOut, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { BLUEPRINT_LIMITS, TELEGRAM_PATTERN, type OnboardingDetails } from '../types';
import {
  playCheckClick,
  playStepTransition,
  unlockAudio,
} from '../utils/soundEffects';

interface OnboardingViewProps {
  defaultFirstName?: string;
  defaultLastName?: string;
  defaultTelegramUsername?: string;
  onSave: (details: OnboardingDetails) => Promise<void>;
  onSignOut: () => Promise<void>;
  errorMessage?: string | null;
}

const HERO_VIDEO_SRC =
  '/assets/aistudio/From_Klickpin.com-_42_Fresh_Sleep_Routine_Tips_for_Spring-pin-id-1032802127028509570_4251e99a.mp4';

export function OnboardingView({
  defaultFirstName = '',
  defaultLastName = '',
  defaultTelegramUsername = '',
  onSave,
  onSignOut,
  errorMessage,
}: OnboardingViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [firstName, setFirstName] = useState(defaultFirstName);
  const [lastName, setLastName] = useState(defaultLastName);
  const [telegramUsername, setTelegramUsername] = useState(defaultTelegramUsername);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Play crisp reveal VFX sound when Member Registration page opens
  useEffect(() => {
    let active = true;
    void unlockAudio().then(() => {
      if (active) playStepTransition(mutedRef.current);
    });
    return () => {
      active = false;
    };
  }, []);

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

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    if (!next) {
      await unlockAudio();
      playCheckClick(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    void unlockAudio();
    setLocalError(null);

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const rawTelegram = telegramUsername.trim().replace(/\s+/g, '');
    const normalizedTelegram = rawTelegram
      ? rawTelegram.startsWith('@')
        ? rawTelegram
        : `@${rawTelegram}`
      : '';

    if (!cleanFirst) {
      setLocalError('অনুগ্রহ করে আপনার ফার্স্ট নেম লিখুন।');
      return;
    }
    if (!cleanLast) {
      setLocalError('অনুগ্রহ করে আপনার লাস্ট নেম লিখুন।');
      return;
    }
    if (
      normalizedTelegram.length < BLUEPRINT_LIMITS.TELEGRAM_MIN ||
      normalizedTelegram.length > BLUEPRINT_LIMITS.TELEGRAM_MAX ||
      !TELEGRAM_PATTERN.test(normalizedTelegram)
    ) {
      setLocalError('অনুগ্রহ করে একটি সঠিক Telegram Username লিখুন (যেমন: @username)।');
      return;
    }
    if (!agreed) {
      setLocalError('এগিয়ে যেতে নিচের এগ্রিমেন্ট টিকমার্কে ক্লিক করুন।');
      return;
    }

    setSaving(true);
    try {
      playStepTransition(mutedRef.current);
      await onSave({
        firstName: cleanFirst.slice(0, BLUEPRINT_LIMITS.FIRST_NAME_MAX),
        lastName: cleanLast.slice(0, BLUEPRINT_LIMITS.LAST_NAME_MAX),
        telegramUsername: normalizedTelegram.slice(0, BLUEPRINT_LIMITS.TELEGRAM_MAX),
        agreementAccepted: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const combinedError = localError || errorMessage;

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-auto no-scrollbar bg-[#040614] text-white">
      {/* Matching blurred slow-motion animated background */}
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
        className="fixed inset-0 bg-gradient-to-b from-[#040614]/65 via-[#040614]/52 to-[#040614]/84 pointer-events-none"
      />

      <div className="relative z-10 min-h-[100dvh] w-full max-w-6xl mx-auto px-5 sm:px-8 lg:px-14 py-6 sm:py-8 flex flex-col justify-between gap-8">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4">
          <span className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            qxInfo.net
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void toggleMute()}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
              <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound On'}</span>
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        {/* Clean centered Member Registration Box (no inline welcome card) */}
        <main className="my-auto flex items-center justify-center py-4 animate-step-in">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="w-full max-w-md rounded-2xl p-6 sm:p-8 bg-[#070D22]/82 backdrop-blur-xl border border-white/15 shadow-2xl space-y-5"
          >
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-cyan-300">Member Registration</p>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                আপনার তথ্য পূরণ করুন
              </h1>
              <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
                শুরু করার আগে নিচের তথ্যগুলো দিয়ে Agreement টিকমার্ক করে সেভ করুন।
              </p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="onb-first-name" className="text-xs font-medium text-slate-200 block">
                    First Name
                  </label>
                  <input
                    id="onb-first-name"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.FIRST_NAME_MAX}
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="First name"
                    className="w-full h-11 px-3.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/70"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="onb-last-name" className="text-xs font-medium text-slate-200 block">
                    Last Name
                  </label>
                  <input
                    id="onb-last-name"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.LAST_NAME_MAX}
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Last name"
                    className="w-full h-11 px-3.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/70"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="onb-telegram" className="text-xs font-medium text-slate-200 block">
                  Telegram Username
                </label>
                <input
                  id="onb-telegram"
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={BLUEPRINT_LIMITS.TELEGRAM_MAX}
                  value={telegramUsername}
                  onChange={(e) => {
                    setTelegramUsername(e.target.value.replace(/[^@a-zA-Z0-9_]/g, ''));
                    if (localError) setLocalError(null);
                  }}
                  placeholder="@yourusername"
                  className="w-full h-11 px-3.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/70"
                />
              </div>

              {/* Agreement Checkmark */}
              <button
                type="button"
                role="checkbox"
                aria-checked={agreed}
                onClick={() => {
                  void unlockAudio();
                  const next = !agreed;
                  if (next) playCheckClick(mutedRef.current);
                  setAgreed(next);
                  if (localError) setLocalError(null);
                }}
                className="w-full flex items-start gap-3 text-left p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
              >
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                    agreed
                      ? 'bg-cyan-400 border-cyan-400 text-[#040614]'
                      : 'border-white/35 bg-transparent'
                  }`}
                >
                  {agreed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
                <span className="text-xs text-slate-200 leading-relaxed">
                  আমি qxInfo.net-এর সব নিয়ম ও এগ্রিমেন্টে সম্মতি জানাচ্ছি এবং আমার প্রদত্ত তথ্য সঠিক বলে নিশ্চিত করছি।
                </span>
              </button>
            </div>

            {combinedError && (
              <p role="alert" className="text-xs text-rose-300 leading-relaxed">
                {combinedError}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 active:scale-[0.99] text-[#040614] font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <span>{saving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-300/80 pt-0.5">
              <ShieldCheck className="w-4 h-4 shrink-0 text-cyan-300" />
              <span>আপনার টেলিগ্রাম ইউজারনেম ও তথ্য সম্পূর্ণ প্রাইভেট থাকবে।</span>
            </div>
          </form>
        </main>

        <footer className="flex items-center justify-between text-xs pt-2">
          <a
            href="https://market-qxinfo-trade.onrender.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-blue-400 hover:text-blue-300 underline-offset-4 hover:underline transition-colors"
          >
            qxInfo.net
          </a>
          <a
            href="https://t.me/traderrifatFx"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-blue-400 hover:text-blue-300 underline-offset-4 hover:underline transition-colors"
          >
            Trading Community
          </a>
        </footer>
      </div>
    </div>
  );
}
