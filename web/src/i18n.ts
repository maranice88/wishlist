import { useSyncExternalStore } from 'react';

// Tiny i18n: two dictionaries, `t(key, vars)` with {placeholders}, language from localStorage or the browser.
// German uses Swiss spelling (ss, no ß) and the informal "du", because this is a family app.
export type Lang = 'en' | 'de';
const KEY = 'wl.lang';
const listeners = new Set<() => void>();

function detect(): Lang {
  try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'de') return s; } catch { /* no storage */ }
  return /^de/i.test(navigator.language || '') ? 'de' : 'en';
}
let current: Lang = detect();
document.documentElement.lang = current;

export function getLang(): Lang { return current; }
export function setLang(l: Lang) {
  current = l;
  document.documentElement.lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  listeners.forEach((f) => f());
}
export function useLang(): Lang {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => current);
}

type Vars = Record<string, string | number>;
export function t(key: string, vars?: Vars): string {
  const s = (dict[current][key] ?? dict.en[key] ?? key);
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? '')) : s;
}
/** Re-renders the component when the language changes. */
export function useT() { useLang(); return t; }

const en: Record<string, string> = {
  back: 'Back', backToList: 'Back to wishlist', loading: 'Loading…', hi: 'Hi {name}', logout: 'Log out',
  uploadFailed: 'Photo upload failed — max 15 MB, JPG/PNG/WebP/HEIC', requestFailed: 'Request failed ({status})',

  'login.invited': "You're invited", 'login.welcomeBack': 'Welcome back', 'login.defaultTitle': 'Our wishlist',
  'login.intro': 'Pick something from the wishlist — once you pick it, nobody else can.',
  'login.name': 'Your name', 'login.namePh': 'First and last name', 'login.email': 'Email', 'login.sending': 'Sending…', 'login.send': 'Send me a login code',
  'login.codeLabel': '6-digit code sent to {email}', 'login.checking': 'Checking…', 'login.open': 'Open the wishlist', 'login.otherEmail': 'Use a different email',
  'login.footer': "No password needed. Check your spam folder if the code doesn't arrive.",

  'home.yourLists': 'Your lists', 'home.noListsAdmin': 'No lists yet — create your first one.', 'home.noListsGuest': 'Open the invite link you received to see a wishlist.',
  'home.manage': 'Manage', 'home.newList': '+ New list', 'home.listName': 'Name of the list', 'home.listNamePh': 'Our new home', 'home.create': 'Create list',
  'type.housewarming': 'New home', 'type.birthday': 'Birthday', 'type.wedding': 'Wedding', 'type.baby': 'Baby', 'type.other': 'Other',

  'splash.skip': 'Skip', 'splash.surprise': 'Surprise', 'splash.surpriseName': 'Surprise, {name}', 'splash.defaultTitle': 'Our new home',
  'splash.defaultSub': "You're invited to help turn it into a home. Pick something from the list, or send a voucher.",
  'splash.r1': 'Pick a gift', 'splash.r1s': "Choose anything from the list. It's reserved for you right away.",
  'splash.r2': 'No double gifts', 'splash.r2s': 'Once picked, an item is locked so nobody else buys the same.',
  'splash.r3': 'Or send a voucher', 'splash.r3s': 'Prefer a gift card? Pick a store and let them know.', 'splash.continue': 'Continue',

  'wl.manage': 'Manage list', 'wl.picked': '{claimed} of {total} picked', 'wl.yourPicks': 'Your picks: {n}', 'wl.all': 'All',
  'wl.summary': '{claimed} of {total} gifts picked', 'wl.ofMax': 'of {max}', 'wl.each': 'each', 'wl.yours': 'Yours', 'wl.myPicks': 'My picks', 'wl.whose': "{name}'s",
  'item.why': 'Why we want it', 'item.within': 'within your CHF {max}', 'item.budgetAfter': 'Your budget after this pick', 'item.leftOf': 'CHF {left} of {max} left',
  'th.title': 'Thank you, {name}!', 'th.body': "It's yours now. Everyone else sees it as taken.", 'th.surprise': " We won't know it was you until the day.",
  'th.voucher': "We've noted your {amount} {store} voucher. That helps just as much.", 'th.deliver': 'Deliver or bring it to', 'th.copy': 'Copy', 'th.copied': 'Copied',
  'th.buyAt': 'Buy at {store} ↗', 'th.yourGifts': 'Your gifts for this list', 'th.back': 'Back to the list', 'th.undo': 'Changed your mind? Undo', 'th.another': 'Gift another voucher',
  'v.intro2': "For the bigger things we'll buy ourselves. Buy the voucher on the store's site, then tell us the amount here.", 'v.open': 'Open {store} gift cards ↗',
  'v.howMuch2': 'How much did you gift?', 'v.less': 'CHF 10 less', 'v.more': 'CHF 10 more', 'v.allLeft': '{n} · all I have left', 'v.yourBudget': 'Your CHF {max} for this list',
  'v.split': '{picked} picked + {voucher} voucher', 'v.card': 'A line for the card', 'v.gifted': 'I gifted CHF {n}',
  'login.pill': "You're invited", 'login.private': 'The list stays private to the people with this link.', 'login.brand': 'Wishlist',
  'a.ownerView': 'Owner view', 'a.item': 'Item', 'a.giftsPicked': 'gifts picked', 'a.guestsJoined': 'guests joined', 'a.chfVouchers': 'CHF vouchers',
  'a.surprise': 'Surprise mode', 'a.surpriseOn': "On: you won't see who picked what", 'a.surpriseOff': 'Off: you see who picked what',
  'a.open': 'Open', 'a.pickedPill': 'Picked', 'a.voucherOnly': 'Voucher only', 'a.aboveLimit': 'above the CHF {max} limit', 'a.more': 'More settings',
  'g.eyebrow': 'A little something for you', 'g.defaultMsg': "We're so happy you're part of this. Pick whatever you like.", 'g.open': 'Open the wishlist',
  'g.invalid': 'This link is no longer valid. Ask the hosts for a new one.', 'g.by': 'from {title}',
  'a.links': 'Personal links', 'a.linksHint': 'One link per guest. Whoever opens it is logged in as that person, no email or code needed.',
  'a.guestName': 'Guest name', 'a.guestMsg': 'Personal message (shown with their name when they open it)', 'a.guestMsgPh': 'We saved the comfy chair for you!',
  'a.createLink': 'Create link', 'a.newLink': 'New link', 'a.revoke': 'Revoke', 'a.revoked': 'Revoked', 'a.opened': 'Opened', 'a.notOpened': 'Not opened yet',
  'a.shareGuest': "Hi {name}! Here's your personal link to our wishlist: {url}", 'a.noLinks': 'No personal links yet.',
  'lim.title': "That's over your CHF {max}", 'lim.body': 'You have CHF {left} left for this list. Choose something up to CHF {left}, or chip in with a voucher, so nobody overpays.',
  'lim.none': "You've already given your full CHF {max} for this list. Thank you, that's plenty!", 'lim.voucher': 'Chip in with a voucher', 'lim.ok': 'Got it',
  'wl.budget': 'You: CHF {spent} of {max}', 'wl.overLimit': 'over the CHF {max} limit, voucher only', 'wl.voucher': 'Voucher',
  'item.overLimit': 'This one is above the CHF {max} limit per guest, so nobody overpays. You can chip in with a voucher instead.', 'item.chipIn': 'Chip in with a voucher',
  'a.maxPerGuest': 'Max per guest in CHF (0 = no limit)', 'a.maxHint': 'Picks and vouchers per guest are capped at this amount. Pricier items can only be supported with a voucher.',
  'v.limit': 'Up to CHF {left} more for you (CHF {max} per guest, picked items included).',
  'wl.emptyMine': "You haven't picked anything yet.", 'wl.empty': 'Nothing here yet.', 'wl.alreadyPicked': 'Already picked',
  'wl.youPicked': 'You picked {n}', 'wl.pickedByYou': 'Picked by you', 'wl.left': '{remaining} of {qty} left',
  'wl.pick': 'Pick', 'wl.taken': 'Taken', 'wl.undo': 'Undo', 'wl.cantFind': "Can't find something?", 'wl.voucherInstead': 'Send a gift voucher instead',
  'wl.tabList': 'Wishlist', 'wl.tabVouchers': 'Vouchers', 'wl.tabMine': 'My picks',

  'item.removed': 'This item was removed.', 'item.backToList': 'Back to the list', 'prio.1': 'Nice to have', 'prio.2': 'Would love', 'prio.3': 'Top wish',
  'item.stillNeeded': '{remaining} of {qty} still needed', 'item.youBring': " · you're bringing {n}", 'item.note': 'Note:', 'item.where': 'Where to find it',
  'item.view': 'View product ↗', 'item.yours': "It's yours — thank you!", 'item.othersSee': 'Others now see this as picked.', 'item.deliverTo': 'Deliver to:',
  'item.takenBtn': 'Already picked by someone', 'item.howMany': 'How many', 'item.fewer': 'Fewer', 'item.more': 'More',
  'item.pickMore': 'Pick more', 'item.buy': "I'll gift this", 'item.undo': 'Undo my pick',

  'v.title': 'Gift vouchers', 'v.intro': "Didn't find the right item? A voucher from one of these stores helps just as much. You buy it on the store's site.",
  'v.noStores': 'No stores added yet.', 'v.buy': 'Buy a {store} voucher ↗', 'v.howMuch': 'Then let us know — how much?', 'v.other': 'Other',
  'v.amount': 'Amount in CHF', 'v.message': 'Message (optional)', 'v.messagePh': 'Congrats on the new place!', 'v.sent': 'I sent a voucher',
  'v.thanks': 'Thank you, {name}!', 'v.noted': "We've noted your {amount} {store} voucher.", 'v.another': 'Send another',

  'a.ownerOnly': 'Only the list owner can manage this list.', 'a.back': 'Back to the list', 'a.guestsVouchers': '{g} guests · {v} vouchers',
  'a.saved': 'Saved', 'a.photoAdded': 'Photo added', 'a.invite': 'Invite link', 'a.copied': 'Copied', 'a.share': 'Share',
  'a.inviteHint': 'Send this in your family WhatsApp group. Anyone with the link can join after logging in with their email.',
  'a.shareText': "We'd love your help filling our new home — pick something from our wishlist: {url}",
  'a.items': 'Items ({n})', 'a.addItem': '+ Add item', 'a.pickedCount': '{c}/{q} picked', 'a.by': 'by {names}',
  'a.settings': 'Settings', 'a.title': 'Title', 'a.welcome': 'Welcome text (login & welcome screen)', 'a.welcomePh': 'Thanks for helping us turn our new place into a home.',
  'a.address': 'Delivery address (shown to guests after they pick)', 'a.showWho': 'Show me who picked what', 'a.showWhoHint': "Off = surprise mode. Guests never see each other's names.",
  'a.saveSettings': 'Save settings', 'a.splash': 'Welcome photos', 'a.splashHint': 'Your faces for the welcome animation — the first two are used, square photos look best.',
  'a.photoN': 'Photo {n}', 'a.removePhoto': 'Remove photo {n}', 'a.addPhoto': 'Add photo', 'a.preview': 'Preview the welcome screen →',
  'a.stores': 'Voucher stores', 'a.remove': 'Remove', 'a.addStoreTitle': 'Add another store', 'a.storeName': 'Store name', 'a.storeUrl': 'Gift card page link (https://…)',
  'a.storeHint': 'Short hint, e.g. Garden & plants', 'a.addStore': 'Add store', 'a.vouchers': 'Vouchers received', 'a.none': 'None yet.', 'a.from': 'from {name}', 'a.guests': 'Guests ({n})',
  'hint.furnitureHome': 'Furniture & home', 'hint.electronics': 'Electronics & more', 'hint.furniture': 'Furniture', 'hint.furnitureDecor': 'Furniture & decor', 'hint.department': 'Department store', 'hint.household': 'Household',

  'f.add': 'Add item', 'f.edit': 'Edit item', 'f.notFound': 'Item not found.', 'f.link': 'Product link', 'f.fetch': 'Fetch',
  'f.linkHint': 'Paste a link — we fill in the photo, name and price where the shop allows it.', 'f.pasteFirst': 'Paste a product link first', 'f.byHand': 'You can still fill it in by hand.',
  'f.photo': 'Photo', 'f.uploading': 'Uploading…', 'f.changePhoto': 'Change photo', 'f.uploadPhoto': 'Upload or take photo', 'f.removePhoto': 'Remove photo',
  'f.name': 'Name', 'f.price': 'Approx. price', 'f.qty': 'Quantity', 'f.decrease': 'Decrease', 'f.increase': 'Increase',
  'f.room': 'Room', 'f.otherRoom': 'Other room…', 'f.newRoom': 'New room name', 'f.use': 'Use',
  'room.kitchen': 'Kitchen', 'room.living': 'Living', 'room.bedroom': 'Bedroom', 'room.bathroom': 'Bathroom', 'room.entrance': 'Entrance', 'room.balcony': 'Balcony',
  'f.priority': 'Priority', 'f.note': 'Note for guests', 'f.notePh': 'Any colour is fine, black preferred',
  'f.extraLink': 'Another shop link (https://…)', 'f.extraLinkLabel': 'Extra link {n}', 'f.removeLink': 'Remove link', 'f.addLink': '+ Add another store link',
  'f.delete': 'Delete item', 'f.confirmDelete': 'Delete this item?', 'f.confirmDeletePicked': 'Someone already picked this. Delete it anyway?',
  'f.saving': 'Saving…', 'f.save': 'Save to wishlist',
};

