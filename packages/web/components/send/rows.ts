export type RowId = "quote" | "prepare" | "create" | "link";
export type RowState = "waiting" | "working" | "in-wallet" | "confirming" | "done" | "failed";
export type Row = { id: RowId; shown: boolean; state: RowState; hash: string | null };
export type Sheet = { rows: Row[]; active: RowId | null };

export type SendStep =
  | { kind: "quote" }
  | { kind: "prepare" }
  | { kind: "create" }
  | { kind: "confirming"; hash?: string }
  | { kind: "link-ready"; giftId: bigint; link: string; txHash: string };

const ORDER: readonly RowId[] = ["quote", "prepare", "create", "link"];

export function newSheet(): Sheet {
  return { rows: ORDER.map((id) => ({ id, shown: true, state: "waiting", hash: null })), active: null };
}

export function rowLabel(id: RowId, stockName: string): string {
  switch (id) {
    case "quote":
      return "Compute Stellar quote";
    case "prepare":
      return `Prepare Soroban ${stockName} escrow`;
    case "create":
      return "Sign & submit in Freighter";
    case "link":
      return "Gift link ready";
  }
}

function set(sheet: Sheet, id: RowId, patch: Partial<Row>): Sheet {
  return { ...sheet, rows: sheet.rows.map((row) => (row.id === id ? { ...row, ...patch } : row)) };
}

function finish(sheet: Sheet, id: RowId): Sheet {
  const row = sheet.rows.find((entry) => entry.id === id);
  return row === undefined || row.state === "done" ? sheet : set(sheet, id, { state: "done" });
}

function activate(sheet: Sheet, id: RowId, state: RowState): Sheet {
  return { ...set(sheet, id, { state, shown: true }), active: id };
}

export function applyStep(sheet: Sheet, step: SendStep): Sheet {
  switch (step.kind) {
    case "quote":
      return activate(sheet, "quote", "working");
    case "prepare":
      return activate(finish(sheet, "quote"), "prepare", "working");
    case "create":
      return activate(finish(sheet, "prepare"), "create", "in-wallet");
    case "confirming":
      return { ...set(sheet, "create", { state: "confirming", hash: step.hash ?? null }), active: "create" };
    case "link-ready": {
      const doneCreate = set(sheet, "create", { state: "done", hash: step.txHash });
      return { ...set(doneCreate, "link", { state: "done", hash: step.txHash }), active: null };
    }
  }
}

export function failSheet(sheet: Sheet): Sheet {
  return sheet.active === null ? sheet : { ...set(sheet, sheet.active, { state: "failed" }), active: null };
}
