import { getProviderLocaleByEmail } from "./provider-locale";
import { caReminderEmail } from "./email-templates/ca-reminder";
import type { PlannedReminder } from "./daily-revenue-reminders";
import { getUserLocaleByEmail } from "./user-locale";
import { Resend } from "resend";
import { createAdminClient } from "./supabase";
import { getRestaurantBranding, logoPublicUrl } from "./restaurant";
import { BRAND_DEFAULTS } from "./branding";
import { foodIconUrl } from "./food-icon";
import { isUndeliverableAddress, replyToAddress, restaurantCopyAddress, restaurantCopySubject, senderAddress, senderConfigFromEnv, type SenderKind } from "./email-sender";
import { APP_URL, type MemberTheme, type RenderedEmail } from "./email-templates/kit";
import { randomUUID } from "node:crypto";
import { recordSend } from "./message-log";
import { trackLinks } from "./message-links";
import { welcomeEmail } from "./email-templates/welcome";
import { partnerApplicationReceivedEmail } from "./email-templates/partner-application-received";
import { restaurantActivatedEmail } from "./email-templates/restaurant-activated";
import { onboardingReminderEmail } from "./email-templates/onboarding-reminder";
import type { EstablishmentProgress } from "./partner-progress";
import { pendingRequestsReminderEmail } from "./email-templates/pending-requests-reminder";
import { catalogGapsReminderEmail } from "./email-templates/catalog-gaps-reminder";
import { rewardReadyEmail } from "./email-templates/reward-ready";
import { tierUnlockedEmail } from "./email-templates/tier-unlocked";
import { referralSuccessEmail } from "./email-templates/referral-success";
import { ownerInviteEmail } from "./email-templates/owner-invite";
import type { AdminRole } from "./restaurant-admin-roles";
import { providerInviteEmail } from "./email-templates/provider-invite";
import { providerBriefReceivedEmail } from "./email-templates/provider-brief-received";
import { providerQuoteReceivedEmail } from "./email-templates/provider-quote-received";
import { providerDateBookedEmail } from "./email-templates/provider-date-booked";
import { missionReminderEmail, type MissionReminderInput } from "./email-templates/mission-reminder";
import { missionUpdateEmail, type MissionUpdateInput } from "./email-templates/mission-update";
import type { Metier } from "./mission-money";
import { proArticleAutoEmail, type ArticleAutoMail } from "./email-templates/pro-article-auto";
import { proPlannedOrderEmail, type ProPlannedOrderMail } from "./email-templates/pro-planned-order";

// Emailing — chantier "landing pages / emailing / ads" (2026-07-28), volet
// 2/3. Fournisseur : Resend. Même philosophie que sendPush()/sendWhatsApp()
// dans lib/notifications.ts — no-op silencieux si non configuré, jamais une
// erreur qui casse le flux appelant. Anti-spam par cooldown, journalisé dans
// email_log (docs/m50-email-log.sql), séparé de notification_log (m10) car
// domaine différent (transactionnel restaurateur + client, pas uniquement
// les triggers communautaires push/WhatsApp).

// Expéditeur : lib/email-sender.ts (ADR 0063 §5) — nom de l'établissement
// pour un membre, Boosteats pour un restaurateur, réponses vers la
// plateforme. Sans EMAIL_DOMAIN, repli sur EMAIL_FROM comme avant.

export type EmailRecipientType = "member" | "restaurant";
export type EmailType =
  | "welcome"
  | "partner_application_received"
  | "restaurant_activated"
  | "onboarding_reminder"
  | "pending_requests_reminder"
  | "catalog_gaps_reminder"
  | "reward_ready"
  | "tier_unlocked"
  | "referral_success"
  | "owner_invite"
  | "provider_invite"
  | "provider_brief_received"
  | "provider_quote_received"
  | "provider_date_booked"
  | "mission_reminder"
  | "mission_update"
  | "article_auto_preavis";

let client: Resend | null = null;
function getClient(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  if (!client) client = new Resend(process.env.RESEND_API_KEY);
  return client;
}

