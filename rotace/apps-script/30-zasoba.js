// ============================================================
// Skladová zásoba na CS.
// Dnes ji nikdo jiný nevede, takže ji drží tenhle list. Přírůstek při příjmu,
// úbytek při výdeji. Pro zkoušku se naplní vymyšlenými stroji – viz 50-setup.js.
// ============================================================
//
// Do zásoby patří JEN to, co na CS zůstává – doklad s vykládkou S09x.
// Stroj, co jede z pobočky na pobočku přes CS, se tu neobjeví: ten jen projíždí
// a odbavuje ho WMS.
//
// PP = kód položky z listu DATA (`PP00098`). Je to půjčovní číselník, ale
// JINÉ číslování než PSK z požadavku: `PP00098` a `PSK0089` je tentýž typ
// stroje. Dokud od půjčovny nemáme převodník, drží se oba kódy vedle sebe –
// PSK přijde v požadavku, PP se načte při příjmu z dokladu.
//
// KLÍČ je identita řádku. U stroje je to jeho ID. Příslušenství ID stroje nemá,
// a přesto se zaskladňuje, takže dostane `<PSP>#<pořadí na dokladu>`.
// Výdej pracuje dál jen se stroji, takže se ho to netýká.

const ZS = {
  STROJ: 1, PSK: 2, NAZEV: 3, SKLAD: 4, LOKACE: 5, STAV: 6, POHYB: 7,
  PP: 8, DOKLAD: 9, POZNAMKA: 10, KLIC: 11,
  // Pro který požadavek je kus přichystaný – tím je zamluvený.
  POZADAVEK: 12
};
const ZS_POCET = 12;

// Volné k výdeji. Až sem se stroj dostane zaskladněním na regál.
const ZASOBA_NA_SKLADE = 'na skladě';
// Přijato na CS, odloženo na hrubé lokaci, ale ještě ne na regále.
// K výdeji se NENABÍZÍ – dokud nemá regál, nikdo ho ve skladu nenajde.
const ZASOBA_PRIJATO = 'přijato';
// Vychystaný k rampě pro konkrétní požadavek. Tím je ZAMLUVENÝ – žádný
// jiný požadavek už ho nedostane, i když fyzicky pořád stojí na CS.
const ZASOBA_PRICHYSTANO = 'přichystáno';
const ZASOBA_VYDANO = 'vydáno';
// Stroj s vadou v evidenci zůstává, ale k výdeji se nikdy nenabídne.
const ZASOBA_POSKOZENO = 'poškozeno';
// Záloha pro naskladnění z listu POHYBY, kde lokace chybět může.
const LOKACE_NEZASKLADNENO = 'nezaskladněno';

function zasobaVse_() {
  const list = list_(LIST_ZASOBA);
  const posledni = list.getLastRow();
  if (posledni < 2) return [];

  return list.getRange(2, 1, posledni - 1, ZS_POCET).getValues().map((radek, i) => {
    const stroj = String(radek[ZS.STROJ - 1] || '').toUpperCase().trim();
    return {
      radek: i + 2,
      stroj: stroj,
      psk: String(radek[ZS.PSK - 1] || '').toUpperCase().trim(),
      nazev: radek[ZS.NAZEV - 1],
      sklad: String(radek[ZS.SKLAD - 1] || '').toUpperCase().trim(),
      lokace: String(radek[ZS.LOKACE - 1] || '').trim(),
      stav: radek[ZS.STAV - 1],
      pp: String(radek[ZS.PP - 1] || '').toUpperCase().trim(),
      doklad: String(radek[ZS.DOKLAD - 1] || '').toUpperCase().trim(),
      poznamka: String(radek[ZS.POZNAMKA - 1] || '').trim(),
      // Řádky zapsané před zavedením klíče ho nemají – u stroje je to jeho ID.
      klic: String(radek[ZS.KLIC - 1] || stroj).toUpperCase().trim(),
      pozadavek: String(radek[ZS.POZADAVEK - 1] || '').toUpperCase().trim()
    };
  });
}

function zasobaNajdiStroj_(idStroje) {
  const hledany = String(idStroje).toUpperCase().trim();
  if (!hledany) return null;
  return zasobaVse_().filter(s => s.stroj === hledany)[0] || null;
}

