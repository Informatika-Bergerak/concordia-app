import { describe, expect, it } from "vitest";
import { buildListingSearch, hasActiveFilters, parseListingFilters } from "../src/modules/marketplace/filters";

describe("filter tampilan Disembunyikan (admin)", () => {
  it("diparse dari ?tampil=disembunyikan dan bawaannya false", () => {
    expect(parseListingFilters({ tampil: "disembunyikan" }).hidden).toBe(true);
    expect(parseListingFilters({}).hidden).toBe(false);
    expect(parseListingFilters({ tampil: "apa-saja" }).hidden).toBe(false);
  });

  it("ikut ditulis ke alamat dan dihitung sebagai filter aktif", () => {
    const filters = parseListingFilters({ tampil: "disembunyikan" });
    expect(buildListingSearch(filters)).toBe("?tampil=disembunyikan");
    expect(hasActiveFilters(filters)).toBe(true);
    expect(buildListingSearch(parseListingFilters({}))).toBe("");
  });
});
