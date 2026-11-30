/** Anúncio como a página pública o vê (nunca o preço de venda). */
export interface PublicListing {
  vin: string;
  plate: string;
  status: "active" | "sold";
  /** Só enquanto ativo; null depois de vendido ou se a revenda não informou. */
  askingPrice: number | null;
  dealer: { name: string; city: string; state: string };
}

/**
 * Leitura pública de anúncio, só pelo `share_token` do link (spec §4.3).
 * Não há listagem: quem não tem o link não descobre o anúncio.
 */
export interface ListingRepository {
  /** null para token desconhecido, malformado ou anúncio removido. */
  findByShareToken(token: string): Promise<PublicListing | null>;
}

/** Formato do token gerado pelo banco: 16 bytes em hexadecimal. */
export function isShareToken(value: string): boolean {
  return /^[a-f0-9]{32}$/.test(value);
}
