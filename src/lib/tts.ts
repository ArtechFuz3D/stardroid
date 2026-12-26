/**
 * Cost-free browser Text-to-Speech alert system using the native Web Speech API.
 * Zero external API keys or billing required.
 */

export interface SpeakOptions {
  voiceURI?: string;
  rate?: number;
  pitch?: number;
  interrupt?: boolean;
}

export function isTtsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function listTtsVoices(): SpeechSynthesisVoice[] {
  if (!isTtsSupported()) return [];
  return window.speechSynthesis.getVoices();
}

export function speakAlert(text: string, opts: SpeakOptions = {}): boolean {
  if (!isTtsSupported() || !text.trim()) return false;
  try {
    const synth = window.speechSynthesis;
    if (opts.interrupt) {
      synth.cancel();
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = Math.max(0.6, Math.min(1.6, opts.rate ?? 1.0));
    utterance.pitch = Math.max(0.6, Math.min(1.5, opts.pitch ?? 1.0));
    if (opts.voiceURI) {
      const voice = synth.getVoices().find((v) => v.voiceURI === opts.voiceURI);
      if (voice) utterance.voice = voice;
    }
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
