import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { ArrowDown, ArrowRight } from "lucide-react";
import { cn } from "../lib/utils";
import { Status, type Tone } from "./status";

// Interactive multi-stage pipeline and architecture flow diagram.
// Supports both linear pipelines (e.g. prompt expansion -> image generator, or Tesseract -> VLM
// correction) and parallel stage columns (e.g. GPU / CPU / Wait scheduler lanes). Keeps wall
// time, summed stage time and total cost visibly distinct in the summary footer.

export type PipelineMetric = {
  label: string;
  value: string;
};

export type PipelineStage = {
  id: string;
  label: string;
  /** Model key, runtime, or component subtitle. */
  subtitle?: string;
  /** Optional status badge (e.g. "OK", "Failed", "Cached", "Lease"). */
  status?: { label: string; tone: Tone };
  /** Compact metrics shown inside the card (duration, VRAM, cost, throughput). */
  metrics?: readonly PipelineMetric[];
  /** Optional short intermediate output, config snippet or failure reason. */
  detail?: string;
  /** Optional label on the arrow leaving this stage (e.g. "SVG", "expanded prompt"). */
  edgeLabel?: string;
};

/** Either a single stage or a vertical column of parallel stages/lanes. */
export type PipelineStep =
  | PipelineStage
  | {
      id: string;
      /** Group heading for parallel lanes (e.g. "Execution lanes"). */
      groupLabel?: string;
      parallel: readonly PipelineStage[];
      edgeLabel?: string;
    };

export type PipelineSummaryItem = {
  label: string;
  value: string;
};

export type PipelineDiagramProps = {
  /** Accessible name and caption. */
  label: string;
  steps: readonly PipelineStep[];
  /** Optional note shown in the header. */
  note?: string;
  /** Summary strip beneath the diagram (e.g. Wall time, Summed stage time, Total cost). */
  summary?: readonly PipelineSummaryItem[];
  selectedId?: string | null;
  onSelect?: (stage: PipelineStage) => void;
  className?: string;
};

function isParallelStep(step: PipelineStep): step is {
  id: string;
  groupLabel?: string;
  parallel: readonly PipelineStage[];
  edgeLabel?: string;
} {
  return "parallel" in step;
}

function StageCard({
  stage,
  selected,
  onSelect,
}: {
  stage: PipelineStage;
  selected: boolean;
  onSelect?: (stage: PipelineStage) => void;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate type-label text-foreground">{stage.label}</div>
          {stage.subtitle && (
            <div className="truncate font-mono type-caption text-muted-foreground">{stage.subtitle}</div>
          )}
        </div>
        {stage.status && <Status tone={stage.status.tone}>{stage.status.label}</Status>}
      </div>

      {stage.metrics && stage.metrics.length > 0 && (
        <dl className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-border/70 pt-2 type-caption">
          {stage.metrics.map((m) => (
            <div key={m.label} className="inline-flex items-baseline gap-1">
              <dt className="text-muted-foreground">{m.label}:</dt>
              <dd className="font-mono font-medium tabular-nums text-foreground">{m.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {stage.detail && (
        <div className="mt-2 rounded-control bg-surface-sunken px-2 py-1.5 type-caption text-muted-foreground">
          {stage.detail}
        </div>
      )}
    </>
  );

  const baseClass = cn(
    "w-full rounded-surface border bg-card p-3 text-left transition-state",
    selected ? "border-primary bg-accent ring-1 ring-ring" : "border-border",
  );

  if (onSelect) {
    return (
      <AriaButton
        onPress={() => onSelect(stage)}
        aria-pressed={selected}
        className={cn(
          baseClass,
          "cursor-pointer hover:border-primary/60 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring",
        )}
      >
        {inner}
      </AriaButton>
    );
  }

  return <div className={baseClass}>{inner}</div>;
}

/** Multi-stage pipeline and architecture flow diagram with parallel lane support and timing/cost summary. */
export function PipelineDiagram({
  label,
  steps,
  note,
  summary,
  selectedId,
  onSelect,
  className,
}: PipelineDiagramProps) {
  return (
    <figure className={cn("rounded-surface border border-border bg-card text-card-foreground", className)}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-2.5">
        <span className="type-label text-foreground">{label}</span>
        {note && <span className="type-caption text-muted-foreground">{note}</span>}
      </figcaption>

      <div className="overflow-x-auto p-4">
        <ol aria-label={label} className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
          {steps.map((step, idx) => {
            const isLast = idx === steps.length - 1;
            const edgeLabel = step.edgeLabel;

            return (
              <React.Fragment key={step.id}>
                <li className="min-w-48 flex-1">
                  {isParallelStep(step) ? (
                    <div className="rounded-surface border border-dashed border-border bg-surface-sunken/60 p-2.5">
                      {step.groupLabel && (
                        <div className="mb-2 type-caption font-medium text-muted-foreground">{step.groupLabel}</div>
                      )}
                      <div className="flex flex-col gap-2">
                        {step.parallel.map((stage) => (
                          <StageCard
                            key={stage.id}
                            stage={stage}
                            selected={selectedId === stage.id}
                            onSelect={onSelect}
                          />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <StageCard stage={step} selected={selectedId === step.id} onSelect={onSelect} />
                  )}
                </li>

                {!isLast && (
                  <li
                    aria-hidden="true"
                    className="flex shrink-0 flex-col items-center justify-center gap-0.5 text-muted-foreground"
                  >
                    <ArrowRight className="hidden size-4 md:block" />
                    <ArrowDown className="block size-4 md:hidden" />
                    {edgeLabel && <span className="max-w-24 text-center font-mono type-caption">{edgeLabel}</span>}
                  </li>
                )}
              </React.Fragment>
            );
          })}
        </ol>
      </div>

      {summary && summary.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border bg-surface-sunken px-4 py-2 type-caption">
          {summary.map((item) => (
            <div key={item.label} className="inline-flex items-baseline gap-1.5">
              <span className="text-muted-foreground">{item.label}:</span>
              <span className="font-mono font-medium tabular-nums text-foreground">{item.value}</span>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
