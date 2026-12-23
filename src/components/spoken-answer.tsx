import * as React from "react";
import { Check, ChevronLeft, ChevronRight, Mic, Square } from "lucide-react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";
import type { Microphone } from "../lib/microphone";
import type { SceneData } from "../lib/scene";
import { cn } from "../lib/utils";
import { useSayOnShow } from "../query/clips";
import { Button } from "./button";
import { PictureScene } from "./picture-scene";
import { InputLevel, useRecorder, type Recording } from "./recorder";
import { SayAgain } from "./say-again";
import type { Recognised } from "./say-it-back";
import { Status, type Tone } from "./status";

// Spoken turns over the open-answer marker (MEP `spoken-answer`, `strata.maths.spoken_answer@1`): the script's questions
// one at a time, a microphone for each, and an adult's "They answered" where a machine cannot listen. It collects and
// reports; the server marks. Checked first: `OpenAnswerBoard` holds one question and leaves the microphone to the app,
// `SayItBack` matches a known sentence on the device (which would put the key here), and `AutoRecorder` listens all the
// time. So this is `useRecorder` with the same recogniser seam as `SayItBack`. Shaped that way because:
// - A private turn, and a whole class, are never recorded, whatever the app passes.
// - A take is handed to `recognise` and dropped: no playback, and only the words go into the response.
// - A child is never stuck: no recogniser, a refused microphone, a recogniser that fails or answers `null`, or a second
//   unclear take all leave the adult's button (and the choices, where the server sent them).
// - Silence is not wrong; it is reported as heard nothing so the server can say "unsure".
// - No score is shown for open talk: `answered` and `unscored` thank.
// - With `cover_after_s` the picture is looked at first and gone before any question is asked (recall).

/** One turn as the server sends it: the question, and how it is answered. */
export type SpokenTurnStimulus = {
  id: string;
  say: string;
  input: "speech" | "choice" | "completion";
  choices?: readonly string[];
  multiple?: boolean;
  private?: boolean;
};

/** `strata.maths.spoken_answer@1` stimulus payload. */
export type SpokenAnswerStimulus = {
  kind: "spoken_answer";
  turns: readonly SpokenTurnStimulus[];
  speaker: "pupil" | "pair" | "class";
  capture: "speech" | "adult" | "either";
  scene?: SceneData;
  cover_after_s?: number;
};

/** One turn's answer, as `mark_turns` reads it. */
export type SpokenTurnResponse = { id: string } & (
  | { input: "speech"; text: string; confidence: number; attempt: number }
  | { input: "choice"; selected: string[] }
  | { input: "completion"; done: true; by: "adult" }
);

/** Something done, in milliseconds since the board appeared. */
export type SpokenEvent = {
  t: number;
  input: string;
  type: "record_start" | "record_stop" | "adult";
  turn: string;
};

/** The response `check()` reads. A turn not in `turns` was skipped. */
export type SpokenAnswerResponse = { turns: SpokenTurnResponse[]; events: SpokenEvent[] };

/** The server's mark of one turn. */
export type SpokenTurnResult = {
  id: string;
  status: "correct" | "incorrect" | "partial" | "answered" | "unsure" | "unscored";
  reason?: string | null;
  feedback?: string;
};

