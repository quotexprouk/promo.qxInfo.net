import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowRight, Eraser, LogOut, PenTool, Type, Volume2, VolumeX } from 'lucide-react';
import {
  playCheckClick,
  playStepTransition,
  playTypeTick,
  unlockAudio,
} from '../utils/soundEffects';

interface SignatureViewProps {
  defaultName?: string;
  onContinue: (signatureDataUrl: string) => void;
  onSignOut: () => Promise<void>;
}

const AGREEMENT_BG_SRC = '/assets/aistudio/8825fb307053b1bb4693bfbd458ce9d2_f19214dc.jpg';
const HEADING_TEXT = 'Authorized Digital Signature';
const SUBTITLE_TEXT =
  'Please draw your signature on the whiteboard below using your mouse or finger, or type your full name to continue.';

const CANVAS_W = 640;
const CANVAS_H = 220;

export function SignatureView({ defaultName = '', onContinue, onSignOut }: SignatureViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [typedName, setTypedName] = useState(defaultName);
  const [hasStroke, setHasStroke] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  const [headingShown, setHeadingShown] = useState('');
  const [subShown, setSubShown] = useState('');

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    void unlockAudio();
    const handlePointer = () => void unlockAudio();
    window.addEventListener('pointerdown', handlePointer, { once: true });
    return () => window.removeEventListener('pointerdown', handlePointer);
  }, []);

  // Typing motion header with subtle sound ticks
  useEffect(() => {
    let cancelled = false;
    let timerId = 0;
    let hIdx = 0;
    let sIdx = 0;

    const typeHeading = () => {
      if (cancelled) return;
      hIdx += 1;
      setHeadingShown(HEADING_TEXT.slice(0, hIdx));
      if (HEADING_TEXT[hIdx - 1] !== ' ') playTypeTick(mutedRef.current);
      if (hIdx < HEADING_TEXT.length) {
        timerId = window.setTimeout(typeHeading, 40);
      } else {
        timerId = window.setTimeout(typeSub, 180);
      }
    };

    const typeSub = () => {
      if (cancelled) return;
      sIdx += 1;
      setSubShown(SUBTITLE_TEXT.slice(0, sIdx));
      if (sIdx % 3 === 0 && SUBTITLE_TEXT[sIdx - 1] !== ' ') playTypeTick(mutedRef.current);
      if (sIdx < SUBTITLE_TEXT.length) {
        timerId = window.setTimeout(typeSub, 20);
      }
    };

    timerId = window.setTimeout(typeHeading, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, []);

  // Initialize crisp whiteboard canvas
  const resetCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(36, CANVAS_H - 44);
    ctx.lineTo(CANVAS_W - 36, CANVAS_H - 44);
    ctx.stroke();
    ctx.setLineDash([]);
    setHasStroke(false);
  };

  useEffect(() => {
    if (mode === 'draw') {
      resetCanvas();
    }
  }, [mode]);

  const getCoords = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw') return;
    void unlockAudio();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCoords(e);
    lastPointRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    setHasStroke(true);
    if (error) setError(null);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || mode !== 'draw') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !prev) return;

    const pt = getCoords(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const exportTypedSignature = (name: string): string => {
    const offscreen = document.createElement('canvas');
    offscreen.width = CANVAS_W;
    offscreen.height = CANVAS_H;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(36, CANVAS_H - 44);
    ctx.lineTo(CANVAS_W - 36, CANVAS_H - 44);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.trim().slice(0, 32), CANVAS_W / 2, CANVAS_H / 2 + 4);

    return offscreen.toDataURL('image/png');
  };

  const handleContinueClick = () => {
    void unlockAudio();
    setError(null);

    if (mode === 'draw') {
      if (!hasStroke || !canvasRef.current) {
        setError('Please draw your signature inside the white box before continuing.');
        return;
      }
      const dataUrl = canvasRef.current.toDataURL('image/png');
      playStepTransition(mutedRef.current);
      onContinue(dataUrl);
      return;
    }

    if (typedName.trim().length < 2) {
      setError('Please type your full name (at least 2 characters) to generate your signature.');
      return;
    }
    const dataUrl = exportTypedSignature(typedName);
    playStepTransition(mutedRef.current);
    onContinue(dataUrl);
  };

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    if (!next) {
      await unlockAudio();
      playCheckClick(false);
    }
  };

  const isReady = mode === 'draw' ? hasStroke : typedName.trim().length >= 2;

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-white text-slate-900">
      <img
        src={AGREEMENT_BG_SRC}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
      />
      <div aria-hidden="true" className="fixed inset-0 bg-white/30 pointer-events-none" />

      <div
        className="relative z-10 w-full h-full overflow-y-auto no-scrollbar overscroll-contain"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="min-h-[100dvh] w-full max-w-3xl mx-auto px-5 sm:px-8 py-5 sm:py-8 flex flex-col justify-between gap-6">
          {/* Header */}
          <header className="flex items-center justify-between gap-4">
            <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
              qxInfo.net
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleMute()}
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

          {/* Signature Card */}
          <main className="my-auto py-3 animate-step-in">
            <div className="rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-xl shadow-slate-900/5 overflow-hidden">
              <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-slate-200/80 space-y-2">
                <p className="text-xs font-semibold text-blue-600">Digital Signature Step</p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 min-h-[1.25em]">
                  {headingShown}
                  {headingShown.length < HEADING_TEXT.length && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[3px] h-[0.9em] bg-blue-600 ml-1 align-middle animate-typing-caret"
                    />
                  )}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed min-h-[2.4em]">
                  {subShown}
                </p>
              </div>

              <div className="px-6 sm:px-8 py-6 space-y-5">
                {/* Draw / Type segmented switch */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80 max-w-xs">
                  <button
                    type="button"
                    onClick={() => {
                      playCheckClick(mutedRef.current);
                      setMode('draw');
                      setError(null);
                    }}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mode === 'draw'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    Draw Signature
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playCheckClick(mutedRef.current);
                      setMode('type');
                      setError(null);
                    }}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mode === 'type'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Type className="w-3.5 h-3.5" />
                    Type Signature
                  </button>
                </div>

                {mode === 'draw' ? (
                  <div className="space-y-3">
                    <div className="relative rounded-2xl border-2 border-dashed border-slate-300 bg-white overflow-hidden shadow-inner">
                      <canvas
                        ref={canvasRef}
                        width={CANVAS_W}
                        height={CANVAS_H}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onPointerLeave={handlePointerUp}
                        style={{ touchAction: 'none' }}
                        className="w-full h-[190px] sm:h-[220px] block cursor-crosshair bg-white"
                      />
                      {!hasStroke && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs sm:text-sm font-medium text-slate-400 tracking-wide">
                          DRAW YOUR SIGNATURE HERE
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-slate-500">Sign with your finger, mouse, or stylus.</p>
                      <button
                        type="button"
                        onClick={() => {
                          playCheckClick(mutedRef.current);
                          resetCanvas();
                        }}
                        className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Eraser className="w-3.5 h-3.5" />
                        Clear Signature
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <input
                      type="text"
                      maxLength={40}
                      value={typedName}
                      onChange={(e) => {
                        setTypedName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Type your full name"
                      className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                    <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white h-[160px] flex items-center justify-center px-6">
                      <span
                        className="text-3xl sm:text-4xl text-slate-900 italic select-none truncate max-w-full"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                      >
                        {typedName.trim() || 'Your Signature Preview'}
                      </span>
                    </div>
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {error}
                  </p>
                )}

                {/* Only Continue button (no Save button as requested) */}
                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleContinueClick}
                    className={`w-full sm:w-auto min-w-[200px] min-h-[48px] px-7 py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      isReady
                        ? 'bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white shadow-md shadow-blue-600/20'
                        : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
                    }`}
                  >
                    <span>Verify</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </main>

          {/* Footer links */}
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
