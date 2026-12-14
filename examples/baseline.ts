import { eventSchema, lineupSchema, loadEvent, loadLastYearsLineup, renderPage } from "./festival-data.js";

const [eventResponse, lineupResponse] = await Promise.allSettled([loadEvent(), loadLastYearsLineup()]);
const event = eventResponse.status === "fulfilled" ? eventSchema.safeParse(eventResponse.value) : undefined;
const lineup = lineupResponse.status === "fulfilled" ? lineupSchema.safeParse(lineupResponse.value) : undefined;

if (!event?.success) {
  console.log("Festival unavailable.");
} else if (!lineup?.success) {
  console.log("Lineup unavailable or invalid.");
  console.log(renderPage(event.data));
} else if (event.data.edition !== lineup.data.edition) {
  console.log("Lineup edition does not match the event.");
  console.log(renderPage(event.data));
} else {
  console.log(renderPage(event.data, lineup.data));
}
