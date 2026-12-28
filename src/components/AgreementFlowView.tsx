import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  LogOut,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  playCheckClick,
  playCompleteSuccess,
  playStepTransition,
  playTypeTick,
  playVerifiedChime,
  unlockAudio,
} from '../utils/soundEffects';

interface AgreementFlowViewProps {
  onComplete: () => Promise<void>;
  onSignOut: () => Promise<void>;
  errorMessage?: string | null;
}

const AGREEMENT_BG_SRC = '/assets/aistudio/8825fb307053b1bb4693bfbd458ce9d2_f19214dc.jpg';

const INTRO_TITLE = 'qxInfo.net Agreement';
const INTRO_SUBTITLE =
  'Official user agreement for qxInfo.net. Please read and complete all steps to continue.';

const WELCOME_TYPING_TEXT =
  'Welcome to our community. Thank you for using our software — please read and accept each agreement term below to get started.';

interface RuleSection {
  id: string;
  stepNumber: number;
  label: string;
  title: string;
  paragraphs: string[];
  bullets?: { heading?: string; items: string[] };
  trailingParagraph?: string;
  calloutTitle: string;
  calloutText: string;
  checkboxLabel: string;
}

const AGREEMENT_RULES: RuleSection[] = [
  {
    id: 'rule-1',
    stepNumber: 1,
    label: 'Agreement Rule 1',
    title: 'RULE 01 — MANDATORY MONTHLY SERVER FEE',
    paragraphs: [
      'All administrators using our software are required to pay a mandatory monthly server maintenance and infrastructure fee of $200 USD (Two Hundred US Dollars).',
      'This payment is compulsory and applies to every administrator, regardless of their business performance, client acquisition rate, transaction volume, or monthly earnings. Whether an administrator successfully handles clients, receives payments from clients, generates revenue, or experiences zero business activity during a particular month, the monthly server fee remains fully payable.',
      'The server fee covers the continued availability, maintenance, hosting infrastructure, system operation, and technical resources required to keep the software functional and accessible.',
      'Administrators must ensure that the monthly server fee is paid within the designated payment period. Failure to complete the payment within the applicable deadline may result in temporary suspension or permanent deactivation of software access.',
    ],
    calloutTitle: 'IMPORTANT',
    calloutText:
      'The $200 monthly server fee is a mandatory operational expense and cannot be waived, postponed, or avoided due to a lack of clients, insufficient revenue, or unsuccessful business operations.',
    checkboxLabel:
      'I have read and accept Rule 01 — Mandatory Monthly Server Fee ($200 USD).',
  },
  {
    id: 'rule-2',
    stepNumber: 2,
    label: 'Agreement Rule 2',
    title: 'RULE 02 — MANDATORY 30% REVENUE SHARING POLICY',
    paragraphs: [
      'Every administrator operating through our software is required to share 30% of the payments received from each client with the software management authority as a platform usage commission.',
      "This revenue-sharing policy applies to all clients handled through the software, including existing clients, newly acquired clients, and any clients whose payments are generated through the administrator's software-based operations.",
      'For every successful client payment received, the administrator must calculate and allocate 30% of the applicable client payment as the platform commission.',
      'Administrators are responsible for maintaining accurate payment records and ensuring that the agreed commission is transferred within the designated settlement period. No applicable client payment should be excluded from the commission calculation simply because it was received through a different payment method or transaction channel.',
      "The 30% commission-sharing obligation remains applicable throughout the administrator's active use of the software. Administrators are expected to maintain transparency regarding client payments, transaction records, and revenue generated through their operations.",
    ],
    calloutTitle: 'IMPORTANT',
    calloutText:
      'The 30% commission is calculated based on actual payments received from clients, not merely on the number of clients registered or contacted.',
    checkboxLabel:
      'I have read and accept Rule 02 — Mandatory 30% Revenue Sharing Policy.',
  },
  {
    id: 'rule-3',
    stepNumber: 3,
    label: 'Agreement Rule 3',
    title: 'RULE 03 — MINIMUM MONTHLY FINANCIAL COMMITMENT & PAYMENT RESPONSIBILITY',
    paragraphs: [
      'Every administrator must maintain the minimum monthly financial commitment associated with operating our software. All applicable financial obligations must be fulfilled throughout the entire period of software usage.',
      'Administrators are expected to generate sufficient business revenue so that their applicable platform commission contribution can meet or exceed the minimum monthly server fee of $200 USD.',
      'However, if the total applicable commission generated during a particular month is lower than the required $200 USD server fee, the administrator will remain fully responsible for paying the mandatory $200 USD server fee.',
    ],
    bullets: {
      heading: 'Financial Obligations:',
      items: [
        'If an administrator generates sufficient client payments and the applicable 30% commission reaches or exceeds $200 USD, the commission obligation and server fee must still be settled according to their respective payment terms.',
        'If the administrator generates less than $200 USD in applicable commission, the full mandatory $200 USD server fee remains payable.',
        'If the administrator fails to acquire any clients, receives no client payments, or generates zero revenue during the month, the mandatory $200 USD server fee must still be paid in full.',
      ],
    },
    trailingParagraph:
      'No administrator will be exempt from their financial responsibilities due to low business performance, client inactivity, unsuccessful transactions, or a lack of earnings.',
    calloutTitle: 'FINAL CONDITION',
    calloutText:
      'Failure to maintain the required financial commitments may result in suspension or termination of software access. Continued access to the software is conditional upon compliance with all applicable agreement terms.',
    checkboxLabel:
      'I have read and accept Rule 03 — Minimum Monthly Financial Commitment & Payment Responsibility.',
  },
];

