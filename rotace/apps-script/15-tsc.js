// ============================================================
// Poznámka na rezervaci v TSC (Time Slot Control)
// ============================================================
// Když přijde požadavek na rotaci, dispečink to musí vidět u rezervace,
// která na pobočku pojede – jinak se urgent dozví až od skladníka u rampy.
//
// Formát poznámky držíme stejný, jaký používá appka TSC Dispečer, aby se to
// v poli Poznámka nemlátilo:
//
//   segmenty oddělené ` // `
//   urgent = `{pobočka} {kategorie} {text}`, kategorie pro nás `Půjčovna`
//   třeba:  `P130 Půjčovna rotace 9JT9`
//
// Do textu dáváme ID stroje, ne jeho název. Název je dlouhý a dva podobné
// stroje se v něm pletou; čtyřznakové ID je jednoznačné.
//
// ⚠ TSC JE OSTRÝ SYSTÉM. Tenhle robot je zkušební, takže zápis je ve
// výchozím stavu VYPNUTÝ: jen se zaloguje, co by se zapsalo. Zapne se až
// vlastností skriptu `TSC_ZAPIS` = `ANO`.
//
// Přihlašovací údaje patří do vlastností skriptu `TSC_USERNAME`
// a `TSC_PASSWORD` – do repozitáře nikdy.
//
// Popis API: AI OS → 02_datove-zdroje/tsc-api.md, 10_doprava/tsc/rezervace-dispecer.md

const TSC_TENANT = 'DEK-CENTRALNISKLAD';
const TSC_API_V1 = 'https://api.timeslotcontrol.com/odata/v1/' + TSC_TENANT;
const TSC_TOKEN_URL = 'https://api.timeslotcontrol.com/v1/' + TSC_TENANT + '/Token';
const TSC_KATEGORIE = 'Půjčovna';
const TSC_ODDELOVAC = ' // ';

// Jeden tenant drží všechny tři centrální sklady pohromadě, takže rezervace
// dne jsou ze všech tří. Sklad NENÍ na rezervaci – je na rampě
// (`Resource.BranchOfficeId`). Bez toho by poznámka mohla přistát na
// rezervaci, která ten den jede na stejnou pobočku, ale z jiného skladu.
// GUIDy ověřené v AI OS → 10_doprava/tsc/CLAUDE-tsc-dashboard.md.
const TSC_SKLADY_ID = {
  'a96f8355-59e0-44cb-83e0-57a9a1d9c220': 'S095',   // CS1 Úžice
  '2ae3df36-26d1-476e-b579-7c22e781c76d': 'S093',   // CS1 Prostějov
  'ec15bc78-d4a2-4977-9df7-6ea231239376': 'S096'    // CS2 Úžice
};

/** Zapisuje se doopravdy, nebo se jen zkouší nanečisto? */
function tscZapisujeme_() {
  return String(vlastnost_('TSC_ZAPIS') || '').toUpperCase().trim() === 'ANO';
}

/** Token se drží 25 minut, ať se nepřihlašujeme při každém požadavku. */
function tscToken_() {
  const cache = CacheService.getScriptCache();
  const ulozeny = cache.get('TSC_TOKEN');
  if (ulozeny) return ulozeny;

  const jmeno = vlastnost_('TSC_USERNAME');
  const heslo = vlastnost_('TSC_PASSWORD');
  if (!jmeno || !heslo) {
    throw new Error('Chybí vlastnosti TSC_USERNAME / TSC_PASSWORD.');
  }

  const odpoved = UrlFetchApp.fetch(TSC_TOKEN_URL, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ username: jmeno, password: heslo }),
    muteHttpExceptions: true
  });

  if (odpoved.getResponseCode() !== 200) {
    throw new Error('TSC přihlášení selhalo (' + odpoved.getResponseCode() + ').');
  }

  const token = JSON.parse(odpoved.getContentText()).token;
  if (!token) throw new Error('TSC nevrátilo token.');

  cache.put('TSC_TOKEN', token, 25 * 60);
  return token;
}

