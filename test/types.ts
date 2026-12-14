import { ferment, fromJSON, recipe } from "../src/index.js";
import { eventSchema, lineupSchema, loadEvent, loadLastYearsLineup } from "../examples/festival-data.js";

const festival = recipe({ event: eventSchema, lineup: lineupSchema });

async function checkTypes() {
  const getSponsors = async () => [{ brand: "Fictional Sponsor" }];
  // @ts-expect-error: a sponsor response can't fill a lineup loader slot.
  await ferment(festival, { event: loadEvent, lineup: getSponsors });

  const raw: () => Promise<unknown> = async () => null;
  // @ts-expect-error: an untyped response needs the explicit runtime-only boundary.
  await ferment(festival, { event: raw, lineup: loadLastYearsLineup });
  await ferment(festival, { event: fromJSON(raw), lineup: loadLastYearsLineup });

  const jar = await ferment(festival, { event: loadEvent, lineup: loadLastYearsLineup });
  if (jar.botched) {
    const maybeEdition: number | undefined = jar.valid.event?.edition;
    // @ts-expect-error: a botched jar must not expose ready data.
    jar.data;
    return maybeEdition;
  }
  const edition: number = jar.data.event.edition;
  return edition;
}

void checkTypes;
