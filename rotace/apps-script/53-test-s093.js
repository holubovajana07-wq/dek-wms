// ============================================================
// Zkušební scénář: jeden stroj na S093 od požadavku po naložení
// ============================================================
// Pouští se RUČNĚ z editoru. Připraví všechno, co test potřebuje,
// a vypíše, co se má naskenovat.
//
// Proč zrovna pila rozbrušovací PSK0415:
//   • na S093 jsou dva kusy (5DA1 a 87MY) → jde vyzkoušet i náhrada
//     ze skupiny, když se první kus nenajde
//   • má sadu: kufr přepravní (jede vždy, předzaškrtnutý) a sedm
//     různých DIA kotoučů (vybírá skladník) → vyzkouší se odklikávání
//   • PSK0415 ≠ PP00322, takže se ověří i převodník PSK ↔ PP
//
// ⚠ Lokace P1-A-03 je VYMYŠLENÁ, stejně jako celý seznam lokací pro
// Prostějov (viz 36-zaskladneni.js). Pro zkoušku stačí, pro provoz ne.

const TEST_STROJ = '5DA1';
const TEST_NAHRADA = '87MY';
const TEST_SKLAD = 'S093';
const TEST_LOKACE = 'P1-A-03';
// P810 schválně: 17. 12. na ni ze S093 opravdu jede rezervace (13:00),
// takže se při zkoušce ukáže i zápis poznámky do TSC.
const TEST_POBOCKA = 'P810';

/** Kam má robot poslat odpověď na zkušební požadavek. */
const TEST_ODPOVED = 'jana.prochazkova@dek-cz.com';

/**
 * Postaví výchozí stav: stroj leží zaskladněný na konkrétní lokaci,
 * druhý kus je taky k dispozici jako možná náhrada.
 *
 * Spustit PŘED odesláním zkušebního požadavku na help.
 */
function pripravTestS093() {
  const zpravy = [];

  // 1) hrubé lokace pro S093 – bez nich by nešel dokončit příjem
  const listLokaci = tabulka_().getSheetByName(LIST_LOKACE);
  if (!listLokaci) {
    zpravy.push('❌ List ' + LIST_LOKACE + ' v tabulce není – spusť nastavTabulku().');
  } else {
    const pridano = pridejHrubeLokace_(listLokaci, TEST_SKLAD,
      ['PŘÍJEM RAMPA', 'HALA A', 'VENKOVNÍ PLOCHA']);
    zpravy.push('Hrubé lokace pro ' + TEST_SKLAD + ': přidáno ' + pridano +
      ' (co tam bylo, zůstalo).');
  }

  // 2) oba kusy postavit na regál a uvolnit
  [TEST_STROJ, TEST_NAHRADA].forEach((stroj, poradi) => {
    const vZasobe = zasobaNajdiStroj_(stroj);
    if (!vZasobe) {
      zpravy.push('❌ Stroj ' + stroj + ' není v zásobě – spusť naplnZasobuZeSoupisu().');
      return;
    }

    const lokace = poradi === 0 ? TEST_LOKACE : 'P1-A-04';
    const list = list_(LIST_ZASOBA);
    list.getRange(vZasobe.radek, ZS.SKLAD).setValue(TEST_SKLAD);
    list.getRange(vZasobe.radek, ZS.LOKACE).setValue(lokace);
    list.getRange(vZasobe.radek, ZS.STAV).setValue(ZASOBA_NA_SKLADE);
    list.getRange(vZasobe.radek, ZS.POZADAVEK).setValue('');
    list.getRange(vZasobe.radek, ZS.POHYB).setValue(new Date());
    obarviZasobu_(list, vZasobe.radek, ZASOBA_NA_SKLADE);

    zapisPohyb_({
      akce: 'ZASKLADNĚNÍ', sklad: TEST_SKLAD, klic: vZasobe.klic, stroj: stroj,
      nazev: vZasobe.nazev, pp: vZasobe.pp, lokaceNa: lokace,
      stav: ZASOBA_NA_SKLADE, kdo: 'příprava testu',
      poznamka: 'zkušební scénář'
    });

    zpravy.push('Stroj ' + stroj + ' (' + vZasobe.nazev + ') → ' +
      TEST_SKLAD + ' / ' + lokace + ', na skladě.');
  });

  // 3) co si skladník odklikne při výdeji
  const sada = sadyKeStroji_('PSK0415', 'PP00322');
  zpravy.push('Sada ke stroji: ' + sada.length + ' položek (' +
    sada.filter(s => s.vzdy).length + ' předzaškrtnutých).');
  sada.forEach(s => zpravy.push('   ' + (s.vzdy ? '[x] ' : '[ ] ') +
    s.nazev + (s.pp ? ' · ' + s.pp : '') + ' · ' + s.typ));

  zpravy.push('');
  zpravy.push('--- CO NASKENOVAT NA ČTEČCE ---');
  zpravy.push('stroj:   ' + TEST_STROJ);
  zpravy.push('lokace:  ' + TEST_LOKACE);
  zpravy.push('náhrada: ' + TEST_NAHRADA + ' (na P1-A-04)');
  zpravy.push('Štítky k vytištění: test-stitek.html');

  const text = zpravy.join('\n');
  log_('PŘÍPRAVA TESTU', TEST_STROJ, 'OK', TEST_SKLAD + ' / ' + TEST_LOKACE);
  Logger.log(text);
  return text;
}

