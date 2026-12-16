// ============================================================
// Inventura
// ============================================================
// Dva druhy, protože na CS leží dvě různé věci:
//
//   zásoba  – vlastní stroje rotace, to, co je v ZASOBA_CS
//   převoz  – stroje, které na CS jen čekají na odeslání jinam.
//             Ty v naší zásobě nejsou, odbavuje je WMS; soupis se
//             skládá z listu DATA (přijato na CS, zatím neodesláno).
//
// ⚠ KLÍČOVÉ ROZHODNUTÍ: SOUPIS SE POŘÍDÍ NA ZAČÁTKU A ULOŽÍ SE.
// Během inventury se dál vydává a přijímá. Kdyby se „co mělo být"
// počítalo až na konci, vyšly by rozdíly, které nikdo neudělal –
// stroj vydaný v poledne by chyběl, i když odjel správně.
// Proto se při zahájení zapíšou všechny očekávané položky se stavem
// „čeká" a skladník je jen překlápí na „nalezeno".
//
// Z toho pak výstup padá sám:
//   co mělo být a není   = řádky, co zůstaly ve stavu „čeká"
//   co je a nemělo být    = řádky „navíc" a „dopřijato"

const INV_HLAVICKA = [
  'Čas', 'Inventura', 'Druh', 'Sklad', 'Lokace', 'Klíč', 'ID stroje',
  'Název', 'PP', 'Doklad', 'Lokace dle evidence', 'Výsledek', 'Jak',
  'Kdo', 'Poznámka'
];

const IN = {
  CAS: 1, BEH: 2, DRUH: 3, SKLAD: 4, LOKACE: 5, KLIC: 6, STROJ: 7,
  NAZEV: 8, PP: 9, DOKLAD: 10, LOKACE_EVID: 11, VYSLEDEK: 12, JAK: 13,
  KDO: 14, POZNAMKA: 15
};

const INV_BEHY_HLAVICKA = [
  'Inventura', 'Druh', 'Sklad', 'Začátek', 'Konec', 'Zahájil',
  'Očekáváno', 'Nalezeno', 'Chybí', 'Navíc', 'Stav'
];

const IB = {
  ID: 1, DRUH: 2, SKLAD: 3, ZACATEK: 4, KONEC: 5, KDO: 6,
  OCEKAVANO: 7, NALEZENO: 8, CHYBI: 9, NAVIC: 10, STAV: 11
};

const INV_DRUH_ZASOBA = 'zásoba';
const INV_DRUH_PREVOZ = 'převoz';

const INV_CEKA = 'čeká';
const INV_NALEZENO = 'nalezeno';
const INV_JINDE = 'nalezeno jinde';
const INV_CHYBI = 'chybí';
const INV_NAVIC = 'navíc';
const INV_DOPRIJATO = 'dopřijato';

const INV_BEZI = 'běží';
const INV_UZAVRENO = 'uzavřeno';

// Sken je důkaz, ruční odklik je tvrzení. V listu se to musí poznat –
// jinak nikdo nezjistí, jestli skladník u regálu vůbec byl.
const INV_SKEN = 'sken';
const INV_RUCNE = 'ručně';

// ------------------------------------------------------------
// Běhy
// ------------------------------------------------------------

function invListBehu_() {
  return zalozList_(tabulka_(), LIST_INVENTURA_BEHY, INV_BEHY_HLAVICKA);
}

function invList_() {
  return zalozList_(tabulka_(), LIST_INVENTURA, INV_HLAVICKA);
}

/** Otevřený běh daného druhu na daném skladu, nebo null. */
function invOtevrenyBeh_(druh, sklad) {
  const list = invListBehu_();
  const posledni = list.getLastRow();
  if (posledni < 2) return null;

  const hodnoty = list.getRange(2, 1, posledni - 1, INV_BEHY_HLAVICKA.length).getValues();

  for (let i = hodnoty.length - 1; i >= 0; i--) {
    const r = hodnoty[i];
    if (r[IB.STAV - 1] !== INV_BEZI) continue;
    if (String(r[IB.DRUH - 1]) !== druh) continue;
    if (String(r[IB.SKLAD - 1]).toUpperCase() !== String(sklad).toUpperCase()) continue;
    return {
      id: String(r[IB.ID - 1]),
      druh: String(r[IB.DRUH - 1]),
      sklad: String(r[IB.SKLAD - 1]).toUpperCase(),
      zacatek: r[IB.ZACATEK - 1],
      kdo: String(r[IB.KDO - 1]),
      ocekavano: Number(r[IB.OCEKAVANO - 1]) || 0,
      radek: i + 2
    };
  }

  return null;
}

