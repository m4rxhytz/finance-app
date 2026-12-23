const BLOCKED_PATTERNS: RegExp[] = [
  /\bpene\b/i,
  /\bpolla\b/i,
  /\bverga\b/i,
  /\bmamad[ao]\b/i,
  /\bchupar(le|la|lo|se)?\b/i,
  /\btraba(s)?\b/i,
  /\bse\s*lo\s*meto\b/i,
  /\bput[ao]s?\b/i,
  /\bmierda\b/i,
  /\bcoger(me|te|lo|la)?\b/i,
  /\bcoño\b/i,
  /\bcono\s+de\s+tu\b/i,
  /\bmarico(n|nes)?\b/i,
  /\bpinga\b/i,
  /\bculo\b/i,
  /\bporno(grafia)?\b/i,
  /\bsexo\s+oral\b/i,
  /\bdick\b/i,
  /\bcock\b/i,
  /\bpussy\b/i,
  /\bfuck(ing|er|ed)?\b/i,
  /\bblowjob\b/i,
  /\bporn\b/i,
  /\bnsfw\b/i,
];

function normalizeForFilter(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isInappropriateFeedback(text: string): boolean {
  const normalized = normalizeForFilter(text);
  if (!normalized) return false;
  return BLOCKED_PATTERNS.some((rx) => rx.test(normalized));
}
