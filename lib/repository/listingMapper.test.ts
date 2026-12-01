import { describe, expect, it } from "vitest";
import { toPublicListing } from "./listingMapper";

const row = {
  vin: "9BWZZZ377VT004251",
  plate: "ABC1D23",
  status: "active",
  asking_price: 89900,
  dealer_name: "Revenda Demonstração",
  dealer_city: "Americana",
  dealer_state: "SP",
};

describe("toPublicListing", () => {
  it("converte o anúncio ativo com preço e revenda", () => {
    expect(toPublicListing([row])).toEqual({
      vin: row.vin,
      plate: row.plate,
      status: "active",
      askingPrice: 89900,
      dealer: { name: "Revenda Demonstração", city: "Americana", state: "SP" },
    });
  });

  it("nunca mostra preço de anúncio vendido", () => {
    const listing = toPublicListing([{ ...row, status: "sold" }]);
    expect(listing?.askingPrice).toBeNull();
  });

  it("devolve null para resposta vazia", () => {
    expect(toPublicListing([])).toBeNull();
    expect(toPublicListing(null)).toBeNull();
  });

  it("recusa status removido e linha fora do formato", () => {
    expect(toPublicListing([{ ...row, status: "removed" }])).toBeNull();
    expect(toPublicListing([{ ...row, vin: "x" }])).toBeNull();
    expect(toPublicListing([row, row])).toBeNull();
  });
});