function renderHighlightedText(text: string) {
  const parts = text.split(/(\$200 USD \(Two Hundred US Dollars\)|\$200 USD|30% of the payments received from each client|30%)/g);
  return parts.map((part, idx) => {
    if (
      part === '$200 USD (Two Hundred US Dollars)' ||
      part === '$200 USD' ||
      part === '30% of the payments received from each client' ||
      part === '30%'
    ) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function AgreementFlowView({
  onComplete,
  onSignOut,
  errorMessage,
}: AgreementFlowViewProps) {
  // Stage: 0 = intro typing + verified icon animation; 1..3 = Agreement Rule steps
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0);
  const [transitioning, setTransitioning] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  // Intro typing states
  const [introTitleShown, setIntroTitleShown] = useState('');
  const [introSubShown, setIntroSubShown] = useState('');
  const [introVerified, setIntroVerified] = useState(false);

  // Welcome banner typing state when Step 1 opens
  const [welcomeShown, setWelcomeShown] = useState('');
  const welcomeStartedRef = useRef(false);

  // Per-step checkboxes & validation
  const [acceptedSteps, setAcceptedSteps] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [stepError, setStepError] = useState<string | null>(null);
  const [savingFinal, setSavingFinal] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Attempt audio unlock on mount and first user interaction
  useEffect(() => {
    void unlockAudio();
    const handlePointer = () => {
      void unlockAudio();
    };
    window.addEventListener('pointerdown', handlePointer, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointer);
    };
  }, []);

  // Stage 0: Intro typing animation -> Verified icon + notification sound -> auto-open Rule 1
  useEffect(() => {
    if (stage !== 0) return;

    let cancelled = false;
    let timerId = 0;
    let titleIdx = 0;
    let subIdx = 0;

    const typeTitle = () => {
      if (cancelled) return;
      titleIdx += 1;
      setIntroTitleShown(INTRO_TITLE.slice(0, titleIdx));
      if (INTRO_TITLE[titleIdx - 1] !== ' ') {
        playTypeTick(mutedRef.current);
      }
      if (titleIdx < INTRO_TITLE.length) {
        timerId = window.setTimeout(typeTitle, 52);
      } else {
        timerId = window.setTimeout(typeSubtitle, 240);
      }
    };

    const typeSubtitle = () => {
      if (cancelled) return;
      subIdx += 1;
      setIntroSubShown(INTRO_SUBTITLE.slice(0, subIdx));
      if (subIdx % 2 === 0 && INTRO_SUBTITLE[subIdx - 1] !== ' ') {
        playTypeTick(mutedRef.current);
      }
      if (subIdx < INTRO_SUBTITLE.length) {
        timerId = window.setTimeout(typeSubtitle, 24);
      } else {
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          setIntroVerified(true);
          playVerifiedChime(mutedRef.current);
          timerId = window.setTimeout(() => {
            if (cancelled) return;
            setTransitioning(true);
            timerId = window.setTimeout(() => {
              if (cancelled) return;
              setStage(1);
              setTransitioning(false);
            }, 280);
          }, 1350);
        }, 280);
      }
    };

    timerId = window.setTimeout(typeTitle, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [stage]);

  // Typing motion graphics Welcome banner when Stage 1 opens
  useEffect(() => {
    if (stage !== 1 || welcomeStartedRef.current) return;
    welcomeStartedRef.current = true;

    let cancelled = false;
    let idx = 0;
    let timerId = 0;

    const typeWelcome = () => {
      if (cancelled) return;
      idx += 1;
      setWelcomeShown(WELCOME_TYPING_TEXT.slice(0, idx));
      if (idx % 2 === 0 && WELCOME_TYPING_TEXT[idx - 1] !== ' ') {
        playTypeTick(mutedRef.current);
      }
      if (idx < WELCOME_TYPING_TEXT.length) {
        timerId = window.setTimeout(typeWelcome, 26);
      }
    };

    timerId = window.setTimeout(typeWelcome, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [stage]);

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    if (!next) {
      await unlockAudio();
      playCheckClick(false);
    }
  };

  const handleSkipIntro = () => {
    void unlockAudio();
    playStepTransition(mutedRef.current);
    setTransitioning(true);
    window.setTimeout(() => {
      setStage(1);
      setTransitioning(false);
    }, 240);
  };

  const currentRuleIndex = stage >= 1 ? stage - 1 : 0;
  const currentRule = AGREEMENT_RULES[currentRuleIndex];
  const currentAccepted = stage >= 1 ? acceptedSteps[currentRuleIndex] : false;

  const handleToggleAccept = () => {
    if (stage < 1) return;
    void unlockAudio();
    const nextVal = !acceptedSteps[currentRuleIndex];
    if (nextVal) {
      playCheckClick(mutedRef.current);
    }
    setAcceptedSteps((prev) => {
      const copy: [boolean, boolean, boolean] = [prev[0], prev[1], prev[2]];
      copy[currentRuleIndex] = nextVal;
      return copy;
    });
    if (stepError) setStepError(null);
  };

  const handleSaveAndContinue = async () => {
    if (stage < 1) return;
    void unlockAudio();
    setStepError(null);

    if (!acceptedSteps[currentRuleIndex]) {
      setStepError('Please check the agreement box above before saving and continuing.');
      return;
    }

    if (stage < 3) {
      playStepTransition(mutedRef.current);
      setTransitioning(true);
      window.setTimeout(() => {
        const nextStage = (stage + 1) as 2 | 3;
        setStage(nextStage);
        setTransitioning(false);
        scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }, 280);
      return;
    }

    // Final Rule 3 accepted -> save to Firestore and transition to Member Registration
    setSavingFinal(true);
    try {
      await onComplete();
      playCompleteSuccess(mutedRef.current);
    } finally {
      setSavingFinal(false);
    }
  };

  const combinedError = stepError || errorMessage;
  const progressPercent = stage === 0 ? 0 : Math.round((stage / 3) * 100);

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-white text-slate-900">
      {/* Uploaded crisp white geometric background image */}
      <img
        src={AGREEMENT_BG_SRC}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
      />

      {/* Subtle light wash to guarantee effortless typography contrast */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-white/30 pointer-events-none"
      />

      {/* Top progress line across the screen */}
      {stage >= 1 && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[3px] bg-slate-200/70 z-40"
        >
          <div
            className="h-full bg-blue-600 transition-all duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {/* Main scrollable agreement viewport */}
      <div
        ref={scrollRef}
        className="relative z-10 w-full h-full overflow-y-auto no-scrollbar overscroll-contain"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="min-h-[100dvh] w-full max-w-4xl mx-auto px-5 sm:px-8 py-5 sm:py-8 flex flex-col justify-between gap-6">
          {/* Header bar */}
          <header className="flex items-center justify-between gap-4">
            <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
              qxInfo.net
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleMute()}
                title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="h-9 px-3 rounded-xl bg-white/85 hover:bg-white border border-slate-200/90 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-blue-600" />}
                <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound On'}</span>
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="h-9 px-3 rounded-xl bg-white/85 hover:bg-white border border-slate-200/90 text-slate-600 hover:text-slate-950 text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </header>

          {/* STAGE 0: Intro Auto-Typing + Verified Icon Notification Animation */}
          {stage === 0 ? (
            <main
              className={`my-auto flex flex-col items-center justify-center text-center py-10 space-y-6 ${
                transitioning ? 'animate-step-out' : 'animate-step-in'
              }`}
            >
              <div className="h-20 flex items-center justify-center">
                {introVerified ? (
                  <div className="animate-verified-pop w-18 h-18 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-600 flex items-center justify-center shadow-sm">
                    <BadgeCheck className="w-10 h-10" />
                  </div>
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-blue-600/10 border border-blue-600/20 text-blue-600 flex items-center justify-center">
                    <ShieldCheck className="w-7 h-7" />
                  </div>
                )}
              </div>

              <div className="space-y-3 max-w-2xl">
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 min-h-[1.25em]">
                  {introTitleShown}
                  {introTitleShown.length < INTRO_TITLE.length && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[3px] h-[0.9em] bg-blue-600 ml-1 align-middle animate-typing-caret"
                    />
                  )}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed min-h-[2.8em]">
                  {introSubShown}
                  {introTitleShown.length >= INTRO_TITLE.length && !introVerified && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[2px] h-[0.95em] bg-blue-600 ml-0.5 align-middle animate-typing-caret"
                    />
                  )}
                </p>
              </div>

              {introVerified ? (
                <p className="text-xs font-semibold text-emerald-600 animate-step-in">
                  Agreement Verified · Opening Terms...
                </p>
              ) : (
                <button
                  type="button"
                  onClick={handleSkipIntro}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 underline-offset-4 hover:underline transition-colors cursor-pointer pt-2"
                >
                  Skip intro
                </button>
              )}
            </main>
          ) : (
            /* STAGES 1–3: Typing Welcome Banner + Individual Rule Acceptance Flow */
            <main
              key={`rule-stage-${stage}`}
              className={`my-auto space-y-5 py-2 ${
                transitioning ? 'animate-step-out' : 'animate-step-in'
              }`}
            >
              {/* Welcome Typing Motion Graphics Line */}
              <div className="rounded-2xl bg-white/88 backdrop-blur-md border border-slate-200/90 px-5 py-4 shadow-sm flex items-start gap-3">
                <BadgeCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed min-h-[1.5em]">
                  {welcomeShown}
                  {welcomeShown.length < WELCOME_TYPING_TEXT.length && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[2px] h-[1em] bg-blue-600 ml-0.5 align-middle animate-typing-caret"
                    />
                  )}
                </p>
              </div>

              {/* Elevated Agreement Document Card */}
              <article className="rounded-2xl bg-white/94 backdrop-blur-md border border-slate-200/90 shadow-xl shadow-slate-900/5 overflow-hidden">
                {/* Rule Header */}
                <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-xs font-semibold text-blue-600">
                      {currentRule.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      Step {currentRule.stepNumber} of 3
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 leading-snug">
                    {currentRule.title}
                  </h1>
                  {/* 3-step indicator segments */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors duration-300 ${
                          step < stage
                            ? 'bg-emerald-500'
                            : step === stage
                              ? 'bg-blue-600'
                              : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Rule Body */}
                <div className="px-6 sm:px-8 py-6 space-y-4 text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                  {currentRule.paragraphs.map((para, idx) => (
                    <p key={idx}>{renderHighlightedText(para)}</p>
                  ))}

                  {currentRule.bullets && (
                    <div className="space-y-2.5 pt-1">
                      {currentRule.bullets.heading && (
                        <h2 className="text-sm font-bold text-slate-950">
                          {currentRule.bullets.heading}
                        </h2>
                      )}
                      <ul className="space-y-2 pl-5 list-disc marker:text-blue-600">
                        {currentRule.bullets.items.map((item, idx) => (
                          <li key={idx}>{renderHighlightedText(item)}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {currentRule.trailingParagraph && (
                    <p>{renderHighlightedText(currentRule.trailingParagraph)}</p>
                  )}

                  {/* Highlighted IMPORTANT / FINAL CONDITION callout */}
                  <div className="mt-2 rounded-xl bg-amber-50/90 border border-amber-200/90 px-4 py-3.5 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm text-amber-950 leading-relaxed">
                      <strong className="font-bold">{currentRule.calloutTitle}: </strong>
                      {currentRule.calloutText}
                    </p>
                  </div>
                </div>

                {/* Agreement Checkbox & Save Button */}
                <div className="px-6 sm:px-8 py-5 bg-slate-50/90 border-t border-slate-200/80 space-y-4">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={currentAccepted}
                    onClick={handleToggleAccept}
                    className={`w-full flex items-start gap-3 text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      currentAccepted
                        ? 'bg-blue-50/90 border-blue-500/70'
                        : 'bg-white border-slate-300/90 hover:border-blue-400'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        currentAccepted
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-slate-400 bg-white'
                      }`}
                    >
                      {currentAccepted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-slate-800 leading-relaxed">
                      {currentRule.checkboxLabel}
                    </span>
                  </button>

                  {combinedError && (
                    <p role="alert" className="text-xs font-medium text-rose-600">
                      {combinedError}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>All agreement steps are recorded securely.</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleSaveAndContinue()}
                      disabled={savingFinal}
                      className={`w-full sm:w-auto min-w-[200px] min-h-[48px] px-6 py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
                        currentAccepted
                          ? 'bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white shadow-md shadow-blue-600/20'
                          : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
                      }`}
                    >
                      <span>
                        {savingFinal ? 'Continuing...' : 'Continue'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            </main>
          )}

          {/* Matching Footer Links */}
          <footer className="flex items-center justify-between text-xs pt-2 pb-1">
            <a
              href="https://market-qxinfo-trade.onrender.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-blue-600 hover:text-blue-700 underline-offset-4 hover:underline transition-colors"
            >
              qxInfo.net
            </a>
            <a
              href="https://t.me/traderrifatFx"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-blue-600 hover:text-blue-700 underline-offset-4 hover:underline transition-colors"
            >
              Trading Community
            </a>
          </footer>
        </div>
      </div>
    </div>
  );
}
