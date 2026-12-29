import * as React from "react";
import { CircleAlert, X } from "lucide-react";
import { useLocation, useRouteError } from "react-router";
import { Alert } from "./alert";
import { Button, IconButton } from "./button";
import { CopyButton } from "./copy-button";
import { Dialog } from "./dialog";
import { overlaySurface } from "../lib/overlay";
import { cn } from "../lib/utils";
import { logClientError } from "../lib/client-log";

// One bad answer must not take the app down (Jonathan, 2026-12-25: Etch's review screen read a
// `null` the old page did not expect, and React Router's "Unexpected Application Error!" replaced
// the whole app). So a throw is contained where it happens: `DataView` puts a boundary round what it
// draws, `AppShell` one round the page, and `RouteError` catches what is left. Each says so in the
// place that failed, and a notice with the details sits at the foot of the window, which also
// hears errors no boundary can (event handlers, timers, unhandled promises).
//
// The notice is its own, not a `toast`: a toast has no danger tone, leaves by itself and needs a
// region the app may not have mounted, and an error must stay until it is read. It offers Reload
// because a tab left open over a deploy is the usual cause.

type Reported = { message: string; details: string };

let current: Reported | null = null;
const watchers = new Set<() => void>();
const set = (next: Reported | null) => {
  current = next;
  watchers.forEach((w) => w());
};
const watch = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

function describe(error: unknown): Reported {
  if (error instanceof Error) return { message: error.message || error.name, details: error.stack ?? String(error) };
  const message = typeof error === "string" ? error : (JSON.stringify(error) ?? String(error));
  return { message, details: message };
}

/** Puts an error in the app's error notice, with its details. For a failure the app caught itself and cannot say in place. */
export function reportError(error: unknown): void {
  logClientError("reported", error);
  set(describe(error));
}

/** Takes the error notice away; for tests, which share it. */
export function clearReportedError(): void {
  set(null);
}

// The first notice mounted draws; a shell inside a shell must not show each error twice.
const owners: symbol[] = [];

/** The error notice, and the listener for errors nothing else caught. `AppShell` renders it; an app without the shell renders it once at its root. */
export function ErrorNotice() {
  const [id] = React.useState(() => Symbol());
  const [owns, setOwns] = React.useState(false);
  React.useEffect(() => {
    owners.push(id);
    const sync = () => setOwns(owners[0] === id);
    watchers.add(sync);
    watchers.forEach((w) => w());
    return () => {
      owners.splice(owners.indexOf(id), 1);
      watchers.delete(sync);
      watchers.forEach((w) => w());
    };
  }, [id]);
  React.useEffect(() => {
    if (!owns) return;
    // No `error` means nothing was thrown by the app's code to show: a cross-origin "Script error.", or the
    // ResizeObserver loop notice. An aborted request is a screen being left.
    const onError = (e: ErrorEvent) => {
      if (e.error != null) reportError(e.error);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      if ((e.reason as { name?: unknown } | null)?.name !== "AbortError") reportError(e.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [owns]);
  const reported = React.useSyncExternalStore(
    watch,
    () => current,
    () => null,
  );
  if (!owns || !reported) return null;
  return (
    <div className="layer-bar pointer-events-none fixed inset-x-4 bottom-4 flex justify-end">
      <div role="alert" className={cn("pointer-events-auto flex max-w-sm items-center gap-3 p-3", overlaySurface)}>
        <CircleAlert aria-hidden className="size-4 shrink-0 text-danger" />
        <p className="min-w-0 type-label">Something on this page failed</p>
        <ErrorDetails reported={reported} />
        <IconButton label="Dismiss" icon={X} size="sm" variant="ghost" onClick={clearReportedError} />
      </div>
    </div>
  );
}

function ErrorDetails({ reported }: { reported: Reported }) {
  return (
    <Dialog
      title="Error details"
      description={reported.message}
      size="lg"
      trigger={
        <Button size="sm" variant="link">
          Details
        </Button>
      }
      actions={
        <>
          <CopyButton text={reported.details} labels={{ idle: "Copy", pending: "Copying…", done: "Copied" }} />
          <Button onClick={() => window.location.reload()}>Reload page</Button>
        </>
      }
    >
      <pre className="overflow-x-auto rounded-control bg-muted p-3 type-caption">{reported.details}</pre>
    </Dialog>
  );
}

type BoundaryProps = {
  children: React.ReactNode;
  /** When it changes (new data, another page), what failed is tried again. */
  resetKey?: unknown;
  className?: string;
};

/** Contains a render error to what is inside it: says so there with Try again and Reload, and reports it to the error notice. `DataView` and `AppShell` already have one. */
export class ErrorBoundary extends React.Component<BoundaryProps, { failed: boolean; key: unknown }> {
  state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: { failed: boolean; key: unknown }) {
    return Object.is(props.resetKey, state.key) ? null : { failed: false, key: props.resetKey };
  }

  componentDidCatch(error: unknown) {
    reportError(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <Failed retry={() => this.setState({ failed: false })} className={this.props.className} />;
  }
}

function Failed({ retry, className }: { retry?: () => void; className?: string }) {
  return (
    <Alert
      tone="danger"
      className={className}
      action={
        <div className="flex gap-2">
          {retry && (
            <Button size="sm" onClick={retry}>
              Try again
            </Button>
          )}
          <Button size="sm" onClick={() => window.location.reload()}>
            Reload page
          </Button>
        </div>
      }
    >
      This part could not be shown.
    </Alert>
  );
}

/** A route's `errorElement`: what a loader or a render outside the shell threw, in place of React Router's error page. */
export function RouteError() {
  const error = useRouteError();
  const { pathname } = useLocation();
  React.useEffect(() => reportError(error), [error, pathname]);
  return (
    <div className="p-4">
      <Failed />
      <ErrorNotice />
    </div>
  );
}
