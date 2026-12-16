// ============================================================
// Příjem na CS podle dokladu (PSP)
// ============================================================
// Skladník naskenuje stroj nebo doklad, aplikace z listu DATA vytáhne celý
// doklad se všemi položkami a on je jednu po druhé přijme. U každé vybere
// **hrubou lokaci** z listu LOKACE – kam zboží odložil, než ho obejde
// s vozíkem. Skutečný regál se skenuje až v kroku Zaskladnění.
//
// Proč podle dokladu a ne jen podle QR stroje: v QR je pouhé ID stroje.
// Na dokladu je ke stroji i název položky a kód PP, takže se zásoba plní
// kompletní a nemusí se nic dopisovat ručně.
//
// ⚠ DO ZÁSOBY PATŘÍ JEN DOKLAD S VYKLÁDKOU NA CS (S09x). Stroj, co jede
// z pobočky na pobočku přes CS, jen projíždí – ten se odbavuje ve WMS
// a do zásoby nepatří. Tohle je jediné místo, kde se to rozhoduje.
//
// ⚠ ZAPISUJEME JEN DO ZASOBA_CS a ZAVADY. Časy příjmu a výdeje v listu DATA
// patří WMS – dva zapisovatelé nad jedním sloupcem = dvojí příjem.

/**
 * Sloupce listu DATA, které příjem potřebuje navíc proti DATA_SL.
 * Hledají se podle názvu v hlavičce, protože list DATA půjčovny se
 * s WMS listem `2026` nekryje sloupec po sloupci. Když se název nenajde,
 * použije se pozice z DATA_SL jako záloha.
 */
// ------------------------------------------------------------
// Čtení listu DATA – jednou za požadavek, ne pokaždé znovu
// ------------------------------------------------------------
// DATA je největší list v tabulce: 2 500 řádků × ~31 sloupců = 77 tisíc
// buněk na jedno čtení. Jeden příjem si ho vyžádal dvakrát (hledání
// dokladu a pak znovu při zápisu položky), dopříjem v inventuře třikrát.
// Skladník u rampy to čeká ve vteřinách.
//
// Apps Script spustí na každý požadavek vlastní kopii skriptu, takže
// proměnná žije přesně jeden požadavek – přesně tak dlouho, jak chceme.
// Jakmile do DATA sami zapíšeme, mezipaměť zahodíme.

let _dataMezipamet = null;

function dataZapomen_() {
  _dataMezipamet = null;
}

/**
 * Posledních OKNO_DATA řádků listu DATA i s popisem sloupců.
 * Vrací `null`, když list v tabulce není.
 */
function dataHodnoty_() {
  if (_dataMezipamet) return _dataMezipamet;

  const s = sloupceDataPrijem_();
  if (!s) return null;

  const posledni = s.list.getLastRow();
  if (posledni < 2) {
    _dataMezipamet = { s: s, od: 2, hodnoty: [] };
    return _dataMezipamet;
  }

  const od = Math.max(2, posledni - OKNO_DATA + 1);
  _dataMezipamet = {
    s: s,
    od: od,
    hodnoty: s.list.getRange(od, 1, posledni - od + 1, s.sirka).getValues()
  };

  return _dataMezipamet;
}

let _sloupceDataMezipamet = null;

function sloupceDataPrijem_() {
  if (_sloupceDataMezipamet !== null) return _sloupceDataMezipamet;
  _sloupceDataMezipamet = sloupceDataPrijemCti_();
  return _sloupceDataMezipamet;
}