function tscGet_(cesta) {
  const odpoved = UrlFetchApp.fetch(TSC_API_V1 + cesta, {
    method: 'get',
    headers: { Authorization: 'Bearer ' + tscToken_() },
    muteHttpExceptions: true
  });

  const kod = odpoved.getResponseCode();
  if (kod === 401) {
    // Token vypršel dřív, než jsme čekali – zahodit a zkusit jednou znovu.
    CacheService.getScriptCache().remove('TSC_TOKEN');
    return tscGet_(cesta);
  }
  if (kod !== 200) {
    // Důvod od TSC je v těle. Bez něj se u 400 jen hádá, co se mu nelíbí.
    throw new Error('TSC GET ' + cesta + ' → ' + kod + ': ' +
      odpoved.getContentText().replace(/\s+/g, ' ').slice(0, 300));
  }

  return JSON.parse(odpoved.getContentText());
}

/** Den jako rozsah s explicitním offsetem – TSC bez něj filtry neplní správně. */
function tscRozsahDne_(datum) {
  const zona = Session.getScriptTimeZone();
  const od = Utilities.formatDate(datum, zona, "yyyy-MM-dd'T'00:00:00XXX");
  const den = new Date(datum.getTime() + 24 * 60 * 60 * 1000);
  const doKdy = Utilities.formatDate(den, zona, "yyyy-MM-dd'T'00:00:00XXX");
  return { od: od, do: doKdy };
}

/**
 * Rezervace jednoho dne.
 *
 * ⚠ Filtr se MUSÍ zakódovat. Časová značka končí offsetem `+01:00`
 * a `+` v adrese znamená mezeru – TSC pak dostane `00:00:00 01:00`
 * a odpoví 400. Stálo to jedno odpoledne, tak ať to tu stojí napsané.
 */
function tscRezervaceDne_(datum) {
  const kdy = tscRozsahDne_(datum);
  const filtr = 'Start ge ' + kdy.od + ' and Start lt ' + kdy.do;

  return tscGet_('/Reservation?$filter=' + encodeURIComponent(filtr) +
    '&$orderby=Start&$top=200').value || [];
}

/**
 * Která rampa patří kterému skladu: `ResourceId` → `S09x`.
 *
 * Ramp je pár set a mění se jednou za rok, takže se drží šest hodin
 * v mezipaměti – jinak by se stahovaly při každém požadavku.
 */
function tscSkladRampy_() {
  const cache = CacheService.getScriptCache();
  const ulozene = cache.get('TSC_RAMPY');
  if (ulozene) return JSON.parse(ulozene);

  const rampy = tscGet_('/Resource?$select=Id,Name,BranchOfficeId&$top=500').value || [];
  const mapa = {};

  rampy.forEach(r => {
    // Záloha podle názvu rampy (`S093 Nakládka 1`) pro případ, že by
    // v TSC přibyl sklad, jehož GUID tady ještě není.
    const podleNazvu = String(r.Name || '').match(/S0(93|95|96)/);
    const sklad = TSC_SKLADY_ID[r.BranchOfficeId] ||
      (podleNazvu ? 'S0' + podleNazvu[1] : '');
    if (sklad) mapa[r.Id] = sklad;
  });

  if (!Object.keys(mapa).length) {
    throw new Error('TSC nevrátilo žádné rampy – sklad se nedá určit.');
  }

  cache.put('TSC_RAMPY', JSON.stringify(mapa), 6 * 60 * 60);
  return mapa;
}

/** Kód skladu rezervace, nebo prázdno, když se nedá určit. */
function tscSkladRezervace_(rezervace, mapaRamp) {
  return mapaRamp[rezervace.ResourceId] || '';
}

/**
 * Najde rezervaci dne, která veze z daného skladu na zadanou pobočku.
 *
 * Pobočky jsou v `ReservationDelivery.OrderNumber` jako `P200+P590`,
 * takže se hledá přes dodávky daného dne. Sklad se bere z rampy.
 *
 * ⚠ Když ten den ze zadaného skladu na pobočku nic nejede, vrací se
 * null – schválně se NEsáhne po rezervaci jiného skladu. Raději ať
 * dohlídka zkouší dál, než aby urgent přistál cizímu dispečerovi.
 */