function invNajdiBeh_(id) {
  const list = invListBehu_();
  const posledni = list.getLastRow();
  if (posledni < 2) return null;

  const hledany = String(id || '').toUpperCase().trim();
  const hodnoty = list.getRange(2, 1, posledni - 1, INV_BEHY_HLAVICKA.length).getValues();

  for (let i = 0; i < hodnoty.length; i++) {
    if (String(hodnoty[i][IB.ID - 1]).toUpperCase() !== hledany) continue;
    return {
      id: String(hodnoty[i][IB.ID - 1]),
      druh: String(hodnoty[i][IB.DRUH - 1]),
      sklad: String(hodnoty[i][IB.SKLAD - 1]).toUpperCase(),
      zacatek: hodnoty[i][IB.ZACATEK - 1],
      stav: String(hodnoty[i][IB.STAV - 1]),
      radek: i + 2
    };
  }

  return null;
}

/** Pořadové číslo dne, aby šlo rozlišit dvě inventury v jeden den. */
function invNoveId_(druh, sklad) {
  const den = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  const zaklad = 'INV-' + den + '-' + String(sklad).toUpperCase() + '-' +
    (druh === INV_DRUH_PREVOZ ? 'P' : 'Z');

  const list = invListBehu_();
  const posledni = list.getLastRow();
  let pocet = 0;

  if (posledni >= 2) {
    list.getRange(2, IB.ID, posledni - 1, 1).getValues().forEach(r => {
      if (String(r[0]).indexOf(zaklad) === 0) pocet++;
    });
  }

  return zaklad + '-' + (pocet + 1);
}

// ------------------------------------------------------------
// Soupis: co má podle evidence na skladě ležet
// ------------------------------------------------------------

/**
 * Vlastní zásoba rotace.
 *
 * Patří sem i poškozené a přichystané kusy – fyzicky na skladě leží
 * a bez nich by při sčítání vyšly jako chybějící.
 */
function invOcekavanaZasoba_(sklad) {
  const kod = String(sklad).toUpperCase();

  return zasobaVse_()
    .filter(s => s.sklad === kod)
    .filter(s => s.stav === ZASOBA_NA_SKLADE || s.stav === ZASOBA_PRIJATO ||
                 s.stav === ZASOBA_PRICHYSTANO || s.stav === ZASOBA_POSKOZENO)
    .map(s => ({
      klic: s.klic,
      stroj: s.stroj,
      nazev: s.nazev,
      pp: s.pp || s.psk,
      doklad: s.doklad,
      lokace: s.lokace,
      poznamka: s.stav === ZASOBA_NA_SKLADE ? '' : s.stav
    }));
}

/**
 * Stroje v převozu: přijaté na CS, zatím neodeslané.
 *
 * ⚠ List DATA neříká, na KTERÉM centrálním skladu zásilka leží – zná jen
 * odkud a kam jede. Soupis je proto společný pro obě CS. Co se nenajde
 * tady, může ležet na druhém skladu; ve výsledku to stojí v poznámce.
 */
function invOcekavanyPrevoz_() {
  const polozky = [];

  pspCekajiciNaVydej_().forEach(doklad => {
    doklad.polozky.forEach((p, index) => {
      polozky.push({
        klic: klicPolozky_(doklad.psp, p.stroj, index + 1),
        stroj: p.stroj,
        nazev: p.nazev,
        pp: '',
        doklad: doklad.psp,
        lokace: p.lokace || '',
        poznamka: 'na ' + doklad.pobocka +
          (doklad.nazevPobocky ? ' · ' + doklad.nazevPobocky : '')
      });
    });
  });

  return polozky;
}

function invOcekavane_(druh, sklad) {
  return druh === INV_DRUH_PREVOZ ? invOcekavanyPrevoz_() : invOcekavanaZasoba_(sklad);
}

// ------------------------------------------------------------
// Zahájení a uzavření
// ------------------------------------------------------------

/**
 * Zahájení.
 *
 * Pod zámkem celé: mezi „běží už nějaká?" a zápisem nového běhu nesmí
 * nikdo proklouznout, jinak vzniknou dvě inventury téhož skladu a čísla
 * z nich nebudou dávat smysl ani jedné.
 */