function sloupceDataPrijemCti_() {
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

/** Míří doklad na centrální sklad, nebo jen projíždí na pobočku? */
function miriNaCS_(doKod) {
  return KODY_SKLADU_CS.indexOf(String(doKod || '').toUpperCase().trim()) !== -1;
}

/** Příslušenství nemá ID stroje, a přesto se zaskladňuje – klíč mu dá doklad. */
function klicPolozky_(psp, idStroje, poradi) {
  const stroj = String(idStroje || '').toUpperCase().trim();
  return stroj ? stroj : String(psp).toUpperCase() + '#' + poradi;
}

/**
 * Najde doklad podle naskenovaného kódu. Bere jak číslo PSP (celé i konec),
 * tak ID stroje – skladník tím pádem může skenovat, co má zrovna v ruce.
 */
function prijemNajdiDoklad_(kod) {
  const data = dataHodnoty_();
  if (!data) throw new Error('List DATA v tabulce není.');

  const s = data.s;
  const hodnoty = data.hodnoty;

  const hledany = String(kod || '').toUpperCase().trim();
  if (!hledany) throw new Error('Chybí kód.');
  if (!hodnoty.length) return null;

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
  let poradi = 0;

  hodnoty.forEach(radek => {
    if (hod(radek, s.psp).toUpperCase() !== cisloPsp) return;
    if (s.storno > 0 && radek[s.storno - 1] === true) return;

    poradi++;

    if (!doklad.zKod) {
      doklad.zKod = hod(radek, s.zKod).toUpperCase();
      doklad.zMisto = hod(radek, s.zMisto);
      doklad.doKod = hod(radek, s.doKod).toUpperCase();
      doklad.doMisto = hod(radek, s.doMisto);
    }

    const stroj = hod(radek, s.stroj).toUpperCase();
    const klic = klicPolozky_(cisloPsp, stroj, poradi);
    const vZasobe = zasoba.filter(z => z.klic === klic)[0];

    doklad.polozky.push({
      poradi: poradi,
      klic: klic,
      stroj: stroj,
      nazev: hod(radek, s.nazev),
      pp: hod(radek, s.pp).toUpperCase(),
      prijato: !!vZasobe,
      stav: vZasobe ? vZasobe.stav : '',
      lokace: vZasobe ? vZasobe.lokace : ''
    });
  });

  doklad.naCS = miriNaCS_(doklad.doKod);

  return doklad.polozky.length ? doklad : null;
}

/** Jedna položka dokladu podle klíče – společný začátek příjmu i závady. */
function prijemPolozka_(psp, klic) {
  const doklad = prijemNajdiDoklad_(psp);
  if (!doklad) throw new Error('Doklad ' + psp + ' se v tabulce nenašel.');

  const hledany = String(klic || '').toUpperCase().trim();
  const polozka = doklad.polozky.filter(p => p.klic === hledany)[0];
  if (!polozka) throw new Error('Položka ' + hledany + ' na dokladu ' + doklad.psp + ' není.');

  if (!doklad.naCS) {
    throw new Error('Doklad ' + doklad.psp + ' míří na ' + (doklad.doKod || '—') +
      ', ne na centrální sklad. Takový převoz odbavuje WMS, do zásoby nepatří.');
  }

  return { doklad: doklad, polozka: polozka };
}

/**
 * Zapíše příjem jedné položky do zásoby s hrubou lokací z listu LOKACE.
 *
 * Položka dostane stav „přijato": je na CS, ale dokud nemá regál, k výdeji
 * se nenabízí – nikdo by ji ve skladu nenašel.
 *
 * Skupinu (PSK) dohledá z historie; když ji nezná, zapíše aspoň PP z dokladu,
 * aby šel stroj nabídnout jako náhrada podle PP.
 */
function prijemZapis_(psp, klic, lokace, kdo) {
  const { doklad, polozka } = prijemPolozka_(psp, klic);
  const kam = overHrubouLokaci_(lokace, kdo.sklad);

  const psk = polozka.stroj ? dohledejPsk_(polozka.stroj, polozka.nazev) : '';

  zasobaPrijem_({
    klic: polozka.klic,
    stroj: polozka.stroj,
    psk: psk,
    nazev: polozka.nazev,
    sklad: kdo.sklad,
    lokace: kam,
    stav: ZASOBA_PRIJATO,
    pp: polozka.pp,
    doklad: doklad.psp
  });

  zapisPohyb_({
    akce: 'PŘÍJEM', sklad: kdo.sklad, klic: polozka.klic, stroj: polozka.stroj,
    nazev: polozka.nazev, pp: polozka.pp, doklad: doklad.psp,
    lokaceNa: kam, stav: ZASOBA_PRIJATO, kdo: kdo.jmeno,
    poznamka: 'z ' + (doklad.zKod || '—') + (polozka.stroj ? '' : ', příslušenství')
  });

  log_('PŘÍJEM NA ČTEČCE', polozka.klic, 'OK',
    doklad.psp + ', ' + kdo.sklad + ', ' + kam + ', čeká na zaskladnění' +
    (polozka.stroj ? '' : ' (příslušenství)') +
    ', přijal ' + kdo.jmeno);

  return {
    psp: doklad.psp,
    klic: polozka.klic,
    stroj: polozka.stroj,
    nazev: polozka.nazev,
    lokace: kam,
    zbyva: doklad.polozky.filter(p => p.klic !== polozka.klic && !p.prijato).length
  };
}

/**
 * Závada: stroj přijel poškozený a uskladnit ho nelze.
 *
 * Do zásoby se zapíše stejně jako každý jiný příjem na CS – aby o něm byl
 * záznam v evidenci – jen ve stavu „poškozeno", takže se k výdeji nikdy
 * nenabídne. Zároveň přibude řádek do listu ZAVADY a odejde e-mail.
 */
function prijemZavada_(psp, klic, lokace, popis, kdo) {
  const { doklad, polozka } = prijemPolozka_(psp, klic);
  // Poškozený stroj taky někde fyzicky leží – bez lokace by ho nikdo nenašel,
  // až se pro něj pojede. Uskladnit se nedá, odložit ano.
  const kam = overHrubouLokaci_(lokace, kdo.sklad);

  const psk = polozka.stroj ? dohledejPsk_(polozka.stroj, polozka.nazev) : '';
  const text = String(popis || '').trim();

  zasobaPrijem_({
    klic: polozka.klic,
    stroj: polozka.stroj,
    psk: psk,
    nazev: polozka.nazev,
    sklad: kdo.sklad,
    lokace: kam,
    pp: polozka.pp,
    doklad: doklad.psp,
    poznamka: text ? 'poškozeno – ' + text : 'poškozeno',
    stav: ZASOBA_POSKOZENO
  });

  const prijato = new Date();
  zapisZavadu_(doklad, polozka, text, kdo, prijato);
  const email = posliZavadu_(doklad, polozka, text, kdo, prijato);

  zapisPohyb_({
    akce: 'ZÁVADA', sklad: kdo.sklad, klic: polozka.klic, stroj: polozka.stroj,
    nazev: polozka.nazev, pp: polozka.pp, doklad: doklad.psp,
    lokaceNa: kam, stav: ZASOBA_POSKOZENO, kdo: kdo.jmeno,
    poznamka: text || 'bez popisu'
  });

  log_('ZÁVADA', polozka.klic, 'OK',
    doklad.psp + ', ' + kdo.sklad + ', nahlásil ' + kdo.jmeno +
    (text ? ', ' + text : '') + ' | e-mail: ' + email);

  return { psp: doklad.psp, klic: polozka.klic, stroj: polozka.stroj, email: email };
}

const ZAVADY_HLAVICKA = [
  'Čas', 'Sklad', 'Doklad', 'Z (kód)', 'Z (místo)', 'Do (kód)',
  'ID stroje', 'PP', 'Název položky', 'Popis závady', 'Nahlásil', 'E-mail'
];

function zapisZavadu_(doklad, polozka, popis, kdo, prijato) {
  const list = list_(LIST_ZAVADY);
  list.appendRow([
    prijato, kdo.sklad, doklad.psp, doklad.zKod, doklad.zMisto, doklad.doKod,
    polozka.stroj, polozka.pp, polozka.nazev, popis || '', kdo.jmeno, ''
  ]);
  return list.getLastRow();
}

/**
 * E-mail o závadě.
 *
 * Adresa je ve vlastnosti skriptu `EMAIL_ZAVADY` (klidně víc adres oddělených
 * čárkou); není-li nastavená, použije se `EMAIL_PSP`. Do veřejného repozitáře
 * osobní adresy nepatří. Bez obou se jen zapíše do logu.
 */
function posliZavadu_(doklad, polozka, popis, kdo, prijato) {
  const komu = vlastnost_('EMAIL_ZAVADY') || vlastnost_('EMAIL_PSP');
  const list = list_(LIST_ZAVADY);
  const radek = list.getLastRow();

  if (!komu) {
    list.getRange(radek, ZAVADY_HLAVICKA.indexOf('E-mail') + 1)
      .setValue('nenastavena adresa');
    return 'PŘESKOČENO – není nastavená vlastnost EMAIL_ZAVADY';
  }

  const predmet = 'Rotace: poškozený stroj na ' + kdo.sklad +
    ' – ' + (polozka.stroj || polozka.nazev) + ', doklad ' + doklad.psp;

  const telo = [
    'Na centrální sklad přijel poškozený stroj. Uskladnit ho nelze,',
    'k výdeji se nenabídne. V evidenci je vedený jako poškozený.',
    '',
    'Sklad:            ' + kdo.sklad,
    'Doklad:           ' + doklad.psp,
    'Odkud jede:       ' + (doklad.zKod || '—') + (doklad.zMisto ? ' · ' + doklad.zMisto : ''),
    'Kam měl jet:      ' + (doklad.doKod || '—') + (doklad.doMisto ? ' · ' + doklad.doMisto : ''),
    'ID stroje:        ' + (polozka.stroj || '— (příslušenství)'),
    'Položka:          ' + (polozka.nazev || polozka.pp || '—'),
    'Kód položky:      ' + (polozka.pp || '—'),
    'Přijato na CS:    ' + formatDatumCas_(prijato),
    'Nahlásil:         ' + kdo.jmeno,
    '',
    'Popis závady:     ' + (popis || 'neuveden'),
    '',
    'Všechny závady jsou v tabulce v listu ' + LIST_ZAVADY + '.'
  ].join('\n');

  try {
    MailApp.sendEmail({ to: komu, subject: predmet, body: telo });
    list.getRange(radek, ZAVADY_HLAVICKA.indexOf('E-mail') + 1).setValue(komu);
    return komu;
  } catch (err) {
    list.getRange(radek, ZAVADY_HLAVICKA.indexOf('E-mail') + 1)
      .setValue('CHYBA: ' + err.message);
    return 'CHYBA: ' + err.message;
  }
}