function zasobaNajdiKlic_(klic) {
  const hledany = String(klic).toUpperCase().trim();
  if (!hledany) return null;
  return zasobaVse_().filter(s => s.klic === hledany)[0] || null;
}

/**
 * Co na skladě leží ze stejné skupiny – nabídka náhrady, když kus nejde vydat.
 *
 * Skupina může přijít jako PSK (z požadavku) nebo PP (z dokladu). Porovnává se
 * proti obojímu, protože stroj přijatý přes doklad má vyplněné PP a stroj
 * z požadavku PSK. Dokud od půjčovny nemáme převodník, je tohle jediný způsob,
 * jak se oba světy potkají.
 *
 * Nabízí se jen skutečné stroje ve stavu „na skladě" – příslušenství nemá ID
 * stroje a poškozený kus má vlastní stav, takže obojí vypadne samo.
 */
function zasobaSkupina_(skupina, sklad) {
  const hledana = String(skupina).toUpperCase().trim();
  const kdeSklad = String(sklad).toUpperCase().trim();
  if (!hledana) return [];

  return zasobaVse_().filter(s =>
    s.stroj &&
    (s.psk === hledana || s.pp === hledana) &&
    s.sklad === kdeSklad && s.stav === ZASOBA_NA_SKLADE
  );
}

function zasobaOznacVydano_(radek) {
  const list = list_(LIST_ZASOBA);
  list.getRange(radek, ZS.STAV).setValue(ZASOBA_VYDANO);
  list.getRange(radek, ZS.POHYB).setValue(new Date());
  list.getRange(radek, ZS.POZADAVEK).setValue('');   // odjelo, zámluva padá
  list.getRange(radek, 1, 1, ZS_POCET).setBackground('#efefef');
}

/**
 * Zamluvení kusu pro požadavek. Od téhle chvíle ho žádný jiný požadavek
 * nedostane – ani ten, který hledá náhradu ve stejné skupině.
 */
function zasobaZamluv_(radek, idPozadavku, lokace) {
  const list = list_(LIST_ZASOBA);
  list.getRange(radek, ZS.LOKACE).setValue(String(lokace).toUpperCase().trim());
  list.getRange(radek, ZS.STAV).setValue(ZASOBA_PRICHYSTANO);
  list.getRange(radek, ZS.POZADAVEK).setValue(String(idPozadavku || '').toUpperCase());
  list.getRange(radek, ZS.POHYB).setValue(new Date());
  obarviZasobu_(list, radek, ZASOBA_PRICHYSTANO);
}

/**
 * Vrácení přichystaného kusu zpátky do skladu.
 *
 * Stroj stojí u rampy, ne v regále – proto se NEVRACÍ rovnou mezi volné,
 * ale do stavu „přijato". Tím spadne do Zaskladnění, kde mu skladník
 * naskenuje regál. Jinak by v tabulce svítila lokace u rampy jako regál.
 */
function zasobaVratDoSkladu_(radek, duvod) {
  const list = list_(LIST_ZASOBA);
  list.getRange(radek, ZS.STAV).setValue(ZASOBA_PRIJATO);
  list.getRange(radek, ZS.POZADAVEK).setValue('');
  list.getRange(radek, ZS.POZNAMKA).setValue(duvod || 'vráceno z nakládky');
  list.getRange(radek, ZS.POHYB).setValue(new Date());
  obarviZasobu_(list, radek, ZASOBA_PRIJATO);
}

/** Zruší zámluvu všech kusů přichystaných pro daný požadavek. */
function zasobaUvolniPozadavek_(idPozadavku, duvod) {
  const id = String(idPozadavku || '').toUpperCase().trim();
  if (!id) return 0;

  let uvolneno = 0;
  zasobaVse_().forEach(s => {
    if (s.pozadavek !== id || s.stav !== ZASOBA_PRICHYSTANO) return;
    zasobaVratDoSkladu_(s.radek, duvod);
    uvolneno++;
  });

  return uvolneno;
}

/**
 * Příjem na CS – přibude řádek do zásoby, nebo se vrátí ten, co odjel.
 *
 * Parametry jedním objektem, protože jich je hodně a pořadí by se pletlo:
 *   { klic, stroj, psk, nazev, sklad, lokace, pp, doklad, poznamka, stav }
 *
 * `pp` a `psk` se prázdnou hodnotou nikdy nepřemazávají – z dokladu přijde PP,
 * z požadavku PSK a každá cesta zná jen svoji půlku.
 */