function invZahaj_(druh, kdo) {
  return sZamkem_(() => invZahajJadro_(druh, kdo));
}

function invZahajJadro_(druh, kdo) {
  if (druh !== INV_DRUH_ZASOBA && druh !== INV_DRUH_PREVOZ) {
    throw new Error('Neznámý druh inventury: ' + druh);
  }

  const bezici = invOtevrenyBeh_(druh, kdo.sklad);
  if (bezici) {
    throw new Error('Inventura ' + bezici.id + ' už běží. Nejdřív ji uzavři.');
  }

  const ocekavane = invOcekavane_(druh, kdo.sklad);
  if (!ocekavane.length) {
    throw new Error('Podle evidence tu není co počítat – soupis je prázdný.');
  }

  const id = invNoveId_(druh, kdo.sklad);
  const ted = new Date();

  const list = invList_();
  const radky = ocekavane.map(p => ([
    ted, id, druh, kdo.sklad, p.lokace || '', p.klic, p.stroj || '',
    p.nazev || '', p.pp || '', p.doklad || '', p.lokace || '',
    INV_CEKA, '', '', p.poznamka || ''
  ]));

  list.getRange(list.getLastRow() + 1, 1, radky.length, INV_HLAVICKA.length)
    .setValues(radky);

  invListBehu_().appendRow([
    id, druh, kdo.sklad, ted, '', kdo.jmeno, radky.length, 0, 0, 0, INV_BEZI
  ]);

  SpreadsheetApp.flush();

  log_('INVENTURA ZAHÁJENA', id, 'OK',
    druh + ', ' + kdo.sklad + ', položek ' + radky.length + ', ' + kdo.jmeno);

  return { id: id, druh: druh, sklad: kdo.sklad, ocekavano: radky.length };
}

/** Řádky jednoho běhu i s čísly řádků, ať se dá zapisovat. */
function invRadkyBehu_(id) {
  const list = invList_();
  const posledni = list.getLastRow();
  if (posledni < 2) return [];

  const hledany = String(id).toUpperCase();
  const hodnoty = list.getRange(2, 1, posledni - 1, INV_HLAVICKA.length).getValues();
  const vysledek = [];

  hodnoty.forEach((r, i) => {
    if (String(r[IN.BEH - 1]).toUpperCase() !== hledany) return;
    vysledek.push({
      radek: i + 2,
      lokace: String(r[IN.LOKACE - 1] || ''),
      klic: String(r[IN.KLIC - 1] || '').toUpperCase(),
      stroj: String(r[IN.STROJ - 1] || '').toUpperCase(),
      nazev: String(r[IN.NAZEV - 1] || ''),
      pp: String(r[IN.PP - 1] || ''),
      doklad: String(r[IN.DOKLAD - 1] || ''),
      lokaceEvid: String(r[IN.LOKACE_EVID - 1] || ''),
      vysledek: String(r[IN.VYSLEDEK - 1] || ''),
      jak: String(r[IN.JAK - 1] || ''),
      poznamka: String(r[IN.POZNAMKA - 1] || '')
    });
  });

  return vysledek;
}

/**
 * Uzavření. Co zůstalo ve stavu „čeká", je chybějící – přepíše se,
 * aby v listu nezůstalo nic rozdělaného, a odejde e-mail s výsledkem.
 */
function invUzavri_(id, kdo) {
  return sZamkem_(() => invUzavriJadro_(id, kdo));
}

