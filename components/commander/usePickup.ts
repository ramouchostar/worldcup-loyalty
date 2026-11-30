"use client";

import { useCallback, useEffect, useState } from "react";
import type { FicheView } from "@/lib/site-orders/fiche";
import { findSlot, slotDays, type SlotDay } from "@/lib/site-orders/planning";

// ADR 0109 — l'heure de retrait vue par la page : les créneaux se calculent à partir de ce que le serveur a lu à l'arrivée
// (`FicheView.plan`), avec la MÊME fonction que lui, et se périment avec le temps qui passe. Une heure choisie qui n'est plus
// proposée est retirée, et la page le dit : jamais envoyée telle quelle, jamais changée en « dès que possible » sans un geste
// du client.

const TICK_MS = 15_000;

export const SLOT_GONE = "L'heure choisie n'est plus disponible. Choisis-en une autre.";
export const PLANNING_GONE = "L'heure choisie n'est plus disponible : les commandes à l'avance ne sont plus proposées pour le moment.";

export function usePickup(
  fiche: FicheView | null | undefined,
  now: Date,
  pickup: string | null,
  setPickup: (value: string | null) => void,
) {
  /** Une heure avait été choisie et ne l'est plus, sans que le client l'ait voulu : ce que la page en dit. */
  const [notice, setNotice] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const plan = fiche?.plan ?? null;

  // Les créneaux passent avec l'heure : on les recalcule sans rien relire (aucun appel de plus).
  useEffect(() => {
    if (!plan) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), TICK_MS);
    return () => window.clearInterval(timer);
  }, [plan]);

  // Peu coûteux (les quarts d'heure de chaque jour sont gardés par `slotDays`) : recalculé à chaque rendu.
  const days: SlotDay[] = plan ? slotDays(plan, now) : [];
  const available = days.some((d) => d.slots.length > 0);
  const valid = pickup !== null && findSlot(days, pickup) !== null;

  /** L'heure est retirée : la page le dit, et attend un geste avant d'envoyer. */
  const lose = useCallback((message: string) => { setPickup(null); setNotice(message); }, [setPickup]);
  /** Le client a choisi (ou la commande est partie) : plus rien à dire. */
  const settle = useCallback(() => setNotice(null), []);

  // La fiche n'est pas encore lue (`undefined`) ou muette (`null`) : on ne retire rien, le serveur jugera à l'envoi.
  useEffect(() => {
    if (!fiche || pickup === null || valid) return;
    lose(available ? SLOT_GONE : PLANNING_GONE);
  }, [fiche, pickup, valid, available, lose]);

  /** L'heure qui part avec la commande : proposée, ou gardée tant que la page n'a pas de réponse sur les horaires. */
  const chosen = pickup !== null && (!fiche || valid) ? pickup : null;
  /** Une heure est gardée mais ne vaut plus (le temps d'un rendu) : rien ne part. */
  const stale = pickup !== null && chosen === null;

  return { plan, days, available, chosen, stale, notice, lose, settle };
}
