// ============================================================
// Skladová zásoba strojů na CS.
// Dnes ji nikdo jiný nevede, takže ji drží tenhle list. Přírůstek při příjmu,
// úbytek při výdeji. Pro zkoušku se naplní vymyšlenými stroji – viz 50-setup.js.
// ============================================================

// PP = kód položky z listu DATA (`PP00098`). Je to půjčovní číselník, ale
// JINÉ číslování než PSK z požadavku: `PP00098` a `PSK0089` je tentýž typ
// stroje. Dokud od půjčovny nemáme převodník, drží se oba kódy vedle sebe –
// PSK přijde v požadavku, PP se načte při příjmu z dokladu.
const ZS = { STROJ: 1, PSK: 2, NAZEV: 3, SKLAD: 4, LOKACE: 5, STAV: 6, POHYB: 7, PP: 8 };
const ZS_POCET = 8;

const ZASOBA_NA_SKLADE = 'na skladě';
const ZASOBA_VYDANO = 'vydáno';

function zasobaVse_() {
  const list = list_(LIST_ZASOBA);
  const posledni = list.getLastRow();
  if (posledni < 2) return [];

  return list.getRange(2, 1, posledni - 1, ZS_POCET).getValues().map((radek, i) => ({
    radek: i + 2,
    stroj: String(radek[ZS.STROJ - 1]).toUpperCase().trim(),
    psk: String(radek[ZS.PSK - 1]).toUpperCase().trim(),
    nazev: radek[ZS.NAZEV - 1],
    sklad: String(radek[ZS.SKLAD - 1]).toUpperCase().trim(),
    lokace: radek[ZS.LOKACE - 1],
    stav: radek[ZS.STAV - 1],
    pp: String(radek[ZS.PP - 1] || '').toUpperCase().trim()
  }));
}

function zasobaNajdiStroj_(idStroje) {
  const hledany = String(idStroje).toUpperCase().trim();
  return zasobaVse_().filter(s => s.stroj === hledany)[0] || null;
}

/**
 * Co na skladě leží ze stejné skupiny – nabídka náhrady, když kus nejde vydat.
 *
 * Skupina může přijít jako PSK (z požadavku) nebo PP (z dokladu). Porovnává se
 * proti obojímu, protože stroj přijatý přes doklad má vyplněné PP a stroj
 * z požadavku PSK. Dokud od půjčovny nemáme převodník, je tohle jediný způsob,
 * jak se oba světy potkají.
 */
function zasobaSkupina_(skupina, sklad) {
  const hledana = String(skupina).toUpperCase().trim();
  const kdeSklad = String(sklad).toUpperCase().trim();
  if (!hledana) return [];

  return zasobaVse_().filter(s =>
    (s.psk === hledana || s.pp === hledana) &&
    s.sklad === kdeSklad && s.stav === ZASOBA_NA_SKLADE
  );
}

function zasobaOznacVydano_(radek) {
  const list = list_(LIST_ZASOBA);
  list.getRange(radek, ZS.STAV).setValue(ZASOBA_VYDANO);
  list.getRange(radek, ZS.POHYB).setValue(new Date());
  list.getRange(radek, 1, 1, ZS_POCET).setBackground('#efefef');
}

/**
 * Příjem stroje na CS – přibude do zásoby, nebo se vrátí ten, co odjel.
 * `pp` je nepovinné: z dokladu přijde, z listu POHYBY ne. Už zapsané PP
 * se prázdnou hodnotou nepřemazává.
 */
function zasobaPrijem_(idStroje, psk, nazev, sklad, lokace, pp) {
  const list = list_(LIST_ZASOBA);
  const existujici = zasobaNajdiStroj_(idStroje);
  const kodPp = String(pp || '').toUpperCase().trim();

  if (existujici) {
    list.getRange(existujici.radek, ZS.SKLAD).setValue(String(sklad).toUpperCase());
    list.getRange(existujici.radek, ZS.LOKACE).setValue(lokace || '');
    list.getRange(existujici.radek, ZS.STAV).setValue(ZASOBA_NA_SKLADE);
    list.getRange(existujici.radek, ZS.POHYB).setValue(new Date());
    if (kodPp) list.getRange(existujici.radek, ZS.PP).setValue(kodPp);
    // Skupina se doplní, až když ji známe – prázdnou se nikdy nemaže.
    if (psk && !existujici.psk) {
      list.getRange(existujici.radek, ZS.PSK).setValue(String(psk).toUpperCase());
    }
    list.getRange(existujici.radek, 1, 1, ZS_POCET).setBackground(null);
    return existujici.radek;
  }

  list.appendRow([
    String(idStroje).toUpperCase(), String(psk || '').toUpperCase(), nazev || '',
    String(sklad).toUpperCase(), lokace || '', ZASOBA_NA_SKLADE, new Date(), kodPp
  ]);
  return list.getLastRow();
}
