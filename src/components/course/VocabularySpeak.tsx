"use client";

import { useCallback, useState } from "react";
import { Volume2 } from "lucide-react";

type SupportedSpeechLanguage = "ar-SA" | "en-US" | "tr-TR";

const SILENT_AUDIO_DATA_URL =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

let fallbackAudio: HTMLAudioElement | null = null;

function hasNativeSpeechSynthesis(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window
  );
}

function getFallbackAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (fallbackAudio) return fallbackAudio;

  const existing = document.getElementById(
    "rearapca-tts-audio",
  ) as HTMLAudioElement | null;
  fallbackAudio = existing ?? new Audio();
  fallbackAudio.id = "rearapca-tts-audio";
  fallbackAudio.preload = "auto";
  fallbackAudio.hidden = true;
  if (!existing) document.body.appendChild(fallbackAudio);
  return fallbackAudio;
}

function stopFallbackAudio(): void {
  if (!fallbackAudio) return;
  fallbackAudio.pause();
  fallbackAudio.currentTime = 0;
}

function playFallbackAudio(
  text: string,
  lang: SupportedSpeechLanguage,
  rate: number,
  onFailure?: () => void,
): boolean {
  const audio = getFallbackAudio();
  if (!audio) return false;

  audio.pause();
  audio.currentTime = 0;
  audio.volume = 1;
  audio.playbackRate = Math.min(2, Math.max(0.5, rate));
  let failed = false;
  const failOnce = () => {
    if (failed) return;
    failed = true;
    onFailure?.();
  };
  audio.onerror = failOnce;
  const params = new URLSearchParams({ text, lang });
  audio.src = `/api/rearapca/tts?${params.toString()}`;
  audio.load();
  void audio.play().catch(failOnce);
  return true;
}

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !window.speechSynthesis) return undefined;

  const voices = window.speechSynthesis.getVoices();
  const langPrefix = lang.split("-")[0];
  return (
    voices.find((voice) => voice.lang.startsWith(langPrefix) && voice.localService) ??
    voices.find((voice) => voice.lang.startsWith(langPrefix)) ??
    undefined
  );
}

/** Async yüklemeden önce kullanıcı tıklamasıyla TTS kilidini açar. */
export function primeSpeechSynthesis(): void {
  if (typeof window === "undefined") return;

  const audio = getFallbackAudio();
  if (audio) {
    audio.src = SILENT_AUDIO_DATA_URL;
    audio.volume = 0.01;
    void audio.play().then(
      () => {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = 1;
      },
      () => undefined,
    );
  }

  if (!hasNativeSpeechSynthesis()) return;

  const synth = window.speechSynthesis;
  synth.cancel();
  if (synth.paused) synth.resume();

  const utterance = new SpeechSynthesisUtterance("\u200b");
  utterance.volume = 0.01;
  utterance.rate = 10;
  synth.speak(utterance);
}

/** Metni belirtilen dilde tarayıcı TTS ile seslendirir (ek bağımlılık yok). */
export function speakText(
  text: string,
  lang: SupportedSpeechLanguage,
  rate = 0.92,
): void {
  if (typeof window === "undefined") return;

  const trimmed = text.trim();
  if (!trimmed) return;

  const speakNatively = () => {
    if (!hasNativeSpeechSynthesis()) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    if (synth.paused) synth.resume();

    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.lang = lang;
    utterance.rate = Math.min(2, Math.max(0.5, rate));
    const voice = pickVoice(lang);
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  };

  if (playFallbackAudio(trimmed, lang, rate, speakNatively)) return;
  stopFallbackAudio();
  speakNatively();
}

/** Ön yüz metnini Arapça veya İngilizce olarak seslendirir. */
export function speakFrontText(
  text: string,
  frontDir: "rtl" | "ltr",
  rate?: number,
): void {
  speakText(text, frontDir === "rtl" ? "ar-SA" : "en-US", rate);
}

interface SpeakButtonProps {
  text: string;
  frontDir: "rtl" | "ltr";
  /** Kart köşesinde mutlak konum için. */
  className?: string;
  /** Üst öğe tıklanabilirse (kart çevirme) olayı yükseltme. */
  stopPropagation?: boolean;
  size?: "sm" | "md";
  rate?: number;
}

/**
 * Ön yüz (ezberlenecek terim) seslendirme butonu.
 * Web Speech API kullanır; İngilizce (ltr) ve Arapça (rtl) için uygun dil seçilir.
 */
export function SpeakButton({
  text,
  frontDir,
  className = "",
  stopPropagation = false,
  size = "md",
  rate,
}: SpeakButtonProps) {
  const [speaking, setSpeaking] = useState(false);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (stopPropagation) e.stopPropagation();
      if (!text.trim()) return;

      speakFrontText(text, frontDir, rate);
      setSpeaking(true);
      window.setTimeout(() => setSpeaking(false), 1200);
    },
    [text, frontDir, rate, stopPropagation],
  );

  const dim = size === "sm" ? 32 : 40;
  const icon = size === "sm" ? 16 : 20;

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Ön yüzü seslendir"
      title="Seslendir"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-primary/30 bg-primary-light text-primary shadow-sm transition-all hover:border-primary hover:bg-primary hover:text-white active:scale-95 ${speaking ? "animate-pulse border-primary bg-primary text-white" : ""} ${className}`}
      style={{ width: dim, height: dim }}
    >
      <Volume2 size={icon} aria-hidden="true" />
    </button>
  );
}

interface FrontWordProps {
  text: string;
  frontDir: "rtl" | "ltr";
  /** h2 / büyük başlık stili */
  variant?: "title" | "card";
  className?: string;
}

/** Ön yüz metni + yanında/kenarda seslendirme butonu (eşleştirme modu hariç modlar). */
export function FrontWord({
  text,
  frontDir,
  variant = "title",
  className = "",
}: FrontWordProps) {
  const textCls =
    variant === "card"
      ? `px-6 text-4xl font-bold text-slate-900 ${frontDir === "rtl" ? "font-arabic" : ""}`
      : `text-4xl font-bold text-slate-900 ${frontDir === "rtl" ? "font-arabic" : ""}`;

  return (
    <div
      className={`flex items-center justify-center gap-4 ${className}`}
      dir={frontDir}
    >
      <span className={textCls}>{text}</span>
      <SpeakButton text={text} frontDir={frontDir} size="md" />
    </div>
  );
}
