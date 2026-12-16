// ============================================================
// Sady: co jede se strojem
// ============================================================
// Půjčovna k 1. fázi dodala soupis vazeb. Tři druhy, a liší se tím,
// jestli to skladník má přiložit:
//
//   Příslušenství      – jede se strojem VŽDY (kufr, nádoba na kondenzát,
//                        akumulátor, nabíječka). V aplikaci předzaškrtnuté.
//   Doplňky            – jen někdy, určuje PM (transportní vozík, redukce).
//   Související stroj  – stroje, co jedou spolu (pila + kotouč, vibrátor
//                        + zdroj). Taky jen podle PM.
//
// Vazby žijí v listu SADY, ne v kódu – PM je bude měnit a kvůli každé
// změně se nebude nasazovat nová verze skriptu. Do listu se naplní
// jednorázově z 52-sady-data.js funkcí `naplnSady()`.

const SADY_HLAVICKA = [
  'PSK', 'PP stroje', 'Typ vazby', 'PP doplňku', 'Název', 'Množství', 'Sada'
];

const SA = { PSK: 1, PP: 2, TYP: 3, PP_DOPLNKU: 4, NAZEV: 5, MNOZSTVI: 6, SADA: 7 };

/** Jede to se strojem vždycky, nebo o tom rozhoduje PM? */
function sadaJedeVzdy_(typVazby) {
  return String(typVazby || '').toLowerCase().indexOf('příslušenství') === 0;
}

/**
 * Co patří ke stroji. Hledá se podle PSK i podle PP – požadavek nese PSK,
 * doklad PP a převodník mezi nimi je právě tenhle list.
 */
function sadyKeStroji_(psk, pp) {
  const list = tabulka_().getSheetByName(LIST_SADY);
  if (!list) return [];

  const posledni = list.getLastRow();
  if (posledni < 2) return [];

  const klicPsk = String(psk || '').toUpperCase().trim();
  const klicPp = String(pp || '').toUpperCase().trim();
  if (!klicPsk && !klicPp) return [];

  const hodnoty = list.getRange(2, 1, posledni - 1, SADY_HLAVICKA.length).getValues();
  const vysledek = [];
  const videne = {};

  hodnoty.forEach(radek => {
    const radekPsk = String(radek[SA.PSK - 1] || '').toUpperCase().trim();
    const radekPp = String(radek[SA.PP - 1] || '').toUpperCase().trim();

    if (!(klicPsk && radekPsk === klicPsk) && !(klicPp && radekPp === klicPp)) return;

    const nazev = String(radek[SA.NAZEV - 1] || '').trim();
    if (!nazev) return;

    const typ = String(radek[SA.TYP - 1] || '').trim();

    const ppDoplnku = String(radek[SA.PP_DOPLNKU - 1] || '').trim();

    // Tentýž doplněk bývá na víc řádcích (různá PP téhož stroje) – nezdvojovat.
    // Do klíče patří i PP doplňku: pila má sedm různých kotoučů, co se všechny
    // jmenují „DIA kotouč řezný pr. 305 mm". Bez PP by z nich zbyl jeden
    // a skladník by nevěděl, který má přiložit.
    const klic = (typ + '|' + nazev + '|' + ppDoplnku).toLowerCase();
    if (videne[klic]) return;
    videne[klic] = true;

    vysledek.push({
      nazev: nazev,
      typ: typ,
      mnozstvi: String(radek[SA.MNOZSTVI - 1] || '').trim(),
      pp: ppDoplnku,
      sada: String(radek[SA.SADA - 1] || '').trim(),
      vzdy: sadaJedeVzdy_(typ)
    });
  });

  // Nahoru to, co jede vždycky – skladník má nejdřív vidět povinné kusy.
  vysledek.sort((a, b) => (b.vzdy ? 1 : 0) - (a.vzdy ? 1 : 0) ||
    String(a.nazev).localeCompare(String(b.nazev)));

  return vysledek;
}

/**
 * Jednorázově naplní list SADY ze souboru 52-sady-data.js.
 * Pouští se ručně z editoru. Co je v listu, se přepíše.
 */
function naplnSady() {
  const ss = tabulka_();
  const list = zalozList_(ss, LIST_SADY, SADY_HLAVICKA);

  if (list.getLastRow() > 1) {
    list.getRange(2, 1, list.getLastRow() - 1, SADY_HLAVICKA.length).clearContent();
  }

  list.getRange(2, 1, SADY_DATA.length, SADY_HLAVICKA.length).setValues(SADY_DATA);
  SpreadsheetApp.flush();

  const pocty = {};
  SADY_DATA.forEach(r => { pocty[r[2]] = (pocty[r[2]] || 0) + 1; });

  const zprava = 'Do listu ' + LIST_SADY + ' zapsáno ' + SADY_DATA.length + ' vazeb: ' +
    Object.keys(pocty).sort().map(t => t + ' ' + pocty[t]).join(', ');

  Logger.log(zprava);
  return zprava;
}
