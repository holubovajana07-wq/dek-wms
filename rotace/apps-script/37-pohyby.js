// ============================================================
// Historie pohybů rotace (list ROTACE_POHYBY)
// ============================================================
// Každý krok skladníka nechá řádek: příjem, zaskladnění, přeskladnění,
// závada, výdej. Zásoba ukazuje jen *stav teď* – kde co leží a jestli je to
// volné. Jakmile se stav přepíše, předchozí hodnota je pryč. Bez historie
// se pak nedá zjistit, kdo co kam dal a kdy, a při reklamaci nebo inventuře
// je to první otázka.
//
// ⚠ VLASTNÍ LIST, ne WMS `POHYBY`. Do toho zapisuje WMS a dva zapisovatelé
// nad jedním listem znamenají rozsypanou historii. Čte se odtud jen pro
// přehled – robot se podle něj nerozhoduje.

const POHYBY_HLAVICKA = [
  'Čas', 'Akce', 'Sklad', 'Klíč', 'ID stroje', 'Název', 'PP', 'Doklad',
  'Lokace z', 'Lokace na', 'Stav po akci', 'Kdo', 'Poznámka'
];

/**
 * Jeden řádek historie.
 *
 * Parametry jedním objektem – je jich moc a pořadí by se pletlo:
 *   { akce, sklad, klic, stroj, nazev, pp, doklad, lokaceZ, lokaceNa, stav, kdo, poznamka }
 *
 * Historie nesmí shodit práci skladníka: když zápis selže (zamčený list,
 * plná kvóta), chyba se zaloguje a jede se dál. Stroj naložený na autě je
 * důležitější než řádek v tabulce.
 */
function zapisPohyb_(udaje) {
  try {
    list_(LIST_POHYBY_ROTACE).appendRow([
      new Date(),
      udaje.akce || '',
      udaje.sklad || '',
      udaje.klic || '',
      udaje.stroj || '',
      udaje.nazev || '',
      udaje.pp || '',
      udaje.doklad || '',
      udaje.lokaceZ || '',
      udaje.lokaceNa || '',
      udaje.stav || '',
      udaje.kdo || '',
      udaje.poznamka || ''
    ]);
  } catch (err) {
    log_('ZÁPIS POHYBU', udaje.klic || '', 'CHYBA', err.message);
  }
}

/** Co se dnes na skladech dělo – rychlý přehled do protokolu. */
function prehledPohybu() {
  const list = tabulka_().getSheetByName(LIST_POHYBY_ROTACE);
  if (!list) return 'List ' + LIST_POHYBY_ROTACE + ' ještě neexistuje.';

  const posledni = list.getLastRow();
  if (posledni < 2) return 'Zatím žádné pohyby.';

  const od = Math.max(2, posledni - 500 + 1);
  const hodnoty = list.getRange(od, 1, posledni - od + 1, POHYBY_HLAVICKA.length).getValues();

  const dnes = new Date();
  const pocty = {};
  let dnesni = 0;

  hodnoty.forEach(radek => {
    const cas = radek[0];
    if (!(cas instanceof Date)) return;
    if (cas.toDateString() !== dnes.toDateString()) return;
    dnesni++;
    const akce = String(radek[1] || '—');
    pocty[akce] = (pocty[akce] || 0) + 1;
  });

  const zpravy = ['Pohybů celkem: ' + (posledni - 1) + ', dnes: ' + dnesni];
  Object.keys(pocty).sort().forEach(akce => zpravy.push('  ' + akce + ': ' + pocty[akce]));

  Logger.log(zpravy.join('\n'));
  return zpravy.join('\n');
}
