// ADR 0114 §2 — les octets d'imprimante.

import assert from "node:assert/strict";
import { test } from "node:test";
import { CODE_PAGE_PC858, escposBase64, escposDocument, pc858Byte } from "./escpos";
import type { PaperLine } from "./paper";

const line = (text: string, o: Partial<PaperLine> = {}): PaperLine => ({ text, width: 1, height: 1, bold: false, align: "left", ...o });
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join(" ");

test("PC858 : les accents français, « € » et « × » ont leur octet ; l'ASCII passe ; l'inconnu devient « ? »", () => {
  const known: [string, number][] = [
    ["é", 0x82], ["è", 0x8a], ["à", 0x85], ["ê", 0x88], ["ç", 0x87], ["É", 0x90], ["ï", 0x8b], ["î", 0x8c], ["ô", 0x93],
    ["ù", 0x97], ["û", 0x96], ["ü", 0x81], ["â", 0x83], ["ë", 0x89], ["À", 0xb7], ["Ç", 0x80], ["È", 0xd4], ["Ê", 0xd2],
    ["×", 0x9e], ["€", 0xd5], ["°", 0xf8],
  ];
  for (const [ch, byte] of known) assert.equal(pc858Byte(ch), byte, ch);
  assert.equal(pc858Byte("A"), 0x41);
  assert.equal(pc858Byte(" "), 0x20);
  assert.equal(pc858Byte("😀"), 0x3f);
  assert.equal(pc858Byte("日"), 0x3f);
});

test("un ticket : initialisation, page de codes, style par ligne, coupe à la fin", () => {
  const bytes = escposDocument([line("Éloïse", { width: 2, height: 2, bold: true, align: "center" }), line("2× Tenders 3,50 €")]);
  assert.equal(
    hex(bytes),
    [
      "1b 40", `1b 74 ${CODE_PAGE_PC858.toString(16)}`,
      "1b 61 01", "1b 45 01", "1d 21 11", "90 6c 6f 8b 73 65 0a", // « Éloïse »
      "1b 61 00", "1b 45 00", "1d 21 00", "32 9e 20 54 65 6e 64 65 72 73 20 33 2c 35 30 20 d5 0a", // « 2× Tenders 3,50 € »
      "1d 21 00", "1b 45 00", "1b 61 00", "1b 64 03", "1d 56 42 00",
    ].join(" "),
  );
});

test("la taille : largeur et hauteur doubles se combinent dans un seul octet ; chaque ligne porte tout son style", () => {
  const bytes = hex(escposDocument([line("A", { width: 2 }), line("B", { height: 2 })]));
  assert.ok(bytes.includes("1d 21 10 41 0a"));
  assert.ok(bytes.includes("1d 21 01 42 0a"));
});

test("le transport : base64 du même ticket, sans rien d'autre", () => {
  const lines = [line("Test")];
  assert.deepEqual(Uint8Array.from(Buffer.from(escposBase64(lines), "base64")), escposDocument(lines));
});
