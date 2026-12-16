// ============================================================
// Zkoušení TSC krok po kroku
// ============================================================
// TSC je OSTRÝ systém. Proto se nezkouší „spustím to a uvidím" – testy
// jdou po krocích a teprve poslední dva doopravdy zapisují.
//
//   tscTest1Prihlaseni()   čte    ověří jméno a heslo
//   tscTest2Rezervace()    čte    vypíše rezervace dne i s poznámkami
//   tscTest3Nanecisto()    čte    ukáže přesně, co by se zapsalo
//   tscTest4Zapis()        PÍŠE   zapíše do JEDNÉ rezervace, kterou zadáš
//   tscTest5Uklid()        PÍŠE   vrátí poznámku do původního stavu
//
// Apps Script neumí funkci při spuštění předat parametry, takže co je
// potřeba nastavit, je tady nahoře. Přepiš a spusť.

/** Den, na který se zkouší. Prázdné = zítra. Tvar RRRR-MM-DD. */
const TEST_TSC_DEN = '';

/** Pobočka, na kterou by rotace jela. */
const TEST_TSC_POBOCKA = 'P810';

/** Sklad, ze kterého se jede. Prázdné = nefiltrovat, ukázat všechny tři. */
const TEST_TSC_SKLAD = 'S093';

/** ID stroje, které se objeví v poznámce. */
const TEST_TSC_STROJ = '5DA1';

/**
 * Id rezervace pro test 4 a 5 – GUID z výpisu testu 2, v uvozovkách.
 * Teď je tu rezervace S093 → P810, 17. 12. ve 13:00.
 * Prázdné = testy 4 a 5 se neprovedou.
 */
const TEST_TSC_REZERVACE = '5098d8a8-e1d8-4422-8aef-0e6f61e2f805';

function testTscDen_() {
  if (TEST_TSC_DEN) {
    const d = new Date(TEST_TSC_DEN + 'T08:00:00');
    if (!isNaN(d)) return d;
    throw new Error('TEST_TSC_DEN má špatný tvar, čekám RRRR-MM-DD.');
  }
  return new Date(Date.now() + 24 * 60 * 60 * 1000);
}

function testTscSegment_() {
  return String(TEST_TSC_POBOCKA).toUpperCase() + ' ' + TSC_KATEGORIE +
    ' rotace ' + String(TEST_TSC_STROJ).toUpperCase();
}

function testTscVypis_(radky) {
  const text = radky.join('\n');
  Logger.log(text);
  return text;
}

// ------------------------------------------------------------
// 1. Přihlášení – jen ověří jméno a heslo
// ------------------------------------------------------------

function tscTest1Prihlaseni() {
  const radky = ['=== 1. PŘIHLÁŠENÍ DO TSC ==='];

  if (!vlastnost_('TSC_USERNAME') || !vlastnost_('TSC_PASSWORD')) {
    radky.push('❌ Chybí TSC_USERNAME nebo TSC_PASSWORD.');
    radky.push('   Nastavení projektu → Vlastnosti skriptu → Přidat vlastnost.');
    return testTscVypis_(radky);
  }

  radky.push('Jméno:  ' + vlastnost_('TSC_USERNAME'));
  radky.push('Tenant: ' + TSC_TENANT);
  radky.push('Zápis:  ' + (tscZapisujeme_() ? 'ZAPNUTÝ (TSC_ZAPIS = ANO)' : 'vypnutý'));

  try {
    // Token může být z mezipaměti – pro poctivou zkoušku ho zahodíme.
    CacheService.getScriptCache().remove('TSC_TOKEN');
    const token = tscToken_();
    radky.push('✅ Přihlášení prošlo, token délky ' + token.length + '.');
  } catch (err) {
    radky.push('❌ ' + err.message);
    radky.push('   Zkontroluj jméno a heslo. Stejné, jako když se hlásíš do TSC.');
  }

  return testTscVypis_(radky);
}

// ------------------------------------------------------------
// 2. Rezervace dne – nejdůležitější test, pořád jen čte
// ------------------------------------------------------------
// Tady se pozná, jestli vidíme to, co dispečink, a hlavně jak jsou
// v datech zapsané pobočky. Podle nich se rezervace hledá a je to
// to jediné, co nám může nenápadně nesedět.

