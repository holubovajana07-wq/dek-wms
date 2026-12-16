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
const TEST_TSC_POBOCKA = 'P130';

/** ID stroje, které se objeví v poznámce. */
const TEST_TSC_STROJ = '5DA1';

/** Id rezervace pro test 4 a 5. Vyčteš ho z výpisu testu 2. */
const TEST_TSC_REZERVACE = 0;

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
    const kdy = tscRozsahDne_(datum);
    const rezervace = tscGet_('/Reservation?$filter=Start ge ' + kdy.od +
      ' and Start lt ' + kdy.do + '&$orderby=Start&$top=200').value || [];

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

    radky.push('');
    radky.push('Id        čas     pobočky              poznámka');
    radky.push('--------  ------  -------------------  ------------------------------');

    rezervace.forEach(r => {
      const cas = r.Start
        ? Utilities.formatDate(new Date(r.Start), Session.getScriptTimeZone(), 'HH:mm')
        : '--:--';
      const pobocky = (pobockyKRezervaci[r.Id] || []).join(',') || '—';
      const poznamka = String(r.Note || '').replace(/\s+/g, ' ').slice(0, 60) || '(prázdná)';
      radky.push(
        String(r.Id).padEnd(8) + '  ' + cas + '   ' +
        pobocky.slice(0, 19).padEnd(19) + '  ' + poznamka);
    });

    const hledana = tscNajdiRezervaci_(datum, TEST_TSC_POBOCKA);
    radky.push('');
    radky.push(hledana
      ? '✅ Na ' + TEST_TSC_POBOCKA + ' jede rezervace Id ' + hledana.Id + '.'
      : '⚠ Na ' + TEST_TSC_POBOCKA + ' ten den rezervace není. ' +
        'Vyber jinou pobočku ze sloupce výš a dej ji do TEST_TSC_POBOCKA.');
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
  radky.push('Pobočka:  ' + TEST_TSC_POBOCKA);
  radky.push('Segment:  ' + segment);
  radky.push('');

  try {
    const rezervace = tscNajdiRezervaci_(datum, TEST_TSC_POBOCKA);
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
    const pred = tscGet_('/Reservation(' + TEST_TSC_REZERVACE + ')');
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

    const po = tscGet_('/Reservation(' + TEST_TSC_REZERVACE + ')');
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
    const pred = tscGet_('/Reservation(' + TEST_TSC_REZERVACE + ')');
    const stara = String(pred.Note || '');
    const nova = tscOdeberSegment_(stara, segment);

    radky.push('Rezervace:   ' + TEST_TSC_REZERVACE);
    radky.push('Před:        ' + (stara || '(prázdná)'));

    if (stara === nova) {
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
