"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { classifyIdentifier } from "@/domain/plate";
import { evaluateServiceEntry } from "@/domain/serviceEntry";
import { compareOdometerReading } from "@/domain/odometerReading";
import { serviceFormSchema } from "@/lib/oficina/formSchema";
import { describePhotoRejection, describeRejection } from "@/lib/oficina/messages";
import { inspectOdometerPhoto } from "@/lib/oficina/photo";
import { getAuthenticatedWorkshop } from "@/lib/oficina/session";
import { uploadOdometerPhoto } from "@/lib/oficina/upload";
import {
  createServiceRecordWriter,
  fiscalDocValidator,
  odometerReader,
  vehicleRepository,
} from "@/lib/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface RegisterState {
  errors: string[];
}

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function registerServiceAction(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  // A identidade vem da sessão no servidor — nunca de um campo do formulário.
  const workshop = await getAuthenticatedWorkshop();
  if (workshop === null) {
    redirect("/oficina/login");
  }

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
    workshopCnpj: workshop.cnpj,
    serviceDate: parsed.data.serviceDate,
    today: new Date().toISOString().slice(0, 10),
    lastOdometerKm,
  });
  if (!decision.accepted) {
    return { errors: decision.rejections.map(describeRejection) };
  }

  // Passa pela costura do documento fiscal: hoje offline, no piloto online,
  // sem mudar esta tela.
  const fiscalDoc = await fiscalDocValidator.validate(decision.nfeKey);
  if (!fiscalDoc.valid) {
    return { errors: ["Chave da NF-e inválida."] };
  }

  const photo = await inspectOdometerPhoto(formData.get("photo") as File | null);
  if (!photo.ok) {
    return { errors: [describePhotoRejection(photo.reason)] };
  }

  const supabase = await createSupabaseServerClient();
  const path = `${workshop.id}/${history.vehicle.vin}/${photo.hash}.${photo.extension}`;
  const upload = await uploadOdometerPhoto(
    supabase,
    path,
    photo.bytes,
    MIME[photo.extension],
  );
  if (!upload.ok) {
    return { errors: [`Falha ao enviar a foto: ${upload.message}`] };
  }

  // Confere se o número na foto bate com o digitado. Best-effort: leitura
  // impossível não impede o registro, só deixa de atestar a correspondência.
  const reading = await odometerReader.read(photo.bytes);
  const comparison = compareOdometerReading(parsed.data.odometerKm, reading);

  const result = await createServiceRecordWriter(supabase).recordService({
    vin: history.vehicle.vin,
    workshopId: workshop.id,
    odometerKm: parsed.data.odometerKm,
    serviceDate: parsed.data.serviceDate,
    serviceType: parsed.data.serviceType,
    description: parsed.data.description,
    items: parsed.data.items,
    nextServiceKm: parsed.data.nextServiceKm,
    workshopName: workshop.name,
    nfeKey: decision.nfeKey,
    nfeEmitterCnpj: decision.emitterCnpj,
    nfeCnpjMismatch: decision.cnpjMismatch,
    odometerPhotoPath: path,
    odometerPhotoHash: photo.hash,
    odometerOcrKm: comparison.readKm,
    odometerOcrMatch: comparison.match,
  });

  if (result.status === "failed") {
    return { errors: [`Não foi possível gravar o registro: ${result.message}`] };
  }

  revalidatePath("/consulta");
  // Recibo antes do relatório: a oficina precisa ver o que gravou.
  redirect(`/oficina/recibo/${result.recordId}`);
}
