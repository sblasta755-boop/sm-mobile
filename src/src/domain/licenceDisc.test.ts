import { parseLicenceDisc } from "./licenceDisc";

// Made-up details in the disc's layout.
const DISC =
  "%MVL1CC32%0162%4024I0BK%1%4024015VZ8QD%CA123456%ABC123D%Hatch back / Luikrug%VOLKSWAGEN%POLO%White / Wit%AAVZZZ00000000000%CLP000000%2027-03-31%";

describe("parseLicenceDisc", () => {
  it("takes the plate and the vehicle, and nothing else", () => {
    expect(parseLicenceDisc(DISC)).toEqual({
      plate: "CA123456",
      vehicle: "White Volkswagen Polo",
    });
  });

  it("keeps short and hyphenated makes readable", () => {
    expect(parseLicenceDisc(DISC.replace("VOLKSWAGEN", "BMW"))?.vehicle).toBe("White BMW Polo");
    expect(parseLicenceDisc(DISC.replace("VOLKSWAGEN", "MERCEDES-BENZ"))?.vehicle).toBe(
      "White Mercedes-Benz Polo",
    );
  });

  it("refuses other codes and shifted fields", () => {
    expect(parseLicenceDisc("https://example.com/wash/CWB-1")).toBeNull();
    expect(parseLicenceDisc(DISC.replace("%0162", ""))).toBeNull();
    expect(parseLicenceDisc(DISC.replace("CA123456", ""))).toBeNull();
  });
});
