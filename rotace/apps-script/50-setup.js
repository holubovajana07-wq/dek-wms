// ============================================================
// Jednorázové nastavení cvičné tabulky + spoušť + testovací data.
// Spouští se RUČNĚ z editoru, v tomhle pořadí:
//   1) nastavTabulku()     – založí listy
//   2) naplnZkusebniZasobu() – vymyšlené stroje na CS (JEN pro zkoušku!)
//   3) nastavSpoust()      – robot začne číst help po 2 minutách
// ============================================================

function nastavTabulku() {
  const ss = tabulka_();

  const hlavickaRotace = [
    'ID požadavku', 'Ticket', 'Přijato', 'Sklad', 'Pobočka',
    'ID stroje požadované', 'PSK', 'Název položky', 'Nakládka plán', 'Stav',
    'ID stroje skutečné', 'Lokace', 'WMS výdej', 'PSP', 'Uzavřeno',
    'Poznámka', 'Režim', 'Odpověď na', 'Přichystáno na', 'Vyskladněno', 'TSC'
  ];
  const listRotace = zalozList_(ss, LIST_ROTACE, hlavickaRotace);

  // Sloupce, které přibyly později, doplnit i do listu, který už existuje.
  if (listRotace.getLastColumn() < hlavickaRotace.length) {
    const od = listRotace.getLastColumn() + 1;
    const chybi = hlavickaRotace.slice(od - 1);
    listRotace.getRange(1, od, 1, chybi.length).setValues([chybi])
      .setFontWeight('bold').setBackground('#d9d9d9');
    Logger.log('Doplněny sloupce: ' + chybi.join(', '));
  }

  const hlavickaZasoby = [
    'ID stroje', 'PSK', 'Název', 'Sklad', 'Lokace', 'Stav', 'Poslední pohyb',
    'PP', 'Doklad', 'Poznámka', 'Klíč', 'Pro požadavek'
  ];
  const listZasoby = zalozList_(ss, LIST_ZASOBA, hlavickaZasoby);

  // PP přibylo s příjmem podle dokladu – doplnit i do listu, který už existuje.
  if (listZasoby.getLastColumn() < hlavickaZasoby.length) {
    const od = listZasoby.getLastColumn() + 1;
    const chybi = hlavickaZasoby.slice(od - 1);
    listZasoby.getRange(1, od, 1, chybi.length).setValues([chybi])
      .setFontWeight('bold').setBackground('#d9d9d9');
    Logger.log('Doplněny sloupce zásoby: ' + chybi.join(', '));
  }

  zalozList_(ss, LIST_ZAVADY, ZAVADY_HLAVICKA);
  zalozList_(ss, LIST_SADY, SADY_HLAVICKA);
  zalozList_(ss, LIST_INVENTURA, INV_HLAVICKA);
  zalozList_(ss, LIST_INVENTURA_BEHY, INV_BEHY_HLAVICKA);
  zalozList_(ss, LIST_POHYBY_ROTACE, POHYBY_HLAVICKA);
  zalozList_(ss, LIST_LOG, ['Čas', 'Akce', 'Klíč', 'Výsledek', 'Poznámka']);

  // List LOKACE patří WMS. Rotace mu přidává sloupec Sklad na konec, aby měl
  // každý sklad svoje hrubé lokace. Řádky, které tam už jsou, patří CS2.
  try {
    const doplneno = doplnSkladDoLokaci_();
    Logger.log('List ' + LIST_LOKACE + ': sloupec Sklad připravený' +
      (doplneno ? ', doplněno S096 u ' + doplneno + ' řádků' : ''));
  } catch (err) {
    Logger.log('⚠ ' + err.message);
  }
  zalozList_(ss, LIST_CONTROL, ['Klíč', 'Hodnota']);

  SpreadsheetApp.flush();
  Logger.log('Listy připravené: ' +
    [LIST_ROTACE, LIST_ZASOBA, LIST_ZAVADY, LIST_POHYBY_ROTACE,
     LIST_LOG, LIST_CONTROL].join(', '));
}

function zalozList_(ss, nazev, hlavicka) {
  let list = ss.getSheetByName(nazev);
  if (!list) list = ss.insertSheet(nazev);

  if (list.getLastRow() === 0) {
    list.getRange(1, 1, 1, hlavicka.length).setValues([hlavicka])
      .setFontWeight('bold').setBackground('#d9d9d9');
    list.setFrozenRows(1);
  }
  return list;
}

