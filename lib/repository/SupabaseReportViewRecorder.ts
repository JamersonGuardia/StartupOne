import { createClient } from "@supabase/supabase-js";
import { after } from "next/server";
import type { ReportViewRecorder, ReportViewVia } from "./ReportViewRecorder";

/**
 * Grava em `report_views` com a chave publicável e sem sessão, depois da
 * resposta (`after()`), como `lib/telemetry.ts`. A policy só aceita token
 * que pertença ao veículo; recusa (ou cota estourada) fica só no log.
 */
export class SupabaseReportViewRecorder implements ReportViewRecorder {
  constructor(
    private readonly url: string,
    private readonly anonKey: string,
  ) {}

  record(vin: string, via: ReportViewVia, shareToken: string | null): void {
    after(async () => {
      try {
        const supabase = createClient(this.url, this.anonKey, {
          auth: { persistSession: false },
        });
        const { error } = await supabase
          .from("report_views")
          .insert({ vin, via, share_token: shareToken });
        if (error !== null) {
          console.error("[report_views] visualização recusada:", error.code);
        }
      } catch (error) {
        console.error("[report_views] falha ao registrar visualização:", error);
      }
    });
  }
}
