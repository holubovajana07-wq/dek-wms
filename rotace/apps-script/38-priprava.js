// ============================================================
// Příprava: vychystat stroj z regálu k rampě
// ============================================================
// Požadavek z helpdesku se zapíše do listu ROTACE ve stavu „v přípravě".
// Skladník ho vidí tady, seřazený podle pobočky, i s regálem, kde stroj leží.
//
// Vyskladnění je dvojí potvrzení:
//   1. naskenuje STROJ   – držím v ruce ten správný kus
//   2. naskenuje LOKACI  – a beru ho z toho správného regálu
// Teprve pak vybere, KAM ho přichystal (hrubá lokace z listu LOKACE),
// aby nakládka věděla, kde si ho vyzvednout.
//
// Po vyskladnění požadavek z přípravy zmizí a objeví se ve Výdeji jako
// červený urgent – přesně jak to bylo doteď.
//
// ⚠ PŘÍSLUŠENSTVÍ. Požadavek od půjčovny mluví jen o stroji, ale s ním často
// jede i příslušenství. Jediná vazba, kterou máme, je doklad, na kterém stroj
// na CS přijel – příslušenství ze stejného dokladu se proto nabídne k vychystání
// taky. Nemá ID stroje, takže se u něj skenuje jen lokace.

/** Řádky listu ROTACE, které na tomhle skladu čekají na vychystání. */
function pripravaSeznam_(sklad) {
  const list = list_(LIST_ROTACE);
  const posledni = list.getLastRow();
  if (posledni < 2) return [];

  const kdeSklad = String(sklad).toUpperCase().trim();
  const hodnoty = list.getRange(2, 1, posledni - 1, SL_POCET).getValues();
  const zasoba = zasobaVse_();

  const polozky = [];

  hodnoty.forEach(radek => {
    if (radek[SL.STAV - 1] !== STAV_V_PRIPRAVE) return;
    if (String(radek[SL.SKLAD - 1]).toUpperCase().trim() !== kdeSklad) return;

    const stroj = String(radek[SL.STROJ_POZ - 1]).toUpperCase().trim();
    const vZasobe = zasoba.filter(s => s.stroj === stroj)[0];

    polozky.push({
      id: radek[SL.ID - 1],
      pobocka: String(radek[SL.POBOCKA - 1]).toUpperCase().trim(),
      stroj: stroj,
      psk: radek[SL.PSK - 1],
      nazev: radek[SL.NAZEV - 1],
      nakladka: formatNakladku_(radek[SL.NAKLADKA - 1]),
      lokace: vZasobe ? vZasobe.lokace : '',
      naSklade: !!(vZasobe && vZasobe.stav === ZASOBA_NA_SKLADE),
      stav: vZasobe ? vZasobe.stav : 'není v zásobě',
      prislusenstvi: prislusenstviKeStroji_(vZasobe, zasoba, kdeSklad)
    });
  });

  // Podle pobočky – skladník obchází sklad po pobočkách, ne po časech.
  polozky.sort((a, b) => String(a.pobocka).localeCompare(String(b.pobocka)));

  return polozky;
}

/**
 * Příslušenství, které přijelo se strojem na stejném dokladu
 * a pořád leží na skladě.
 */
function prislusenstviKeStroji_(vZasobe, zasoba, sklad) {
  if (!vZasobe || !vZasobe.doklad) return [];

  return zasoba
    .filter(s => !s.stroj && s.doklad === vZasobe.doklad &&
                 s.sklad === sklad && s.stav === ZASOBA_NA_SKLADE)
    .map(s => ({ klic: s.klic, nazev: s.nazev, pp: s.pp, lokace: s.lokace }));
}

/**
 * Vyskladnění stroje: ověří sken stroje i lokace, zapíše, kam se přichystal,
 * a požadavek překlopí na „k výdeji".
 *
 * Náhradní kus projde – stejné pravidlo jako u výdeje: musí být ze stejné
 * skupiny a ze stejného skladu. Co se opravdu vyskladnilo, se zapíše do
 * sloupce „ID stroje skutečné".
 */