function invUzavriJadro_(id, kdo) {
  const beh = invNajdiBeh_(id);
  if (!beh) throw new Error('Inventura ' + id + ' neexistuje.');
  if (beh.stav !== INV_BEZI) throw new Error('Inventura ' + id + ' je už uzavřená.');

  const list = invList_();
  const radky = invRadkyBehu_(beh.id);
  const ted = new Date();

  const chybi = [], navic = [], jinde = [];
  let nalezeno = 0;

  radky.forEach(r => {
    if (r.vysledek === INV_CEKA) {
      list.getRange(r.radek, IN.VYSLEDEK).setValue(INV_CHYBI);
      list.getRange(r.radek, IN.CAS).setValue(ted);
      chybi.push(r);
    } else if (r.vysledek === INV_NAVIC || r.vysledek === INV_DOPRIJATO) {
      navic.push(r);
    } else {
      nalezeno++;
      if (r.vysledek === INV_JINDE) jinde.push(r);
    }
  });

  const listBehu = invListBehu_();
  listBehu.getRange(beh.radek, IB.KONEC).setValue(ted);
  listBehu.getRange(beh.radek, IB.NALEZENO).setValue(nalezeno);
  listBehu.getRange(beh.radek, IB.CHYBI).setValue(chybi.length);
  listBehu.getRange(beh.radek, IB.NAVIC).setValue(navic.length);
  listBehu.getRange(beh.radek, IB.STAV).setValue(INV_UZAVRENO);

  SpreadsheetApp.flush();

  const email = invPosliVysledek_(beh, kdo, nalezeno, chybi, navic, jinde);

  log_('INVENTURA UZAVŘENA', beh.id, 'OK',
    'nalezeno ' + nalezeno + ', chybí ' + chybi.length + ', navíc ' + navic.length +
    ', ' + kdo.jmeno + ' | e-mail: ' + email);

  return {
    id: beh.id, nalezeno: nalezeno, chybi: chybi.length,
    navic: navic.length, jinde: jinde.length, email: email
  };
}

// ------------------------------------------------------------
// Práce skladníka
// ------------------------------------------------------------

/**
 * Soupis pro čtečku, seskupený po lokacích.
 *
 * Skladník nepočítá celý sklad naráz – obejde regál po regálu. Proto
 * seznam lokací s počítadlem a teprve po rozkliknutí položky.
 */
function invSeznam_(druh, kdo) {
  const beh = invOtevrenyBeh_(druh, kdo.sklad);
  if (!beh) return { bezi: false, druh: druh };

  const radky = invRadkyBehu_(beh.id);
  const lokace = {};

  radky.forEach(r => {
    const kod = r.lokace || '— bez lokace —';
    if (!lokace[kod]) lokace[kod] = { lokace: kod, polozky: [], zbyva: 0 };
    lokace[kod].polozky.push(r);
    if (r.vysledek === INV_CEKA) lokace[kod].zbyva++;
  });

  const seznam = Object.keys(lokace).sort().map(k => lokace[k]);

  return {
    bezi: true,
    id: beh.id,
    druh: beh.druh,
    sklad: beh.sklad,
    zacatek: formatDatumCas_(beh.zacatek),
    ocekavano: radky.filter(r => r.vysledek !== INV_NAVIC && r.vysledek !== INV_DOPRIJATO).length,
    zbyva: radky.filter(r => r.vysledek === INV_CEKA).length,
    lokace: seznam
  };
}

/**
 * Položka je na skladě.
 *
 * Když ji skladník našel jinde, než ji evidence čeká, není to rozdíl –
 * je to přeskladnění. Zapíše se jako „nalezeno jinde" a zásobě se
 * rovnou opraví lokace, aby se příště hledalo tam, kde stroj je.
 */
function invOznac_(id, klic, lokace, jak, kdo) {
  return sZamkem_(() => invOznacJadro_(id, klic, lokace, jak, kdo));
}

function invOznacJadro_(id, klic, lokace, jak, kdo) {
  const beh = invNajdiBeh_(id);
  if (!beh) throw new Error('Inventura ' + id + ' neexistuje.');
  if (beh.stav !== INV_BEZI) throw new Error('Inventura ' + id + ' je už uzavřená.');

  const hledany = String(klic || '').toUpperCase().trim();
  const radek = invRadkyBehu_(beh.id).filter(r => r.klic === hledany)[0];
  if (!radek) throw new Error('Položka ' + hledany + ' v téhle inventuře není.');

  const kde = String(lokace || '').toUpperCase().trim();
  const jinde = kde && radek.lokaceEvid && kde !== radek.lokaceEvid.toUpperCase();

  const list = invList_();
  list.getRange(radek.radek, IN.CAS).setValue(new Date());
  list.getRange(radek.radek, IN.VYSLEDEK).setValue(jinde ? INV_JINDE : INV_NALEZENO);
  list.getRange(radek.radek, IN.JAK).setValue(jak === INV_SKEN ? INV_SKEN : INV_RUCNE);
  list.getRange(radek.radek, IN.KDO).setValue(kdo.jmeno);
  if (kde) list.getRange(radek.radek, IN.LOKACE).setValue(kde);

  let preskladneno = false;
  if (jinde && beh.druh === INV_DRUH_ZASOBA) {
    preskladneno = invPreskladniVZasobe_(radek.klic, kde, beh, kdo,
      'inventura ' + beh.id + ', z ' + radek.lokaceEvid);
  }

  return {
    klic: radek.klic,
    stroj: radek.stroj,
    nazev: radek.nazev,
    vysledek: jinde ? INV_JINDE : INV_NALEZENO,
    preskladneno: preskladneno,
    puvodni: radek.lokaceEvid,
    lokace: kde || radek.lokaceEvid
  };
}

