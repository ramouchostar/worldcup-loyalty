// ADR 0114 §2 — le ticket en OCTETS d'imprimante (ESC/POS), prêts à être écrits tels quels sur la liaison par l'application
// « Boosteats Cuisine » (Bluetooth, réseau ou imprimante intégrée). L'application ne met rien en page : tout se décide ici, où
// ça se teste. Logique PURE, comme `epson.ts` (même entrée : les lignes de `paper.ts`).
//
// Page de codes PC858 (« Multilingue + € », ESC t 19 chez Epson) : les accents français, « € » et « × » y existent. À VÉRIFIER
// sur la TM-m30II de Kraainem (ADR 0114, Restent ouverts 4) : l'essai du 2026-12-04 est sorti par le chemin XML, pas par ces octets.
// En attendant, un caractère inconnu devient « ? » plutôt qu'un caractère illisible.

import type { PaperLine } from "./paper";

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/** ESC t n : « n = 19 » choisit PC858 chez Epson. */
export const CODE_PAGE_PC858 = 19;

// CP850 moitié haute (0x80 à 0xFF) ; PC858 en diffère par un seul octet : 0xD5 est « € » au lieu de « ı ».
const HIGH_HALF =
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈ€ÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ";

const PC858 = new Map<string, number>();
[...HIGH_HALF].forEach((ch, i) => PC858.set(ch, 0x80 + i));

/** Un caractère en octet PC858 ; ASCII imprimable tel quel ; le reste devient « ? ». */
export function pc858Byte(ch: string): number {
  const code = ch.codePointAt(0) ?? 0x3f;
  if (code >= 0x20 && code < 0x7f) return code;
  return PC858.get(ch) ?? 0x3f;
}

const text = (s: string): number[] => [...s.normalize("NFC")].map(pc858Byte);

/** Un ticket : initialisation et page de codes, chaque ligne avec TOUT son style, trois lignes blanches puis la coupe. */
export function escposDocument(lines: readonly PaperLine[]): Uint8Array {
  const out: number[] = [ESC, 0x40, ESC, 0x74, CODE_PAGE_PC858];
  for (const l of lines) {
    out.push(ESC, 0x61, l.align === "center" ? 1 : 0); // alignement
    out.push(ESC, 0x45, l.bold ? 1 : 0); // gras
    out.push(GS, 0x21, ((l.width - 1) << 4) | (l.height - 1)); // taille
    out.push(...text(l.text), LF);
  }
  out.push(GS, 0x21, 0, ESC, 0x45, 0, ESC, 0x61, 0); // style remis à zéro
  out.push(ESC, 0x64, 3); // trois lignes
  out.push(GS, 0x56, 0x42, 0x00); // coupe après avance
  return Uint8Array.from(out);
}

/** Pour le transport JSON vers l'application (jamais plus de quelques centaines d'octets par ticket). */
export function escposBase64(lines: readonly PaperLine[]): string {
  return Buffer.from(escposDocument(lines)).toString("base64");
}
