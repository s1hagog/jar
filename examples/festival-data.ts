import { z } from "zod";

export const eventSchema = z.object({ title: z.string(), edition: z.number().int() });
export const lineupSchema = z.object({
  edition: z.number().int(),
  artists: z.array(z.object({ name: z.string() })),
});

export const loadEvent = async () => ({ title: "Yaletown Festival", edition: 2026 });
export const loadLastYearsLineup = async () => ({ edition: 2025, artists: [{ name: "Fictional Headliner" }] });

export function renderPage(event: z.output<typeof eventSchema>, lineup?: z.output<typeof lineupSchema>) {
  const labels = lineup ? lineup.artists.map(({ name }) => name) : undefined;
  const detail = labels === undefined ? "" : labels.length > 0 ? labels.join(", ") : "No artists listed.";
  return [event.title + " " + event.edition, detail].filter(Boolean).join("\n");
}