function tscTest2Rezervace() {
  const datum = testTscDen_();
  const radky = ['=== 2. REZERVACE DNE ' +
    Utilities.formatDate(datum, Session.getScriptTimeZone(), 'd.M.yyyy') + ' ==='];

  try {
    const rezervace = tscRezervaceDne_(datum);

    radky.push('Rezervací ten den: ' + rezervace.length);
    if (!rezervace.length) {
      radky.push('');
      radky.push('Na ten den žádná rezervace není. Buď dispečer ještě neplánoval,');
      radky.push('nebo zkoušíš den, na který se nejezdí. Zkus jiný v TEST_TSC_DEN.');
      return testTscVypis_(radky);
    }

    // Pobočky jsou v dodávkách, ne v rezervaci – doplní se po dávkách.
    const pobockyKRezervaci = {};
    for (let i = 0; i < rezervace.length; i += 15) {
      const davka = rezervace.slice(i, i + 15);
      const filtr = davka.map(r => 'ReservationId eq ' + r.Id).join(' or ');
      const dodavky = tscGet_('/ReservationDelivery?$filter=' +
        encodeURIComponent(filtr)).value || [];
      dodavky.forEach(d => {
        const kod = String(d.OrderNumber || '').trim();
        if (!kod) return;
        if (!pobockyKRezervaci[d.ReservationId]) pobockyKRezervaci[d.ReservationId] = [];
        if (pobockyKRezervaci[d.ReservationId].indexOf(kod) === -1) {
          pobockyKRezervaci[d.ReservationId].push(kod);
        }
      });
    }

    // Sklad není na rezervaci, nýbrž na rampě – dotáhne se přes ni.
    const mapaRamp = tscSkladRampy_();
    const poSkladech = {};

    radky.push('');
    radky.push('Id        čas     sklad  pobočky              poznámka');
    radky.push('--------  ------  -----  -------------------  ---------------------');

    rezervace.forEach(r => {
      const cas = r.Start
        ? Utilities.formatDate(new Date(r.Start), Session.getScriptTimeZone(), 'HH:mm')
        : '--:--';
      const sklad = tscSkladRezervace_(r, mapaRamp) || '?????';
      poSkladech[sklad] = (poSkladech[sklad] || 0) + 1;
      const pobocky = (pobockyKRezervaci[r.Id] || []).join(',') || '—';
      const poznamka = String(r.Note || '').replace(/\s+/g, ' ').slice(0, 60) || '(prázdná)';
      radky.push(
        String(r.Id).padEnd(8) + '  ' + cas + '   ' + sklad.padEnd(5) + '  ' +
        pobocky.slice(0, 19).padEnd(19) + '  ' + poznamka);
    });

    radky.push('');
    radky.push('Po skladech: ' +
      Object.keys(poSkladech).map(s => s + ' = ' + poSkladech[s]).join(', '));
    if (poSkladech['?????']) {
      radky.push('⚠ U ' + poSkladech['?????'] + ' rezervací se sklad nepodařilo určit – ' +
        'jejich rampa není v žádném ze tří skladů. Těch se rotace nedotkne.');
    }

    const hledana = tscNajdiRezervaci_(datum, TEST_TSC_POBOCKA, TEST_TSC_SKLAD);
    radky.push('');
    radky.push(hledana
      ? '✅ Ze ' + (TEST_TSC_SKLAD || 'kteréhokoli skladu') + ' na ' + TEST_TSC_POBOCKA +
        ' jede rezervace Id ' + hledana.Id + '.'
      : '⚠ Ze ' + (TEST_TSC_SKLAD || 'žádného skladu') + ' na ' + TEST_TSC_POBOCKA +
        ' ten den rezervace není. Vyber jinou dvojici sklad + pobočka z výpisu výš.');
    radky.push('');
    radky.push('Pro test 4 si z prvního sloupce opiš Id do TEST_TSC_REZERVACE.');

  } catch (err) {
    radky.push('❌ ' + err.message);
  }

  return testTscVypis_(radky);
}

// ------------------------------------------------------------
// 3. Nanečisto – ukáže, co by se zapsalo. Pořád nic nezapisuje.
// ------------------------------------------------------------