/** Props of `SpokenAnswerBoard`. */
export type SpokenAnswerBoardProps = {
  stimulus: SpokenAnswerStimulus;
  /** The response held by the app; read once, when the board appears. */
  value?: SpokenAnswerResponse;
  onChange?: (response: SpokenAnswerResponse) => void;
  onSubmit?: (response: SpokenAnswerResponse) => void;
  /** A turn has just been answered: mark it, and pass the mark back in `results` for a hint or another go. */
  onTurn?: (turn: SpokenTurnResponse) => void;
  results?: readonly SpokenTurnResult[];
  /** Turns a take into words (the server's `strata_models_hear`); `null` or a throw means it cannot. */
  recognise?: (recording: Recording) => Promise<Recognised | null>;
  /** The longest take, in seconds. Default 10. */
  maxSeconds?: number;
  /** Overrides the nearest `MicrophoneContext`. */
  microphone?: Microphone;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const WORDS: Record<SpokenTurnResult["status"], [string, Tone]> = {
  correct: ["Right", "success"],
  partial: ["Some are right", "neutral"],
  incorrect: ["Not yet", "neutral"],
  answered: ["Thank you", "info"],
  unscored: ["Thank you", "info"],
  unsure: ["Not sure", "neutral"],
};

const CHOICE =
  "type-body min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer rounded-control border-2 border-border bg-card px-4 text-card-foreground outline-offset-2 transition-state press selected:border-info selected:bg-info-subtle selected:ring-2 selected:ring-info disabled:cursor-default disabled:opacity-50";

const unclear = (r: SpokenTurnResponse | undefined) => r?.input === "speech" && (!r.text.trim() || r.confidence < 0.6);

/** Says the question when it appears; a component, so nothing is said while the picture is still being looked at. */
function Question({ say }: { say: string }) {
  useSayOnShow(say);
  return (
    <div className="flex items-center gap-3">
      <SayAgain text={say} verb="Listen" className="size-12 shrink-0" />
      <p className="type-heading">{say}</p>
    </div>
  );
}

/** A script's spoken questions, one at a time, each said into the microphone or confirmed by an adult. */
export function SpokenAnswerBoard(props: SpokenAnswerBoardProps) {
  // Another set of questions starts again.
  return <Turns key={JSON.stringify(props.stimulus)} {...props} />;
}

function Turns({
  stimulus,
  value,
  onChange,
  onSubmit,
  onTurn,
  results,
  recognise,
  maxSeconds = 10,
  microphone,
  disabled = false,
  label = "Spoken questions",
  className,
}: SpokenAnswerBoardProps) {
  const recorder = useRecorder({ maxSeconds, microphone });
  const [response, setResponse] = React.useState<SpokenAnswerResponse>(() => value ?? { turns: [], events: [] });
  // Read after an await, when the render's copy may be old.
  const latest = React.useRef(response);
  const [index, setIndex] = React.useState(0);
  const [checking, setChecking] = React.useState(false);
  // The turns a machine could not take, which an adult must.
  const [failed, setFailed] = React.useState<ReadonlySet<string>>(new Set());
  const [looking, setLooking] = React.useState(stimulus.cover_after_s !== undefined);
  const [born] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (stimulus.cover_after_s === undefined) return;
    const timer = setTimeout(() => setLooking(false), stimulus.cover_after_s * 1000);
    return () => clearTimeout(timer);
  }, [stimulus.cover_after_s]);

  const turn = stimulus.turns[index]!;
  const held = response.turns.find((t) => t.id === turn.id);
  const result = results?.find((r) => r.id === turn.id);
  const closed = disabled || result?.status === "correct" || result?.status === "answered";
  const busy = checking || recorder.recording;

  const save = (next: SpokenAnswerResponse) => {
    latest.current = next;
    setResponse(next);
    onChange?.(next);
  };
  const log = (type: SpokenEvent["type"], input: string) =>
    save({
      ...latest.current,
      events: [...(latest.current.events ?? []), { t: Date.now() - born, input, type, turn: turn.id }],
    });
  const answer = (next: SpokenTurnResponse) => {
    const others = latest.current.turns.filter((t) => t.id !== next.id);
    save({ ...latest.current, turns: [...others, next] });
    onTurn?.(next);
  };

  const attempts = React.useRef(new Map<string, number>());
  const talk = async (input: string) => {
    if (recorder.recording) {
      log("record_stop", input);
      return recorder.stop();
    }
    log("record_start", input);
    const recording = await recorder.start();
    const cannot = () => setFailed((now) => new Set(now).add(turn.id));
    if (recording === null) return cannot();
    setChecking(true);
    try {
      const heard = await recognise!(recording);
      if (heard === null) return cannot();
      const attempt = (attempts.current.get(turn.id) ?? 0) + 1;
      attempts.current.set(turn.id, attempt);
      answer({ id: turn.id, input: "speech", text: heard.text.slice(0, 500), confidence: heard.confidence, attempt });
    } catch {
      cannot();
    } finally {
      setChecking(false);
    }
  };

  const mic =
    !!recognise &&
    turn.input === "speech" &&
    !turn.private &&
    stimulus.speaker !== "class" &&
    stimulus.capture !== "adult";
  // The server's mark, when there is one, decides whether it was heard; else the board's own reading of the take.
  const again = result ? result.status === "unsure" : unclear(held);
  const givenUp =
    again && (held?.input === "speech" ? held.attempt >= 2 : result?.reason !== "say_again" && result !== undefined);
  const adult = turn.input === "completion" || !mic || stimulus.capture === "either" || failed.has(turn.id) || givenUp;
  const choices = !!turn.choices?.length && (turn.input === "choice" || result?.reason === "offer_choices" || givenUp);
  const picked = held?.input === "choice" ? held.selected : [];
  const answeredByAdult = held?.input === "completion";
  const last = index === stimulus.turns.length - 1;
  const ready = last && !!held && !again;

  if (looking)
    return (
      <section aria-label={label} className={cn("grid w-full min-w-0 gap-4", className)}>
        <p role="status" className="type-heading">
          Look carefully. The picture will be hidden.
        </p>
        {stimulus.scene && <PictureScene scene={stimulus.scene} alt="Picture to remember" disabled />}
      </section>
    );

  return (
    <section aria-label={label} className={cn("grid w-full min-w-0 gap-4", className)}>
      {stimulus.scene && stimulus.cover_after_s === undefined && (
        <PictureScene scene={stimulus.scene} alt="Picture for the questions" disabled />
      )}
      {stimulus.turns.length > 1 && (
        <p className="type-caption text-muted-foreground">
          Question {index + 1} of {stimulus.turns.length}
        </p>
      )}
      <Question key={turn.id} say={turn.say} />
      {mic && (
        <Button
          variant={ready ? "outline" : "default"}
          size="lg"
          className="justify-self-start"
          disabled={closed || checking || recorder.state.phase === "opening"}
          onPress={(e) => void talk(e.pointerType)}
        >
          {recorder.recording ? <Square aria-hidden /> : <Mic aria-hidden />}
          {recorder.recording ? "Stop" : "Talk"}
        </Button>
      )}
      {recorder.state.phase === "recording" && (
        <InputLevel level={recorder.state.level} seconds={recorder.state.seconds} maxSeconds={maxSeconds} />
      )}
      {recorder.state.phase === "failed" && (
        <p role="alert" className="type-body-sm text-danger">
          {recorder.state.reason}
        </p>
      )}
      {checking && (
        <p role="status" className="type-body">
          Listening
        </p>
      )}
      {choices && (
        <ToggleButtonGroup
          aria-label="Choices"
          selectionMode={turn.multiple ? "multiple" : "single"}
          selectedKeys={picked}
          isDisabled={closed || busy}
          onSelectionChange={(keys) => {
            const selected = [...keys].map(String);
            if (selected.length) answer({ id: turn.id, input: "choice", selected });
          }}
          className="flex flex-wrap gap-2"
        >
          {turn.choices!.map((c) => (
            <ToggleButton key={c} id={c} className={CHOICE}>
              {c}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}
      {adult && (
        <Button
          variant={!mic && !ready && !answeredByAdult ? "default" : "outline"}
          size="lg"
          className="justify-self-start"
          aria-pressed={answeredByAdult}
          disabled={closed || busy}
          onPress={(e) => {
            log("adult", e.pointerType);
            answer({ id: turn.id, input: "completion", done: true, by: "adult" });
          }}
        >
          <Check aria-hidden />
          They answered
        </Button>
      )}
      <div role="status" className="grid justify-items-start gap-1">
        {result ? (
          <>
            <Status tone={WORDS[result.status][1]}>{WORDS[result.status][0]}</Status>
            {result.feedback && <p className="type-body">{result.feedback}</p>}
          </>
        ) : again ? (
          <p className="type-body">{givenUp ? "Ask a grown-up." : "Say it again."}</p>
        ) : (
          held && <p className="type-body">Thank you</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {stimulus.turns.length > 1 && (
          <>
            <Button variant="outline" size="lg" disabled={busy || index === 0} onPress={() => setIndex(index - 1)}>
              <ChevronLeft aria-hidden />
              Back
            </Button>
            <Button variant="outline" size="lg" disabled={busy || last} onPress={() => setIndex(index + 1)}>
              Next
              <ChevronRight aria-hidden />
            </Button>
          </>
        )}
        {onSubmit && last && (
          <Button
            variant={ready ? "default" : "outline"}
            size="lg"
            disabled={disabled || busy || response.turns.length === 0}
            onPress={() => onSubmit(latest.current)}
          >
            Done
          </Button>
        )}
      </div>
    </section>
  );
}