function pripravaVyskladni_(id, stroj, lokace, prichystano, kdo, sada) {
  if (!id) throw new Error('Chybí ID požadavku.');
  if (!stroj) throw new Error('Naskenuj stroj.');
  if (!lokace) throw new Error('Naskenuj lokaci, odkud stroj bereš.');

  const list = list_(LIST_ROTACE);
  const radek = najdiRadekPozadavku_(id);
  if (!radek) throw new Error('Požadavek ' + id + ' v tabulce není.');

  const sklad = overSklad_(list, radek, kdo);

  const stav = list.getRange(radek, SL.STAV).getValue();
  if (stav === STAV_ZRUSENO) throw new Error('Požadavek byl stornovaný, nechystat.');
  if (stav !== STAV_V_PRIPRAVE) {
    throw new Error('Tenhle požadavek už není v přípravě (je: ' + stav + ').');
  }

  const naskenovany = String(stroj).toUpperCase().trim();
  const pozadovany = String(list.getRange(radek, SL.STROJ_POZ).getValue()).toUpperCase().trim();
  const psk = String(list.getRange(radek, SL.PSK).getValue()).toUpperCase().trim();

  const vZasobe = zasobaNajdiStroj_(naskenovany);
  if (!vZasobe) throw new Error('Stroj ' + naskenovany + ' není ve skladové zásobě.');
  if (vZasobe.stav === ZASOBA_PRIJATO) {
    throw new Error('Stroj ' + naskenovany + ' ještě není zaskladněný.');
  }
  if (vZasobe.stav === ZASOBA_POSKOZENO) {
    throw new Error('Stroj ' + naskenovany + ' je vedený jako poškozený, chystat ho nelze.');
  }
  if (vZasobe.stav !== ZASOBA_NA_SKLADE) throw new Error('Stroj ' + naskenovany + ' je už vydaný.');
  if (vZasobe.sklad !== sklad) {
    throw new Error('Stroj ' + naskenovany + ' leží na ' + vZasobe.sklad + ', ne na ' + sklad + '.');
  }

  if (naskenovany !== pozadovany && vZasobe.psk !== psk && vZasobe.pp !== psk) {
    throw new Error('Stroj ' + naskenovany + ' je jiná skupina (' + (vZasobe.psk || vZasobe.pp) +
      '), požadovaná je ' + psk + '.');
  }

  overSkenLokace_(lokace, vZasobe);
  const kam = overHrubouLokaci_(prichystano, sklad);

  list.getRange(radek, SL.STROJ_SKUT).setValue(naskenovany);
  list.getRange(radek, SL.LOKACE).setValue(vZasobe.lokace);
  list.getRange(radek, SL.PRICHYSTANO).setValue(kam);
  list.getRange(radek, SL.PRIPRAVENO).setValue(new Date());
  list.getRange(radek, SL.STAV).setValue(STAV_K_VYDEJI);

  // Co si skladník odklikl, že k tomu stroji vychystal. Patří to na řádek
  // hned teď – u výdeje už si za dvě hodiny nikdo nevzpomene, co nabral.
  const vychystano = String(sada || '').split('|').map(s => s.trim()).filter(s => s);
  const dovetky = [];
  if (naskenovany !== pozadovany) dovetky.push('Náhrada za ' + pozadovany);
  if (vychystano.length) dovetky.push('Vychystáno: ' + vychystano.join(', '));

  if (dovetky.length) {
    const poznamka = list.getRange(radek, SL.POZNAMKA);
    const stavajici = String(poznamka.getValue() || '');
    poznamka.setValue([stavajici].concat(dovetky).filter(t => t).join(' | '));
  }
  obarviRadek_(list, radek);

  // Stroj je pořád na CS, jen už ne na regále – leží u rampy a čeká na auto.
  // Zároveň je od téhle chvíle ZAMLUVENÝ pro tenhle požadavek: žádný jiný
  // ho nedostane, ani jako náhradu ze stejné skupiny.
  zasobaZamluv_(vZasobe.radek, id, kam);

  zapisPohyb_({
    akce: 'VYSKLADNĚNÍ', sklad: sklad, klic: vZasobe.klic, stroj: naskenovany,
    nazev: vZasobe.nazev, pp: vZasobe.pp, doklad: vZasobe.doklad,
    lokaceZ: vZasobe.lokace, lokaceNa: kam, stav: ZASOBA_PRICHYSTANO, kdo: kdo.jmeno,
    poznamka: 'požadavek ' + id + ', na ' + list.getRange(radek, SL.POBOCKA).getValue() +
      (naskenovany !== pozadovany ? ', náhrada za ' + pozadovany : '') +
      (vychystano.length ? ', vychystáno: ' + vychystano.join(', ') : '')
  });

  log_('VYSKLADNĚNÍ', id, 'OK', naskenovany +
    (naskenovany !== pozadovany ? ' (náhrada za ' + pozadovany + ')' : '') +
    ', ' + vZasobe.lokace + ' → ' + kam + ', ' + kdo.jmeno);

  return {
    id: id,
    stroj: naskenovany,
    nahrada: naskenovany !== pozadovany,
    pozadovany: pozadovany,
    prichystano: kam
  };
}

