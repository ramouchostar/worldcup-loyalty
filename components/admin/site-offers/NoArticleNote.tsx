import { offerTitleProblem } from "@/lib/restaurant-posts/auto/offer-title";

// ADR 0112 §11 — dit AVANT la publication (une offre publiée ne se modifie plus) qu'aucun article ne suivra ce titre.
// Rien à montrer quand le restaurant n'a pas activé les articles de ses promos.

export function NoArticleNote({ title, promoArticles }: { title: string; promoArticles: boolean }) {
  const why = promoArticles ? offerTitleProblem(title) : null;
  if (!why) return null;
  return (
    <p role="status" className="rounded-lg border border-warn bg-warn/10 px-3.5 py-3 text-[15px] text-ink">
      Avec ce titre, aucun article ne paraîtra sur ton blog : {why}. L&apos;offre, elle, peut être publiée.
    </p>
  );
}