// ------------------------------------------------------------
// Zkušební skladová zásoba
// ------------------------------------------------------------
// ⚠ VYMYŠLENÁ DATA. Skutečnou zásobu dnes nikdo nevede – než se rotace spustí
// doopravdy, musí se na CS udělat inventura skenem. Tohle je jen proto,
// aby šel vyzkoušet celý proces včetně náhradního kusu.

const ZKUSEBNI_STROJE = [
  // PSK, název, [ID strojů]
  ['PSK0090', 'Deska vibrační jednosměrná do 120 kg', ['4XAB', '7K2M', '9QD4']],
  ['PSK0089', 'Deska vibrační reverzní 400-600 kg', ['2HJ8', '5RT1', '8WM3']],
  ['PSK0648', 'Vysavač průmyslový 40-60 l/s', ['3NP7', '6CV2', '1ZB9', '4LK5']],
  ['PSK0402', 'Pěch vibrační 70 kg', ['7DE3', '2YF6', '9GH1']],
  ['PSK0283', 'Laser rotační samonivelační', ['5JQ8', '3MW4', '8TR2']],
  ['PSK0243', 'Kladivo kombi/vrtací 9 kg', ['6BN9', '1XC7']],
  ['PSK0053', 'Bruska na beton pr. 150 mm', ['4VD6', '9SL3', '2PK8']],
  ['PSK0228', 'Kladivo bourací 8 kg', ['7FM1', '3HQ5', '8NW4']],
  ['PSK0224', 'Kladivo bourací 12 kg', ['5CT9', '1DJ2']],
  ['PSK0599', 'Vibrátor ponorný pr. 28 mm AKU', ['6RB7', '2VG3', '9KM8']],
  ['PSK0225', 'Kladivo bourací 15 kg', ['4ZP1', '7LH6']],
  ['PSK0164', 'Fréza drážkovací - pr. 150 mm', ['3WQ2', '8BF5']],
  ['PSK0157', 'Elektrocentrála do 5 kVA', ['1MT4', '6YD9', '2NC7']],
  ['PSK0415', 'Pila rozbrušovací s odsáváním pr. 300 mm', ['9JT9', '5XV3']],
  ['PSK0161', 'Elektrocentrála 5-10 kVA', ['7GS8', '3QL1']],
  ['PSK0060', 'Bruska podlahová víceúčelová pr. 400 mm', ['8DK6', '4HR2']]
];

// Skutečné kódy regálů, ne vymyšlené – ať se zkušební zásoba chová stejně
// jako ta ostrá a sedí na vytištěné štítky (lokace.html).
const ZKUSEBNI_LOKACE = [
  'H1-I-06-00', 'H1-I-06-01', 'H1-I-07-00', 'H1-I-08-02',
  'V1-H-01', 'V1-H-02', 'V1-I-01'
];

function naplnZkusebniZasobu() {
  const list = list_(LIST_ZASOBA);

  if (list.getLastRow() > 1) {
    list.getRange(2, 1, list.getLastRow() - 1, ZS_POCET).clearContent().setBackground(null);
  }

  const radky = [];
  let poradi = 0;

  ZKUSEBNI_STROJE.forEach(([psk, nazev, stroje]) => {
    stroje.forEach((stroj, index) => {
      // Rozprostřeme kusy po všech skladech rotace, ať jde zkoušet každý.
      const kody = Object.keys(SKLADY);
      const sklad = kody[poradi % kody.length];
      radky.push([
        stroj, psk, nazev, sklad,
        ZKUSEBNI_LOKACE[poradi % ZKUSEBNI_LOKACE.length],
        ZASOBA_NA_SKLADE, '', '', '', '', stroj, ''
      ]);
      poradi++;
    });
  });

  list.getRange(2, 1, radky.length, ZS_POCET).setValues(radky);

  Logger.log('Zásoba naplněna: ' + radky.length + ' strojů (' +
    radky.filter(r => r[3] === 'S096').length + '× S096, ' +
    radky.filter(r => r[3] === 'S093').length + '× S093).');
}

// ------------------------------------------------------------
// Spoušť
// ------------------------------------------------------------

/**
 * Řekne robotovi „co bylo do téhle chvíle, mě nezajímá".
 *
 * Spustit TĚSNĚ PŘED nastavSpoust(). Bez toho by první běh prohledal celý
 * včerejšek ve vstupní frontě skladu – a to je fronta, kam chodí spousta
 * věcí, které s rotací nemají nic společného.
 */
