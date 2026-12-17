/**
 * The PDF417 barcode on a South African vehicle licence disc: plain text split by "%", empty at both ends.
 * Only what a car wash needs is returned; the VIN, engine and register numbers are dropped here.
 */
export interface DiscDetails {
  plate: string;
  /** "White Volkswagen Polo", for the job's vehicle note. */
  vehicle: string;
}

const AT = { header: 1, plate: 6, make: 9, model: 10, colour: 11, expiry: 14 };

const tidy = (value: string) =>
  value.trim().replace(/[A-Z]{4,}/g, (word) => word[0] + word.slice(1).toLowerCase());

export function parseLicenceDisc(text: string): DiscDetails | null {
  const fields = text.trim().split("%");
  // The expiry date being where it should be shows the fields have not shifted.
  if (
    !fields[AT.header]?.startsWith("MVL") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fields[AT.expiry]?.trim() ?? "")
  )
    return null;
  const plate = fields[AT.plate].trim().toUpperCase().slice(0, 20);
  if (!plate) return null;
  // Colour is printed in two languages: "White / Wit".
  const colour = fields[AT.colour].split("/")[0];
  const vehicle = [colour, fields[AT.make], fields[AT.model]].map(tidy).filter(Boolean).join(" ");
  return { plate, vehicle: vehicle.slice(0, 200) };
}