/** Oprava lokace v zásobě + pohyb, ať je vidět, kdy se stroj přestěhoval. */
function invPreskladniVZasobe_(klic, lokace, beh, kdo, duvod) {
  const vZasobe = zasobaNajdiKlic_(klic);
  if (!vZasobe) return false;

  const puvodni = vZasobe.lokace;
  const list = list_(LIST_ZASOBA);
  list.getRange(vZasobe.radek, ZS.LOKACE).setValue(lokace);
  list.getRange(vZasobe.radek, ZS.POHYB).setValue(new Date());

  // Nezaskladněný kus, který se našel na regále, je tím zaskladněný.
  if (vZasobe.stav === ZASOBA_PRIJATO && lokace !== LOKACE_NEZASKLADNENO) {
    list.getRange(vZasobe.radek, ZS.STAV).setValue(ZASOBA_NA_SKLADE);
    obarviZasobu_(list, vZasobe.radek, ZASOBA_NA_SKLADE);
  }

  zapisPohyb_({
    akce: 'PŘESKLADNĚNÍ', sklad: beh.sklad, klic: klic, stroj: vZasobe.stroj,
    nazev: vZasobe.nazev, pp: vZasobe.pp, doklad: vZasobe.doklad,
    lokaceZ: puvodni, lokaceNa: lokace, stav: vZasobe.stav, kdo: kdo.jmeno,
    poznamka: duvod
  });

  return true;
}

/** Ruční přeskladnění mimo inventuru – skladník jen přendal stroj. */
function invPreskladni_(klic, lokace, kdo) {
  return sZamkem_(() => invPreskladniJadro_(klic, lokace, kdo));
}

function invPreskladniJadro_(klic, lokace, kdo) {
  const vZasobe = zasobaNajdiKlic_(String(klic || '').toUpperCase().trim());
  if (!vZasobe) throw new Error('Položka ' + klic + ' ve skladové zásobě není.');
  if (vZasobe.sklad !== kdo.sklad) {
    throw new Error('Položka patří na sklad ' + vZasobe.sklad + ', ne na ' + kdo.sklad + '.');
  }

  const kam = overLokaci_(lokace, kdo.sklad);
  const puvodni = vZasobe.lokace;
  if (puvodni === kam) throw new Error('Stroj už na lokaci ' + kam + ' je.');

  invPreskladniVZasobe_(vZasobe.klic, kam, { sklad: kdo.sklad }, kdo, 'ruční přeskladnění');

  log_('PŘESKLADNĚNÍ', vZasobe.klic, 'OK',
    puvodni + ' → ' + kam + ', ' + kdo.sklad + ', ' + kdo.jmeno);

  return {
    klic: vZasobe.klic, stroj: vZasobe.stroj, nazev: vZasobe.nazev,
    puvodni: puvodni, lokace: kam
  };
}

/**
 * Něco, co v soupisu není.
 *
 * Tři možnosti, v tomhle pořadí:
 *   1. je to v zásobě jiného skladu nebo už vydané → zapíše se jako „navíc"
 *   2. najde se to na dokladu v listu DATA → dopříjem: zapíše se čas příjmu
 *      a položka se přidá do zásoby, pokud doklad míří na CS
 *   3. nic z toho → zapíše se holý kód jako „navíc", ať se na to nezapomene
 */
function invNavic_(id, kod, lokace, kdo) {
  return sZamkem_(() => invNavicJadro_(id, kod, lokace, kdo));
}

