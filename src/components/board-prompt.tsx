import * as React from "react";
import { SayAgain } from "./say-again";

// A board's own question, with the button that says it. An app that puts the question in its page's heading, large and
// with its own way of saying it, had it a second time on the board, smaller, taking a row of the screen from the board
// itself (Flashtap's owner, 2027-01-01: "everything should be as big as possible to fill screen"). So `ExerciseBoard headed=` names the
// words the app already shows, and a board leaves out its prompt when it is those words. Other words stay.

const plain = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** The words the app shows above the board, which the board need not. */
export const HeadedContext = React.createContext<string | undefined>(undefined);

/** Whether the app already shows these words above the board. */
export function useHeaded(text: string | undefined): boolean {
  const headed = React.useContext(HeadedContext);
  return headed !== undefined && text !== undefined && plain(headed) === plain(text);
}

/** The board's question and its speaker, or nothing where the app's heading is that question already. */
export function BoardPrompt({
  text,
  speaker = "last",
  small = false,
}: {
  text: string;
  /** Where the button that says it goes, if anywhere. */
  speaker?: "first" | "last" | "none";
  small?: boolean;
}) {
  if (useHeaded(text)) return null;
  const words = <p className={small ? "type-body" : "type-heading"}>{text}</p>;
  if (speaker === "none") return words;
  return (
    <div className="flex items-center gap-2">
      {speaker === "first" && <SayAgain text={text} />}
      {words}
      {speaker === "last" && <SayAgain text={text} />}
    </div>
  );
}
