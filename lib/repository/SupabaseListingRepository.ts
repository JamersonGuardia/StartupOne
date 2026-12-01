import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isShareToken, type ListingRepository, type PublicListing } from "./ListingRepository";
import { toPublicListing } from "./listingMapper";

/**
 * Lê o anúncio pela RPC `get_listing_by_token` com a chave publicável. A
 * tabela `listings` é fechada para o anônimo; a função devolve só o público.
 */
export class SupabaseListingRepository implements ListingRepository {
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false },
    });
  }

  async findByShareToken(token: string): Promise<PublicListing | null> {
    if (!isShareToken(token)) return null;
    const { data, error } = await this.client.rpc("get_listing_by_token", {
      p_token: token,
    });
    if (error !== null) {
      console.error("[listings] falha ao ler anúncio:", error.message);
      return null;
    }
    return toPublicListing(data);
  }
}
