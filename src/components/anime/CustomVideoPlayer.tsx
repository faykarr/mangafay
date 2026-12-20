"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FastForward,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";

interface CustomVideoPlayerProps {
  src: string;
  title: string;
  onEnded?: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ss = s.toString().padStart(2, "0");
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${ss}`;
  }
  return `${m}:${ss}`;
}

export function CustomVideoPlayer({ src, title, onEnded }: CustomVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [feedbackText, setFeedbackText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const flashFeedback = useCallback((msg: string) => {
    setFeedbackText(msg);
    setTimeout(() => setFeedbackText((prev) => (prev === msg ? null : prev)), 900);
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
      }
    }, 2800);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number, label?: string) => {
      const v = videoRef.current;
      if (!v) return;
      const next = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
      v.currentTime = next;
      setCurrentTime(next);
      flashFeedback(label || (delta > 0 ? `+${delta}d` : `${delta}d`));
      revealControls();
    },
    [flashFeedback, revealControls]
  );

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    flashFeedback(v.muted ? "Mute" : "Suara Aktif");
  }, [flashFeedback]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await v.requestPictureInPicture();
      }
    } catch {
      // PiP not supported
    }
  }, []);

  const changeSpeed = (rate: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = rate;
    setPlaybackRate(rate);
    flashFeedback(`${rate}x`);
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === " " || e.key.toLowerCase() === "k") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekBy(10);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePlay, seekBy, toggleFullscreen, toggleMute]);

  useEffect(() => {
    setErrorMsg(null);
    setBuffering(true);
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => playing && setShowControls(false)}
      className="relative w-full h-full bg-black select-none group overflow-hidden"
    >
      <video
        ref={videoRef}
        src={src}
        playsInline
        autoPlay
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onPlay={() => {
          setPlaying(true);
          revealControls();
        }}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration || 0);
          setBuffering(false);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (v.buffered.length > 0 && v.duration > 0) {
            setBufferedPct(
              (v.buffered.end(v.buffered.length - 1) / v.duration) * 100
            );
          }
        }}
        onEnded={() => {
          setPlaying(false);
          setShowControls(true);
          onEnded?.();
        }}
        onError={() => {
          setBuffering(false);
          setErrorMsg(
            "Stream direct gagal dimuat. Coba pilih server/mirror lain di bawah."
          );
        }}
        className="w-full h-full object-contain cursor-pointer"
      />

      {/* Center Buffering Spinner */}
      {buffering && !errorMsg && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="loading loading-spinner loading-lg text-primary drop-shadow-lg" />
        </div>
      )}

      {/* Center Feedback Badge */}
      {feedbackText && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="px-4 py-2 rounded-full bg-black/75 text-white text-sm font-bold backdrop-blur-sm border border-white/15">
            {feedbackText}
          </div>
        </div>
      )}

      {/* Error Overlay */}
      {errorMsg && (
        <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-6 text-center gap-3">
          <p className="text-sm text-error font-medium max-w-md">{errorMsg}</p>
        </div>
      )}

      {/* Big Center Play Button when paused */}
      {!playing && !buffering && !errorMsg && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Putar Video"
          className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-primary/90 hover:bg-primary text-primary-content flex items-center justify-center shadow-2xl transition-transform hover:scale-110 cursor-pointer"
        >
          <Play className="h-8 w-8 ml-1 fill-current" />
        </button>
      )}

      {/* Top Gradient Title Bar */}
      <div
        className={`absolute top-0 inset-x-0 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-4 pt-3 pb-8 transition-opacity duration-200 pointer-events-none ${
          showControls ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-white text-xs sm:text-sm font-semibold truncate drop-shadow">
            {title}
          </p>
          <span className="badge badge-xs badge-primary font-semibold shrink-0">
            MangaFay Player
          </span>
        </div>
      </div>

      {/* Bottom Controls Overlay */}
      <div
        className={`absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 sm:px-4 pt-10 pb-3 transition-opacity duration-200 ${
          showControls ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Interactive Progress Bar */}
        <div className="relative flex items-center h-4 mb-2 group/seek">
          <div className="w-full h-1.5 bg-white/25 rounded-full overflow-hidden">
            <div
              className="h-full bg-white/45 transition-all"
              style={{ width: `${Math.min(100, bufferedPct)}%` }}
            />
          </div>
          <div
            className="absolute left-0 h-1.5 bg-primary rounded-full pointer-events-none"
            style={{ width: `${Math.min(100, progressPct)}%` }}
          />
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = val;
              setCurrentTime(val);
            }}
            aria-label="Durasi Video"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        {/* Control Buttons Row */}
        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="btn btn-ghost btn-xs sm:btn-sm btn-square text-white hover:bg-white/15"
              title={playing ? "Jeda (Space)" : "Putar (Space)"}
            >
              {playing ? (
                <Pause className="h-4 w-4 sm:h-5 sm:w-5" />
              ) : (
                <Play className="h-4 w-4 sm:h-5 sm:w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              className="btn btn-ghost btn-xs sm:btn-sm btn-square text-white hover:bg-white/15"
              title="Mundur 10 detik (←)"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              className="btn btn-ghost btn-xs sm:btn-sm btn-square text-white hover:bg-white/15"
              title="Maju 10 detik (→)"
            >
              <RotateCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(85, "Skip Intro +85d")}
              className="btn btn-xs bg-white/15 hover:bg-primary hover:text-primary-content text-white border-0 gap-1"
              title="Lewati Opening (+85 detik)"
            >
              <FastForward className="h-3 w-3" />
              <span className="hidden sm:inline">Skip Intro</span>
              <span className="sm:hidden">+85d</span>
            </button>

            {/* Volume */}
            <div className="hidden md:flex items-center gap-1.5 ml-1">
              <button
                type="button"
                onClick={toggleMute}
                className="btn btn-ghost btn-xs btn-square text-white hover:bg-white/15"
                title="Mute (M)"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (videoRef.current) {
                    videoRef.current.volume = val;
                    videoRef.current.muted = val === 0;
                    setMuted(val === 0);
                  }
                }}
                aria-label="Volume"
                className="range range-xs range-primary w-16"
              />
            </div>

            <span className="text-[11px] sm:text-xs font-mono text-white/85 ml-1">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {/* Speed Dropdown */}
            <div className="dropdown dropdown-top dropdown-end">
              <div
                tabIndex={0}
                role="button"
                className="btn btn-ghost btn-xs text-white hover:bg-white/15 font-mono"
                title="Kecepatan Putar"
              >
                {playbackRate}x
              </div>
              <ul
                tabIndex={0}
                className="dropdown-content menu bg-base-200 text-base-content rounded-box z-50 w-24 p-1 shadow-xl border border-base-300 mb-2"
              >
                {SPEEDS.map((r) => (
                  <li key={r}>
                    <button
                      type="button"
                      onClick={() => changeSpeed(r)}
                      className={`text-xs ${playbackRate === r ? "menu-active font-bold" : ""}`}
                    >
                      {r}x
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={togglePiP}
              className="btn btn-ghost btn-xs sm:btn-sm btn-square text-white hover:bg-white/15 hidden sm:inline-flex"
              title="Picture-in-Picture"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="btn btn-ghost btn-xs sm:btn-sm btn-square text-white hover:bg-white/15"
              title="Layar Penuh (F)"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" />
              ) : (
                <Maximize className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
