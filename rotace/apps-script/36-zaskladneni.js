// ============================================================
// Zaskladnění: přijatému zboží se doplní regál
// ============================================================
// Příjem zapíše řádek s lokací „nezaskladněno". Tady se doplní regál –
// skladník naskenuje štítek lokace a tím se v ZASOBA_CS objeví, kde to leží.
//
// Proč dva kroky a ne jeden: při příjmu stojí skladník u auta a potřebuje
// hlavně odbavit doklad. Regály obchází až potom, s vozíkem. Jeden krok by
// ho nutil rozhodnout o místě dřív, než ví, kam se co vejde.
//
// Zaskladňuje se i příslušenství – to ID stroje nemá a drží ho klíč
// `<PSP>#<pořadí>` (viz 30-zasoba.js).

/** Platné kódy regálů – stejné, jaké se tisknou na štítky (lokace.html). */
const PATRA_REGALU = ['00', '01', '02', '03', '04', '05', '06'];
const REGAL_OD = 6;
const REGAL_DO = 31;

function seznamLokaci_() {
  const seznam = [];

  // Vnitřní hala: H1-I-<regál 06..31>-<patro 00..06>
  for (let regal = REGAL_OD; regal <= REGAL_DO; regal++) {
    const cislo = ('0' + regal).slice(-2);
    PATRA_REGALU.forEach(patro => seznam.push('H1-I-' + cislo + '-' + patro));
  }

  // Venkovní plochy: V1-H-01..13 a V1-I-01..13
  ['H', 'I'].forEach(rada => {
    for (let cislo = 1; cislo <= 13; cislo++) {
      seznam.push('V1-' + rada + '-' + ('0' + cislo).slice(-2));
    }
  });

  return seznam;
}

/**
 * Kód z naskenovaného štítku. Čtečka někdy přilepí mezeru nebo konec řádku,
 * takže se porovnává proti seznamu, ne jen na tvar.
 */
function overLokaci_(lokace) {
  const kod = String(lokace || '').toUpperCase().replace(/\s+/g, '').trim();
  if (!kod) throw new Error('Chybí lokace.');

  if (seznamLokaci_().indexOf(kod) === -1) {
    throw new Error('Lokace „' + kod + '" neexistuje. Naskenuj štítek regálu.');
  }
  return kod;
}

/**
 * Co čeká na zaskladnění – seskupené po dokladech.
 * Jen vlastní sklad: skladník z Prostějova nemá co zaskladňovat v Úžicích.
 */
function zaskladneniSeznam_(sklad) {
  const kdeSklad = String(sklad).toUpperCase().trim();

  const ceka = zasobaVse_().filter(s =>
    s.sklad === kdeSklad &&
    s.lokace === LOKACE_NEZASKLADNENO &&
    s.stav !== ZASOBA_VYDANO
  );

  const doklady = {};
  ceka.forEach(s => {
    // Řádek bez dokladu (naskladněný z POHYBY) spadne pod vlastní hlavičku,
    // ať se neztratí – zaskladnit se musí stejně.
    const psp = s.doklad || 'BEZ DOKLADU';
    if (!doklady[psp]) doklady[psp] = { psp: psp, polozky: [] };

    doklady[psp].polozky.push({
      klic: s.klic,
      stroj: s.stroj,
      nazev: s.nazev,
      pp: s.pp,
      poskozeno: s.stav === ZASOBA_POSKOZENO,
      poznamka: s.poznamka
    });
  });

  return Object.keys(doklady).sort().map(psp => doklady[psp]);
}

/** Naskenovaná lokace se zapíše k položce. */
function zaskladniPolozku_(klic, lokace, kdo) {
  const kod = overLokaci_(lokace);
  const polozka = zasobaZaskladni_(klic, kod, kdo.sklad);

  log_('ZASKLADNĚNÍ', klic, 'OK',
    kod + ', ' + kdo.sklad + (polozka.doklad ? ', ' + polozka.doklad : '') +
    ', zaskladnil ' + kdo.jmeno);

  return { klic: klic, lokace: kod, stroj: polozka.stroj, nazev: polozka.nazev };
}