function tscNajdiRezervaci_(datum, pobocka, sklad) {
  const kod = String(pobocka).toUpperCase().trim();
  const kodSkladu = String(sklad || '').toUpperCase().trim();

  let rezervace = tscRezervaceDne_(datum);
  if (!rezervace.length) return null;

  if (kodSkladu) {
    const mapaRamp = tscSkladRampy_();
    rezervace = rezervace.filter(r => tscSkladRezervace_(r, mapaRamp) === kodSkladu);
    if (!rezervace.length) return null;
  }

  // Dotazy po 15 ID – delší URL TSC odmítá.
  for (let i = 0; i < rezervace.length; i += 15) {
    const davka = rezervace.slice(i, i + 15);
    const filtr = davka.map(r => 'ReservationId eq ' + r.Id).join(' or ');
    const dodavky = tscGet_('/ReservationDelivery?$filter=' + encodeURIComponent(filtr)).value || [];

    for (let j = 0; j < dodavky.length; j++) {
      const pobocky = String(dodavky[j].OrderNumber || '').toUpperCase();
      // Hledá se celý kód, ne kus – P20 nesmí sednout na P200.
      if (pobocky.split(/[^A-Z0-9]+/).indexOf(kod) !== -1) {
        const nalezena = davka.filter(r => r.Id === dodavky[j].ReservationId)[0];
        if (nalezena) return nalezena;
      }
    }
  }

  return null;
}

/**
 * Adresy jedné rezervace. Id je GUID a různé verze OData chtějí klíč
 * jinak – holý, nebo zabalený v `guid'…'`. Zkouší se obojí, ať to
 * nespadne na formalitě.
 */
function tscCestyRezervace_(id) {
  const s = String(id).trim();
  const cesty = ['/Reservation(' + s + ')'];
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s)) {
    cesty.push("/Reservation(guid'" + s + "')");
  }
  return cesty;
}

/** Přečte rezervaci podle Id. */
function tscCtiRezervaci_(id) {
  const cesty = tscCestyRezervace_(id);
  for (let i = 0; i < cesty.length; i++) {
    try {
      return tscGet_(cesty[i]);
    } catch (err) {
      if (i === cesty.length - 1) throw err;
    }
  }
}

/** Přidá urgent segment do poznámky, aniž by přepsal, co tam už je. */
function tscSlozPoznamku_(stavajici, segment) {
  const text = String(stavajici || '').trim();
  if (!text) return segment;
  if (text.indexOf(segment) !== -1) return text;   // už tam je, nezdvojovat
  return text + TSC_ODDELOVAC + segment;
}

// Stavy, které se píšou do sloupce TSC v listu ROTACE. Začátek řetězce
// rozhoduje, jestli to dohlídka zkusí znovu – proto jsou to konstanty.
const TSC_STAV_OK = 'zapsáno';
const TSC_STAV_CEKA = 'čeká na rezervaci';
const TSC_STAV_CHYBA = 'CHYBA';
const TSC_STAV_VYPNUTO = 'nanečisto';
const TSC_STAV_BEZ_PRISTUPU = 'bez přístupu';

/**
 * Hlavní vstup: k rezervaci na pobočku přidat poznámku o rotaci.
 * Volá se při zápisu požadavku do tabulky a pak z dohlídky.
 *
 * Nikdy nevyhazuje chybu ven – rotace nesmí spadnout na tom, že TSC
 * neodpovídá. Vrací krátký stav, který se píše na řádek požadavku,
 * takže je v tabulce na první pohled vidět, co se nezapsalo.
 */