/**
 * Rozmístí VŠECHNY prostějovské stroje po regálech, aby se dalo
 * testovat na kterémkoli z nich a nezasekl se na „nezaskladněno".
 *
 * Úžice (S096) se schválně NECHÁVAJÍ k zaskladnění – na nich se zkouší
 * příjem a zaskladnění, takže musí zůstat ležet nezaskladněné.
 *
 * Lokace jsou vymyšlené (viz 36-zaskladneni.js). Rozdají se po pořadě,
 * ať je zásoba rozprostřená a nestojí všechno v jednom regálu.
 */
function rozmistiS093() {
  return sZamkem_(() => {
    const list = list_(LIST_ZASOBA);
    const posledni = list.getLastRow();
    if (posledni < 2) return 'Zásoba je prázdná – spusť naplnZasobuZeSoupisu().';

    const lokace = seznamLokaci_(TEST_SKLAD);
    if (!lokace.length) return 'Pro ' + TEST_SKLAD + ' nejsou žádné lokace.';

    const hodnoty = list.getRange(2, 1, posledni - 1, ZS_POCET).getValues();
    let rozmisteno = 0, nechano = 0;

    hodnoty.forEach((radek, index) => {
      const sklad = String(radek[ZS.SKLAD - 1] || '').toUpperCase().trim();
      if (sklad !== TEST_SKLAD) { nechano++; return; }

      const kam = lokace[rozmisteno % lokace.length];
      const cislo = index + 2;

      list.getRange(cislo, ZS.LOKACE).setValue(kam);
      list.getRange(cislo, ZS.STAV).setValue(ZASOBA_NA_SKLADE);
      list.getRange(cislo, ZS.POZADAVEK).setValue('');
      list.getRange(cislo, ZS.POHYB).setValue(new Date());
      obarviZasobu_(list, cislo, ZASOBA_NA_SKLADE);

      zapisPohyb_({
        akce: 'ZASKLADNĚNÍ', sklad: sklad, klic: radek[ZS.KLIC - 1],
        stroj: radek[ZS.STROJ - 1], nazev: radek[ZS.NAZEV - 1],
        pp: radek[ZS.PP - 1], lokaceNa: kam, stav: ZASOBA_NA_SKLADE,
        kdo: 'příprava testu', poznamka: 'hromadné rozmístění S093'
      });

      rozmisteno++;
    });

    const text = 'Rozmístěno na ' + TEST_SKLAD + ': ' + rozmisteno + ' kusů po ' +
      lokace.length + ' lokacích.\n' +
      'Ostatní sklady ponechány, jak byly: ' + nechano + ' řádků ' +
      '(S096 zůstává k zaskladnění).';
    log_('PŘÍPRAVA TESTU', TEST_SKLAD, 'OK', 'rozmístěno ' + rozmisteno);
    Logger.log(text);
    return text;
  });
}

