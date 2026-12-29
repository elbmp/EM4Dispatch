// Das Spiel schickt Meldungen teils mit HTML-Entities (&#x1F691 = Emoji)
export function decodeEntities(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/&#x([0-9a-f]+);?/gi, (match, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return match;
      }
    })
    .replace(/&#(\d+);?/g, (match, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return match;
      }
    });
}

export function ageText(createdAt: string | null | undefined, now = Date.now()): string {
  if (!createdAt) return '';
  const minutes = Math.floor(Math.max(0, now - new Date(createdAt.replace(' ', 'T')).getTime()) / 60_000);
  if (minutes < 1) return 'gerade angelegt';
  if (minutes < 60) return `seit ${minutes} Min.`;
  return `seit ${Math.floor(minutes / 60)} Std. ${minutes % 60} Min.`;
}
