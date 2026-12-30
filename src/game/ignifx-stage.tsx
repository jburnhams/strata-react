import * as React from "react";
import {
  type App,
  createApp,
  type CreateAppOptions,
  type Extension,
  isWebGpuAvailable,
  type StorageBackend,
} from "@ignifx/core";
import { Alert } from "../components/alert";
import { Button } from "../components/button";
import { EmptyState } from "../components/data-view";
import { cn } from "../lib/utils";

// React host for an ignifx WebGPU canvas. Probes WebGPU before calling `createApp` so browsers
// without WebGPU show a calm Strata notice instead of rejecting with `IGX-0701`. Handles DPR-aware
// container resize, tab-hidden auto-pause, master-volume mute sync, audio unlock on first pointer
// gesture, retryable init errors, and StrictMode-safe async disposal on unmount.

/** Cleanup returned by {@link IgnifxStageProps.setup}, invoked before `app.dispose()`. */
export type IgnifxStageCleanup = () => void;

/** Props for {@link IgnifxStage}. */
export type IgnifxStageProps = {
  /** Accessible name for the game stage. */
  label: string;
  /** ignifx extensions to register (for example `[twoD(), physics2d(), audio(), input(), etchAssets(...)]`). */
  extensions?: readonly Extension[];
  /** Initial ignifx settings object passed to `createApp`. */
  settings?: CreateAppOptions["settings"];
  /** Optional persistence backend for `app.storage`. */
  storage?: StorageBackend;
  /** Optional custom fetch function (for example `createEtchFetch`). */
  fetch?: CreateAppOptions["fetch"];
  /** Builds entities/scripts/resources before `app.start()`. May return a cleanup function. */
  setup: (app: App) => Promise<void | IgnifxStageCleanup> | void | IgnifxStageCleanup;
  /** When `true`, mutes `app.audio.masterVolume` (if the audio extension is registered). */
  muted?: boolean;
  /** Pause the engine when the browser tab becomes hidden. Defaults to `true`. */
  pauseOnHidden?: boolean;
  /** Override WebGPU detection (used by tests and Storybook). */
  webgpuAvailable?: boolean;
  /** Custom fallback rendered when WebGPU is unavailable. */
  fallback?: React.ReactNode;
  /** HUD overlay rendered above the canvas inside a `pointer-events-none` layer. */
  overlay?: React.ReactNode;
  /** Optional error callback when initialization fails. */
  onError?: (error: unknown) => void;
  /** Layout class applied to the stage container. */
  className?: string;
};

type AudioVolumeTarget = {
  masterVolume: number;
  state?: string;
  unlock?: () => Promise<void>;
};

function getAudioTarget(app: App): AudioVolumeTarget | null {
  const candidate = (app as Partial<{ audio: AudioVolumeTarget }>).audio;
  return candidate && typeof candidate.masterVolume === "number" ? candidate : null;
}

function defaultFallback() {
  return (
    <EmptyState title="This browser cannot run WebGPU games">
      Open this game in a recent version of Chrome, Edge, Safari or Firefox on a WebGPU-capable device.
    </EmptyState>
  );
}

/**
 * Mounts and manages an ignifx WebGPU game canvas inside React with WebGPU detection, resize
 * handling, visibility auto-pause, audio mute/unlock wiring and retryable error recovery.
 */
