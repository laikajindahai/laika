// Phone numbers, coordinates and long digit runs typed into free text are removed before the text goes
// anywhere (the browser does it before sending, and the server does it again before calling Gemini).
export function scrubPii(text: string): string {
  return text
    .replace(/-?\d{1,3}\.\d{3,}\s*[,;]\s*-?\d{1,3}\.\d{3,}/g, "[location]")
    .replace(/(\+?\d[\d\s().-]{6,}\d)/g, "[number]");
}