function tscTest3Nanecisto() {
  const datum = testTscDen_();
  const segment = testTscSegment_();
  const radky = ['=== 3. CO BY SE ZAPSALO ==='];

  radky.push('Den:      ' + Utilities.formatDate(datum, Session.getScriptTimeZone(), 'd.M.yyyy'));
  radky.push('Sklad:    ' + (TEST_TSC_SKLAD || '(nefiltruje se)'));
  radky.push('Pobočka:  ' + TEST_TSC_POBOCKA);
  radky.push('Segment:  ' + segment);
  radky.push('');

  try {
    const rezervace = tscNajdiRezervaci_(datum, TEST_TSC_POBOCKA, TEST_TSC_SKLAD);
    if (!rezervace) {
      radky.push('⚠ Rezervace nenalezena – spusť nejdřív tscTest2Rezervace().');
      return testTscVypis_(radky);
    }

    const stara = String(rezervace.Note || '');
    const nova = tscSlozPoznamku_(stara, segment);

    radky.push('Rezervace Id:  ' + rezervace.Id);
    radky.push('Teď tam je:    ' + (stara || '(prázdná)'));
    radky.push('Bylo by tam:   ' + nova);
    radky.push('');
    radky.push(stara === nova
      ? '✅ Nic se nezmění, segment už tam je.'
      : '✅ Přibyl by jeden segment, zbytek poznámky zůstane.');
    radky.push('');
    radky.push('Nic se nezapsalo. Doopravdy zapíše až tscTest4Zapis().');

  } catch (err) {
    radky.push('❌ ' + err.message);
  }

  return testTscVypis_(radky);
}

// ------------------------------------------------------------
// 4. Ostrý zápis do JEDNÉ rezervace
// ------------------------------------------------------------
// Schválně nehledá rezervaci sám: Id musíš opsat z testu 2. Je to
// pojistka proti tomu, aby zkouška trefila rezervaci, o které nevíš.

function tscTest4Zapis() {
  const segment = testTscSegment_();
  const radky = ['=== 4. OSTRÝ ZÁPIS ==='];

  if (!TEST_TSC_REZERVACE) {
    radky.push('❌ Není vyplněné TEST_TSC_REZERVACE.');
    radky.push('   Spusť tscTest2Rezervace() a opiš Id ze sloupce vlevo.');
    return testTscVypis_(radky);
  }

  if (!tscZapisujeme_()) {
    radky.push('❌ Zápis je vypnutý.');
    radky.push('   Nastavení projektu → Vlastnosti skriptu → TSC_ZAPIS = ANO.');
    return testTscVypis_(radky);
  }

  try {
    const pred = tscCtiRezervaci_(TEST_TSC_REZERVACE);
    const stara = String(pred.Note || '');
    const nova = tscSlozPoznamku_(stara, segment);

    radky.push('Rezervace:   ' + TEST_TSC_REZERVACE);
    radky.push('Před:        ' + (stara || '(prázdná)'));

    if (stara === nova) {
      radky.push('');
      radky.push('✅ Segment už tam je, nic se nezapisovalo.');
      return testTscVypis_(radky);
    }

    tscZapisPoznamku_(TEST_TSC_REZERVACE, nova);

    const po = tscCtiRezervaci_(TEST_TSC_REZERVACE);
    radky.push('Po:          ' + String(po.Note || '(prázdná)'));
    radky.push('');
    radky.push(String(po.Note || '').indexOf(segment) !== -1
      ? '✅ Zapsáno a ověřeno zpětným čtením.'
      : '❌ PATCH prošel, ale v poznámce segment není. Něco ho přepsalo.');
    radky.push('');
    radky.push('Podívej se na rezervaci v TSC, jestli to vypadá, jak má.');
    radky.push('Pak to ukliď funkcí tscTest5Uklid().');

  } catch (err) {
    radky.push('❌ ' + err.message);
  }

  return testTscVypis_(radky);
}

// ------------------------------------------------------------
// 5. Úklid – vrátí poznámku do původního stavu
// ------------------------------------------------------------

