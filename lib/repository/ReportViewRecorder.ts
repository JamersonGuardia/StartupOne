/** Como o visitante chegou ao relatório. */
export type ReportViewVia = "direct" | "share_link" | "qr";

/**
 * Conta visualizações do relatório público (spec §4.3). Fire-and-forget:
 * nunca atrasa nem derruba a página. Não guarda IP nem nada do visitante.
 */
export interface ReportViewRecorder {
  /** `shareToken` só quando a visita veio por link ou QR de anúncio. */
  record(vin: string, via: ReportViewVia, shareToken: string | null): void;
}
