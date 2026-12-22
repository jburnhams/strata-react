import { Check } from "lucide-react";
import { cn } from "../lib/utils";
import { verdictSentence } from "../lib/verdict";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { SayAgain } from "./say-again";

// The shell of a picture question: the words (read aloud), the board, the verdict and one Check button.

/** Props every picture-question board takes. */
export type QuestionBoardProps<S, R> = {
  stimulus: S;
  value?: R;
  onChange?: (next: R) => void;
  onSubmit?: (response: R) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The words, the board and the Check button. */
export function QuestionFrame({
  label,
  prompt,
  verdict,
  submit,
  ready,
  disabled,
  className,
  children,
}: {
  label: string;
  prompt: string;
  verdict?: ExerciseVerdict | null;
  submit?: () => void;
  ready: boolean;
  disabled: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      <div className="flex items-center gap-2">
        <p className="type-heading">{prompt}</p>
        <SayAgain text={prompt} />
      </div>
      {children}
      {verdict && (
        <div className="enter-moment flex items-center gap-2">
          {verdict.feedback && <SayAgain text={verdict.feedback} />}
          <p role="status" className="type-body">
            {verdictSentence(verdict)}
          </p>
        </div>
      )}
      {submit && (
        <Button variant="default" size="lg" disabled={disabled || !ready} onPress={submit}>
          <Check aria-hidden />
          Check
        </Button>
      )}
    </section>
  );
}
