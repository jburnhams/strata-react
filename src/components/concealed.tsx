import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { IconButton } from "./button";
import { cn } from "../lib/utils";

// A picture, video frame or other content that may not be wanted on screen until a person chooses it
// (strata-filecat's sensitive pictures; a photo app's flagged-pictures review; a chat tool's attachments).
// Three things go wrong when an app does this with a CSS blur on an <img>:
//
// - the real picture is still in the page: a screen reader, a saved page, a drag out of the browser or a
//   shared image URL all get it. So this component does not hide anything itself. The *server* serves a
//   blurred picture until the app asks for the real one, and `children` is whichever the app chose for
//   `revealed`; what this adds is the honest chrome around it.
// - the picture just looks soft, and a soft picture reads as a broken one. The cover says why in words
//   (`reason` is required, like `missing` on a Thumbnail) so nobody is left guessing.
// - the way back is forgotten: a person who shows one by mistake wants it hidden again. The button is
//   always there, named for the item ("Show IMG_0412.jpg", then "Hide IMG_0412.jpg"), so a grid of fifty
//   covered pictures is fifty distinct controls, and a keyboard or voice user can tell them apart.
//
// `useRevealed` keeps the choices for a screen: which items are shown, and a "show all" switch for the
// toolbar. It is state for this visit only, deliberately not stored anywhere: a person who opens the screen
// again starts covered. An item that is not `concealed` draws as plain children with no chrome, so a
// grid maps every item through the same component and the flagged ones simply have the cover.

/** Props for `Concealed`. */
export type ConcealedProps = {
  /** Is this item one that is covered until revealed? When false the children are drawn as they are. */
  concealed: boolean;
  /** Why it is covered, in words ("Sensitive: 0.93"). Required: a soft picture with no reason reads as a broken one. */
  reason: string;
  /** Names the item for the button: "IMG_0412.jpg" gives "Show IMG_0412.jpg" and "Hide IMG_0412.jpg". */
  label: string;
  /** Whether the person has chosen to see it. The app draws the real picture only when this is true. */
  revealed: boolean;
  onRevealedChange: (revealed: boolean) => void;
  /** The picture: blurred by the server while covered, the real one once `revealed`. */
  children: React.ReactNode;
  className?: string;
};

/** Content covered until a person chooses to see it: the reason in words, a named Show / Hide button, and the picture itself supplied by the app (blurred by the server while covered), so nothing is hidden by CSS alone. */
export function Concealed({
  concealed,
  reason,
  label,
  revealed,
  onRevealedChange,
  children,
  className,
}: ConcealedProps) {
  if (!concealed) return <>{children}</>;
  const Icon = revealed ? EyeOff : Eye;
  return (
    <div className={cn("relative", className)} data-concealed={revealed ? "revealed" : "covered"}>
      {children}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-background/85 px-2 py-1">
        <span className="min-w-0 truncate type-caption text-foreground">{revealed ? `Shown. ${reason}` : reason}</span>
        <IconButton
          icon={Icon}
          size="sm"
          label={`${revealed ? "Hide" : "Show"} ${label}`}
          onPress={() => onRevealedChange(!revealed)}
        />
      </div>
    </div>
  );
}

/** What `useRevealed` gives a screen. */
export type Revealed = {
  /** Is this item shown? True when it was chosen, or when everything is. */
  isRevealed: (id: string) => boolean;
  /** Show or hide one item. Hiding one while "show all" is on turns "show all" off (the others return to their own choices). */
  set: (id: string, revealed: boolean) => void;
  /** "Show all" is on. */
  all: boolean;
  /** Show or hide every item, including ones not loaded yet; hiding also forgets the single choices. */
  setAll: (all: boolean) => void;
};

/** Which covered items a person has chosen to see on this screen, and a show-all switch; for this visit only, never stored. */
export function useRevealed(): Revealed {
  const [ids, setIds] = React.useState<ReadonlySet<string>>(new Set());
  const [all, setAllState] = React.useState(false);
  const isRevealed = React.useCallback((id: string) => all || ids.has(id), [all, ids]);
  const set = React.useCallback((id: string, revealed: boolean) => {
    setIds((prev) => {
      const next = new Set(prev);
      if (revealed) next.add(id);
      else next.delete(id);
      return next;
    });
    if (!revealed) setAllState(false);
  }, []);
  const setAll = React.useCallback((on: boolean) => {
    setAllState(on);
    if (!on) setIds(new Set());
  }, []);
  return React.useMemo(() => ({ isRevealed, set, all, setAll }), [isRevealed, set, all, setAll]);
}
