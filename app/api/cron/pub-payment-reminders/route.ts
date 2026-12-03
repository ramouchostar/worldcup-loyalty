import { NextResponse } from "next/server";
import { runPaymentReminders } from "@/lib/ads/payment-reminder-run";

// ADR 0086 §2 amendé (2026-12-03) — relance des virements de pub qui n'arrivent pas, à J+2 et
// J+5 (lib/ads/payment-reminder.ts). 9 h UTC = 10 h ou 11 h à Bruxelles : une heure où le
// gérant lit. Gardé par CRON_SECRET comme les autres crons. Le rapport dit chaque envoi.

export const maxDuration = 120;

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  try {
    const report = await runPaymentReminders();
    for (const o of report.sent) console.log(`[pub-relance] ${o.restaurantId} avis=${o.noticeId} e-mail=${o.email} push=${o.push.sent}/${o.push.noDevice} sans appareil${o.error ? ` erreur=${o.error}` : ""}`);
    if (report.unreadable) console.error(`[pub-relance] ${report.unreadable} avis non relancé(s) : ad_alerts illisible`);
    return NextResponse.json(report);
  } catch (e) {
    console.error("[pub-relance]", (e as Error).message);
    return NextResponse.json({ error: (e as Error).message }, { status: 503 });
  }
}
