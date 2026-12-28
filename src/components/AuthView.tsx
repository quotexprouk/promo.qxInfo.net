import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Code2, MessageSquareText, Users, ShieldCheck } from 'lucide-react';

interface AuthViewProps {
  onSignIn: () => Promise<void>;
  errorMessage: string | null;
}

const HERO_VIDEO_SRC =
  '/assets/aistudio/From_Klickpin.com-_42_Fresh_Sleep_Routine_Tips_for_Spring-pin-id-1032802127028509570_4251e99a.mp4';

export function AuthView({ onSignIn, errorMessage }: AuthViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [loading, setLoading] = useState(false);

  // Smooth slow-motion video playback on GPU compositor layer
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
        // autoplay handled by browser policy with muted attribute
      });
    }

    return () => {
      video.removeEventListener('loadedmetadata', applySlowMotion);
      video.removeEventListener('play', applySlowMotion);
    };
  }, []);

  const handleClick = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-auto no-scrollbar scroll-smooth bg-[#040614] text-white">
      {/* Full-screen blurred slow-motion animated background video */}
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

      {/* Contrast scrim keeping the glowing blurred candle animation clearly visible */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-b from-[#040614]/60 via-[#040614]/48 to-[#040614]/82 pointer-events-none"
      />

      {/* Scrollable full-screen content (login box sits below and scrolls up into view) */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 lg:px-14">
        {/* Section 1: Hero + 3 Feature Highlights */}
        <section className="min-h-[100dvh] py-6 sm:py-8 flex flex-col justify-between gap-10">
          {/* Top brand mark */}
          <header className="flex items-center justify-between">
            <span className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              qxInfo.net
            </span>
          </header>

          {/* Center hero copy */}
          <div className="space-y-8 my-auto max-w-3xl">
            <div className="space-y-5">
              <p className="text-xs sm:text-sm font-medium text-cyan-300">
                Private Trading Community
              </p>
              <h1
                className="text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight leading-[1.24] text-white"
                style={{ textWrap: 'balance' }}
              >
                ট্রেডিংয়ের মার্কেটিং অথবা ট্রেডিং সম্পর্কে গুরুত্বপূর্ণ আপডেট পেতে এখনই জয়েন করুন।
              </h1>
              <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-2xl">
                ট্রেডিং এ মার্কেটিং করার জন্য গুরুত্বপূর্ণ সফটওয়্যার অথবা ট্রেডিং করার জন্য সব ধরনের টুলস ও আপডেটস পেতে অথবা আমাদের সাথে একসাথে যেকোনো বিষয়ে আলোচনা করতে এখনই আমাদের সাথে জয়েন করুন আর প্রতিদিন আপডেট পান।
              </p>
            </div>

            {/* 3 Options with icon beside the name */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5 border-t border-white/15">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <Code2 className="w-5 h-5 text-cyan-300 shrink-0" />
                  <p className="text-sm font-semibold text-white">Trading Software</p>
                </div>
                <p className="text-xs text-slate-300/85 leading-relaxed">
                  মার্কেটিং ও ট্রেডিংয়ের জন্য দরকারি সফটওয়্যার ও টুলসের প্রতিদিনের আপডেট
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <MessageSquareText className="w-5 h-5 text-cyan-300 shrink-0" />
                  <p className="text-sm font-semibold text-white">Share your feedback</p>
                </div>
                <p className="text-xs text-slate-300/85 leading-relaxed">
                  আপনার মতামত, অভিজ্ঞতা ও গুরুত্বপূর্ণ স্ক্রিনশট সহজেই শেয়ার করুন
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <Users className="w-5 h-5 text-cyan-300 shrink-0" />
                  <p className="text-sm font-semibold text-white">Together Community</p>
                </div>
                <p className="text-xs text-slate-300/85 leading-relaxed">
                  শুধু ট্রেডার মেম্বারদের প্রাইভেট স্পেস
                </p>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-300/75">
            নিচে স্ক্রল করে জয়েন করুন
          </div>
        </section>

        {/* Section 2: Scroll-up Google Sign-In Box */}
        <section className="py-12 sm:py-20 flex flex-col items-center justify-center min-h-[75dvh]">
          <div className="w-full max-w-md rounded-2xl p-6 sm:p-8 bg-[#070D22]/80 backdrop-blur-xl border border-white/15 shadow-2xl space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-cyan-300">Member Access</p>
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Join qxInfo.net
              </h2>
              <p className="text-sm text-slate-300/90 leading-relaxed">
                আপনার Google অ্যাকাউন্ট দিয়ে সহজেই কমিউনিটিতে প্রবেশ করুন এবং প্রতিদিনের আপডেট ও আলোচনায় যুক্ত হোন।
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleClick()}
              disabled={loading}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 active:scale-[0.99] text-[#040614] font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {errorMessage && (
              <p role="alert" className="text-xs text-rose-300 leading-relaxed">
                {errorMessage}
              </p>
            )}

            <div className="flex items-center gap-2 text-xs text-slate-300/85 pt-1">
              <ShieldCheck className="w-4 h-4 shrink-0 text-cyan-300" />
              <span>আপনার ইমেইল সম্পূর্ণ প্রাইভেট থাকবে এবং অন্য মেম্বাররা দেখতে পারবে না।</span>
            </div>
          </div>
        </section>

        {/* Minimal footer */}
        <footer className="flex items-center justify-between text-xs pb-8 pt-2">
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
