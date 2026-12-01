import { z } from "zod";
import { publicListingRowSchema } from "@/lib/schema";
import type { PublicListing } from "./ListingRepository";

/**
 * Converte a resposta da RPC em `PublicListing`. A RPC devolve no máximo uma
 * linha (o token é único); resposta vazia ou fora do formato vira null.
 */
export function toPublicListing(data: unknown): PublicListing | null {
  const parsed = z.array(publicListingRowSchema).max(1).safeParse(data);
  if (!parsed.success || parsed.data.length === 0) return null;

  const row = parsed.data[0];
  return {
    vin: row.vin,
    plate: row.plate,
    status: row.status,
    askingPrice: row.status === "active" ? row.asking_price : null,
    dealer: {
      name: row.dealer_name,
      city: row.dealer_city,
      state: row.dealer_state,
    },
  };
}