function tscTest5Uklid() {
  const segment = testTscSegment_();
  const radky = ['=== 5. ÚKLID PO ZKOUŠCE ==='];

  if (!TEST_TSC_REZERVACE) {
    radky.push('❌ Není vyplněné TEST_TSC_REZERVACE.');
    return testTscVypis_(radky);
  }

  try {
    const pred = tscCtiRezervaci_(TEST_TSC_REZERVACE);
    const stara = String(pred.Note || '');
    const nova = tscOdeberSegment_(stara, segment);

    radky.push('Rezervace:   ' + TEST_TSC_REZERVACE);
    radky.push('Před:        ' + (stara || '(prázdná)'));

    // Porovnává se bez okrajových mezer – poznámky v TSC jich mají plno
    // a nemá smysl kvůli jedné mezeře zapisovat do ostré rezervace.
    if (stara.trim() === nova.trim()) {
      radky.push('');
      radky.push('✅ Náš segment tam není, uklízet není co.');
      return testTscVypis_(radky);
    }

    if (!tscZapisujeme_()) {
      radky.push('');
      radky.push('❌ Zápis je vypnutý, takže se nedá ani uklidit.');
      radky.push('   Zapni TSC_ZAPIS = ANO, ukliď, a případně zase vypni.');
      return testTscVypis_(radky);
    }

    tscZapisPoznamku_(TEST_TSC_REZERVACE, nova);
    radky.push('Po:          ' + (nova || '(prázdná)'));
    radky.push('');
    radky.push('✅ Náš segment odebraný, zbytek poznámky zůstal.');

  } catch (err) {
    radky.push('❌ ' + err.message);
  }

  return testTscVypis_(radky);
}

// ------------------------------------------------------------
// 6. Čím se dá zapsat – jen čte popis rozhraní
// ------------------------------------------------------------
// Když PATCH vrátí 404, je otázka, jestli je špatně adresa, nebo
// sloveso. Popis rozhraní ($metadata) na to odpoví, aniž bychom
// do ostré rezervace cokoli zkoušeli psát.

function tscTest6Rozhrani() {
  const radky = ['=== 6. CO ROZHRANÍ UMÍ ==='];

  try {
    const odpoved = UrlFetchApp.fetch(TSC_API_V1 + '/$metadata', {
      method: 'get',
      headers: { Authorization: 'Bearer ' + tscToken_() },
      muteHttpExceptions: true
    });

    const kod = odpoved.getResponseCode();
    const popis = odpoved.getContentText();
    radky.push('$metadata → ' + kod + ', délka ' + popis.length);
    if (kod !== 200) return testTscVypis_(radky);

    // Jak se jmenuje množina rezervací – `Reservation`, nebo `Reservations`?
    const mnoziny = popis.match(/EntitySet Name="[^"]*Reservation[^"]*"/g) || [];
    radky.push('');
    radky.push('Množiny s rezervacemi:');
    mnoziny.forEach(m => radky.push('   ' + m));

    // „Jen Note přes akci Patch" z dokumentace může znamenat
    // pojmenovanou akci, ne HTTP sloveso.
    const akce = (popis.match(/<(Action|Function)[^>]*Name="[^"]+"/g) || [])
      .filter(a => /note|patch|update|reserv/i.test(a));
    radky.push('');
    radky.push(akce.length ? 'Akce, které by mohly psát poznámku:' : 'Žádné akce k poznámce.');
    akce.slice(0, 20).forEach(a => radky.push('   ' + a));

    radky.push('');
    radky.push('Pošli mi tenhle výpis – podle něj se zápis narovná napoprvé.');

  } catch (err) {
    radky.push('❌ ' + err.message);
  }

  return testTscVypis_(radky);
}

// ------------------------------------------------------------
// 7. Jak se akce Patch volá – taky jen čte
// ------------------------------------------------------------
// Test 6 našel `<Action Name="Patch">`. Zápis tedy není HTTP sloveso,
// ale pojmenovaná akce. K jejímu zavolání je potřeba vědět dvě věci:
// jmenný prostor (je součástí adresy) a jaké parametry bere.

function tscTest7Akce() {
  const radky = ['=== 7. PODPIS AKCE PATCH ==='];

  try {
    const odpoved = UrlFetchApp.fetch(TSC_API_V1 + '/$metadata', {
      method: 'get',
      headers: { Authorization: 'Bearer ' + tscToken_() },
      muteHttpExceptions: true
    });
    const popis = odpoved.getContentText();

    const kde = popis.indexOf('<Action Name="Patch"');

    // Schémat může být v metadatech víc. Platí to, ve kterém akce
    // doopravdy leží – tedy poslední otevřené před její definicí.
    const vsechna = [];
    const hledac = /<Schema[^>]*Namespace="([^"]+)"/g;
    let nalez;
    while ((nalez = hledac.exec(popis)) !== null) {
      vsechna.push({ jmeno: nalez[1], kde: nalez.index });
    }
    radky.push('Schémata: ' + vsechna.map(s => s.jmeno).join(', '));

    const sveho = vsechna.filter(s => kde === -1 || s.kde < kde).pop();
    radky.push('Akce Patch leží ve schématu: ' + (sveho ? sveho.jmeno : '(nenalezeno)'));
    radky.push('Volá se tedy: POST /Reservation(<id>)/' +
      (sveho ? sveho.jmeno : '?') + '.Patch');

    if (kde === -1) {
      radky.push('❌ Akce Patch v metadatech není.');
      return testTscVypis_(radky);
    }

    // Celá definice akce, ne jen její začátek – zajímají nás všechny
    // parametry, a ty ExtCustomField* jich zabírají přes dvacet.
    const konec = popis.indexOf('</Action>', kde);
    const definice = popis.slice(kde, konec === -1 ? kde + 8000 : konec);

    const parametry = (definice.match(/<Parameter Name="([^"]+)"/g) || [])
      .map(p => p.replace(/<Parameter Name="/, '').replace(/"$/, ''));

    const vlastniPole = parametry.filter(p => /^ExtCustomField/.test(p));
    const ostatni = parametry.filter(p => !/^ExtCustomField/.test(p));

    radky.push('Parametrů celkem: ' + parametry.length +
      ' (z toho ExtCustomField*: ' + vlastniPole.length + ')');
    radky.push('');
    radky.push('Parametry mimo vlastní pole:');
    ostatni.forEach(p => radky.push('   ' + p));

    radky.push('');
    radky.push(parametry.indexOf('Note') !== -1
      ? '✅ Note mezi parametry JE – poznámka se zapíše touhle akcí.'
      : '⚠ Note mezi parametry NENÍ – poznámka se bude muset zapsat jinudy.');

  } catch (err) {
    radky.push('❌ ' + err.message);
  }

  return testTscVypis_(radky);
}

