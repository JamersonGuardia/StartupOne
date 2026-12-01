import type { Metadata } from "next";
import { EmptyState } from "@/components/EmptyState";
import { InvalidQueryNotice } from "@/components/InvalidQueryNotice";
import { VehicleReport } from "@/components/VehicleReport";
import { lookupVehicleReport } from "@/lib/report";
import { isShareToken, reportViewRecorder } from "@/lib/repository";

interface ReportPageProps {
  params: Promise<{ placa: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/** `?t=<share_token>` marca a visita vinda do link do anúncio. */
function shareTokenFrom(t: string | string[] | undefined): string | null {
  return typeof t === "string" && isShareToken(t) ? t : null;
}

const VERDICT_TITLE = {
  clean: "Nenhum problema encontrado",
  attention: "Pontos de atenção",
  critical: "Inconsistências graves encontradas",
} as const;

export async function generateMetadata({
  params,
}: ReportPageProps): Promise<Metadata> {
  const { placa } = await params;
  const result = await lookupVehicleReport(decodeURIComponent(placa));

  if (result.status !== "found") {
    return { title: "Consulta — Lastro" };
  }

  const { vehicle } = result.history;
  return {
    title: `${vehicle.make} ${vehicle.model} · ${vehicle.plate} — Lastro`,
    description: `${VERDICT_TITLE[result.verdict.level]} no histórico de ${vehicle.make} ${vehicle.model} ${vehicle.modelYear}.`,
  };
}

export default async function ReportPage({
  params,
  searchParams,
}: ReportPageProps) {
  const { placa } = await params;
  const shareToken = shareTokenFrom((await searchParams).t);
  const result = await lookupVehicleReport(decodeURIComponent(placa));

  switch (result.status) {
    case "invalid_query":
      return <InvalidQueryNotice query={result.query} />;
    case "not_found":
      return <EmptyState query={result.query} />;
    case "found":
      reportViewRecorder.record(
        result.history.vehicle.vin,
        shareToken === null ? "direct" : "share_link",
        shareToken,
      );
      return (
        <VehicleReport
          history={result.history}
          anomalies={result.anomalies}
          integrity={result.integrity}
          verdict={result.verdict}
          mileage={result.mileage}
          ownership={result.ownership}
          maintenance={result.maintenance}
          coverage={result.coverage}
          ledger={result.ledger}
        />
      );
  }
}
