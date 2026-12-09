/**
 * Correções no livro append-only (spec §4.2 e §4.4). Ninguém altera um evento
 * gravado: a correção é um evento novo que aponta o original em
 * `correctsEventId`. Esta regra decide o que vale agora e o que ficou
 * superado, sem esconder nada — o original continua no histórico.
 *
 * O banco já garante a cadeia linear (um evento é corrigido no máximo uma
 * vez, sem ciclo); aqui a regra só lê o que existe. Genérica para servir a
 * qualquer formato de evento que carregue `id` e `correctsEventId`.
 */

export interface Correctable {
  id: string;
  /** Evento que este corrige; ausente em evento que não é correção. */
  correctsEventId?: string | null;
}

export interface CorrectionResolution<T extends Correctable> {
  /** O que vale: eventos que ninguém corrigiu, na ordem de entrada. */
  effective: T[];
  /** O que foi superado por uma correção, na ordem de entrada. */
  corrected: T[];
  /** id do evento corrigido → id do evento que o corrigiu. */
  correctedBy: ReadonlyMap<string, string>;
}

export function resolveCorrections<T extends Correctable>(
  events: readonly T[],
): CorrectionResolution<T> {
  const known = new Set(events.map((event) => event.id));
  const correctedBy = new Map<string, string>();

  for (const event of events) {
    const target = event.correctsEventId;
    // Correção de um evento fora da lista não tem o que superar aqui; ela
    // vale como qualquer evento.
    if (target && target !== event.id && known.has(target)) {
      correctedBy.set(target, event.id);
    }
  }

  return {
    effective: events.filter((event) => !correctedBy.has(event.id)),
    corrected: events.filter((event) => correctedBy.has(event.id)),
    correctedBy,
  };
}