// ------------------------------------------------------------
// 8. Kterou adresou a kterým slovesem – bezpečná zkouška
// ------------------------------------------------------------
// Akce existuje a Note bere, ale POST na ni vrací 404 / 405. Zbývá
// vyzkoušet kombinace adresy a slovesa.
//
// ⚠ Je to zkouška zápisu, ale zapisuje se **stejná poznámka, jaká
// tam už je**. I kdyby některá kombinace prošla, v rezervaci se nic
// nezmění. Proto se tím dá bezpečně hledat i v ostrém systému.

function tscTest8Slovesa() {
  const radky = ['=== 8. ČÍM SE DÁ ZAPSAT ==='];

  if (!TEST_TSC_REZERVACE) {
    radky.push('❌ Není vyplněné TEST_TSC_REZERVACE.');
    return testTscVypis_(radky);
  }

  try {
    const stavajici = String(tscCtiRezervaci_(TEST_TSC_REZERVACE).Note || '');
    radky.push('Rezervace: ' + TEST_TSC_REZERVACE);
    radky.push('Posílá se zpátky tatáž poznámka, takže se nic nezmění.');
    radky.push('');

    const zaklad = '/Reservation(' + TEST_TSC_REZERVACE + ')';
    const adresy = [
      zaklad + '/' + TSC_JMENNY_PROSTOR + '.Patch',
      zaklad + '/Patch',
      zaklad
    ];
    const slovesa = ['post', 'patch', 'put'];

    adresy.forEach(adresa => {
      slovesa.forEach(sloveso => {
        const kod = tscZkusZapis_({ cesta: adresa, metoda: sloveso }, stavajici);
        const znacka = (kod >= 200 && kod < 300) ? '✅' : '  ';
        radky.push(znacka + ' ' + sloveso.toUpperCase().padEnd(6) +
          adresa.replace(zaklad, '…') + ' → ' + kod);
      });
    });

    radky.push('');
    radky.push('404 = adresa neexistuje, 405 = adresa je, ale sloveso ne.');
    radky.push('Pošli mi výpis, podle něj se zápis nastaví natvrdo.');

  } catch (err) {
    radky.push('❌ ' + err.message);
  }

  return testTscVypis_(radky);
}