/**
 * Připraví JEDEN konkrétní zkušební případ z Prostějova.
 *
 * Nevymýšlí si nic: vybere stroj, který na S093 opravdu leží na regále,
 * a pobočku, na kterou ze S093 opravdu jede rezervace. Díky tomu projde
 * i zápis poznámky do TSC – jinak by požadavek jen čekal na rezervaci.
 *
 * Vrátí hotový text požadavku k vložení do e-mailu na help.
 */
function pripravPripadS093() {
  const zpravy = [];
  const dnes = new Date();

  // 1) stroj, který leží na regále a není zamluvený
  const volne = zasobaVse_().filter(s =>
    s.sklad === TEST_SKLAD && s.stroj && s.stav === ZASOBA_NA_SKLADE && !s.pozadavek);

  if (!volne.length) {
    return 'Na ' + TEST_SKLAD + ' není žádný volný zaskladněný stroj. ' +
      'Spusť rozmistiS093().';
  }

  // Přednost má stroj, ke kterému je v katalogu sada – ať je co odklikávat.
  const sSadou = volne.filter(s => sadyKeStroji_(s.psk, s.pp).length);
  const vybrany = sSadou.length ? sSadou[0] : volne[0];
  const sada = sadyKeStroji_(vybrany.psk, vybrany.pp);

  // 2) pobočka, na kterou ze S093 dnes opravdu jede auto
  let pobocka = '', rezervace = '';
  try {
    const mapaRamp = tscSkladRampy_();
    const dneska = tscRezervaceDne_(dnes).filter(r =>
      tscSkladRezervace_(r, mapaRamp) === TEST_SKLAD);

    for (let i = 0; i < dneska.length && !pobocka; i += 15) {
      const davka = dneska.slice(i, i + 15);
      const filtr = davka.map(r => 'ReservationId eq ' + r.Id).join(' or ');
      const dodavky = tscGet_('/ReservationDelivery?$filter=' +
        encodeURIComponent(filtr)).value || [];

      dodavky.forEach(d => {
        if (pobocka) return;
        const kody = String(d.OrderNumber || '').toUpperCase().split(/[^A-Z0-9]+/);
        const kod = kody.filter(k => /^P\d{3}$/.test(k))[0];
        if (!kod) return;
        pobocka = kod;
        const r = davka.filter(x => x.Id === d.ReservationId)[0];
        rezervace = r ? (r.Id + ', ' + Utilities.formatDate(new Date(r.Start),
          Session.getScriptTimeZone(), 'HH:mm')) : '';
      });
    }
  } catch (err) {
    zpravy.push('⚠ TSC se nepodařilo zeptat: ' + err.message);
  }

  if (!pobocka) {
    pobocka = TEST_POBOCKA;
    zpravy.push('⚠ Ze ' + TEST_SKLAD + ' dnes žádná rezervace nenalezena, ' +
      'beru ' + pobocka + '. Poznámka do TSC zůstane na „čeká na rezervaci".');
  } else {
    zpravy.push('Pobočka ' + pobocka + ' – dnes na ni ze ' + TEST_SKLAD +
      ' jede rezervace (' + rezervace + ').');
  }

  const id = 'EXR-26-T' + Utilities.formatDate(dnes, Session.getScriptTimeZone(), 'MMddHHmm');
  const nakladka = Utilities.formatDate(dnes, Session.getScriptTimeZone(), 'yyyy-MM-dd') +
    ' 13:00';

  zpravy.push('');
  zpravy.push('--- CO NASKENOVAT NA ČTEČCE ---');
  zpravy.push('stroj:  ' + vybrany.stroj);
  zpravy.push('lokace: ' + vybrany.lokace);
  zpravy.push('sada:   ' + sada.length + ' položek (' +
    sada.filter(s => s.vzdy).length + ' předzaškrtnutých)');
  sada.forEach(s => zpravy.push('   ' + (s.vzdy ? '[x] ' : '[ ] ') +
    s.nazev + (s.pp ? ' · ' + s.pp : '')));

  zpravy.push('');
  zpravy.push('--- PŘEDMĚT E-MAILU ---');
  zpravy.push('ROTACE ' + id);
  zpravy.push('');
  zpravy.push('--- TĚLO E-MAILU (zkopíruj celé) ---');
  zpravy.push('### POZADAVEK ROTACE');
  zpravy.push('ID pozadavku: ' + id);
  zpravy.push('Akce: NOVY');
  zpravy.push('Sklad: ' + TEST_SKLAD);
  zpravy.push('Pobocka: ' + pobocka);
  zpravy.push('ID stroje: ' + vybrany.stroj);
  zpravy.push('PSK: ' + (vybrany.psk || vybrany.pp));
  zpravy.push('Nazev: ' + vybrany.nazev);
  zpravy.push('Nakladka: ' + nakladka);
  zpravy.push('Odpoved na: ' + TEST_ODPOVED);
  zpravy.push('Rezim: TEST (jen pro zkušební testování)');

  const text = zpravy.join('\n');
  log_('PŘÍPRAVA PŘÍPADU', id, 'OK', vybrany.stroj + ' / ' + vybrany.lokace + ' → ' + pobocka);
  Logger.log(text);
  return text;
}

