"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { classifyIdentifier } from "@/domain/plate";
import { evaluateServiceEntry } from "@/domain/serviceEntry";
import { compareOdometerReading } from "@/domain/odometerReading";
import { buildPhotoPath } from "@/domain/photoEvidence";
import { requireWriter } from "@/lib/oficina/guard";
import { serviceFormSchema } from "@/lib/oficina/formSchema";
import {
  describePhotoRejection,
  describeRecordRejection,
  describeRejection,
} from "@/lib/oficina/messages";
import { inspectOdometerPhoto } from "@/lib/oficina/photo";
import {
  createEventWriter,
  createPhotoStorage,
  fiscalDocValidator,
  odometerReader,
  vehicleRepository,
} from "@/lib/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface RegisterState {
  errors: string[];
}

export async function registerServiceAction(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  // A organização vem da membership da sessão, e só grava quem tem MFA. A RLS
  // confere as duas coisas de novo no banco.
  const member = await requireWriter();
  const org = member.organization;

  // getAll: "items" chega repetido no FormData e fromEntries manteria só o
  // último valor.
  const parsed = serviceFormSchema.safeParse({
    ...Object.fromEntries(formData),
    items: formData.getAll("items"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.issues.map((issue) => issue.message) };
  }

  const { kind, value } = classifyIdentifier(parsed.data.plate);
  if (kind === "invalid") {
    return { errors: ["Placa ou chassi em formato inválido."] };
  }
  const history =
    kind === "vin"
      ? await vehicleRepository.getByVin(value)
      : await vehicleRepository.getByPlate(value);
  if (history === null) {
    return { errors: [`Nenhum veículo encontrado para ${value}.`] };
  }

  const lastOdometerKm =
    history.events.length > 0
      ? Math.max(...history.events.map((event) => event.odometerKm))
      : null;
  const decision = evaluateServiceEntry({
    odometerKm: parsed.data.odometerKm,
    nfeKey: parsed.data.nfeKey,
    workshopCnpj: org.cnpj ?? "",
    serviceDate: parsed.data.serviceDate,
    today: new Date().toISOString().slice(0, 10),
    lastOdometerKm,
  });
  if (!decision.accepted) {
    return { errors: decision.rejections.map(describeRejection) };
  }

  // Costura do documento fiscal: hoje offline, no piloto online.
  const fiscalDoc = await fiscalDocValidator.validate(decision.nfeKey);
  if (!fiscalDoc.valid) {
    return { errors: ["Chave da nota fiscal inválida."] };
  }

  const photo = await inspectOdometerPhoto(formData.get("photo") as File | null);
  if (!photo.ok) {
    return { errors: [describePhotoRejection(photo.reason)] };
  }

  // Caminho do Storage (spec §4.3): organização / veículo / hash do arquivo.
  // Depois do envio, o servidor baixa e confere o que ficou guardado: é isso
  // que vai para o livro, não o que o formulário disse.
  const supabase = await createSupabaseServerClient();
  const storage = createPhotoStorage(supabase);
  const location = {
    orgId: org.id,
    vin: history.vehicle.vin,
    hash: photo.hash,
    extension: photo.extension,
  };
  const path = buildPhotoPath(location);
  const stored =
    path !== null && (await storage.upload(location, photo.bytes))
      ? await storage.verify(path)
      : null;
  if (path === null) {
    return { errors: ["Não foi possível enviar a foto. Tente de novo."] };
  }
  if (stored === null || !stored.ok) {
    return { errors: ["Não foi possível enviar a foto. Tente de novo."] };
  }

  // Best-effort: leitura impossível não impede o registro, só deixa de
  // atestar a correspondência entre a foto e o km digitado.
  const reading = await odometerReader.read(stored.bytes);
  const comparison = compareOdometerReading(parsed.data.odometerKm, reading.km);

  const result = await createEventWriter(supabase).recordService({
    orgId: org.id,
    vin: history.vehicle.vin,
    odometerKm: parsed.data.odometerKm,
    serviceDate: parsed.data.serviceDate,
    serviceType: parsed.data.serviceType,
    description: parsed.data.description,
    items: parsed.data.items,
    nextServiceKm: parsed.data.nextServiceKm,
    fiscalDoc: { kind: fiscalDoc.kind, key: fiscalDoc.key },
    photo: { path, hash: stored.location.hash },
    ocr: {
      km: comparison.readKm,
      match: comparison.match,
      provider: reading.provider,
      confidence: reading.confidence,
      latencyMs: reading.latencyMs,
    },
  });
  if (result.status === "rejected") {
    return { errors: [describeRecordRejection(result.reason)] };
  }

  revalidatePath("/consulta");
  // Recibo antes do relatório: a oficina precisa ver o que gravou.
  redirect(`/oficina/recibo/${result.eventId}`);
}
