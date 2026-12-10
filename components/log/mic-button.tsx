"use client";

// Dictation for the meal description, using the browser's Web Speech API.
// Firefox and some iOS versions don't have it, so the button only renders
// where it exists. Chrome sends the audio to Google for recognition; only
// the text reaches this app.

import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

type Alternative = { transcript: string };
type Result = { isFinal: boolean; 0: Alternative; length: number };
type ResultEvent = { resultIndex: number; results: { length: number; [i: number]: Result } };
type ErrorEvent = { error: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => {};
/** False on the server and during hydration, so the markup matches; true after if supported. */
function useSupported() {
  return useSyncExternalStore(noop, () => recognitionCtor() !== null, () => false);
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser settings, or type instead.",
  "service-not-allowed": "Voice input isn't available in this browser. Type instead.",
  "no-speech": "We didn't hear anything. Try again, closer to the mic.",
  "audio-capture": "No microphone found. Type instead.",
  network: "Voice input needs a connection. Type instead.",
};

/**
 * `onText` receives the dictated text so far (final plus in-progress words);
 * the caller adds it to whatever was typed before dictation started.
 */
export function MicButton({
  onStart,
  onText,
  onError,
  disabled,
}: {
  onStart: () => void;
  onText: (text: string) => void;
  onError: (message: string | null) => void;
  disabled?: boolean;
}) {
  const supported = useSupported();
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => recognition.current?.abort(), []);

  if (!supported) return null;

  function start() {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.continuous = true;
    r.interimResults = true;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      onText((finalText + interim).trim());
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") onError(ERRORS[e.error] ?? "Voice input stopped. Try again or type instead.");
    };
    r.onend = () => {
      setListening(false);
      recognition.current = null;
    };
    recognition.current = r;
    onError(null);
    onStart();
    try {
      r.start();
      setListening(true);
    } catch {
      onError("Voice input couldn't start. Try again or type instead.");
    }
  }

  return (
    <Button
      type="button"
      variant={listening ? "destructive" : "outline"}
      onClick={() => (listening ? recognition.current?.stop() : start())}
      disabled={disabled}
      aria-pressed={listening}
    >
      {listening ? <Square data-icon="inline-start" /> : <Mic data-icon="inline-start" />}
      {listening ? "Stop" : "Speak"}
    </Button>
  );
}
