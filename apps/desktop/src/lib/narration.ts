function collectNumbers(value: unknown, target: Set<number>): void {
  if (typeof value === "number" && Number.isFinite(value)) {
    target.add(value);
    target.add(Math.abs(value));
    target.add(value * 100);
    target.add(value / 100);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNumbers(item, target);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectNumbers(item, target);
  }
}

const NUMBER_PATTERN = /\d[\d\s\u00a0\u202f.,]*/g;

/** Lectures possibles d'un nombre écrit : point ou virgule décimale, milliers groupés. */
function readings(raw: string): number[] {
  const text = raw.replace(/[\s\u00a0\u202f]+/g, "").replace(/[.,]+$/g, "");
  if (!text) return [];
  const candidates = [text.replace(/,/g, ""), text.replace(/\./g, "").replace(",", ".")];
  if (/^\d+[.,]\d+$/.test(text)) candidates.push(text.replace(",", "."));
  return candidates.map(Number).filter(Number.isFinite);
}

export function verifyNarration(text: string, result: unknown): string[] {
  const allowed = new Set<number>();
  collectNumbers(result, allowed);
  const cleaned = text.replace(/P(10|50|90)/gi, "P");
  const unknown: string[] = [];
  for (const match of cleaned.matchAll(NUMBER_PATTERN)) {
    const raw = match[0];
    const values = readings(raw);
    if (values.length === 0) continue;
    if (!values.some((value) => allowed.has(value) || allowed.has(Math.round(value)))) {
      unknown.push(raw.trim());
    }
  }
  return [...new Set(unknown)];
}
