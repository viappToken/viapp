import type { Failure } from "./ErrorPanel";
import type { WrapProgress } from "./LinkCard";
import { applyStep, failSheet, newSheet, type SendStep, type Sheet } from "./rows";

export class SendGiftError extends Error {
  readonly code: string;
  readonly stillHeld: string | null;
  constructor(code: string, message: string, stillHeld: string | null = null) {
    super(message);
    this.name = "SendGiftError";
    this.code = code;
    this.stillHeld = stillHeld;
  }
}

export type Run =
  | { phase: "form" }
  | { phase: "sending"; sheet: Sheet }
  | { phase: "linked"; sheet: Sheet; giftId: string; link: string; wrap: WrapProgress; wrapMessage: string | null }
  | { phase: "failed"; sheet: Sheet; failure: Failure };

export const UNTYPED_MESSAGE = "Something went wrong on our side. Try again in a minute.";

export function failureOf(error: unknown): Failure {
  if (error instanceof SendGiftError) {
    return { heading: "That stopped", message: error.message, stillHeld: error.stillHeld };
  }
  return { heading: "That didn't work", message: UNTYPED_MESSAGE, stillHeld: null };
}

export function advanceRun(run: Run, step: SendStep): Run {
  if (run.phase === "sending") {
    const sheet = applyStep(run.sheet, step);
    if (step.kind === "link-ready") {
      return { phase: "linked", sheet, giftId: step.giftId.toString(), link: step.link, wrap: "done", wrapMessage: null };
    }
    return { ...run, sheet };
  }
  return run;
}

export function stopRun(run: Run, error: unknown): Run {
  return {
    phase: "failed",
    sheet: failSheet(run.phase === "sending" ? run.sheet : newSheet()),
    failure: failureOf(error),
  };
}
