import type { Frame, Review, Session } from "./types.js";
export function reviewPacket(
  session: Pick<Session, "symbol" | "synthetic">,
  frame: Frame,
) {
  return {
    version: 1,
    scope: "observations-only",
    symbol: session.symbol,
    synthetic: session.synthetic,
    cutoff: frame.ts,
    metrics: {
      lastPrice: frame.lastPrice,
      spread: frame.spread,
      classifiedVolume: frame.classifiedVolume,
      volume: frame.volume,
      delta: frame.delta,
      bookValid: frame.bookValid,
      gaps: frame.gaps,
    },
    evidence: frame.observations.map((o) => ({
      ...o,
      eventIds: [...o.eventIds],
    })),
  };
}
export function parseReview(input: unknown, allowedIds: string[]): Review {
  if (!input || typeof input !== "object")
    throw new Error("Invalid AI response");
  const r = input as Record<string, unknown>;
  if (
    typeof r.summary !== "string" ||
    !r.summary.trim() ||
    r.summary.length > 2000 ||
    !Array.isArray(r.findings) ||
    r.findings.length > 8
  )
    throw new Error("Invalid review structure");
  const allowed = new Set(allowedIds);
  const findings = r.findings.map((v) => {
    const f = v as Record<string, unknown>;
    if (
      !f ||
      typeof f.text !== "string" ||
      !f.text.trim() ||
      f.text.length > 1500 ||
      !Array.isArray(f.evidenceIds) ||
      !f.evidenceIds.length ||
      f.evidenceIds.length > 8 ||
      f.evidenceIds.some((id) => typeof id !== "string" || !allowed.has(id))
    )
      throw new Error("AI finding contains invalid evidence references");
    return { text: f.text, evidenceIds: [...f.evidenceIds] as string[] };
  });
  return { summary: r.summary, findings };
}
