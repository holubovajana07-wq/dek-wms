// ============================================================
// Příjem na CS podle dokladu (PSP)
// ============================================================
// Skladník naskenuje stroj nebo doklad, aplikace z listu DATA vytáhne celý
// doklad se všemi položkami, skladník zadá lokaci a stroj přibude do
// ZASOBA_CS pod sklad, na který je přihlášený.
//
// Proč podle dokladu a ne jen podle QR stroje: v QR je pouhé ID stroje.
// Na dokladu je ke stroji i název položky a kód PP, takže se zásoba plní
// kompletní a nemusí se nic dopisovat ručně.
//
// ⚠ ZAPISUJEME JEN DO ZASOBA_CS. Časy příjmu a výdeje v listu DATA patří
// WMS – dva zapisovatelé nad jedním sloupcem by znamenaly dvojí příjem.
// Na CS1 Úžice a CS1 Prostějov, kde WMS neběží, zůstanou tyhle sloupce
// prázdné; zásobu rotace to nijak neomezuje.

/**
 * Sloupce listu DATA, které příjem potřebuje navíc proti DATA_SL.
 * Hledají se podle názvu v hlavičce, protože list DATA půjčovny se
 * s WMS listem `2026` nekryje sloupec po sloupci. Když se název nenajde,
 * použije se pozice z DATA_SL jako záloha.
 */
function sloupceDataPrijem_() {
  const list = tabulka_().getSheetByName('DATA');
  if (!list) return null;

  const sirka = list.getLastColumn();
  if (sirka < 1) return null;

  const hlavicka = list.getRange(1, 1, 1, sirka).getValues()[0]
    .map(h => String(h || '').trim().toLowerCase());

  // vrací 1-based pozici, nebo zálohu
  const najdi = (nazvy, zaloha) => {
    for (let i = 0; i < nazvy.length; i++) {
      const kde = hlavicka.indexOf(nazvy[i]);
      if (kde >= 0) return kde + 1;
    }
    return zaloha;
  };

  return {
    list: list,
    sirka: sirka,
    zKod: najdi(['z (kód)', 'z (kod)'], 2),
    zMisto: najdi(['z (místo)', 'z (misto)'], 3),
    doKod: najdi(['do (kód)', 'do (kod)'], DATA_SL.idVykladka),
    doMisto: najdi(['do (místo)', 'do (misto)'], DATA_SL.pobVykladka),
    psp: najdi(['číslo psp', 'cislo psp'], DATA_SL.cisloPsp),
    pp: najdi(['pp'], 0),
    stroj: najdi(['id stroje'], DATA_SL.idStroje),
    nazev: najdi(['název položky', 'nazev polozky'], DATA_SL.nazevPolozky),
    storno: najdi(['storno'], DATA_SL.storno)
  };
}

/**
 * Najde doklad podle naskenovaného kódu. Bere jak číslo PSP (celé i konec),
 * tak ID stroje – skladník tím pádem může skenovat, co má zrovna v ruce.
 */
function prijemNajdiDoklad_(kod) {
  const s = sloupceDataPrijem_();
  if (!s) throw new Error('List DATA v tabulce není.');

  const hledany = String(kod || '').toUpperCase().trim();
  if (!hledany) throw new Error('Chybí kód.');

  const posledni = s.list.getLastRow();
  if (posledni < 2) return null;

  const od = Math.max(2, posledni - OKNO_DATA + 1);
  const hodnoty = s.list.getRange(od, 1, posledni - od + 1, s.sirka).getValues();

  const hod = (radek, pozice) => (pozice > 0 ? String(radek[pozice - 1] || '').trim() : '');

  // 1) zkusíme doklad
  let cisloPsp = '';
  for (let i = hodnoty.length - 1; i >= 0 && !cisloPsp; i--) {
    const psp = hod(hodnoty[i], s.psp).toUpperCase();
    if (psp && (psp === hledany || psp.slice(-hledany.length) === hledany)) cisloPsp = psp;
  }

  // 2) jinak hledáme stroj a vezmeme jeho poslední doklad
  if (!cisloPsp) {
    for (let i = hodnoty.length - 1; i >= 0 && !cisloPsp; i--) {
      if (hod(hodnoty[i], s.stroj).toUpperCase() === hledany) {
        cisloPsp = hod(hodnoty[i], s.psp).toUpperCase();
      }
    }
  }

  if (!cisloPsp) return null;

  const zasoba = zasobaVse_();
  const doklad = { psp: cisloPsp, zKod: '', zMisto: '', doKod: '', doMisto: '', polozky: [] };

  hodnoty.forEach(radek => {
    if (hod(radek, s.psp).toUpperCase() !== cisloPsp) return;
    if (s.storno > 0 && radek[s.storno - 1] === true) return;

    if (!doklad.zKod) {
      doklad.zKod = hod(radek, s.zKod).toUpperCase();
      doklad.zMisto = hod(radek, s.zMisto);
      doklad.doKod = hod(radek, s.doKod).toUpperCase();
      doklad.doMisto = hod(radek, s.doMisto);
    }

    const stroj = hod(radek, s.stroj).toUpperCase();
    if (!stroj) return;   // příslušenství bez ID stroje se do zásoby nevede

    const vZasobe = zasoba.filter(z => z.stroj === stroj)[0];
    doklad.polozky.push({
      stroj: stroj,
      nazev: hod(radek, s.nazev),
      pp: hod(radek, s.pp).toUpperCase(),
      naSklade: !!(vZasobe && vZasobe.stav === ZASOBA_NA_SKLADE),
      lokace: vZasobe ? String(vZasobe.lokace || '') : ''
    });
  });

  return doklad.polozky.length ? doklad : null;
}

/**
 * Zapíše příjem jednoho stroje do zásoby.
 * Skupinu (PSK) dohledá z historie; když ji nezná, zapíše aspoň PP z dokladu,
 * aby šel stroj nabídnout jako náhrada podle PP.
 */
function prijemZapis_(psp, idStroje, lokace, kdo) {
  const stroj = String(idStroje || '').toUpperCase().trim();
  if (!stroj) throw new Error('Chybí ID stroje.');

  const doklad = prijemNajdiDoklad_(psp || stroj);
  if (!doklad) throw new Error('Doklad se v tabulce nenašel.');

  const polozka = doklad.polozky.filter(p => p.stroj === stroj)[0];
  if (!polozka) throw new Error('Stroj ' + stroj + ' na dokladu ' + doklad.psp + ' není.');

  const psk = dohledejPsk_(stroj, polozka.nazev);
  const kdeLokace = String(lokace || '').toUpperCase().trim();

  zasobaPrijem_(stroj, psk, polozka.nazev, kdo.sklad, kdeLokace, polozka.pp);

  log_('PŘÍJEM NA ČTEČCE', stroj, 'OK',
    doklad.psp + ', ' + kdo.sklad + (kdeLokace ? ', lokace ' + kdeLokace : '') +
    (psk ? ', ' + psk : ', bez PSK (PP ' + (polozka.pp || '—') + ')') +
    ', přijal ' + kdo.jmeno);

  return {
    psp: doklad.psp,
    stroj: stroj,
    nazev: polozka.nazev,
    lokace: kdeLokace,
    zbyva: doklad.polozky.filter(p => p.stroj !== stroj && !p.naSklade).length
  };
}