// Ce que le journal doit savoir d'un envoi (ADR 0063 §6).
export type DispatchMeta = {
  key: string; // clé du catalogue (lib/message-catalog.ts)
  audience: SenderKind; // « member » | « restaurant » — décide aussi de l'expéditeur
  restaurantName?: string | null; // nom affiché de l'expéditeur côté membre
  restaurantId?: string | null;
  userId?: string | null;
  step?: number | null;
  // Séquences : identifiant d'envoi fixé d'avance (le lien d'arrêt du gabarit
  // le porte) et adresse d'arrêt en un clic (RFC 8058, exigée par Gmail et
  // Yahoo pour les envois récurrents).
  sendId?: string;
  unsubscribeUrl?: string;
};

// Envoie un e-mail et le journalise, qu'il parte ou non : une panne de
// configuration (clé absente, domaine refusé) laissait jusqu'ici zéro trace —
// ni succès, ni échec (constat du 2026-09-21 : 8 inscriptions, 0 bienvenue).
// Les liens vers notre domaine passent par /c/<envoi> pour compter les clics.
export async function dispatch(to: string, content: RenderedEmail, meta: DispatchMeta): Promise<boolean> {
  const sendId = meta.sendId ?? randomUUID();
  const tracked = trackLinks(content, APP_URL, sendId);
  const journal = (status: "sent" | "failed", extra: { providerId?: string | null; error?: string | null }) =>
    recordSend({
      id: sendId,
      restaurantId: meta.restaurantId ?? null,
      audience: meta.audience,
      userId: meta.userId ?? null,
      messageKey: meta.key,
      step: meta.step ?? null,
      channel: "email",
      status,
      subject: content.subject,
      ...extra,
    });

  // Adresse de démo ou de test (domaine réservé) : jamais confiée à Resend, un
  // rebond certain abîme la réputation du domaine. Dit dans le journal ; vrai
  // en retour pour que l'appelant ne retente pas à chaque passage du cron.
  if (isUndeliverableAddress(to)) {
    await journal("failed", { error: "Adresse de test (domaine réservé) : non envoyé." });
    return true;
  }

  const resend = getClient();
  if (!resend) {
    await journal("failed", { error: "RESEND_API_KEY absente : aucun e-mail ne peut partir." });
    return false;
  }

  const config = senderConfigFromEnv();
  const replyTo = replyToAddress(config);
  try {
    const { data, error } = await resend.emails.send({
      from: senderAddress(meta.audience, meta.restaurantName ?? null, config),
      to,
      subject: tracked.subject,
      html: tracked.html,
      text: tracked.text,
      ...(replyTo ? { replyTo } : {}),
      ...(meta.unsubscribeUrl
        ? { headers: { "List-Unsubscribe": `<${meta.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }
        : {}),
    });
    if (error) {
      console.error("email dispatch failed:", error);
      await journal("failed", { error: `${error.name ?? "erreur"} : ${error.message ?? ""}`.trim() });
      return false;
    }
    await journal("sent", { providerId: data?.id ?? null });
    await sendRestaurantCopy(resend, to, content, meta, config);
    return true;
  } catch (err) {
    console.error("email dispatch threw:", err);
    await journal("failed", { error: err instanceof Error ? err.message : String(err) });
    return false;
  }
}

// Copie plateforme d'un e-mail restaurateur (lib/email-sender.ts). Envoi à
// part plutôt qu'en Cci : liens non suivis — un clic dans la copie ne compte
// pas comme un clic du restaurateur — et hors du journal message_sends, dont
// les chiffres restent ceux des vrais destinataires. Ne casse jamais l'envoi.
async function sendRestaurantCopy(
  resend: Resend,
  to: string,
  content: RenderedEmail,
  meta: DispatchMeta,
  config: ReturnType<typeof senderConfigFromEnv>
): Promise<void> {
  const copyTo = restaurantCopyAddress(to, meta.audience, meta.key, process.env.RESTAURANT_EMAIL_COPY_TO);
  if (!copyTo) return;
  try {
    const { error } = await resend.emails.send({
      from: senderAddress(meta.audience, meta.restaurantName ?? null, config),
      to: copyTo,
      subject: restaurantCopySubject(content.subject, to),
      html: content.html,
      text: content.text,
    });
    if (error) console.error(`email copy (${meta.key}) failed:`, error);
  } catch (err) {
    console.error(`email copy (${meta.key}) threw:`, err);
  }
}

// État de la configuration d'envoi, pour la console plateforme — des
// booléens et des adresses publiques, jamais une clé.
export function getEmailSetup(): {
  hasApiKey: boolean;
  domain: string | null;
  replyTo: string | null;
  memberFrom: string;
  restaurantFrom: string;
  hasWebhookSecret: boolean;
  appUrl: string;
} {
  const config = senderConfigFromEnv();
  return {
    hasApiKey: !!process.env.RESEND_API_KEY,
    domain: config.domain?.trim() || null,
    replyTo: replyToAddress(config) ?? null,
    memberFrom: senderAddress("member", "Nom de l'établissement", config),
    restaurantFrom: senderAddress("restaurant", null, config),
    hasWebhookSecret: !!process.env.RESEND_WEBHOOK_SECRET,
    appUrl: APP_URL,
  };
}

// E-mail de test depuis /platform/messages : un gabarit rendu sur ses données
// d'exemple, envoyé à l'adresse du super-admin qui clique. Objet préfixé.
export async function sendTestEmail(to: string, userId: string, email: RenderedEmail, audience: SenderKind): Promise<boolean> {
  return dispatch(
    to,
    { ...email, subject: `[Test] ${email.subject}` },
    { key: "test", audience, restaurantName: "Poulet Doré Ixelles (test)", userId }
  );
}

// Anti-spam : a-t-on déjà envoyé ce type d'email à ce destinataire dans les
// `cooldownHours` dernières heures ? Utilisé par le cron avant tout envoi
// répétable (relance onboarding, demandes en attente, cadeau à récupérer).
export async function wasEmailSentRecently(
  recipientType: EmailRecipientType,
  recipientId: string,
  emailType: EmailType,
  cooldownHours: number
): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const since = new Date(Date.now() - cooldownHours * 60 * 60 * 1000).toISOString();
    const { count } = await admin
      .from("email_log")
      .select("id", { count: "exact", head: true })
      .eq("recipient_type", recipientType)
      .eq("recipient_id", recipientId)
      .eq("email_type", emailType)
      .gte("sent_at", since);
    return (count ?? 0) > 0;
  } catch (err) {
    console.error("wasEmailSentRecently threw:", err);
    return false;
  }
}

// Logo de l'établissement pour l'en-tête des e-mails. `restaurants.logo_url`
// est un CHEMIN dans le bucket (« kraainem/logo-….png ») : il faut l'URL
// publique, sinon l'image est cassée dans toutes les boîtes de réception.
export async function getRestaurantLogoUrl(restaurantId: string): Promise<string | null> {
  try {
    const branding = await getRestaurantBranding(restaurantId);
    return logoPublicUrl(branding.logo_url);
  } catch (err) {
    console.error("getRestaurantLogoUrl threw:", err);
    return null;
  }
}

// Habillage d'un e-mail membre : nom, logo et couleurs de l'établissement
// (ADR 0015), défauts Boosteats sinon. Jamais `brand_accent` : il résout en
// rouge chez Belchicken (ADR 0048 §7).
export async function getMemberTheme(restaurantId: string, restaurantName?: string): Promise<MemberTheme> {
  const branding = await getRestaurantBranding(restaurantId);
  let name = restaurantName ?? null;
  if (!name) {
    try {
      const { data } = await createAdminClient().from("restaurants").select("name").eq("id", restaurantId).maybeSingle();
      name = (data?.name as string | undefined) ?? null;
    } catch {
      name = null;
    }
  }
  return {
    restaurantName: name ?? "Boosteats",
    logoUrl: logoPublicUrl(branding.logo_url),
    primary: branding.brand_primary ?? BRAND_DEFAULTS.primary,
    dark: branding.brand_dark ?? BRAND_DEFAULTS.dark,
  };
}

// Les appelants historiques passent « toi » faute de prénom.
function realFirstName(firstName: string | null | undefined): string | null {
  const f = firstName?.trim();
  return f && f !== "toi" ? f : null;
}

async function logEmailSent(
  recipientType: EmailRecipientType,
  recipientId: string,
  emailType: EmailType,
  restaurantId?: string
): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("email_log").insert({
      recipient_type: recipientType,
      recipient_id: recipientId,
      email_type: emailType,
      restaurant_id: restaurantId ?? null,
    });
  } catch (err) {
    console.error("logEmailSent threw:", err);
  }
}

export async function sendWelcomeEmail(to: string, displayName: string, userId?: string): Promise<boolean> {
  const sent = await dispatch(to, welcomeEmail(displayName), { key: "welcome", audience: "member", restaurantName: "Boosteats", userId });
  if (sent) await logEmailSent("member", to, "welcome");
  return sent;
}

export async function sendPartnerApplicationReceivedEmail(
  to: string,
  restaurantName: string,
  restaurantId: string
): Promise<boolean> {
  const logoUrl = await getRestaurantLogoUrl(restaurantId);
  const sent = await dispatch(to, partnerApplicationReceivedEmail(restaurantName, restaurantId, logoUrl), { key: "partner_application_received", audience: "restaurant", restaurantId });
  if (sent) await logEmailSent("restaurant", restaurantId, "partner_application_received", restaurantId);
  return sent;
}

export async function sendRestaurantActivatedEmail(
  to: string,
  restaurantName: string,
  restaurantId: string
): Promise<boolean> {
  const logoUrl = await getRestaurantLogoUrl(restaurantId);
  const sent = await dispatch(to, restaurantActivatedEmail(restaurantName, restaurantId, logoUrl), { key: "restaurant_activated", audience: "restaurant", restaurantId });
  if (sent) await logEmailSent("restaurant", restaurantId, "restaurant_activated", restaurantId);
  return sent;
}

// ADR 0032 — lien d'invitation restaurateur généré depuis /platform. Best-effort
// comme tout le reste du module : sans RESEND_API_KEY, l'envoi est un no-op
// et le super-admin partage le lien à la main (WhatsApp, SMS, de vive voix).
export async function sendOwnerInviteEmail(
  to: string,
  restaurantName: string,
  restaurantId: string,
  inviteUrl: string,
  expiresAt: string,
  role?: AdminRole | null
): Promise<boolean> {
  const logoUrl = await getRestaurantLogoUrl(restaurantId);
  const sent = await dispatch(to, ownerInviteEmail(restaurantName, inviteUrl, expiresAt, logoUrl, role, to), { key: "owner_invite", audience: "restaurant", restaurantId });
  if (sent) await logEmailSent("restaurant", restaurantId, "owner_invite", restaurantId);
  return sent;
}

// ADR 0084 — lien d'invitation prestataire généré depuis /platform. Boosteats signe (audience
// « restaurant » = expéditeur Boosteats) ; la copie plateforme des e-mails pro suit.
export async function sendProviderInviteEmail(to: string, name: string, inviteUrl: string, expiresAt: string): Promise<boolean> {
  return dispatch(to, providerInviteEmail(name, inviteUrl, expiresAt, to, await getProviderLocaleByEmail(to)), { key: "provider_invite", audience: "restaurant" });
}

// ADR 0084 — un brief vient d'être envoyé au prestataire : sans e-mail, il ne le saurait pas.
export async function sendProviderBriefReceivedEmail(
  to: string,
  providerName: string,
  restaurantName: string,
  goal: string | null,
  missionUrl: string,
  metier?: Metier
): Promise<boolean> {
  return dispatch(to, providerBriefReceivedEmail(providerName, restaurantName, goal, missionUrl, metier, await getProviderLocaleByEmail(to)), { key: "provider_brief_received", audience: "restaurant" });
}

// ADR 0084 — le devis du prestataire est arrivé : le restaurateur en est prévenu.
export async function sendProviderQuoteReceivedEmail(to: string, restaurantName: string, providerName: string, missionUrl: string, restaurantId: string): Promise<boolean> {
  return dispatch(to, providerQuoteReceivedEmail(restaurantName, providerName, missionUrl, await getUserLocaleByEmail(to)), { key: "provider_quote_received", audience: "restaurant", restaurantId });
}

// ADR 0084 — le restaurateur a réservé sa date : le prestataire en est prévenu.
export async function sendProviderDateBookedEmail(to: string, input: Parameters<typeof providerDateBookedEmail>[0]): Promise<boolean> {
  return dispatch(to, providerDateBookedEmail({ locale: await getProviderLocaleByEmail(to), ...input }), { key: "provider_date_booked", audience: "restaurant" });
}

// ADR 0084 §5 — rappel de tournage (J-7, J-2, veille) ou alerte plateforme. L'étape (`step`) porte
// le rappel (1 = J-7, 2 = J-2, 3 = veille, 4 = alerte) dans le journal des envois.
const REMINDER_STEP = { j7: 1, j2: 2, veille: 3, alerte: 4 } as const;
export async function sendMissionReminderEmail(to: string, input: MissionReminderInput, restaurantId: string): Promise<boolean> {
  // Le prestataire et le restaurateur lisent leur rappel dans leur langue ; l'alerte de la plateforme reste en français.
  const locale = input.locale ?? (input.audience === "provider" ? await getProviderLocaleByEmail(to) : input.audience === "restaurant" ? await getUserLocaleByEmail(to) : undefined);
  return dispatch(to, missionReminderEmail({ ...input, locale }), { key: "mission_reminder", audience: "restaurant", restaurantId, step: REMINDER_STEP[input.key] });
}

// ADR 0084 §5 — le jour J et après : compte-rendu prêt, livraison, validation, contestation.
export async function sendMissionUpdateEmail(to: string, input: MissionUpdateInput, restaurantId: string): Promise<boolean> {
  // Le prestataire et le restaurateur lisent leur e-mail dans leur langue ; la plateforme reste en français.
  const locale = input.locale ?? (input.audience === "provider" ? await getProviderLocaleByEmail(to) : input.audience === "restaurant" ? await getUserLocaleByEmail(to) : undefined);
  return dispatch(to, missionUpdateEmail({ ...input, locale }), { key: "mission_update", audience: "restaurant", restaurantId });
}

// Une relance par restaurateur (tous ses établissements), étape 1 ou 2 —
// règles dans lib/onboarding-reminder-rules.ts, cron /api/cron/onboarding-reminders.
// Le journal (message_sends, user_id + step) EST le compteur des relances.
export async function sendOnboardingReminderEmail(
  to: string,
  params: { ownerId: string; establishments: EstablishmentProgress[]; step: number; last: boolean }
): Promise<boolean> {
  const firstId = params.establishments[0]?.id ?? null;
  const logoUrl = params.establishments.length === 1 && firstId ? await getRestaurantLogoUrl(firstId) : null;
  return dispatch(to, onboardingReminderEmail({ establishments: params.establishments, step: params.step, last: params.last, logoUrl }), {
    key: "onboarding_reminder",
    audience: "restaurant",
    restaurantId: firstId,
    userId: params.ownerId,
    step: params.step,
  });
}

export async function sendPendingRequestsReminderEmail(
  to: string,
  restaurantName: string,
  restaurantId: string,
  totalPending: number,
  oldestPendingHours: number
): Promise<boolean> {
  const logoUrl = await getRestaurantLogoUrl(restaurantId);
  const sent = await dispatch(
    to,
    pendingRequestsReminderEmail(restaurantName, restaurantId, totalPending, oldestPendingHours, logoUrl),
    { key: "pending_requests_reminder", audience: "restaurant", restaurantId }
  );
  if (sent) await logEmailSent("restaurant", restaurantId, "pending_requests_reminder", restaurantId);
  return sent;
}

// ADR 0087 §4 — rappel du CA du jour (soir, 10 h, 15 h, 18 h, dimanche).
const CA_REMINDER_STEP: Record<PlannedReminder["slot"], number> = { soir: 1, "10h": 2, "15h": 3, "18h": 4, semaine: 5 };

export async function sendCaReminderEmail(
  to: string,
  restaurantName: string,
  restaurantId: string,
  reminder: PlannedReminder,
  userId: string
): Promise<boolean> {
  const logoUrl = await getRestaurantLogoUrl(restaurantId);
  return dispatch(to, caReminderEmail(restaurantName, restaurantId, reminder, logoUrl), {
    key: "ca_du_jour",
    audience: "restaurant",
    restaurantId,
    userId,
    step: CA_REMINDER_STEP[reminder.slot],
  });
}

// ADR 0046 — rappel « articles de tickets absents du catalogue ».
export async function sendCatalogGapsReminderEmail(
  to: string,
  restaurantName: string,
  restaurantId: string,
  gapCount: number
): Promise<boolean> {
  const logoUrl = await getRestaurantLogoUrl(restaurantId);
  const sent = await dispatch(to, catalogGapsReminderEmail(restaurantName, restaurantId, gapCount, logoUrl), { key: "catalog_gaps_reminder", audience: "restaurant", restaurantId });
  if (sent) await logEmailSent("restaurant", restaurantId, "catalog_gaps_reminder", restaurantId);
  return sent;
}

// Cadeau qui attend, rappelé avant son échéance. `gift` : nom de l'article
// et origine — un cadeau payé en points rend ses points s'il expire.
export async function sendRewardReadyEmail(
  to: string,
  userId: string,
  firstName: string,
  restaurantId: string,
  restaurantName: string,
  hoursRemaining: number,
  gift?: { name: string | null; source: string | null }
): Promise<boolean> {
  const theme = await getMemberTheme(restaurantId, restaurantName);
  const giftName = gift?.name?.trim() || null;
  const sent = await dispatch(
    to,
    rewardReadyEmail({
      theme,
      restaurantId,
      firstName: realFirstName(firstName),
      gift: giftName ? { name: giftName, imageUrl: foodIconUrl(giftName) } : null,
      hoursRemaining,
      paidWithPoints: gift?.source === "catalog",
    }),
    { key: "reward_ready", audience: "member", restaurantName: theme.restaurantName, restaurantId, userId }
  );
  if (sent) await logEmailSent("member", userId, "reward_ready", restaurantId);
  return sent;
}

// Cadeau d'équipe (ADR 0061 §7) — le cadeau existe déjà, on l'annonce.
export async function sendTierUnlockedEmail(
  to: string,
  userId: string,
  firstName: string,
  restaurantId: string,
  restaurantName: string,
  teamName: string,
  teamFlag: string,
  newReward: string
): Promise<boolean> {
  const theme = await getMemberTheme(restaurantId, restaurantName);
  const sent = await dispatch(
    to,
    tierUnlockedEmail({
      theme,
      restaurantId,
      firstName: realFirstName(firstName),
      teamName,
      teamFlag: teamFlag || null,
      gift: { name: newReward, imageUrl: foodIconUrl(newReward) },
    }),
    { key: "tier_unlocked", audience: "member", restaurantName: theme.restaurantName, restaurantId, userId }
  );
  if (sent) await logEmailSent("member", userId, "tier_unlocked", restaurantId);
  return sent;
}

export async function sendReferralSuccessEmail(
  to: string,
  userId: string,
  firstName: string,
  restaurantId: string,
  conversionsCount: number
): Promise<boolean> {
  const theme = await getMemberTheme(restaurantId);
  const sent = await dispatch(
    to,
    referralSuccessEmail({ theme, restaurantId, firstName: realFirstName(firstName), conversionsCount }),
    { key: "referral_success", audience: "member", restaurantName: theme.restaurantName, restaurantId, userId }
  );
  if (sent) await logEmailSent("member", userId, "referral_success", restaurantId);
  return sent;
}

// ADR 0109 §6 — l'avis au restaurant à l'envoi d'une commande planifiée. `false` = pas parti (le journal dit pourquoi).
export async function sendPlannedOrderEmail(to: string, mail: ProPlannedOrderMail): Promise<boolean> {
  const logoUrl = mail.logoUrl ?? (await getRestaurantLogoUrl(mail.restaurantId));
  return dispatch(to, proPlannedOrderEmail({ ...mail, logoUrl }), {
    key: "site_order_planned",
    audience: "restaurant",
    restaurantId: mail.restaurantId,
    restaurantName: mail.restaurantName,
  });
}

// ADR 0112 — le préavis d'un article automatique. `sendId` : la ligne du journal que la publication relira (rien ne
// paraît sans message délivré). `true` ne veut pas dire délivré : c'est le journal qui le sait.
export async function sendArticleAutoNotice(to: string, mail: ArticleAutoMail, meta: { sendId: string; userId: string | null }): Promise<boolean> {
  const logoUrl = mail.logoUrl ?? (await getRestaurantLogoUrl(mail.restaurantId));
  return dispatch(to, proArticleAutoEmail({ ...mail, logoUrl }), {
    key: "article_auto_preavis",
    audience: "restaurant",
    restaurantId: mail.restaurantId,
    restaurantName: mail.restaurantName,
    userId: meta.userId,
    sendId: meta.sendId,
  });
}
