import * as React from "react";
import { mergeProps, usePress } from "react-aria";
import type { VariantProps } from "class-variance-authority";
import { buttonVariants } from "../components/button";
import { cn } from "../lib/utils";

// Child-proof confirmation control for game chrome (exit to shelf, reset a toybox): a quick stray
// tap never fires `onConfirm`; the person holds pointer or Space/Enter until the progress bar fills.
// Built on React Aria's `usePress` so touch, mouse, pen and keyboard behave identically and release
// cleanly on pointer leave/cancel. Releasing early cancels the timer and resets the bar.

/** Props for {@link HoldToConfirmButton}. */
export type HoldToConfirmButtonProps = {
  /** Idle label: "Exit". */
  label: string;
  /** Label shown while held: "Keep holding…". Defaults to `label`. */
  holdingLabel?: string;
  /** Hold duration in milliseconds before `onConfirm` fires. Defaults to `1200`. */
  holdMs?: number;
  /** Optional identity for the pending action; changing it cancels an in-progress hold. */
  actionKey?: string | number;
  /** Called once when the hold completes. */
  onConfirm: () => void;
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  disabled?: boolean;
  className?: string;
};

/**
 * A button that fires `onConfirm` only after being held continuously for `holdMs` milliseconds,
 * preventing accidental taps during play.
 */
export function HoldToConfirmButton({
  label,
  holdingLabel,
  holdMs = 1200,
  actionKey,
  onConfirm,
  variant = "outline",
  size = "default",
  disabled = false,
  className,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const timer = React.useRef<number | null>(null);
  const frame = React.useRef<number | null>(null);
  const startedAt = React.useRef(0);
  const confirmedRef = React.useRef(onConfirm);
  const hadRealPressStart = React.useRef(false);

  React.useLayoutEffect(() => {
    confirmedRef.current = onConfirm;
  }, [onConfirm]);

  const stop = React.useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (frame.current !== null) {
      window.cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    setHolding(false);
    setProgress(0);
  }, []);

  React.useEffect(() => stop, [stop]);

  // Cancel any in-progress hold when the duration, label or target action changes so the timer
  // never confirms a different duration or replacement action without a fresh hold.
  React.useEffect(() => {
    stop();
  }, [holdMs, label, actionKey, disabled, stop]);

  const start = React.useCallback(() => {
    if (disabled) return;
    stop();
    startedAt.current = performance.now();
    setHolding(true);
    setProgress(0);
    const tick = () => {
      const ratio = Math.min(1, (performance.now() - startedAt.current) / holdMs);
      setProgress(ratio);
      if (ratio < 1) frame.current = window.requestAnimationFrame(tick);
    };
    frame.current = window.requestAnimationFrame(tick);
    timer.current = window.setTimeout(() => {
      stop();
      confirmedRef.current();
    }, holdMs);
  }, [disabled, holdMs, stop]);

  const { pressProps } = usePress({
    isDisabled: disabled,
    onPressStart: (e) => {
      if (e.pointerType === "virtual") {
        hadRealPressStart.current = false;
      } else {
        hadRealPressStart.current = true;
        start();
      }
    },
    onPressEnd: stop,
    onPress: (e) => {
      const isVirtual = e.pointerType === "virtual" && !hadRealPressStart.current;
      hadRealPressStart.current = false;
      if (isVirtual && !disabled) confirmedRef.current();
    },
  });

  // Cancel on physical pointer release immediately rather than waiting for React Aria's
  // 80 ms synthesized click window on touch devices.
  const combinedProps = mergeProps(pressProps, {
    onPointerUp: stop,
    onPointerCancel: stop,
  });

  const shownLabel = holding ? (holdingLabel ?? label) : label;

  return (
    <button
      type="button"
      {...combinedProps}
      disabled={disabled}
      data-variant={variant ?? "outline"}
      data-holding={holding ? "true" : undefined}
      aria-label={shownLabel}
      aria-description={`Hold for ${(holdMs / 1000).toFixed(1)} seconds, or activate with a screen reader, to confirm.`}
      className={cn(buttonVariants({ variant, size }), "relative touch-none overflow-hidden select-none", className)}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 bg-primary/25"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <span className="relative z-10">{shownLabel}</span>
    </button>
  );
}
