import { authenticate } from "@/lib/api/authenticate";
import { buildProblem, problemResponse } from "@/lib/api/problem";
import { lookupVehicleReport } from "@/lib/report";

/**
 * GET /api/v1/vehicles/{placa ou VIN}/report: o mesmo DTO do relatório da
 * página (escopo reports:read).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ identifier: string }> },
): Promise<Response> {
  const auth = await authenticate(request, "reports:read");
  if (!auth.ok) return auth.response;

  const { identifier } = await params;
  try {
    const result = await lookupVehicleReport(identifier.slice(0, 32));
    if (result.status === "invalid_query") {
      return problemResponse(buildProblem(422, "invalid_identifier"), auth.headers);
    }
    if (result.status === "not_found") {
      return problemResponse(buildProblem(404, "vehicle_not_found"), auth.headers);
    }
    return Response.json(result, { headers: auth.headers });
  } catch {
    return problemResponse(buildProblem(500, "internal"));
  }
}
