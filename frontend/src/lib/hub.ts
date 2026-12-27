type Status = { kind: string; text: string };

// Im Fenster des Hubs gibt es window.ipc, im Browser nicht.
const ipc = () => (window as { ipc?: { postMessage(message: string): void } }).ipc;

export const inHub = (): boolean => !!ipc();

/** Der Hub zeigt den Status in seiner Fensterleiste. */
export function hubStatusMessage(status: (Status | null)[]): string {
  return JSON.stringify({ status: status.filter((s) => s !== null).map(({ kind, text }) => ({ kind, text })) });
}

export function tellHub(message: string): void {
  ipc()?.postMessage(message);
}

/** Holt das Fenster nach vorn. Im Hub kann die Seite das nicht selbst. */
export function focusWindow(): void {
  if (inHub()) tellHub(JSON.stringify({ focus: true }));
  else window.focus();
}
