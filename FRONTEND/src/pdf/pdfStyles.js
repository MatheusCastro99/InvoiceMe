/**
 * The invoice PDF's palette and styles. The renderer can't read CSS variables, so the palette is a hex
 * copy of the tokens in index.css (primary, ink, muted, line, canvas, primary-soft): keep the two in step.
 * It is the only place hex values live outside the stylesheet (UI_Guidelines.md, "The invoice PDF").
 */

import { Font, StyleSheet } from "@react-pdf/renderer";

export const C = {
  primary: "#047857",
  ink: "#0F172A",
  muted: "#475569",
  line: "#D3DDD8",
  canvas: "#EEF3F1",
  soft: "#ECFDF5",
  white: "#FFFFFF",
};

export const s = StyleSheet.create({
  page: { backgroundColor: C.white, fontFamily: "Helvetica" },
  name: { fontFamily: "Helvetica-Bold", color: C.ink, lineHeight: 1.2 },
  body: { fontSize: 10, color: C.ink, lineHeight: 1.45 },
  quiet: { fontSize: 10, color: C.muted, lineHeight: 1.45 },
  label: { fontSize: 10, fontFamily: "Helvetica-Bold", color: C.ink, lineHeight: 1.45, marginBottom: 2 },
  row: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: C.line, paddingVertical: 6 },
  head: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.ink, paddingBottom: 5 },
  headText: { fontSize: 9, fontFamily: "Helvetica-Bold", color: C.ink },
  cell: { fontSize: 10, color: C.ink, lineHeight: 1.35 },
  item: { flex: 1, paddingRight: 12 },
  num: { textAlign: "right" },
});

// The renderer hyphenates by default, which would put a false "-" inside a name or an email: words stay whole.
// Only a word of more than 15 characters may be cut, and only where it would not fit its column.
Font.registerHyphenationCallback((word) => (word.length <= 15 ? [word] : word.match(/.{1,6}/g)));
