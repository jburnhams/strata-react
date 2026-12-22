import * as React from "react";

/** A draft answer: the caller's `value` when it gives one, else kept here; every change is reported. */
export function useDraft<R>(
  value: R | undefined,
  initial: () => R,
  onChange?: (next: R) => void,
): [R, (next: R) => void] {
  const [own, setOwn] = React.useState<R>(initial);
  const current = value ?? own;
  return [
    current,
    (next: R) => {
      setOwn(next);
      onChange?.(next);
    },
  ];
}

// Boards that build a draft of their own (ink, an event log, typed text) cannot show `value` directly: a blank and a
// half-typed box have no place in a response. So they take it on whenever it changes to something they did not report.

/** Calls `adopt` when `value` changes to anything but what the board last reported; returns the reporter to call. */
export function useAdopt<R>(value: R | undefined, adopt: (value: R) => void): (reported: R) => void {
  const seen = React.useRef(JSON.stringify(value));
  React.useLayoutEffect(() => {
    const next = JSON.stringify(value);
    if (next === seen.current) return;
    seen.current = next;
    if (value !== undefined) adopt(value);
  });
  return (reported) => {
    seen.current = JSON.stringify(reported);
  };
}
