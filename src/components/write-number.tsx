import * as React from "react";
import { Button } from "./button";
import { HandwritingBox } from "./handwriting-box";

// "Write by hand" for the number boxes of the table boards: the pen reader, opened only when asked so it takes no room
// (or weights) until wanted. What is read goes into the box last used; the keyboard and tiles stay as they are.

/** Props of `WriteNumber`. */
export type WriteNumberProps = {
  /** The box it writes into, as a screen reader names it; null until one has been chosen. */
  into: string | null;
  onUse: (digits: string) => void;
  disabled: boolean;
};

/** A button that opens a handwriting box for the chosen number box. */
export function WriteNumber({ into, onUse, disabled }: WriteNumberProps) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="grid w-full justify-items-center gap-2">
      <Button
        variant="ghost"
        className="h-(--control-h-touch)"
        aria-expanded={open}
        disabled={disabled}
        onPress={() => setOpen(!open)}
      >
        Write by hand
      </Button>
      {open &&
        (into === null ? (
          <p role="status" className="type-body-sm">
            Choose a box, then write.
          </p>
        ) : (
          <HandwritingBox
            kind="numbers"
            label={`Write ${into}`}
            disabled={disabled}
            accepts={(text) => /^\d{1,4}$/.test(text)}
            onUse={onUse}
          />
        ))}
    </div>
  );
}