function invNavicJadro_(id, kod, lokace, kdo) {
  const beh = invNajdiBeh_(id);
  if (!beh) throw new Error('Inventura ' + id + ' neexistuje.');
  if (beh.stav !== INV_BEZI) throw new Error('Inventura ' + id + ' je už uzavřená.');

  const hledany = String(kod || '').toUpperCase().trim();
  if (!hledany) throw new Error('Chybí naskenovaný kód.');

  const kde = String(lokace || '').toUpperCase().trim();

  // Už jsme ho v tomhle běhu jednou přidali?
  const uz = invRadkyBehu_(beh.id)
    .filter(r => r.klic === hledany || (r.stroj && r.stroj === hledany))[0];
  if (uz && uz.vysledek !== INV_CEKA) {
    throw new Error('Kód ' + hledany + ' už v inventuře je jako „' + uz.vysledek + '".');
  }
  // Jádro, ne invOznac_ – zámek už držíme a nevnořujeme ho.
  if (uz) return invOznacJadro_(beh.id, uz.klic, kde, INV_SKEN, kdo);

  let doklad = null;
  try { doklad = prijemNajdiDoklad_(hledany); } catch (err) { doklad = null; }

  const polozka = doklad
    ? (doklad.polozky.filter(p => p.stroj === hledany)[0] || doklad.polozky[0])
    : null;

  let poznamka = 'naskenováno mimo soupis';
  let vysledek = INV_NAVIC;

  if (doklad && polozka) {
    const casPrijmu = invZapisPrijemDoData_(doklad.psp, polozka.stroj);
    poznamka = 'doklad ' + doklad.psp + ', z ' + (doklad.zKod || '—') +
      ' na ' + (doklad.doKod || '—') + ' | ' + casPrijmu;

    if (doklad.naCS && !polozka.prijato && beh.druh === INV_DRUH_ZASOBA) {
      zasobaPrijem_({
        klic: polozka.klic,
        stroj: polozka.stroj,
        psk: polozka.stroj ? dohledejPsk_(polozka.stroj, polozka.nazev) : '',
        nazev: polozka.nazev,
        sklad: kdo.sklad,
        lokace: kde || LOKACE_NEZASKLADNENO,
        stav: kde ? ZASOBA_NA_SKLADE : ZASOBA_PRIJATO,
        pp: polozka.pp,
        doklad: doklad.psp,
        poznamka: 'dopřijato inventurou ' + beh.id
      });
      vysledek = INV_DOPRIJATO;
    }
  }

  invList_().appendRow([
    new Date(), beh.id, beh.druh, kdo.sklad, kde,
    polozka ? polozka.klic : hledany,
    polozka ? polozka.stroj : hledany,
    polozka ? polozka.nazev : '',
    polozka ? polozka.pp : '',
    doklad ? doklad.psp : '',
    '', vysledek, INV_SKEN, kdo.jmeno, poznamka
  ]);

  zapisPohyb_({
    akce: vysledek === INV_DOPRIJATO ? 'DOPŘÍJEM INVENTUROU' : 'NAVÍC PŘI INVENTUŘE',
    sklad: kdo.sklad, klic: polozka ? polozka.klic : hledany,
    stroj: polozka ? polozka.stroj : hledany,
    nazev: polozka ? polozka.nazev : '', pp: polozka ? polozka.pp : '',
    doklad: doklad ? doklad.psp : '', lokaceNa: kde,
    stav: vysledek, kdo: kdo.jmeno, poznamka: poznamka
  });

  log_(vysledek === INV_DOPRIJATO ? 'DOPŘÍJEM INVENTUROU' : 'NAVÍC PŘI INVENTUŘE',
    hledany, 'OK', beh.id + ', ' + kdo.sklad + ', ' + poznamka + ', ' + kdo.jmeno);

  return {
    kod: hledany,
    vysledek: vysledek,
    stroj: polozka ? polozka.stroj : hledany,
    nazev: polozka ? polozka.nazev : '',
    psp: doklad ? doklad.psp : '',
    zprava: vysledek === INV_DOPRIJATO
      ? 'Dopřijato na doklad ' + doklad.psp + '.'
      : (doklad ? 'Zapsáno jako navíc, doklad ' + doklad.psp + '.'
                : 'Zapsáno jako navíc. Tenhle kód v tabulce není.')
  };
}

/**
 * Čas příjmu do listu DATA.
 *
 * ⚠ Tohle je jediné místo, kde rotace píše do WMS listu DATA. Jinde se
 * tomu důsledně vyhýbáme – dva zapisovatelé nad jedním sloupcem si
 * přepisují práci. Tady to jinak nejde: dopříjem při inventuře musí být
 * vidět i ve WMS, jinak bude zásilka pořád vedená jako nepřijatá.
 *
 * Proto dvě pojistky: píše se jen do PRÁZDNÉ buňky (co už WMS zapsal,
 * zůstane) a celé se to dá vypnout vlastností INVENTURA_ZAPIS_DATA = NE.
 */