const de: Record<string, string> = {
  back: 'Zurück', backToList: 'Zurück zur Wunschliste', loading: 'Laden…', hi: 'Hallo {name}', logout: 'Abmelden',
  uploadFailed: 'Foto-Upload fehlgeschlagen – max. 15 MB, JPG/PNG/WebP/HEIC', requestFailed: 'Anfrage fehlgeschlagen ({status})',

  'login.invited': 'Du bist eingeladen', 'login.welcomeBack': 'Willkommen zurück', 'login.defaultTitle': 'Unsere Wunschliste',
  'login.intro': 'Such dir etwas von der Wunschliste aus – sobald du es wählst, kann es niemand sonst mehr nehmen.',
  'login.name': 'Dein Name', 'login.namePh': 'Vor- und Nachname', 'login.email': 'E-Mail', 'login.sending': 'Wird gesendet…', 'login.send': 'Code per E-Mail schicken',
  'login.codeLabel': '6-stelliger Code, gesendet an {email}', 'login.checking': 'Wird geprüft…', 'login.open': 'Wunschliste öffnen', 'login.otherEmail': 'Andere E-Mail verwenden',
  'login.footer': 'Kein Passwort nötig. Schau im Spam-Ordner nach, falls der Code nicht ankommt.',

  'home.yourLists': 'Deine Listen', 'home.noListsAdmin': 'Noch keine Listen – erstelle deine erste.', 'home.noListsGuest': 'Öffne den Einladungslink, den du erhalten hast, um eine Wunschliste zu sehen.',
  'home.manage': 'Verwalten', 'home.newList': '+ Neue Liste', 'home.listName': 'Name der Liste', 'home.listNamePh': 'Unser neues Zuhause', 'home.create': 'Liste erstellen',
  'type.housewarming': 'Neues Zuhause', 'type.birthday': 'Geburtstag', 'type.wedding': 'Hochzeit', 'type.baby': 'Baby', 'type.other': 'Anderes',

  'splash.skip': 'Überspringen', 'splash.surprise': 'Überraschung', 'splash.surpriseName': 'Überraschung, {name}', 'splash.defaultTitle': 'Unser neues Zuhause',
  'splash.defaultSub': 'Du bist eingeladen, mitzuhelfen, daraus ein Zuhause zu machen. Such dir etwas von der Liste aus oder schenk einen Gutschein.',
  'splash.r1': 'Geschenk auswählen', 'splash.r1s': 'Wähle etwas von der Liste. Es ist sofort für dich reserviert.',
  'splash.r2': 'Keine doppelten Geschenke', 'splash.r2s': 'Einmal gewählt, ist ein Artikel gesperrt – niemand sonst kauft dasselbe.',
  'splash.r3': 'Oder einen Gutschein schenken', 'splash.r3s': 'Lieber eine Geschenkkarte? Wähle einen Laden und sag kurz Bescheid.', 'splash.continue': 'Weiter',

  'wl.manage': 'Liste verwalten', 'wl.picked': '{claimed} von {total} gewählt', 'wl.yourPicks': 'Deine Auswahl: {n}', 'wl.all': 'Alle',
  'wl.summary': '{claimed} von {total} Geschenken gewählt', 'wl.ofMax': 'von {max}', 'wl.each': 'pro Stück', 'wl.yours': 'Deins', 'wl.myPicks': 'Meine Auswahl', 'wl.whose': 'Von {name}',
  'item.why': 'Darum wünschen wir es uns', 'item.within': 'innerhalb deiner CHF {max}', 'item.budgetAfter': 'Dein Budget nach dieser Auswahl', 'item.leftOf': 'Noch CHF {left} von {max}',
  'th.title': 'Danke, {name}!', 'th.body': 'Es gehört jetzt dir. Alle anderen sehen es als vergeben.', 'th.surprise': ' Wir erfahren erst am grossen Tag, dass du es warst.',
  'th.voucher': 'Wir haben deinen {store}-Gutschein über {amount} notiert. Das hilft genauso.', 'th.deliver': 'Liefern oder mitbringen an', 'th.copy': 'Kopieren', 'th.copied': 'Kopiert',
  'th.buyAt': 'Bei {store} kaufen ↗', 'th.yourGifts': 'Deine Geschenke für diese Liste', 'th.back': 'Zurück zur Liste', 'th.undo': 'Doch nicht? Rückgängig', 'th.another': 'Noch einen Gutschein schenken',
  'v.intro2': 'Für die grösseren Dinge, die wir selbst kaufen. Kauf den Gutschein auf der Website des Ladens und sag uns hier den Betrag.', 'v.open': '{store}-Geschenkkarten öffnen ↗',
  'v.howMuch2': 'Wie viel hast du geschenkt?', 'v.less': 'CHF 10 weniger', 'v.more': 'CHF 10 mehr', 'v.allLeft': '{n} · alles, was ich noch habe', 'v.yourBudget': 'Deine CHF {max} für diese Liste',
  'v.split': '{picked} gewählt + {voucher} Gutschein', 'v.card': 'Ein Satz für die Karte', 'v.gifted': 'Ich habe CHF {n} geschenkt',
  'login.pill': 'Du bist eingeladen', 'login.private': 'Die Liste bleibt privat für alle mit diesem Link.', 'login.brand': 'Wunschliste',
  'a.ownerView': 'Besitzeransicht', 'a.item': 'Artikel', 'a.giftsPicked': 'Geschenke gewählt', 'a.guestsJoined': 'Gäste dabei', 'a.chfVouchers': 'CHF Gutscheine',
  'a.surprise': 'Überraschungsmodus', 'a.surpriseOn': 'An: du siehst nicht, wer was gewählt hat', 'a.surpriseOff': 'Aus: du siehst, wer was gewählt hat',
  'a.open': 'Offen', 'a.pickedPill': 'Gewählt', 'a.voucherOnly': 'Nur Gutschein', 'a.aboveLimit': 'über dem Limit von CHF {max}', 'a.more': 'Weitere Einstellungen',
  'g.eyebrow': 'Eine Kleinigkeit für dich', 'g.defaultMsg': 'Wir freuen uns so, dass du dabei bist. Such dir aus, was dir gefällt.', 'g.open': 'Wunschliste öffnen',
  'g.invalid': 'Dieser Link ist nicht mehr gültig. Frag die Gastgeber nach einem neuen.', 'g.by': 'von {title}',
  'a.links': 'Persönliche Links', 'a.linksHint': 'Ein Link pro Gast. Wer ihn öffnet, ist als diese Person angemeldet, ganz ohne E-Mail oder Code.',
  'a.guestName': 'Name des Gastes', 'a.guestMsg': 'Persönliche Nachricht (erscheint mit dem Namen beim Öffnen)', 'a.guestMsgPh': 'Den bequemen Sessel haben wir für dich reserviert!',
  'a.createLink': 'Link erstellen', 'a.newLink': 'Neuer Link', 'a.revoke': 'Sperren', 'a.revoked': 'Gesperrt', 'a.opened': 'Geöffnet', 'a.notOpened': 'Noch nicht geöffnet',
  'a.shareGuest': 'Hallo {name}! Hier ist dein persönlicher Link zu unserer Wunschliste: {url}', 'a.noLinks': 'Noch keine persönlichen Links.',
  'lim.title': 'Das ist mehr als deine CHF {max}', 'lim.body': 'Dir bleiben noch CHF {left} für diese Liste. Wähle etwas bis CHF {left} oder beteilige dich mit einem Gutschein, damit niemand zu viel zahlt.',
  'lim.none': 'Du hast deine CHF {max} für diese Liste schon ausgeschöpft. Danke, das ist mehr als genug!', 'lim.voucher': 'Mit Gutschein beteiligen', 'lim.ok': 'Alles klar',
  'wl.budget': 'Du: CHF {spent} von {max}', 'wl.overLimit': 'über dem Limit von CHF {max}, nur Gutschein', 'wl.voucher': 'Gutschein',
  'item.overLimit': 'Das liegt über dem Limit von CHF {max} pro Gast, damit niemand zu viel zahlt. Du kannst dich stattdessen mit einem Gutschein beteiligen.', 'item.chipIn': 'Mit Gutschein beteiligen',
  'a.maxPerGuest': 'Maximum pro Gast in CHF (0 = kein Limit)', 'a.maxHint': 'Auswahl und Gutscheine pro Gast sind auf diesen Betrag begrenzt. Teurere Artikel können nur per Gutschein unterstützt werden.',
  'v.limit': 'Für dich noch bis CHF {left} (CHF {max} pro Gast, gewählte Artikel eingerechnet).',
  'wl.emptyMine': 'Du hast noch nichts ausgewählt.', 'wl.empty': 'Hier ist noch nichts.', 'wl.alreadyPicked': 'Schon vergeben',
  'wl.youPicked': 'Du hast {n} gewählt', 'wl.pickedByYou': 'Von dir gewählt', 'wl.left': '{remaining} von {qty} übrig',
  'wl.pick': 'Wählen', 'wl.taken': 'Vergeben', 'wl.undo': 'Rückgängig', 'wl.cantFind': 'Nichts Passendes gefunden?', 'wl.voucherInstead': 'Schenk stattdessen einen Gutschein',
  'wl.tabList': 'Wunschliste', 'wl.tabVouchers': 'Gutscheine', 'wl.tabMine': 'Meine Auswahl',

  'item.removed': 'Dieser Artikel wurde entfernt.', 'item.backToList': 'Zurück zur Liste', 'prio.1': 'Wäre schön', 'prio.2': 'Wünschen wir uns', 'prio.3': 'Top-Wunsch',
  'item.stillNeeded': '{remaining} von {qty} werden noch gebraucht', 'item.youBring': ' · du bringst {n}', 'item.note': 'Hinweis:', 'item.where': 'Wo es das gibt',
  'item.view': 'Produkt ansehen ↗', 'item.yours': 'Es gehört dir – danke!', 'item.othersSee': 'Andere sehen es jetzt als vergeben.', 'item.deliverTo': 'Lieferadresse:',
  'item.takenBtn': 'Schon von jemandem gewählt', 'item.howMany': 'Wie viele', 'item.fewer': 'Weniger', 'item.more': 'Mehr',
  'item.pickMore': 'Mehr nehmen', 'item.buy': 'Das schenke ich', 'item.undo': 'Auswahl zurücknehmen',

  'v.title': 'Gutscheine', 'v.intro': 'Nichts Passendes gefunden? Ein Gutschein von einem dieser Läden hilft genauso. Du kaufst ihn direkt auf der Website des Ladens.',
  'v.noStores': 'Noch keine Läden hinzugefügt.', 'v.buy': '{store}-Gutschein kaufen ↗', 'v.howMuch': 'Dann sag uns kurz – wie viel?', 'v.other': 'Anderer Betrag',
  'v.amount': 'Betrag in CHF', 'v.message': 'Nachricht (optional)', 'v.messagePh': 'Alles Gute im neuen Zuhause!', 'v.sent': 'Ich habe einen Gutschein geschenkt',
  'v.thanks': 'Danke, {name}!', 'v.noted': 'Wir haben deinen {store}-Gutschein über {amount} notiert.', 'v.another': 'Noch einen schenken',

  'a.ownerOnly': 'Nur wer die Liste besitzt, kann sie verwalten.', 'a.back': 'Zurück zur Liste', 'a.guestsVouchers': '{g} Gäste · {v} Gutscheine',
  'a.saved': 'Gespeichert', 'a.photoAdded': 'Foto hinzugefügt', 'a.invite': 'Einladungslink', 'a.copied': 'Kopiert', 'a.share': 'Teilen',
  'a.inviteHint': 'Schick den Link in die Familien-WhatsApp-Gruppe. Wer den Link hat, kann nach der Anmeldung mit seiner E-Mail beitreten.',
  'a.shareText': 'Hilf uns, unser neues Zuhause einzurichten – such dir etwas von unserer Wunschliste aus: {url}',
  'a.items': 'Artikel ({n})', 'a.addItem': '+ Artikel', 'a.pickedCount': '{c}/{q} gewählt', 'a.by': 'von {names}',
  'a.settings': 'Einstellungen', 'a.title': 'Titel', 'a.welcome': 'Begrüssungstext (Login & Startbildschirm)', 'a.welcomePh': 'Danke, dass ihr uns helft, aus der neuen Wohnung ein Zuhause zu machen.',
  'a.address': 'Lieferadresse (Gäste sehen sie nach der Auswahl)', 'a.showWho': 'Zeig mir, wer was gewählt hat', 'a.showWhoHint': 'Aus = Überraschungsmodus. Gäste sehen nie die Namen der anderen.',
  'a.saveSettings': 'Einstellungen speichern', 'a.splash': 'Fotos für den Startbildschirm', 'a.splashHint': 'Eure Gesichter für die Begrüssungsanimation – die ersten zwei werden gezeigt, quadratische Fotos wirken am besten.',
  'a.photoN': 'Foto {n}', 'a.removePhoto': 'Foto {n} entfernen', 'a.addPhoto': 'Foto hinzufügen', 'a.preview': 'Startbildschirm ansehen →',
  'a.stores': 'Läden für Gutscheine', 'a.remove': 'Entfernen', 'a.addStoreTitle': 'Weiteren Laden hinzufügen', 'a.storeName': 'Name des Ladens', 'a.storeUrl': 'Link zur Geschenkkarten-Seite (https://…)',
  'a.storeHint': 'Kurzer Hinweis, z.B. Garten & Pflanzen', 'a.addStore': 'Laden hinzufügen', 'a.vouchers': 'Erhaltene Gutscheine', 'a.none': 'Noch keine.', 'a.from': 'von {name}', 'a.guests': 'Gäste ({n})',
  'hint.furnitureHome': 'Möbel & Wohnen', 'hint.electronics': 'Elektronik & mehr', 'hint.furniture': 'Möbel', 'hint.furnitureDecor': 'Möbel & Deko', 'hint.department': 'Warenhaus', 'hint.household': 'Haushalt',

  'f.add': 'Artikel hinzufügen', 'f.edit': 'Artikel bearbeiten', 'f.notFound': 'Artikel nicht gefunden.', 'f.link': 'Produktlink', 'f.fetch': 'Laden',
  'f.linkHint': 'Link einfügen – wir übernehmen Foto, Name und Preis, wo der Shop es erlaubt.', 'f.pasteFirst': 'Füge zuerst einen Produktlink ein', 'f.byHand': 'Du kannst es trotzdem von Hand ausfüllen.',
  'f.photo': 'Foto', 'f.uploading': 'Wird hochgeladen…', 'f.changePhoto': 'Foto ändern', 'f.uploadPhoto': 'Foto hochladen oder aufnehmen', 'f.removePhoto': 'Foto entfernen',
  'f.name': 'Name', 'f.price': 'Ungefährer Preis', 'f.qty': 'Anzahl', 'f.decrease': 'Weniger', 'f.increase': 'Mehr',
  'f.room': 'Raum', 'f.otherRoom': 'Anderer Raum…', 'f.newRoom': 'Neuer Raumname', 'f.use': 'Übernehmen',
  'room.kitchen': 'Küche', 'room.living': 'Wohnzimmer', 'room.bedroom': 'Schlafzimmer', 'room.bathroom': 'Bad', 'room.entrance': 'Eingang', 'room.balcony': 'Balkon',
  'f.priority': 'Priorität', 'f.note': 'Hinweis für Gäste', 'f.notePh': 'Jede Farbe passt, am liebsten schwarz',
  'f.extraLink': 'Weiterer Shop-Link (https://…)', 'f.extraLinkLabel': 'Zusätzlicher Link {n}', 'f.removeLink': 'Link entfernen', 'f.addLink': '+ Weiteren Shop-Link',
  'f.delete': 'Artikel löschen', 'f.confirmDelete': 'Diesen Artikel löschen?', 'f.confirmDeletePicked': 'Jemand hat das schon gewählt. Trotzdem löschen?',
  'f.saving': 'Wird gespeichert…', 'f.save': 'Auf die Wunschliste',
};
const dict: Record<Lang, Record<string, string>> = { en, de };
