"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

const VOICE_PLAY_EVENT = "mekong:chat-voice-play";

// 14 balanced waveform bar heights (in percent) for compact bubble player
const WAVEFORM_BARS = [32, 58, 80, 44, 92, 66, 38, 76, 100, 60, 48, 84, 52, 36];

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface VoiceMessageBubbleProps {
  messageId: string;
  mediaUrl: string;
  durationSec?: number | null;
  isMine: boolean;
  playLabel: string;
  pauseLabel: string;
}

export function VoiceMessageBubble({
  messageId,
  mediaUrl,
  durationSec,
  isMine,
  playLabel,
  pauseLabel,
}: VoiceMessageBubbleProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState<number>(
    durationSec && durationSec > 0 ? durationSec : 0
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== messageId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener(VOICE_PLAY_EVENT, onOtherPlay);
    return () => {
      window.removeEventListener(VOICE_PLAY_EVENT, onOtherPlay);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [messageId]);

  const progress = totalSec > 0 ? Math.min(1, currentSec / totalSec) : 0;

  async function togglePlay() {
    const el = audioRef.current;
    if (!el || failed) return;
    if (playing) {
      el.pause();
      return;
    }
    window.dispatchEvent(new CustomEvent<string>(VOICE_PLAY_EVENT, { detail: messageId }));
    try {
      await el.play();
    } catch {
      setFailed(true);
      setPlaying(false);
    }
  }

  function handleSeek(e: React.MouseEvent<HTMLDivElement>) {
    const el = audioRef.current;
    if (!el || totalSec <= 0 || failed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * totalSec;
    setCurrentSec(ratio * totalSec);
  }

  const displayTime =
    playing || currentSec > 0 ? formatDuration(currentSec) : formatDuration(totalSec);

  return (
    <div className="flex items-center gap-2.5 min-w-[200px] sm:min-w-[228px]">
      <audio
        ref={audioRef}
        src={mediaUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setTotalSec(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentSec(e.currentTarget.currentTime || 0);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentSec(0);
        }}
        onError={() => {
          setFailed(true);
          setPlaying(false);
        }}
        className="hidden"
      />

      <button
        type="button"
        onClick={() => void togglePlay()}
        disabled={failed}
        aria-label={playing ? pauseLabel : playLabel}
        className={cn(
          "inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
          isMine
            ? "bg-primary-foreground text-primary hover:opacity-90"
            : "bg-primary text-primary-foreground hover:opacity-90"
        )}
      >
        {playing ? (
          <Pause className="h-4 w-4 fill-current" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Play className="h-4 w-4 fill-current ml-0.5" strokeWidth={2} aria-hidden="true" />
        )}
      </button>

      <div
        role="slider"
        tabIndex={0}
        aria-label={playLabel}
        aria-valuemin={0}
        aria-valuemax={Math.ceil(totalSec) || 30}
        aria-valuenow={Math.floor(currentSec)}
        onClick={handleSeek}
        onKeyDown={(e) => {
          const el = audioRef.current;
          if (!el || totalSec <= 0) return;
          if (e.key === "ArrowRight") {
            el.currentTime = Math.min(totalSec, el.currentTime + 2);
          } else if (e.key === "ArrowLeft") {
            el.currentTime = Math.max(0, el.currentTime - 2);
          }
        }}
        className="flex h-8 flex-1 cursor-pointer items-center gap-[3px] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
      >
        {WAVEFORM_BARS.map((heightPct, idx) => {
          const barRatio = (idx + 0.5) / WAVEFORM_BARS.length;
          const active = barRatio <= progress;
          return (
            <span
              key={idx}
              style={{ height: `${heightPct}%` }}
              className={cn(
                "w-[3px] flex-1 rounded-full transition-colors",
                isMine
                  ? active
                    ? "bg-primary-foreground"
                    : "bg-primary-foreground/35"
                  : active
                    ? "bg-primary"
                    : "bg-muted-foreground/35"
              )}
            />
          );
        })}
      </div>

      <span
        className={cn(
          "shrink-0 text-xs font-semibold tabular-nums min-w-[32px] text-right",
          isMine ? "text-primary-foreground/90" : "text-muted-foreground"
        )}
      >
        {failed ? "--:--" : displayTime}
      </span>
    </div>
  );
}
