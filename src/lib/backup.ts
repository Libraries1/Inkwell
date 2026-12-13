import { describeError, ExportSchema, LogLineSchema, parseDeckFile, type DeckFile, type ExportFile, type LogLine, type Settings } from './schema';

export function buildExport(decks: DeckFile[], log: LogLine[], settings: Settings, now = new Date()): ExportFile {
  return { app: 'inkwell', schema: 1, exportedAt: now.toISOString(), decks, reviews: log, settings };
}

export interface ImportPlan {
  decks: DeckFile[];
  /** Log lines whose id is not already stored. */
  lines: LogLine[];
  settings?: Partial<Settings>;
  /** Decks that failed validation, by name, with the reason. */
  errors: string[];
}

function lineId(l: LogLine): string {
  return 'type' in l ? (l.id ?? `u_${l.target}`) : l.id;
}

/**
 * Read an import file: either a full "Export all" backup, a single deck file,
 * or JSON Lines of review log entries. Invalid decks are reported, not loaded.
 */
export function planImport(text: string, existingIds: ReadonlySet<string>): ImportPlan {
  const trimmed = text.trim();
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    // Maybe a .jsonl review log.
    const lines: LogLine[] = [];
    const errors: string[] = [];
    trimmed.split(/\r?\n/).forEach((raw, i) => {
      if (!raw.trim()) return;
      try {
        const r = LogLineSchema.safeParse(JSON.parse(raw));
        if (r.success) lines.push(r.data);
        else errors.push(`line ${i + 1}: ${describeError(r.error)}`);
      } catch {
        errors.push(`line ${i + 1}: not valid JSON`);
      }
    });
    if (lines.length === 0) throw new Error(errors[0] ?? 'The file is not JSON or JSON Lines.');
    return { decks: [], lines: lines.filter((l) => !existingIds.has(lineId(l))), errors };
  }

  if (data && typeof data === 'object' && 'app' in data) {
    const r = ExportSchema.safeParse(data);
    if (!r.success) throw new Error(`Backup file is not valid: ${describeError(r.error)}`);
    const decks: DeckFile[] = [];
    const errors: string[] = [];
    r.data.decks.forEach((d, i) => {
      const p = parseDeckFile(d);
      if (p.ok) decks.push(p.value);
      else errors.push(`deck ${i + 1}: ${p.error}`);
    });
    const lines = r.data.reviews.filter((l) => !existingIds.has(lineId(l)));
    return { decks, lines, settings: r.data.settings, errors };
  }

  const p = parseDeckFile(data);
  if (!p.ok) {
    const name = (data as { deck?: { id?: string } })?.deck?.id ?? 'deck file';
    throw new Error(`${name}: ${p.error}`);
  }
  return { decks: [p.value], lines: [], errors: [] };
}

export { lineId };
