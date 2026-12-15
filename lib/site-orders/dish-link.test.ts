import assert from "node:assert/strict";
import { test } from "node:test";
import { DISH_GONE_NOTE, DISH_LINK_EVENTS, cartLink, dishLink, readLinkParams, resolveDishLink, withoutLinkParams } from "./dish-link";
import type { PublicItem } from "./menu";

const item = (id: string): PublicItem => ({ id, name: `Plat ${id}`, priceCents: 900, description: null, allergens: { text: "", confirmed: false }, imageUrl: null, groups: [] });
const menu = { categories: [{ name: "Poulet", items: [item("a1"), item("b2")] }] };

test("le lien lit un plat et un panier, rien d'autre", () => {
  assert.deepEqual(readLinkParams("?plat=a1"), { plat: "a1", panier: false });
  assert.deepEqual(readLinkParams("?panier=1&depuis=app"), { plat: null, panier: true });
  assert.deepEqual(readLinkParams("?panier=oui"), { plat: null, panier: false });
  assert.deepEqual(readLinkParams(""), { plat: null, panier: false });
  assert.equal(readLinkParams("?plat=").plat, null);
  assert.equal(readLinkParams(`?plat=${"x".repeat(65)}`).plat, null);
});

test("un plat de la carte d'aujourd'hui s'ouvre", () => {
  const r = resolveDishLink("b2", menu);
  assert.equal(r.kind === "open" && r.item.id, "b2");
});

test("absent, inconnu ou malicieux : la phrase, jamais une erreur ni une recherche partielle", () => {
  for (const bad of ["zz", "a", "A1", "a1 ", "*", "%", "a1' or '1'='1", "../b2", "a1,b2", "__proto__", "constructor"]) {
    const r = resolveDishLink(bad, menu);
    assert.equal(r.kind, "gone", bad);
    assert.equal(r.kind === "gone" && r.note, DISH_GONE_NOTE);
  }
  assert.equal(resolveDishLink(null, menu).kind, "none");
  assert.equal(resolveDishLink("a1", { categories: [] }).kind, "gone");
});

test("les liens et le nettoyage de l'adresse", () => {
  assert.equal(dishLink("houba", "a1"), "/commander/houba?plat=a1");
  assert.equal(dishLink("houba", "a b"), "/commander/houba?plat=a%20b");
  assert.equal(cartLink("houba"), "/commander/houba?panier=1");
  assert.equal(withoutLinkParams("?plat=a1&depuis=app"), "?depuis=app");
  assert.equal(withoutLinkParams("?plat=a1"), "");
});

test("les compteurs tiennent dans les 60 lettres du motif", () => {
  for (const r of Object.values(DISH_LINK_EVENTS)) assert.ok(r.length <= 60);
});
