// Server-side texts in English and German (Swiss spelling, informal "du").
// The web app sends its language in the `x-lang` header; it is stored on the user's profile so that
// owner notifications arrive in the owner's language.
export type Lang = 'en' | 'de';

export function langOf(headers: Record<string, string | undefined> | undefined): Lang {
  const h = (headers?.['x-lang'] || headers?.['X-Lang'] || '').toLowerCase();
  return h.startsWith('de') ? 'de' : 'en';
}

const exact: Record<string, string> = {
  'Please log in': 'Bitte melde dich an',
  'Not found': 'Nicht gefunden',
  'Something went wrong': 'Etwas ist schiefgelaufen',
  'This link is no longer valid': 'Dieser Link ist nicht mehr gültig',
  'Guest not found': 'Gast nicht gefunden',
  'We cannot send email to this address yet. Ask the list owner to add you': 'An diese Adresse können wir noch keine E-Mail senden. Bitte den Listenbesitzer, dich freizuschalten',
  'Someone just changed this — please refresh': 'Jemand hat das gerade geändert – bitte neu laden',
  'Invalid body': 'Ungültige Anfrage',
  'Invalid JSON': 'Ungültige Anfrage',
  'Invalid photo': 'Ungültiges Foto',
  'Please upload a JPG, PNG, WebP, GIF or HEIC photo': 'Bitte lade ein Foto als JPG, PNG, WebP, GIF oder HEIC hoch',
  'That code is not right': 'Dieser Code stimmt nicht',
  'This code has expired — please ask for a new one': 'Dieser Code ist abgelaufen – bitte fordere einen neuen an',
  'Too many tries — please ask for a new code': 'Zu viele Versuche – bitte fordere einen neuen Code an',
  'Please wait a few seconds before asking for a new code': 'Bitte warte ein paar Sekunden, bevor du einen neuen Code anforderst',
  'Please enter a valid email': 'Bitte gib eine gültige E-Mail-Adresse ein',
  'Up to 6 links': 'Höchstens 6 Links',
  'Please refresh and try again': 'Bitte neu laden und nochmals versuchen',
  'Sorry — someone just picked this': 'Schade – das hat gerade jemand anders gewählt',
  'Only admins can create lists': 'Nur Admins können Listen erstellen',
  'You have not been invited to this list': 'Du bist zu dieser Liste nicht eingeladen',
  'Event not found': 'Liste nicht gefunden',
  'Item not found': 'Artikel nicht gefunden',
  'This invite link is not valid': 'Dieser Einladungslink ist ungültig',
  'Could not reach that link': 'Der Link ist nicht erreichbar',
  'That link is not allowed': 'Dieser Link ist nicht erlaubt',
  'Too many redirects': 'Zu viele Weiterleitungen',
  'That link is not a photo we can use — please upload one instead': 'Der Link ist kein verwendbares Foto – bitte lade stattdessen eines hoch',
  'That photo is too large': 'Das Foto ist zu gross',
};
const patterns: [RegExp, string][] = [
  [/^Only (\d+) left$/, 'Nur noch $1 übrig'],
  [/^This item is above the CHF (\d+) limit per guest — chip in with a voucher instead$/, 'Dieser Artikel liegt über dem Limit von CHF $1 pro Gast – beteilige dich stattdessen mit einem Gutschein'],
  [/^That would take you over the CHF (\d+) limit per guest for this list$/, 'Damit würdest du das Limit von CHF $1 pro Gast für diese Liste überschreiten'],
  [/^(\d+) are already picked — quantity can't go below that$/, '$1 sind schon gewählt – die Anzahl kann nicht darunter liegen'],
  [/^Up to (\d+) splash photos$/, 'Höchstens $1 Fotos'],
  [/^That site answered (\d+)$/, 'Die Seite hat mit Fehler $1 geantwortet'],
  [/^(\w+) is required$/, '„$1“ fehlt'],
  [/^(\w+) must be text$/, '„$1“ muss Text sein'],
  [/^(\w+) is too long$/, '„$1“ ist zu lang'],
  [/^(\w+) must be a whole number between (\d+) and (\d+)$/, '„$1“ muss eine ganze Zahl zwischen $2 und $3 sein'],
  [/^(\w+) is not a valid link$/, '„$1“ ist kein gültiger Link'],
  [/^(\w+) must start with http\(s\):\/\/$/, '„$1“ muss mit http(s):// beginnen'],
];

/** Translate an English error message for the response. Unknown messages pass through. */
export function translateError(message: string, lang: Lang): string {
  if (lang === 'en') return message;
  if (exact[message]) return exact[message];
  for (const [re, out] of patterns) if (re.test(message)) return message.replace(re, out);
  return message;
}

export const mail = {
  code(lang: Lang, name: string, code: string) {
    const hi = name ? ` ${name}` : '';
    return lang === 'de'
      ? { subject: `Dein Anmeldecode: ${code}`, text: `Hallo${hi},\n\nDein Anmeldecode lautet ${code}\n\nEr ist 10 Minuten gültig. Falls du ihn nicht angefordert hast, kannst du diese E-Mail ignorieren.` }
      : { subject: `Your login code: ${code}`, text: `Hi${hi},\n\nYour login code is ${code}\n\nIt is valid for 10 minutes. If you did not ask for it, you can ignore this email.` };
  },
  picked(lang: Lang, who: string | null, item: string, n: number, title: string, url: string) {
    const qty = n > 1 ? `${n} × ` : '';
    return lang === 'de'
      ? { subject: `🎁 ${item} wurde gewählt`, text: `${who || 'Ein Gast'} hat ${qty}„${item}“ von „${title}“ gewählt.\n\n${url}` }
      : { subject: `🎁 ${item} was picked`, text: `${who || 'A guest'} picked ${qty}"${item}" from "${title}".\n\n${url}` };
  },
  voucher(lang: Lang, who: string | null, amount: string, store: string, title: string, message: string) {
    return lang === 'de'
      ? { subject: `🎁 Gutschein unterwegs: ${amount} ${store}`, text: `${who || 'Ein Gast'} hat einen ${store}-Gutschein über ${amount} für „${title}“ geschenkt.${message ? `\n\nNachricht: ${message}` : ''}` }
      : { subject: `🎁 Voucher on its way: ${amount} ${store}`, text: `${who || 'A guest'} sent a ${amount} ${store} voucher for "${title}".${message ? `\n\nMessage: ${message}` : ''}` };
  },
};
