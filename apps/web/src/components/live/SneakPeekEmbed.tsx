/**
 * SneakPeekEmbed — mounts a Jitsi iframe with a countdown banner.
 * Disposes the Jitsi instance and calls onClose() when the countdown reaches 0.
 */

import { useEffect, useRef, useState } from "react";

// Jitsi ExternalAPI type declaration — loaded via CDN script tag.
// If this global is already declared in LiveClassPage.tsx the two declarations
// are identical and TypeScript merges them without error.
declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (
      domain: string,
      options: {
        roomName: string;
        jwt?: string;
        parentNode: HTMLElement;
        width: string | number;
        height: string | number;
        configOverwrite?: Record<string, unknown>;
        interfaceConfigOverwrite?: Record<string, unknown>;
      }
    ) => { dispose: () => void; addListener: (event: string, handler: () => void) => void };
  }
}

interface SneakPeekEmbedProps {
  token: string;
  roomId: string;
  expiresAt: string;
  onClose: () => void;
}

export function SneakPeekEmbed({ token, roomId, expiresAt, onClose }: SneakPeekEmbedProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const jitsiRef = useRef<{ dispose: () => void; addListener: (event: string, handler: () => void) => void } | null>(null);

  // Derive initial remaining seconds from expiresAt
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000))
  );

  // Countdown ticker — recalculate from expiresAt every second
  useEffect(() => {
    const id = setInterval(() => {
      setRemainingSeconds(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  // Dispose + close when countdown hits 0
  useEffect(() => {
    if (remainingSeconds <= 0) {
      jitsiRef.current?.dispose();
      jitsiRef.current = null;
      onClose();
    }
  }, [remainingSeconds, onClose]);

  // Mount Jitsi
  useEffect(() => {
    const initJitsi = () => {
      if (!containerRef.current || !window.JitsiMeetExternalAPI) return;
      if (jitsiRef.current) return; // already mounted

      jitsiRef.current = new window.JitsiMeetExternalAPI("meet.jit.si", {
        roomName: roomId,
        jwt: token || undefined,
        parentNode: containerRef.current,
        width: "100%",
        height: 420,
        configOverwrite: {
          startWithAudioMuted: true,
          startWithVideoMuted: true,
          disableDeepLinking: true,
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          TOOLBAR_BUTTONS: ["hangup"],
        },
      });
    };

    if (window.JitsiMeetExternalAPI) {
      initJitsi();
      return;
    }

    // Check for an already-appended script to avoid duplicates
    const existing = document.querySelector('script[src="https://meet.jit.si/external_api.js"]');
    if (existing) {
      existing.addEventListener("load", initJitsi);
      return () => existing.removeEventListener("load", initJitsi);
    }

    const script = document.createElement("script");
    script.src = "https://meet.jit.si/external_api.js";
    script.async = true;
    script.onload = initJitsi;
    document.body.appendChild(script);

    return () => {
      // Don't remove the script — other components may need it
    };
  }, [roomId, token]);

  // Dispose on unmount
  useEffect(() => {
    return () => {
      jitsiRef.current?.dispose();
      jitsiRef.current = null;
    };
  }, []);

  return (
    <div className="mt-6 rounded-lg border border-border-subtle overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 py-2 bg-[rgba(var(--color-primary-rgb),0.08)]">
        <span className="text-body-sm font-medium text-text">
          Sneak peek: {remainingSeconds}s remaining
        </span>
        <button
          type="button"
          className="text-caption text-text-muted hover:text-danger transition-colors"
          onClick={() => {
            jitsiRef.current?.dispose();
            jitsiRef.current = null;
            onClose();
          }}
        >
          Close
        </button>
      </div>
      <div ref={containerRef} className="w-full" style={{ minHeight: 420 }} />
    </div>
  );
}