export function IgnifxStage({
  label,
  extensions = [],
  settings,
  storage,
  fetch,
  setup,
  muted = false,
  pauseOnHidden = true,
  webgpuAvailable,
  fallback,
  overlay,
  onError,
  className,
}: IgnifxStageProps) {
  const supported = webgpuAvailable ?? isWebGpuAvailable();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const appRef = React.useRef<App | null>(null);
  const setupRef = React.useRef(setup);
  const extensionsRef = React.useRef(extensions);
  const settingsRef = React.useRef(settings);
  const storageRef = React.useRef(storage);
  const fetchRef = React.useRef(fetch);
  const onErrorRef = React.useRef(onError);
  const mutedRef = React.useRef(muted);
  const pauseOnHiddenRef = React.useRef(pauseOnHidden);
  const pausedByVisibilityRef = React.useRef(false);
  setupRef.current = setup;
  extensionsRef.current = extensions;
  settingsRef.current = settings;
  storageRef.current = storage;
  fetchRef.current = fetch;
  onErrorRef.current = onError;
  mutedRef.current = muted;
  pauseOnHiddenRef.current = pauseOnHidden;

  const [attempt, setAttempt] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const audio = appRef.current ? getAudioTarget(appRef.current) : null;
    if (audio) audio.masterVolume = muted ? 0 : 1;
  }, [muted]);

  // Apply visibility policy changes without tearing down and recreating the running game.
  React.useEffect(() => {
    const app = appRef.current;
    if (!app) return;
    if (pauseOnHidden && document.hidden) {
      if (!app.time.paused) {
        app.pause();
        pausedByVisibilityRef.current = true;
      }
    } else if (!pauseOnHidden && pausedByVisibilityRef.current) {
      pausedByVisibilityRef.current = false;
      app.resume();
    }
  }, [pauseOnHidden]);

  React.useEffect(() => {
    if (!supported) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let cancelled = false;
    let finalized = false;
    let setupInFlight = false;
    let instance: App | null = null;
    let cleanup: IgnifxStageCleanup | null = null;
    pausedByVisibilityRef.current = false;

    const finalize = () => {
      if (finalized) return;
      finalized = true;
      const app = instance;
      const userCleanup = cleanup;
      instance = null;
      cleanup = null;
      pausedByVisibilityRef.current = false;
      try {
        userCleanup?.();
      } finally {
        if (app) {
          app.dispose();
          if (appRef.current === app) appRef.current = null;
        }
      }
    };

    const syncVisibility = () => {
      if (!instance || !pauseOnHiddenRef.current) return;
      if (document.hidden) {
        if (!instance.time.paused) {
          instance.pause();
          pausedByVisibilityRef.current = true;
        }
      } else if (pausedByVisibilityRef.current) {
        pausedByVisibilityRef.current = false;
        instance.resume();
      }
    };

    // Sized once, so the engine opens at about the right size. From then on the canvas is the engine's alone: it follows the
    // element before each frame, within its own pixel-ratio cap, and rebuilds its buffers when it changes the size. A size
    // set from here is one it does not hear of, so its buffers stay the old size and every frame is refused (a black picture).
    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };
    resize();

    document.addEventListener("visibilitychange", syncVisibility);

    const onUnlock = () => {
      const audio = instance ? getAudioTarget(instance) : null;
      if (audio?.unlock && audio.state === "locked") {
        void audio.unlock();
      }
    };
    container.addEventListener("pointerdown", onUnlock, { passive: true });

    setError(null);
    setReady(false);

    void (async () => {
      try {
        const app = await createApp({
          canvas,
          extensions: [...extensionsRef.current],
          settings: settingsRef.current,
          storage: storageRef.current,
          fetch: fetchRef.current,
        });
        if (cancelled) {
          app.dispose();
          return;
        }
        instance = app;
        appRef.current = app;
        const audio = getAudioTarget(app);
        if (audio) audio.masterVolume = mutedRef.current ? 0 : 1;
        setupInFlight = true;
        const returned = await setupRef.current(app);
        setupInFlight = false;
        cleanup = typeof returned === "function" ? returned : null;
        if (cancelled) {
          finalize();
          return;
        }
        await app.start();
        if (cancelled) {
          finalize();
          return;
        }
        syncVisibility();
        setReady(true);
      } catch (err) {
        setupInFlight = false;
        finalize();
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        onErrorRef.current?.(err);
      }
    })();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", syncVisibility);
      container.removeEventListener("pointerdown", onUnlock);
      // If setup() is still pending, let its completion branch run user cleanup before disposing.
      if (!setupInFlight) {
        finalize();
      }
    };
  }, [supported, attempt]);

  if (!supported) {
    return (
      <div
        role="region"
        aria-label={label}
        className={cn("grid min-h-64 place-items-center rounded-surface border border-border bg-card p-6", className)}
      >
        {fallback ?? defaultFallback()}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={label}
      data-ready={ready ? "true" : "false"}
      className={cn("relative min-h-64 w-full overflow-hidden rounded-surface border border-border bg-card", className)}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block size-full touch-none outline-none" />
      {overlay && <div className="pointer-events-none absolute inset-0">{overlay}</div>}
      {error && (
        <div className="absolute inset-0 grid place-items-center bg-background/90 p-6">
          <Alert
            tone="danger"
            title="Could not start game"
            announce
            className="max-w-md"
            action={
              <Button size="sm" variant="outline" onPress={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            }
          >
            {error}
          </Alert>
        </div>
      )}
    </div>
  );
}
