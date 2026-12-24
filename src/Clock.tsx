import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, SlidersHorizontal, X } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const SRC = `${BASE}media/routine.mp4`;
const POSTER = `${BASE}media/routine-poster.jpg`;

type Prefs = { h24: boolean; seconds: boolean; date: boolean };
const DEFAULTS: Prefs = { h24: false, seconds: true, date: true };
const KEY = "motion-clock:prefs";

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let t: number;
    const tick = () => {
      setNow(new Date());
      t = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    tick();
    return () => clearTimeout(t);
  }, []);
  return now;
}

function useReducedMotion() {
  const [r, setR] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const f = () => setR(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return r;
}

const pad = (n: number) => String(n).padStart(2, "0");

export default function Clock() {
  const now = useNow();
  const reduced = useReducedMotion();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [starting, setStarting] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* Private browsing can deny storage. */ }
  }, [prefs]);

  const startPlayback = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    // Set both properties before play(), including inside the user gesture.
    v.defaultMuted = true;
    v.muted = true;
    v.setAttribute("playsinline", "");
    v.setAttribute("webkit-playsinline", "");
    setVideoError(false);
    setBlocked(false);
    setStarting(true);
    void v.play().then(
      () => { setStarting(false); setBlocked(false); },
      (error: DOMException) => {
        setStarting(false);
        if (error.name !== "AbortError") setBlocked(true);
      },
    );
  }, []);

  // autoplay attempt (skipped when reduced motion is preferred)
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (reduced) {
      v.pause();
      return;
    }
    startPlayback();
  }, [reduced, startPlayback]);

  // A pending play() is not proof that frames are moving. Offer a user gesture
  // if a phone's autoplay or power-saving policy leaves playback pending.
  useEffect(() => {
    if (playing || reduced || videoError) return;
    const timeout = window.setTimeout(() => {
      setStarting(false);
      setBlocked(true);
    }, 6000);
    return () => clearTimeout(timeout);
  }, [playing, reduced, videoError]);

  // loop progress line
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const v = videoRef.current;
      const b = barRef.current;
      if (v && b && v.duration) b.style.transform = `scaleX(${v.currentTime / v.duration})`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || !playing) {
      startPlayback();
    } else v.pause();
  };

  const h = now.getHours();
  const hours = prefs.h24 ? pad(h) : String(h % 12 || 12);
  const mins = pad(now.getMinutes());
  const secs = pad(now.getSeconds());
  const ampm = h < 12 ? "am" : "pm";
  const dateStr = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <main
      className="min-h-[100dvh] w-full flex items-center justify-center overflow-hidden"
      style={{ background: "radial-gradient(120% 80% at 50% 20%, #efe7da 0%, #e4d9c7 55%, #cfc0aa 100%)" }}
    >
      <div
        className="relative overflow-hidden md:rounded-[28px] md:shadow-[0_40px_90px_-30px_rgba(60,40,70,.45)]"
        style={{ aspectRatio: "9 / 16", width: "min(100vw, calc(100dvh * 9 / 16))", background: "#ebe3d5" }}
        data-testid="canvas-clock"
      >
        <video
          ref={videoRef}
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          poster={POSTER}
          muted
          loop
          playsInline
          autoPlay={!reduced}
          preload="auto"
          onPlaying={() => { setPlaying(true); setStarting(false); setVideoError(false); setBlocked(false); }}
          onWaiting={() => { setPlaying(false); setStarting(true); }}
          onStalled={() => { setPlaying(false); setStarting(false); setBlocked(true); }}
          onLoadedData={() => setVideoError(false)}
          onPause={() => setPlaying(false)}
          onError={() => { setPlaying(false); setStarting(false); setVideoError(true); }}
          data-testid="video-routine"
        >
          <source src={SRC} type="video/mp4" />
          <source src={`${BASE}media/routine.webm`} type="video/webm" />
        </video>

        {/* top legibility veil */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[34%]"
          style={{ background: "linear-gradient(to bottom, rgba(239,232,220,.82) 0%, rgba(239,232,220,.45) 55%, rgba(239,232,220,0) 100%)" }}
        />

        {/* clock */}
        <header
          className="mc-in absolute inset-x-0 top-0 flex flex-col items-center text-center"
          style={{ paddingTop: "calc(env(safe-area-inset-top) + 7%)" }}
        >
          <div
            className="flex items-baseline font-sans font-extralight leading-none tracking-[-0.04em]"
            style={{ color: "#2b2a2e", fontSize: "clamp(64px, 24vw, 128px)", fontVariantNumeric: "tabular-nums" }}
            data-testid="text-time"
          >
            <span>{hours}</span>
            <span className="mx-[0.04em] -translate-y-[0.06em]" style={{ color: "#7a5bb0" }}>:</span>
            <span>{mins}</span>
            {!prefs.h24 && (
              <span className="ml-2 font-serif italic text-[0.22em] tracking-normal" style={{ color: "#9a4a30" }}>
                {ampm}
              </span>
            )}
          </div>
          <div className="mt-3 flex items-center gap-3 text-[13px] tracking-[0.18em] uppercase" style={{ color: "#4a464d" }}>
            {prefs.date && <span data-testid="text-date">{dateStr}</span>}
            {prefs.seconds && (
              <span className="tabular-nums" style={{ color: "#2f7d78" }} data-testid="text-seconds">
                {secs}
              </span>
            )}
          </div>
        </header>

        {/* blocked / reduced / error states */}
        {(blocked || (reduced && !playing)) && !videoError && !playing && (
          <button
            onClick={(e) => { e.stopPropagation(); toggle(); }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-3 rounded-full px-6 py-3 text-sm tracking-[0.14em] uppercase backdrop-blur-md transition-transform active:scale-95"
            style={{ background: "rgba(43,42,46,.72)", color: "#f2ebdf" }}
            data-testid="button-tap-to-play"
          >
            <Play size={16} fill="currentColor" /> Tap to play
          </button>
        )}
        {starting && !blocked && !videoError && !playing && (
          <div role="status" className="pointer-events-none absolute inset-x-0 top-1/2 text-center text-sm" style={{ color: "#2b2a2e" }}>
            Loading movement…
          </div>
        )}
        {videoError && !playing && (
          <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 text-center font-serif italic text-2xl" style={{ color: "#5a4f5e" }} data-testid="status-video-error">
            The routine is resting.
            <button
              onClick={() => { videoRef.current?.load(); startPlayback(); }}
              className="mt-4 block mx-auto font-sans not-italic text-xs tracking-[0.2em] uppercase underline underline-offset-4"
              data-testid="button-retry-video"
            >
              Try again
            </button>
          </div>
        )}

        {/* controls */}
        <div
          className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-5"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 22px)" }}
        >
          <button
            onClick={(e) => { e.stopPropagation(); toggle(); }}
            aria-label={playing ? "Pause" : "Play"}
            className="grid h-11 w-11 place-items-center rounded-full backdrop-blur-md active:scale-95 transition-transform"
            style={{ background: "rgba(239,232,220,.7)", color: "#2b2a2e" }}
            data-testid="button-play-pause"
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setPrefs((p) => ({ ...p, h24: !p.h24 })); }}
            className="h-11 rounded-full px-4 text-xs tracking-[0.2em] backdrop-blur-md"
            style={{ background: "rgba(239,232,220,.7)", color: "#2b2a2e" }}
            data-testid="button-toggle-24h"
          >
            {prefs.h24 ? "24H" : "12H"}
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setSheet(true); }}
            aria-label="Settings"
            className="grid h-11 w-11 place-items-center rounded-full backdrop-blur-md"
            style={{ background: "rgba(239,232,220,.7)", color: "#2b2a2e" }}
            data-testid="button-settings"
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>

        {/* loop progress */}
        <div className="absolute inset-x-0 bottom-0 h-[2px]" style={{ background: "rgba(122,91,176,.18)" }}>
          <div ref={barRef} className="h-full origin-left" style={{ background: "#7a5bb0", transform: "scaleX(0)" }} data-testid="progress-loop" />
        </div>

        {/* settings sheet */}
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${sheet ? "opacity-100" : "opacity-0 pointer-events-none"}`}
          style={{ background: "rgba(43,42,46,.25)" }}
          onClick={(e) => { e.stopPropagation(); setSheet(false); }}
        >
          <div
            className={`absolute inset-x-3 bottom-3 rounded-[22px] p-6 transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] ${sheet ? "translate-y-0" : "translate-y-[110%]"}`}
            style={{ background: "#f1eadf", color: "#2b2a2e", marginBottom: "env(safe-area-inset-bottom)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif italic text-2xl">Your clock</h2>
              <button onClick={() => setSheet(false)} aria-label="Close" data-testid="button-close-settings"><X size={18} /></button>
            </div>
            <div className="mt-4 divide-y" style={{ borderColor: "#ddd2c2" }}>
              {([
                ["h24", "24-hour time"],
                ["seconds", "Show seconds"],
                ["date", "Show date"],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setPrefs((p) => ({ ...p, [k]: !p[k] }))}
                  className="flex w-full items-center justify-between py-3.5 text-[15px]"
                  data-testid={`toggle-${k}`}
                >
                  {label}
                  <span className="relative h-6 w-10 rounded-full transition-colors" style={{ background: prefs[k] ? "#7a5bb0" : "#d6cbbb" }}>
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-[#f8f3ea] transition-transform ${prefs[k] ? "translate-x-[18px]" : "translate-x-0.5"}`} />
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-xs" style={{ color: "#6d6670" }}>
              Time follows this device. The violet line marks the 75-second loop{reduced ? "; motion waits for you to begin it" : ""}.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