function invZapisPrijemDoData_(psp, idStroje) {
  if (String(vlastnost_('INVENTURA_ZAPIS_DATA') || 'ANO').toUpperCase() === 'NE') {
    return 'zápis do DATA vypnutý';
  }

  const data = dataHodnoty_();
  if (!data) return 'list DATA není';

  const s = data.s;
  const od = data.od;
  const hodnoty = data.hodnoty;
  if (!hodnoty.length) return 'list DATA je prázdný';

  const hlavicka = s.list.getRange(1, 1, 1, s.sirka).getValues()[0]
    .map(h => String(h || '').trim().toLowerCase());
  const iPrijem = hlavicka.indexOf('wms příjem');
  const sloupec = iPrijem >= 0 ? iPrijem + 1 : DATA_SL.svezenoNaCS;

  const hledanyPsp = String(psp || '').toUpperCase().trim();
  const hledanyStroj = String(idStroje || '').toUpperCase().trim();
  const ted = new Date();
  let zapsano = 0, melo = 0;

  hodnoty.forEach((radek, i) => {
    if (String(radek[s.psp - 1] || '').toUpperCase().trim() !== hledanyPsp) return;
    // Jeden stroj, nebo celý doklad, když se skenoval doklad.
    if (hledanyStroj &&
        String(radek[s.stroj - 1] || '').toUpperCase().trim() !== hledanyStroj) return;

    melo++;
    if (jeVyplneno_(radek[sloupec - 1])) return;   // WMS to už zapsal, nesaháme
    s.list.getRange(od + i, sloupec).setValue(ted);
    radek[sloupec - 1] = ted;   // ať mezipaměť neukazuje starý stav
    zapsano++;
  });

  if (zapsano) dataZapomen_();

  if (!melo) return 'v DATA se řádek nenašel';
  return zapsano ? 'příjem do DATA zapsán (' + zapsano + ' ř.)'
                 : 'příjem v DATA už byl zapsaný';
}

// ------------------------------------------------------------
// Chybějící doklad
// ------------------------------------------------------------

/**
 * Stroj leží na skladě, ale papír k němu není.
 *
 * Z inventury doklady nevznikají – vystavit PSP umí jen odbyt. Tohle
 * tedy jen pošle e-mail s tím, co je potřeba vytisknout.
 */
function invChybiDoklad_(id, klic, poznamka, kdo) {
  return sZamkem_(() => invChybiDokladJadro_(id, klic, poznamka, kdo));
}

function invChybiDokladJadro_(id, klic, poznamka, kdo) {
  const beh = invNajdiBeh_(id);
  if (!beh) throw new Error('Inventura ' + id + ' neexistuje.');

  const hledany = String(klic || '').toUpperCase().trim();
  const radek = invRadkyBehu_(beh.id).filter(r => r.klic === hledany)[0];
  if (!radek) throw new Error('Položka ' + hledany + ' v téhle inventuře není.');

  const text = String(poznamka || '').trim();
  const komu = vlastnost_('EMAIL_DOKLADY') || vlastnost_('EMAIL_PSP');

  const predmet = 'Rotace – inventura ' + beh.id + ': chybí doklad k ' +
    (radek.stroj || radek.nazev || radek.klic);

  const telo = [
    'Při inventuře se našel stroj, ke kterému na skladě není doklad.',
    'Z inventury doklady nevznikají – prosím o vystavení a vytištění PSP.',
    '',
    'Inventura:     ' + beh.id + ' (' + beh.druh + ')',
    'Sklad:         ' + beh.sklad,
    'Lokace:        ' + (radek.lokace || radek.lokaceEvid || '—'),
    'ID stroje:     ' + (radek.stroj || '— (příslušenství)'),
    'Položka:       ' + (radek.nazev || '—'),
    'Kód položky:   ' + (radek.pp || '—'),
    'Doklad v evidenci: ' + (radek.doklad || '— žádný —'),
    'Nahlásil:      ' + kdo.jmeno,
    'Čas:           ' + formatDatumCas_(new Date()),
    '',
    'Poznámka skladníka: ' + (text || 'neuvedena'),
    '',
    'Celá inventura je v tabulce v listu ' + LIST_INVENTURA + '.'
  ].join('\n');

  let email;
  if (!komu) {
    email = 'PŘESKOČENO – není nastavená vlastnost EMAIL_DOKLADY';
  } else {
    try {
      MailApp.sendEmail({ to: komu, subject: predmet, body: telo });
      email = komu;
    } catch (err) {
      email = 'CHYBA: ' + err.message;
    }
  }

  const list = invList_();
  const zapis = 'chybí doklad – nahlášeno ' + formatDatumCas_(new Date()) +
    (text ? ' (' + text + ')' : '') + ' | e-mail: ' + email;
  const stavajici = radek.poznamka;
  list.getRange(radek.radek, IN.POZNAMKA)
    .setValue(stavajici ? stavajici + ' | ' + zapis : zapis);

  log_('CHYBÍ DOKLAD', radek.klic, 'OK', beh.id + ', ' + kdo.jmeno + ' | e-mail: ' + email);

  return { klic: radek.klic, email: email };
}

