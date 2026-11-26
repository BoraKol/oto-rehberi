import type { ParsedNote } from '../types/vehicle';

export interface ParseMechanicNoteResult {
  parsed: ParsedNote;
  model: string;
}

export interface ParseMechanicNoteOptions {
  currentOdometerKm?: number;
  signal?: AbortSignal;
}

/**
 * Sends free-form Turkish mechanic notes to the server-side structured JSON parser.
 * Supports AbortSignal for clean cancellation on component unmount or re-submission.
 */
export async function parseMechanicNoteWithAI(
  text: string,
  options: ParseMechanicNoteOptions | number = {},
): Promise<ParseMechanicNoteResult> {
  const normalizedOptions: ParseMechanicNoteOptions =
    typeof options === 'number' ? { currentOdometerKm: options } : options;

  const trimmed = text.trim();
  if (trimmed.length < 4) {
    throw new Error('Lütfen ayrıştırmak için en az birkaç kelimelik bakım notu yazın.');
  }

  const response = await fetch('/api/parse-mechanic-note', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: normalizedOptions.signal,
    body: JSON.stringify({
      text: trimmed,
      currentOdometerKm:
        typeof normalizedOptions.currentOdometerKm === 'number'
          ? normalizedOptions.currentOdometerKm
          : null,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    parsed?: ParsedNote;
    model?: string;
    error?: string;
  };

  if (!response.ok || !payload.parsed) {
    throw new Error(
      payload.error ||
        'Bakım notu yapay zeka ile ayrıştırılamadı. Aşağıdaki formdan manuel olarak düzenleyebilirsiniz.',
    );
  }

  return {
    parsed: payload.parsed,
    model: payload.model ?? '',
  };
}
