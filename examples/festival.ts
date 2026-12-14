import { ferment, recipe } from "../src/index.js";
import { eventSchema, lineupSchema, loadEvent, loadLastYearsLineup, renderPage } from "./festival-data.js";

const festival = recipe({ event: eventSchema, lineup: lineupSchema }, ({ event, lineup }) =>
  event && lineup && event.edition !== lineup.edition
    ? [{ ingredient: "lineup", code: "edition_mismatch", detail: "Lineup edition does not match the event." }]
    : [],
);

const jar = await ferment(festival, { event: loadEvent, lineup: loadLastYearsLineup });
if (jar.botched) {
  console.log("Botched jar:", jar.issues);
  // This page chooses to keep the event visible without its failed lineup.
  console.log(jar.valid.event ? renderPage(jar.valid.event) : "Festival unavailable.");
} else {
  console.log(renderPage(jar.data.event, jar.data.lineup));
}
