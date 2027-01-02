/** Search-result descriptions: whole sentences, or whole words, within 160 characters. */
export function clip(text: string, max = 160) {
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if ((out + s).trim().length > max) break;
    out += s;
  }
  if (out.trim()) return out.trim();
  return `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}