/** Doplní do listu LOKACE hrubé lokace daného skladu, pokud tam nejsou. */
function pridejHrubeLokace_(list, sklad, kody) {
  const posledni = list.getLastRow();
  const sirka = Math.max(list.getLastColumn(), LOKACE_SL.SKLAD);

  const stavajici = {};
  if (posledni >= 2) {
    list.getRange(2, 1, posledni - 1, sirka).getValues().forEach(r => {
      const kod = String(r[LOKACE_SL.KOD - 1] || '').toUpperCase().trim();
      const kdeSklad = String(r[LOKACE_SL.SKLAD - 1] || '').toUpperCase().trim();
      if (kod) stavajici[kdeSklad + '|' + kod] = true;
    });
  }

  let pridano = 0;
  kody.forEach(kod => {
    const klic = String(sklad).toUpperCase() + '|' + kod.toUpperCase();
    if (stavajici[klic]) return;

    const radek = new Array(sirka).fill('');
    radek[LOKACE_SL.KOD - 1] = kod;
    radek[LOKACE_SL.AKTIVNI - 1] = true;
    radek[LOKACE_SL.SKLAD - 1] = String(sklad).toUpperCase();
    list.appendRow(radek);
    pridano++;
  });

  return pridano;
}

/** Úklid po testu: oba kusy zpátky tam, kde byly po naplnění zásoby. */
function uklidTestS093() {
  const zpravy = [];

  [TEST_STROJ, TEST_NAHRADA].forEach(stroj => {
    const vZasobe = zasobaNajdiStroj_(stroj);
    if (!vZasobe) { zpravy.push('Stroj ' + stroj + ' v zásobě není.'); return; }

    const list = list_(LIST_ZASOBA);
    list.getRange(vZasobe.radek, ZS.LOKACE).setValue(LOKACE_NEZASKLADNENO);
    list.getRange(vZasobe.radek, ZS.STAV).setValue(ZASOBA_PRIJATO);
    list.getRange(vZasobe.radek, ZS.POZADAVEK).setValue('');
    obarviZasobu_(list, vZasobe.radek, ZASOBA_PRIJATO);
    zpravy.push('Stroj ' + stroj + ' vrácen na „nezaskladněno".');
  });

  const text = zpravy.join('\n');
  Logger.log(text);
  return text;
}