function zacniTed() {
  nastavControl_('POSLEDNI_KONTROLA', formatDatumCas_(new Date()));
  Logger.log('Robot bude brát jen požadavky vzniklé od ' +
    formatDatumCas_(new Date()) + ' dál.');
}

// ⚠ Apps Script neumí spoušť „po 2 minutách". Povolené hodnoty jsou
// 1, 5, 10, 15 a 30 minut. Bereme tedy 1 minutu – rychleji, než bylo v zadání.
//
// Pozor na denní limit: na běžném účtu je strop 90 minut běhu spouští za den.
// Jedno kolečko je ~2 s (jeden dotaz na helpdesk), takže 1440 běhů ≈ 48 minut.
// Vejde se, ale není kam růst – kdyby se limit začal vyčerpávat,
// přepnout na nastavSpoustUsporna().
const SPOUSTE = ['nactiPozadavky', 'naskladniZPohybu', 'prekontrolujDostupnost'];

function nastavSpoust() {
  zrusSpoust();

  // Požadavky z helpu – co nejrychleji, aby nic neuklouzlo.
  ScriptApp.newTrigger('nactiPozadavky').timeBased().everyMinutes(1).create();

  // Naskladnění z POHYBY – stroj, co přijel na CS, se objeví v zásobě.
  // Nemusí být tak hbité jako požadavky, deset minut bohatě stačí.
  ScriptApp.newTrigger('naskladniZPohybu').timeBased().everyMinutes(10).create();

  // Přepočet dostupnosti – zásoba se mění, požadavky čekající na výdej
  // se znovu porovnají se skladem.
  ScriptApp.newTrigger('prekontrolujDostupnost').timeBased().everyHours(1).create();

  Logger.log('Spouště nastavené:\n' +
    '  nactiPozadavky – každou minutu\n' +
    '  naskladniZPohybu – každých 10 minut\n' +
    '  prekontrolujDostupnost – každou hodinu');
}

/** Šetrnější varianta, když by docházel denní limit spouští. */
function nastavSpoustUsporna() {
  zrusSpoust();
  ScriptApp.newTrigger('nactiPozadavky').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('naskladniZPohybu').timeBased().everyMinutes(30).create();
  ScriptApp.newTrigger('prekontrolujDostupnost').timeBased().everyHours(4).create();
  Logger.log('Spouště nastavené v úsporném režimu (5 / 30 / 240 minut).');
}