function tscPoznamkaKRotaci_(id, pobocka, stroj, nakladka, sklad) {
  const segment = String(pobocka).toUpperCase().trim() + ' ' + TSC_KATEGORIE +
    ' rotace ' + String(stroj).toUpperCase().trim();
  const kdy = formatDatumCas_(new Date());

  try {
    if (!vlastnost_('TSC_USERNAME')) {
      log_('TSC POZNÁMKA', id, 'PŘESKOČENO',
        'Nejsou nastavené TSC_USERNAME / TSC_PASSWORD. Zapsalo by se: ' + segment);
      return TSC_STAV_BEZ_PRISTUPU + ' – chybí TSC_USERNAME';
    }

    const datum = nakladka instanceof Date ? nakladka : new Date(String(nakladka).replace(' ', 'T'));
    if (isNaN(datum)) {
      log_('TSC POZNÁMKA', id, 'CHYBA', 'Nečitelný termín nakládky: ' + nakladka);
      return TSC_STAV_CHYBA + ' – nečitelný termín nakládky';
    }

    const rezervace = tscNajdiRezervaci_(datum, pobocka, sklad);
    if (!rezervace) {
      // Běžný stav, ne chyba: požadavek chodí dřív, než dispečer naplánuje
      // nakládku. Dohlídka to zkusí znovu, dokud termín neuplyne.
      log_('TSC POZNÁMKA', id, 'NENALEZENO',
        'Na ' + Utilities.formatDate(datum, Session.getScriptTimeZone(), 'd.M.yyyy') +
        ' zatím není rezervace ze ' + (sklad || '(sklad neuveden)') +
        ' na ' + pobocka + '. Zkusí se znovu.');
      return TSC_STAV_CEKA + ' (naposledy ' + kdy + ')';
    }

    const nova = tscSlozPoznamku_(rezervace.Note, segment);
    if (nova === rezervace.Note) {
      log_('TSC POZNÁMKA', id, 'OK', 'Poznámka už tam byla.');
      return TSC_STAV_OK + ' – už tam byla';
    }

    if (!tscZapisujeme_()) {
      log_('TSC POZNÁMKA', id, 'NANEČISTO',
        'Rezervace ' + rezervace.Id + ' | zapsalo by se: ' + nova +
        ' | zapnout vlastností TSC_ZAPIS = ANO');
      return TSC_STAV_VYPNUTO + ' – zapnout TSC_ZAPIS = ANO';
    }

    tscZapisPoznamku_(rezervace.Id, nova);
    log_('TSC POZNÁMKA', id, 'OK', 'Rezervace ' + rezervace.Id + ': ' + segment);
    return TSC_STAV_OK + ' ' + kdy;

  } catch (err) {
    // TSC je cizí systém. Když nejede, rotace jede dál.
    log_('TSC POZNÁMKA', id, 'CHYBA', err.message + ' | zapsalo by se: ' + segment);
    return TSC_STAV_CHYBA + ' – ' + err.message;
  }
}

/** Má smysl zkoušet znovu? Hotové a nanečisto se nechává být. */
function tscZkusitZnovu_(stav) {
  const text = String(stav || '').trim();
  if (!text) return true;
  if (text.indexOf(TSC_STAV_OK) === 0) return false;
  if (text.indexOf(TSC_STAV_VYPNUTO) === 0) return false;
  return true;
}

/**
 * Dohlídka: projde požadavky, u kterých se poznámka ještě nezapsala,
 * a zkusí to znovu. Běží v minutové kontrole.
 *
 * Důvod: požadavek od půjčovny obvykle přijde dřív, než dispečer rezervaci
 * na ten den vůbec založí. Jediný pokus při zápisu by tím pádem skoro vždy
 * minul a o urgentu by se dispečink nedozvěděl.
 *
 * Zkouší se jen požadavky, které ještě nejsou odbavené a jejichž nakládka
 * nebyla dřív než včera – po termínu už to nemá komu pomoct.
 */
function dohlednejTsc() {
  const list = list_(LIST_ROTACE);
  const posledni = list.getLastRow();
  if (posledni < 2) return;

  const hodnoty = list.getRange(2, 1, posledni - 1, SL_POCET).getValues();
  const vcera = new Date(Date.now() - 24 * 60 * 60 * 1000);
  let zkouseno = 0, zapsano = 0;

  hodnoty.forEach((radek, index) => {
    const stav = radek[SL.STAV - 1];
    if (stav !== STAV_V_PRIPRAVE && stav !== STAV_K_VYDEJI) return;
    if (!tscZkusitZnovu_(radek[SL.TSC - 1])) return;

    const nakladka = radek[SL.NAKLADKA - 1];
    const datum = nakladka instanceof Date ? nakladka : new Date(String(nakladka).replace(' ', 'T'));
    if (isNaN(datum) || datum < vcera) return;

    zkouseno++;
    const vysledek = tscPoznamkaKRotaci_(radek[SL.ID - 1], radek[SL.POBOCKA - 1],
      radek[SL.STROJ_POZ - 1], datum, radek[SL.SKLAD - 1]);
    list.getRange(index + 2, SL.TSC).setValue(vysledek);
    if (String(vysledek).indexOf(TSC_STAV_OK) === 0) zapsano++;
  });

  if (zkouseno) {
    Logger.log('Dohlídka TSC: zkoušeno ' + zkouseno + ', zapsáno ' + zapsano + '.');
  }
}

