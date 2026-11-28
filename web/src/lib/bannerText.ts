import { decodeHTMLStrict } from "entities/decode";

/** Banner mixes plain text and HTML character references in its display strings.
 * Decode one layer of complete references and keep the result as plain text.
 */
export function decodeBannerText(text: string | null | undefined): string {
  return decodeHTMLStrict(text ?? "").replace(/\u00a0/g, " ");
}
