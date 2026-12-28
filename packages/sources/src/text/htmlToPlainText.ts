const NAMED_ENTITIES = new Map<string, string>([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);

function decodeEntity(entityText: string, entityBody: string): string {
  const namedEntity = NAMED_ENTITIES.get(entityBody);
  if (namedEntity !== undefined) {
    return namedEntity;
  }
  const isHexadecimal = /^#x[0-9a-f]+$/i.test(entityBody);
  const isDecimal = /^#\d+$/.test(entityBody);
  if (!isHexadecimal && !isDecimal) {
    return entityText;
  }
  const codePoint = isHexadecimal ? Number.parseInt(entityBody.slice(2), 16) : Number.parseInt(entityBody.slice(1), 10);
  return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entityText;
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decodeEntity);
}

function tidyLines(text: string): string {
  const trimmedLines = text.split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim());
  return trimmedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function htmlToPlainText(html: string): string {
  const textWithLayout = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/li\s*>/gi, "")
    .replace(/<\/(p|div|ul|ol|h[1-6]|section|article|table|tr)\s*>/gi, "\n\n")
    .replace(/<[^>]*>/g, "");
  return tidyLines(decodeEntities(textWithLayout));
}