/**
 * Zápis poznámky. OData v1 je pro zápis rezervací záměrně omezené –
 * Note je ale jedno z mála polí, které PATCH pustí dovnitř.
 */
function tscZapisPoznamku_(idRezervace, poznamka) {
  const varianty = tscCestyZapisu_(idRezervace);
  const pokusy = [];

  for (let i = 0; i < varianty.length; i++) {
    const kod = tscZkusZapis_(varianty[i], poznamka);
    pokusy.push(varianty[i].popis + ' → ' + kod);
    if (kod >= 200 && kod < 300) return;   // první, která projde, stačí
  }

  // Vypisují se všechny pokusy – u 404 je jinak nepoznat,
  // jestli je špatně adresa, nebo sloveso.
  throw new Error('Zápis poznámky neprošel: ' + pokusy.join(' | '));
}

/**
 * Varianty, kterými se zkouší zapsat poznámka. První je ta, která
 * doopravdy funguje; ostatní jsou záchrana, kdyby se rozhraní změnilo.
 *
 * ⚠ Zápis poznámky je **`PUT /Reservation(<guid>)/Patch`**, tělo
 * `{ "Note": "…" }`. Ano, sloveso PUT na akci jménem Patch – zvláštní,
 * ale je to jediná kombinace, kterou TSC přijme. Vyzkoušeno všech devět
 * kombinací adresy a slovesa (`tscTest8Slovesa`, 16. 12. 2026):
 *
 *   PUT   /Reservation(id)/Patch                 → 204  ✅
 *   POST  /Reservation(id)/Patch                 → 405
 *   cokoliv na /Reservation(id)/TSC.API.ODATA.Patch → 404
 *   PATCH /Reservation(id)                       → 404
 *
 * Jmenný prostor se do adresy NEPÍŠE, i když je akce v metadatech
 * uvedená v `TSC.API.ODATA`. S ním je výsledek 404.
 */
const TSC_JMENNY_PROSTOR = 'TSC.API.ODATA';

function tscCestyZapisu_(id) {
  const varianty = [];
  tscCestyRezervace_(id).forEach(cesta => {
    varianty.push({ popis: 'PUT ' + cesta + '/Patch',
      cesta: cesta + '/Patch', metoda: 'put' });
    varianty.push({ popis: 'POST ' + cesta + '/Patch',
      cesta: cesta + '/Patch', metoda: 'post' });
    varianty.push({ popis: 'PUT ' + cesta + '/' + TSC_JMENNY_PROSTOR + '.Patch',
      cesta: cesta + '/' + TSC_JMENNY_PROSTOR + '.Patch', metoda: 'put' });
  });
  return varianty;
}

function tscZkusZapis_(pokus, poznamka) {
  const hlavicky = { Authorization: 'Bearer ' + tscToken_() };
  if (pokus.override) hlavicky['X-HTTP-Method-Override'] = pokus.override;

  const odpoved = UrlFetchApp.fetch(TSC_API_V1 + pokus.cesta, {
    method: pokus.metoda,
    contentType: 'application/json',
    headers: hlavicky,
    payload: JSON.stringify({ Note: poznamka }),
    muteHttpExceptions: true
  });

  return odpoved.getResponseCode();
}

/**
 * Odebere náš segment z poznámky, zbytek nechá být.
 *
 * Úklid po zkoušce. V ostrém systému musí jít každý zápis vzít zpátky,
 * jinak po testování zůstanou v poznámkách nesmysly a dispečink přestane
 * poznámkám věřit.
 */
function tscOdeberSegment_(stavajici, segment) {
  return String(stavajici || '')
    .split(TSC_ODDELOVAC)
    .map(c => c.trim())
    .filter(c => c && c !== segment)
    .join(TSC_ODDELOVAC);
}

/** Zkouška nanečisto: najde rezervaci a ukáže, co by se zapsalo. */
function zkusTscPoznamku() {
  const zitra = new Date(Date.now() + 24 * 60 * 60 * 1000);
  Logger.log('Zápis zapnutý: ' + (tscZapisujeme_() ? 'ANO' : 'ne – jen nanečisto'));
  tscPoznamkaKRotaci_('ZKOUSKA', 'P130', 'TEST', zitra, 'S096');
  Logger.log('Výsledek je v listu ' + LIST_LOG + '.');
}