function zasobaPrijem_(udaje) {
  const list = list_(LIST_ZASOBA);

  const stroj = String(udaje.stroj || '').toUpperCase().trim();
  const klic = String(udaje.klic || stroj).toUpperCase().trim();
  if (!klic) throw new Error('Příjem bez klíče – chybí ID stroje i doklad.');

  const kodPp = String(udaje.pp || '').toUpperCase().trim();
  const psk = String(udaje.psk || '').toUpperCase().trim();
  const stav = udaje.stav || ZASOBA_NA_SKLADE;
  const lokace = udaje.lokace || LOKACE_NEZASKLADNENO;
  const existujici = zasobaNajdiKlic_(klic);

  if (existujici) {
    list.getRange(existujici.radek, ZS.SKLAD).setValue(String(udaje.sklad).toUpperCase());
    list.getRange(existujici.radek, ZS.LOKACE).setValue(lokace);
    list.getRange(existujici.radek, ZS.STAV).setValue(stav);
    list.getRange(existujici.radek, ZS.POHYB).setValue(new Date());
    list.getRange(existujici.radek, ZS.KLIC).setValue(klic);
    if (kodPp) list.getRange(existujici.radek, ZS.PP).setValue(kodPp);
    if (psk && !existujici.psk) list.getRange(existujici.radek, ZS.PSK).setValue(psk);
    if (udaje.doklad) list.getRange(existujici.radek, ZS.DOKLAD).setValue(udaje.doklad);
    list.getRange(existujici.radek, ZS.POZNAMKA).setValue(udaje.poznamka || '');
    obarviZasobu_(list, existujici.radek, stav);
    return existujici.radek;
  }

  list.appendRow([
    stroj, psk, udaje.nazev || '', String(udaje.sklad).toUpperCase(),
    lokace, stav, new Date(), kodPp, udaje.doklad || '', udaje.poznamka || '', klic, ''
  ]);

  const radek = list.getLastRow();
  obarviZasobu_(list, radek, stav);
  return radek;
}

/**
 * Zaskladnění: hrubá lokace z příjmu se přepíše na skutečný regál
 * a položka se tím stává volnou k výdeji.
 *
 * Vrací položku tak, jak vypadala PŘED zápisem – volající z ní bere
 * předchozí lokaci do historie.
 */
function zasobaZaskladni_(klic, lokace, sklad) {
  const polozka = zasobaNajdiKlic_(klic);
  if (!polozka) throw new Error('Položka ' + klic + ' v zásobě není.');
  if (polozka.sklad !== String(sklad).toUpperCase().trim()) {
    throw new Error('Položka leží na ' + polozka.sklad + ', ne na ' + sklad + '.');
  }
  if (polozka.stav === ZASOBA_VYDANO) {
    throw new Error('Položka ' + klic + ' je už vydaná, zaskladnit ji nejde.');
  }

  // Poškozený kus si stav drží – zaskladněním se z něj volný stroj nestane.
  const novyStav = polozka.stav === ZASOBA_POSKOZENO ? ZASOBA_POSKOZENO : ZASOBA_NA_SKLADE;

  const list = list_(LIST_ZASOBA);
  list.getRange(polozka.radek, ZS.LOKACE).setValue(String(lokace).toUpperCase().trim());
  list.getRange(polozka.radek, ZS.STAV).setValue(novyStav);
  list.getRange(polozka.radek, ZS.POHYB).setValue(new Date());
  obarviZasobu_(list, polozka.radek, novyStav);

  return polozka;
}

/** Šedá = pryč, červená = vada, žlutá = čeká na regál, bílá = volné. */
function obarviZasobu_(list, radek, stav) {
  let barva = null;
  if (stav === ZASOBA_VYDANO) barva = '#efefef';
  else if (stav === ZASOBA_POSKOZENO) barva = '#f4cccc';
  else if (stav === ZASOBA_PRIJATO) barva = '#fff2cc';
  else if (stav === ZASOBA_PRICHYSTANO) barva = '#cfe2f3';

  list.getRange(radek, 1, 1, ZS_POCET).setBackground(barva);
}
