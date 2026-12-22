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
