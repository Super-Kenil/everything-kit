const TRANSFER_MARKER = Symbol.for("everything.transfer");

export interface TransferResult<T> {
  [TRANSFER_MARKER]: true;
  value: T;
  transfer: Transferable[];
}

export function withTransfer<T>(value: T, transfer: Transferable[]): TransferResult<T> {
  return { [TRANSFER_MARKER]: true, value, transfer };
}

export function isWithTransfer<T = unknown>(value: unknown): value is TransferResult<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    TRANSFER_MARKER in value &&
    (value as Record<symbol, unknown>)[TRANSFER_MARKER] === true
  );
}
