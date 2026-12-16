// ============================================================
// Chytrá rotace – robot. Samostatný projekt, NESAHÁ na ostrý provoz.
// ============================================================
// Vlastnosti skriptu (Nastavení projektu → Vlastnosti skriptu):
//   SHEET_ID       ID cvičné tabulky Půjčovna
//   RT_TOKEN       token do helpdesku (zkopírovat z projektu Půjčovna_skript)
//   ROTACE_TOKEN   heslo, které musí poslat čtečka (vymyslet libovolné)
// ============================================================

const RT_BASE_URL = 'https://helpdesk.dek.cz';

// Fronta, do které požadavek spadne jako první. Robot z ní jen ČTE a sahá
// výhradně na ticketky, které mají v předmětu ROTACE a v těle náš blok.
// Všechno ostatní v té frontě patří kolegům a nesmíme se toho dotknout.
const RT_FRONTA_VSTUP = 'Centralni sklad 1 - Uzice S095';

// Fronta, kam robot požadavek přehodí, aby nezacláněl v hlavní frontě.
// Založena správcem helpdesku 4. 12. 2026 – název musí sedět PŘESNĚ.
const RT_FRONTA_ROTACE = 'Rotace stroju pujcovny na CS';

// Předmět, podle kterého robot pozná svoje ticketky.
const PREDMET_KLIC = 'ROTACE';

// Kolik ticketů nanejvýš projít v jednom běhu. Vstupní fronta je rušná a na
// každý ticket je potřeba jeden dotaz navíc; Apps Script má na běh 6 minut.
const MAX_TICKETU_NA_BEH = 30;

// Značky bloku v těle požadavku.
const BLOK_START = '### POZADAVEK ROTACE v1';
const BLOK_KONEC = '### KONEC';

const LIST_ROTACE = 'ROTACE';
const LIST_ZASOBA = 'ZASOBA_CS';
const LIST_ZAVADY = 'ZAVADY';
// Hrubé lokace, které se nabízejí při příjmu. List patří WMS, rotace do něj
// jen přidala sloupec Sklad – aby měl každý sklad svoje místa.
const LIST_LOKACE = 'LOKACE';
// Co jede se strojem – příslušenství, doplňky, související stroje.
const LIST_SADY = 'SADY';
// Inventura: jeden řádek = jedna počítaná položka, plus přehled běhů.
const LIST_INVENTURA = 'INVENTURA';
const LIST_INVENTURA_BEHY = 'INVENTURY';
// Historie: každý krok skladníka = jeden řádek. Vlastní list, ne WMS POHYBY –
// dva zapisovatelé nad jedním listem = rozsypaná historie.
const LIST_POHYBY_ROTACE = 'ROTACE_POHYBY';
const LIST_LOG = 'ROTACE_LOG';
const LIST_CONTROL = 'ROTACE_CONTROL';

// Stavy řádku v listu ROTACE
const STAV_NOVY = 'nový';
// Požadavek nejdřív čeká na vychystání, teprve vyskladněním jde na nakládku.
const STAV_V_PRIPRAVE = 'v přípravě';
const STAV_K_VYDEJI = 'k výdeji';
const STAV_NALOZENO = 'naloženo (čeká PSP)';
const STAV_UZAVRENO = 'uzavřeno';
const STAV_ZRUSENO = 'zrušeno';
const STAV_NESPLNENO = 'nesplněno';

// Sklady, ze kterých se stroje vydávají. Přidáno S095 (4. 12. 2026) –
// požadavky z aplikace půjčovny na něj reálně chodí.
// Pozor: přidat sklad sem nestačí, viz 20_projekty/chytra-rotace/STAV.md.
const SKLADY = {
  S096: 'CS2 Úžice',
  S095: 'CS1 Úžice',
  S093: 'CS1 Prostějov'
};

// Verze backendu. JEDINÉ místo, kde je napsaná – `ping` ji jen vrací.
// Čtečka má svoje číslo v index.html (nasazuje se zvlášť, přes GitHub
// Pages) a v ozubeném kolečku se obě porovnají. Stará čtečka proti novému
// robotovi je zrada, kterou nikdo nepozná, dokud něco neselže.
const VERZE_BACKENDU = '3.7';

/**
 * Práce, při které si dva skladníci nesmí vlézt do zelí.
 *
 * ⚠ NEVNOŘOVAT. Zámek drží vždycky jen ta funkce, kterou volá webová
 * aplikace; vnitřní funkce ho nemají. Vnořený zámek sice Apps Script
 * téže exekuci nejspíš vrátí, ale spoléhat se na to nebudeme.
 */
function sZamkem_(co) {
  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) {
    throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');
  }
  try {
    return co();
  } finally {
    zamek.releaseLock();
  }
}

function vlastnost_(klic) {
  return PropertiesService.getScriptProperties().getProperty(klic) || '';
}

function tabulka_() {
  const id = vlastnost_('SHEET_ID');
  if (!id) throw new Error('Chybí vlastnost skriptu SHEET_ID.');
  return SpreadsheetApp.openById(id);
}

function list_(nazev) {
  const list = tabulka_().getSheetByName(nazev);
  if (!list) throw new Error('V tabulce chybí list ' + nazev + '. Spusť nastavTabulku().');
  return list;
}

function log_(akce, klic, vysledek, poznamka) {
  try {
    list_(LIST_LOG).appendRow([new Date(), akce, klic || '', vysledek || '', poznamka || '']);
  } catch (err) {
    Logger.log('LOG selhal: ' + err.message);
  }
}

function hodnotaControl_(klic) {
  const list = list_(LIST_CONTROL);
  const posledni = list.getLastRow();
  if (posledni < 1) return '';
  const hodnoty = list.getRange(1, 1, posledni, 2).getValues();
  for (const radek of hodnoty) if (radek[0] === klic) return radek[1];
  return '';
}

function nastavControl_(klic, hodnota) {
  const list = list_(LIST_CONTROL);
  const posledni = list.getLastRow();
  if (posledni >= 1) {
    const hodnoty = list.getRange(1, 1, posledni, 2).getValues();
    for (let i = 0; i < hodnoty.length; i++) {
      if (hodnoty[i][0] === klic) {
        list.getRange(i + 1, 2).setValue(hodnota);
        return;
      }
    }
  }
  list.appendRow([klic, hodnota]);
}

function formatDatumCas_(datum) {
  return Utilities.formatDate(datum, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

/**
 * Čas nakládky pro čtečku, vždy jako `RRRR-MM-DD HH:MM`.
 *
 * Do tabulky se zapisuje text, ale Sheets si ho převede na datum. Při čtení
 * pak vyleze objekt Date a prosté String() z něj udělá „Mon Nov 23 2026…",
 * což skladníkovi nic neřekne. Proto se formátuje tady, na jednom místě.
 */
function formatNakladku_(hodnota) {
  if (hodnota instanceof Date) {
    return Utilities.formatDate(hodnota, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  }
  return String(hodnota || '').trim();
}