function zrusSpoust() {
  ScriptApp.getProjectTriggers().forEach(spoust => {
    if (SPOUSTE.indexOf(spoust.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(spoust);
  });
}

// ------------------------------------------------------------
// Kontroly – spustit, když něco nehraje
// ------------------------------------------------------------

function kontrolaNastaveni() {
  const zpravy = [];

  ['SHEET_ID', 'RT_TOKEN'].forEach(klic => {
    zpravy.push(klic + ': ' + (vlastnost_(klic) ? 'nastaveno' : '❌ CHYBÍ'));
  });
  zpravy.push('ROTACE_SECRET: ' + (vlastnost_('ROTACE_SECRET')
    ? 'nastaveno' : 'zatím ne (vyrobí se samo při prvním přihlášení)'));

  try {
    const ss = tabulka_();
    zpravy.push('Tabulka: ' + ss.getName());
    [LIST_ROTACE, LIST_ZASOBA, LIST_ZAVADY, LIST_POHYBY_ROTACE, LIST_LOKACE,
     LIST_SADY, LIST_INVENTURA, LIST_INVENTURA_BEHY,
     LIST_LOG, LIST_CONTROL, LIST_UZIVATELE].forEach(nazev => {
      zpravy.push('List ' + nazev + ': ' + (ss.getSheetByName(nazev) ? 'je' : '❌ chybí'));
    });
    zpravy.push('Strojů v zásobě: ' + Math.max(0, list_(LIST_ZASOBA).getLastRow() - 1));
    zpravy.push('Požadavků: ' + Math.max(0, list_(LIST_ROTACE).getLastRow() - 1));

    try {
      const skladnici = uzivateleVse_().filter(u => u.aktivni !== 'NE');
      Object.keys(SKLADY).forEach(kod => {
        zpravy.push('Skladníků pro ' + kod + ': ' + skladnici.filter(u => u.sklad === kod).length);
      });
      const bezPinu = skladnici.filter(u => !u.pin).length;
      if (bezPinu) zpravy.push('⚠ Skladníků bez PINu: ' + bezPinu + ' – nepřihlásí se');
    } catch (err) {
      zpravy.push('❌ UZIVATELE: ' + err.message + ' → spusť nastavUzivatele()');
    }
  } catch (err) {
    zpravy.push('❌ Tabulka: ' + err.message);
  }

  const bezici = ScriptApp.getProjectTriggers().map(s => s.getHandlerFunction());
  SPOUSTE.forEach(nazev => {
    zpravy.push('Spoušť ' + nazev + ': ' + (bezici.indexOf(nazev) !== -1 ? 'běží' : '❌ není'));
  });

  Logger.log(zpravy.join('\n'));
  return zpravy.join('\n');
}

/**
 * DIAGNOSTIKA odesílání e-mailu.
 *
 * Rozliší tři různé příčiny, které vypadají stejně („nepřišel e-mail"):
 * chybějící vlastnost, vyčerpaný denní limit, a problém s doručením.
 */
function testEmailPsp() {
  const zpravy = [];

  const komu = vlastnost_('EMAIL_PSP');
  zpravy.push('EMAIL_PSP: ' + (komu ? komu : '❌ NENÍ NASTAVENO'));

  let zbyva = '?';
  try { zbyva = MailApp.getRemainingDailyQuota(); } catch (err) { zbyva = 'nelze zjistit: ' + err.message; }
  zpravy.push('Zbývá e-mailů na dnešek: ' + zbyva);

  zpravy.push('Odesílá se z účtu: ' + (Session.getActiveUser().getEmail() || '(nezjištěno)'));

  if (!komu) {
    zpravy.push('', '→ Nastav vlastnost EMAIL_PSP a spusť znovu.');
    Logger.log(zpravy.join('\n'));
    return zpravy.join('\n');
  }

  try {
    MailApp.sendEmail({
      to: komu,
      subject: 'Rotace: zkouška odesílání',
      body: 'Tohle je zkušební zpráva z robota rotace.\n\n' +
            'Když dorazila, odesílání funguje a chybějící upozornění\n' +
            'o vystavení PSP má jinou příčinu – podívej se do listu ROTACE_LOG\n' +
            'na řádky ŽÁDOST O PSP.'
    });
    zpravy.push('', '→ Odesláno bez chyby. Když nic nepřijde, hledej ve spamu' +
      ' nebo to blokují firemní filtry.');
  } catch (err) {
    zpravy.push('', '❌ Odeslání selhalo: ' + err.message);
  }

  Logger.log(zpravy.join('\n'));
  return zpravy.join('\n');
}

/**
 * Projde rozebrání vzorového požadavku, aniž by se sáhlo na helpdesk.
 * Zkouší obě podoby hlavičky – s číslem verze i bez něj.
 */
function testRozebrani() {
  ['### POZADAVEK ROTACE v1', '### POZADAVEK ROTACE', '###  pozadavek rotace  v2']
    .forEach(hlavicka => {
      const pole = rozeberPozadavek_(
        'Dobrý den,\n\n' + hlavicka + '\n' +
        'ID pozadavku: EXR-26-000902\nAkce: NOVY\nSklad: S096\nPobocka: P350\n' +
        'ID stroje: 4XAB\nPSK: PSK0227\nNakladka: 2026-12-08 11:00\n' +
        BLOK_KONEC);
      Logger.log('Hlavička "' + hlavicka + '" → ' +
        (pole ? 'rozebráno, verze ' + pole['_verze'] + ', kontrola: ' +
          (zkontrolujPozadavek_(pole) || 'v pořádku') : '❌ NEPOZNÁNO'));
    });

  testRozebraniPodrobne_();
}

function testRozebraniPodrobne_() {
  const vzorek =
    'Dobrý den,\n\n' +
    BLOK_START + '\n' +
    'ID pozadavku: EXR-26-00001\n' +
    'Akce: NOVY\n' +
    'Sklad: S096\n' +
    'Pobocka: P350\n' +
    'ID stroje: 4XAB\n' +
    'PSK: PSK0090\n' +
    'Nazev: Deska vibracni jednosmerna do 120 kg\n' +
    'Nakladka: 2026-11-23 13:00\n' +
    'Odpoved na: pujcovna-sklad@dek.cz\n' +
    'Rezim: TEST\n' +
    BLOK_KONEC + '\n\n' +
    'S pozdravem\nPůjčovna';

  const pole = rozeberPozadavek_(vzorek);
  Logger.log('Rozebráno: ' + JSON.stringify(pole, null, 2));
  Logger.log('Kontrola: ' + (zkontrolujPozadavek_(pole) || 'v pořádku'));
}