// ------------------------------------------------------------
// Výsledek
// ------------------------------------------------------------

function invPosliVysledek_(beh, kdo, nalezeno, chybi, navic, jinde) {
  const komu = vlastnost_('EMAIL_INVENTURA') || vlastnost_('EMAIL_PSP');
  if (!komu) return 'PŘESKOČENO – není nastavená vlastnost EMAIL_INVENTURA';

  const radek = p => '  ' + (p.stroj || p.klic) + '  ' + (p.nazev || '') +
    (p.doklad ? '  · doklad ' + p.doklad : '') +
    (p.lokaceEvid ? '  · evidence ' + p.lokaceEvid : '') +
    (p.lokace && p.lokace !== p.lokaceEvid ? '  · nalezeno ' + p.lokace : '') +
    (p.poznamka ? '  · ' + p.poznamka : '');

  const telo = [
    'Inventura ' + beh.id + ' uzavřena.',
    '',
    'Druh:       ' + beh.druh,
    'Sklad:      ' + beh.sklad,
    'Začátek:    ' + formatDatumCas_(beh.zacatek),
    'Konec:      ' + formatDatumCas_(new Date()),
    'Uzavřel:    ' + kdo.jmeno,
    '',
    'Nalezeno:   ' + nalezeno,
    'Chybí:      ' + chybi.length,
    'Navíc:      ' + navic.length,
    'Jinde:      ' + jinde.length + ' (lokace opravena)',
    '',
    '--- CO MĚLO BÝT A NENÍ ---',
    chybi.length ? chybi.map(radek).join('\n') : '  nic',
    '',
    '--- CO JE A NEMĚLO BÝT ---',
    navic.length ? navic.map(radek).join('\n') : '  nic',
    '',
    '--- NAŠLO SE JINDE, NEŽ MĚLO ---',
    jinde.length ? jinde.map(radek).join('\n') : '  nic',
    '',
    beh.druh === INV_DRUH_PREVOZ
      ? 'Pozor: list DATA neříká, na kterém CS zásilka leží. Chybějící\n' +
        'položka může ležet na druhém centrálním skladu.'
      : '',
    'Podrobnosti v tabulce, list ' + LIST_INVENTURA + ', inventura ' + beh.id + '.'
  ].join('\n');

  try {
    MailApp.sendEmail({
      to: komu,
      subject: 'Rotace – inventura ' + beh.id + ': chybí ' + chybi.length +
        ', navíc ' + navic.length,
      body: telo
    });
    return komu;
  } catch (err) {
    return 'CHYBA: ' + err.message;
  }
}

/** Výsledek do logu – na rychlé koukrnutí z editoru. */
function prehledInventur() {
  const list = invListBehu_();
  const posledni = list.getLastRow();
  if (posledni < 2) return 'Zatím žádná inventura neproběhla.';

  const hodnoty = list.getRange(2, 1, posledni - 1, INV_BEHY_HLAVICKA.length).getValues();
  const zpravy = hodnoty.slice(-15).map(r =>
    r[IB.ID - 1] + '  ' + r[IB.STAV - 1] +
    '  očekáváno ' + r[IB.OCEKAVANO - 1] +
    ', nalezeno ' + r[IB.NALEZENO - 1] +
    ', chybí ' + r[IB.CHYBI - 1] +
    ', navíc ' + r[IB.NAVIC - 1]);

  Logger.log(zpravy.join('\n'));
  return zpravy.join('\n');
}
