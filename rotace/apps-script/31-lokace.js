// ============================================================
// Hrubé lokace pro příjem (list LOKACE)
// ============================================================
// Dvě různé věci, které se jmenují „lokace", a je potřeba je nezaměnit:
//
//   PŘÍJEM      → hrubá lokace z listu LOKACE. Kam skladník zboží odložil,
//                 než ho obejde s vozíkem. Vybírá se z tlačítek, neskenuje se.
//   ZASKLADNĚNÍ → skutečný regál (H1-I-12-03). Skenuje se štítek a ověřuje
//                 se proti seznamu 208 kódů (viz 36-zaskladneni.js).
//
// List LOKACE patří WMS a má hlavičku:
//   Lokace | Aktivní | Strojů teď | Které stroje | Stav | Přepočítáno
//
// Rotace k ní přidala sedmý sloupec **Sklad**, aby měl každý sklad svoje
// místa. Přidává se NA KONEC, takže WMS, které čte sloupce 1 a 2, o něm
// neví a nic se mu nerozbije.
//
// Prázdný Sklad = lokace platí pro všechny sklady.

const LOKACE_SL = { KOD: 1, AKTIVNI: 2, SKLAD: 7 };

function lokaceList_() {
  const list = tabulka_().getSheetByName(LIST_LOKACE);
  if (!list) throw new Error('List ' + LIST_LOKACE + ' v tabulce není. Spusť nastavTabulku().');
  return list;
}

/**
 * Hrubé lokace pro jeden sklad.
 * Vypnuté (Aktivní = NE) se nenabízejí, stejně jako je nenabízí WMS.
 */
function lokaceProSklad_(sklad) {
  const list = lokaceList_();
  const posledni = list.getLastRow();
  if (posledni < 2) return [];

  const kdeSklad = String(sklad || '').toUpperCase().trim();
  const sirka = Math.max(LOKACE_SL.SKLAD, list.getLastColumn());
  const hodnoty = list.getRange(2, 1, posledni - 1, sirka).getValues();

  const seznam = [];

  hodnoty.forEach(radek => {
    const kod = String(radek[LOKACE_SL.KOD - 1] || '').toUpperCase().trim();
    if (!kod) return;

    const aktivni = String(radek[LOKACE_SL.AKTIVNI - 1] || '').toUpperCase().trim();
    // Prázdné = aktivní. Vypíná se až zapsáním NE / FALSE – stejně jako ve WMS.
    if (aktivni === 'NE' || aktivni === 'FALSE' || aktivni === 'N') return;

    const kdePatri = String(radek[LOKACE_SL.SKLAD - 1] || '').toUpperCase().trim();
    if (kdePatri && kdePatri !== kdeSklad) return;

    if (seznam.indexOf(kod) === -1) seznam.push(kod);
  });

  return seznam;
}

/** Hrubá lokace musí být z nabídky toho skladu – ručně vymyslet nejde. */
function overHrubouLokaci_(lokace, sklad) {
  const kod = String(lokace || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!kod) throw new Error('Vyber, kam jsi zboží odložil.');

  const nabidka = lokaceProSklad_(sklad);
  if (!nabidka.length) {
    throw new Error('Pro sklad ' + sklad + ' nejsou v listu ' + LIST_LOKACE +
      ' žádné lokace. Doplň je do tabulky.');
  }
  if (nabidka.indexOf(kod) === -1) {
    throw new Error('Lokace „' + kod + '" pro sklad ' + sklad + ' není v nabídce.');
  }
  return kod;
}

/**
 * Jednorázově: do listu LOKACE přidat sloupec Sklad.
 *
 * Řádky, které tam už jsou, patří CS2 Úžice – jedinému skladu, kde dosud
 * běželo WMS. Dostanou tedy S096. Ostatní sklady si Jana dopíše sama.
 */
function doplnSkladDoLokaci_() {
  const list = lokaceList_();

  if (list.getLastColumn() < LOKACE_SL.SKLAD) {
    list.getRange(1, LOKACE_SL.SKLAD).setValue('Sklad')
      .setFontWeight('bold').setBackground('#d9d9d9');
    list.setColumnWidth(LOKACE_SL.SKLAD, 90);
  }

  const posledni = list.getLastRow();
  if (posledni < 2) return 0;

  const bunky = list.getRange(2, LOKACE_SL.SKLAD, posledni - 1, 1);
  const hodnoty = bunky.getValues();
  let doplneno = 0;

  hodnoty.forEach(radek => {
    if (!String(radek[0] || '').trim()) { radek[0] = 'S096'; doplneno++; }
  });

  if (doplneno) bunky.setValues(hodnoty);
  return doplneno;
}

/** Co se na kterém skladu nabízí – rychlá kontrola do protokolu. */
function prehledLokaci() {
  const zpravy = [];
  Object.keys(SKLADY).forEach(kod => {
    const seznam = lokaceProSklad_(kod);
    zpravy.push(kod + ' (' + SKLADY[kod] + '): ' +
      (seznam.length ? seznam.join(', ') : '⚠ žádné lokace'));
  });

  Logger.log(zpravy.join('\n'));
  return zpravy.join('\n');
}