/** Vyskladnění příslušenství – stejné jako u stroje, jen bez skenu ID. */
function pripravaVyskladniPrislusenstvi_(klic, lokace, prichystano, kdo) {
  if (!klic) throw new Error('Chybí položka.');
  if (!lokace) throw new Error('Naskenuj lokaci, odkud příslušenství bereš.');

  const vZasobe = zasobaNajdiKlic_(klic);
  if (!vZasobe) throw new Error('Položka ' + klic + ' v zásobě není.');
  if (vZasobe.sklad !== kdo.sklad) {
    throw new Error('Položka leží na ' + vZasobe.sklad + ', ne na ' + kdo.sklad + '.');
  }
  if (vZasobe.stav !== ZASOBA_NA_SKLADE) {
    throw new Error('Položka není na skladě (je: ' + vZasobe.stav + ').');
  }

  overSkenLokace_(lokace, vZasobe);
  const kam = overHrubouLokaci_(prichystano, kdo.sklad);

  // Příslušenství se neváže na požadavek – jede s tím strojem, se kterým
  // ho skladník odnesl. Zámluva by ho jen zamkla a nikdo by ji nerušil.
  presunVZasobe_(vZasobe, kam);

  zapisPohyb_({
    akce: 'VYSKLADNĚNÍ', sklad: kdo.sklad, klic: klic, nazev: vZasobe.nazev,
    pp: vZasobe.pp, doklad: vZasobe.doklad,
    lokaceZ: vZasobe.lokace, lokaceNa: kam, stav: ZASOBA_NA_SKLADE, kdo: kdo.jmeno,
    poznamka: 'příslušenství'
  });

  log_('VYSKLADNĚNÍ PŘÍSLUŠENSTVÍ', klic, 'OK',
    vZasobe.lokace + ' → ' + kam + ', ' + kdo.jmeno);

  return { klic: klic, nazev: vZasobe.nazev, prichystano: kam };
}

/**
 * Naskenovaná lokace musí sedět s tím, kde položka podle tabulky leží.
 * Je to pojistka proti záměně kusu: když se neshodne, radši zastavit
 * než poslat pobočce jiný stroj.
 */
function overSkenLokace_(lokace, vZasobe) {
  const kod = String(lokace || '').toUpperCase().replace(/\s+/g, '').trim();
  const kde = String(vZasobe.lokace || '').toUpperCase().replace(/\s+/g, '').trim();

  if (!kde) {
    throw new Error('Položka nemá v tabulce lokaci – nejdřív ji zaskladni.');
  }
  if (kod !== kde) {
    throw new Error('Naskenoval jsi ' + kod + ', ale položka má ležet na ' + kde +
      '. Zkontroluj, jestli bereš ten správný kus.');
  }
  return kod;
}

/** Přesun uvnitř skladu – mění se lokace, stav zůstává. */
function presunVZasobe_(vZasobe, lokace) {
  const list = list_(LIST_ZASOBA);
  list.getRange(vZasobe.radek, ZS.LOKACE).setValue(String(lokace).toUpperCase().trim());
  list.getRange(vZasobe.radek, ZS.POHYB).setValue(new Date());
  obarviZasobu_(list, vZasobe.radek, vZasobe.stav);
}
