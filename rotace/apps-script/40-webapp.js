// ============================================================
// Webová aplikace pro čtečku – prioritní nakládka.
// Vlastní doGet, proto MUSÍ zůstat v samostatném projektu (ne ve WMS backendu
// ani v Půjčovna_skript – tam už jeden doGet je a Google by jeden z nich zahodil).
// ============================================================

function doGet(e) {
  const p = (e && e.parameter) || {};

  try {
    // Veřejné akce – bez nich by se skladník neměl jak přihlásit.
    switch (p.action) {
      // Verzi zvyšovat při každé změně backendu – podle ní se pozná,
      // jestli je nasazená aktuální verze, nebo běží stará.
      case 'ping':
        return json_({ ok: true, verze: VERZE_BACKENDU, cas: new Date() });
      case 'sklady':
        return json_({ ok: true, sklady: Object.keys(SKLADY).map(k => ({ kod: k, nazev: SKLADY[k] })) });
      case 'uzivatele':
        return json_(apiUzivatele_(p.sklad));
      case 'prihlaseni':
        return json_(apiPrihlaseni_(p.jmeno, p.pin, p.sklad));
    }

    // Všechno ostatní jen pro přihlášeného. Sklad se bere z klíče,
    // ne z adresy – skladník tak vidí výhradně svůj sklad.
    const kdo = overKlic_(p.klic);

    switch (p.action) {
      case 'seznam': return json_(apiSeznam_(kdo));
      case 'skupina': return json_(apiSkupina_(p.psk, kdo, p.krome));
      case 'vydej': return json_(apiVydej_(p.id, p.stroj, p.sada, kdo));
      case 'sada': return json_({ ok: true, sada: sadyKeStroji_(p.psk, p.pp) });
      case 'vratDoSkladu': return json_(apiVratDoSkladu_(p.id, p.duvod, kdo));

      // ---- inventura ----
      case 'inventura': return json_(invSeznam_(p.druh, kdo));
      case 'invZahaj': return json_({ ok: true, beh: invZahaj_(p.druh, kdo) });
      case 'invOznac': return json_({
        ok: true, polozka: invOznac_(p.id, p.klic, p.lokace, p.jak, kdo) });
      case 'invNavic': return json_({ ok: true, polozka: invNavic_(p.id, p.kod, p.lokace, kdo) });
      case 'invBezDokladu': return json_({
        ok: true, vysledek: invChybiDoklad_(p.id, p.klic, p.poznamka, kdo) });
      case 'invUzavri': return json_({ ok: true, vysledek: invUzavri_(p.id, kdo) });
      case 'preskladni': return json_({ ok: true, polozka: invPreskladni_(p.klic, p.lokace, kdo) });
      case 'nesplneno': return json_(apiNesplneno_(p.id, p.duvod, kdo));
      case 'doklad': return json_(apiDoklad_(p.kod, kdo));
      case 'prijem': return json_(apiPrijem_(p.psp, p.klic, p.lokace, kdo));
      case 'zavada': return json_(apiZavada_(p.psp, p.klic, p.lokace, p.popis, kdo));
      case 'lokace': return json_({ ok: true, lokace: lokaceProSklad_(kdo.sklad) });
      case 'kZaskladneni': return json_(apiKZaskladneni_(kdo));
      case 'priprava': return json_({ ok: true, polozky: pripravaSeznam_(kdo.sklad), kdo: kdo });
      case 'vyskladni': return json_(apiVyskladni_(p.id, p.stroj, p.lokace, p.prichystano, kdo, p.sada));
      case 'vyskladniPrisl':
        return json_(apiVyskladniPrisl_(p.klic, p.lokace, p.prichystano, kdo));
      case 'zaskladni': return json_(apiZaskladni_(p.klic, p.lokace, kdo));
      default: return json_({ ok: false, chyba: 'Neznámá akce: ' + (p.action || '') });
    }
  } catch (err) {
    return json_({ ok: false, chyba: err.message });
  }
}

function json_(objekt) {
  return ContentService.createTextOutput(JSON.stringify(objekt))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Požadavek musí patřit skladu, pod kterým je skladník přihlášený. */
function overSklad_(list, radek, kdo) {
  const sklad = String(list.getRange(radek, SL.SKLAD).getValue()).toUpperCase().trim();
  if (sklad !== kdo.sklad) {
    throw new Error('Tenhle požadavek patří skladu ' + sklad + ', ty jsi přihlášený na ' + kdo.sklad + '.');
  }
  return sklad;
}

/** Co čeká na naložení – řazeno podle času nakládky, nejbližší nahoře. */
function apiSeznam_(kdo) {
  const list = list_(LIST_ROTACE);
  const posledni = list.getLastRow();
  if (posledni < 2) return { ok: true, polozky: [], kdo: kdo };

  const kdeSklad = kdo.sklad;
  const hodnoty = list.getRange(2, 1, posledni - 1, SL_POCET).getValues();
  const zasoba = zasobaVse_();

  const polozky = [];

  hodnoty.forEach(radek => {
    if (radek[SL.STAV - 1] !== STAV_K_VYDEJI) return;
    if (kdeSklad && String(radek[SL.SKLAD - 1]).toUpperCase() !== kdeSklad) return;

    const stroj = String(radek[SL.STROJ_POZ - 1]).toUpperCase();
    const vZasobe = zasoba.filter(s => s.stroj === stroj)[0];

    polozky.push({
      id: radek[SL.ID - 1],
      sklad: radek[SL.SKLAD - 1],
      pobocka: radek[SL.POBOCKA - 1],
      stroj: stroj,
      psk: radek[SL.PSK - 1],
      nazev: radek[SL.NAZEV - 1],
      nakladka: formatNakladku_(radek[SL.NAKLADKA - 1]),
      lokace: vZasobe ? vZasobe.lokace : '',
      pp: vZasobe ? vZasobe.pp : '',
      // Přichystaný pro tenhle požadavek je taky připravený k naložení.
      naSklade: vZasobe ? (vZasobe.stav === ZASOBA_NA_SKLADE ||
                           vZasobe.stav === ZASOBA_PRICHYSTANO) : false,
      prichystano: radek[SL.PRICHYSTANO - 1] || ''
    });
  });

  polozky.sort((a, b) => String(a.nakladka).localeCompare(String(b.nakladka)));

  // Běžné převozy přes CS – jen pro přehled, odbavují se ve WMS.
  // Jedou přes CS2, takže pro Prostějov se nenabízejí.
  let bezne = [];
  if (kdeSklad === 'S096') {
    try {
      bezne = pspCekajiciNaVydej_();
    } catch (err) {
      log_('PŘEHLED PSP', '', 'CHYBA', err.message);
    }
  }

  return { ok: true, polozky: polozky, bezne: bezne, kdo: kdo };
}

/**
 * Náhradní kusy ze stejné skupiny – vždy jen z vlastního skladu.
 *
 * `krome` = stroj z požadavku. Ten se z nabídky vyřadí: nabízet jako náhradu
 * tentýž kus, který skladník právě nemůže vydat, nedává smysl a vypadá to
 * jako chyba. Prázdný výsledek tedy opravdu znamená, že ve skupině nic jiného
 * na skladě není.
 */
function apiSkupina_(psk, kdo, krome) {
  if (!psk) throw new Error('Chybí PSK.');

  const vyradit = String(krome || '').toUpperCase().trim();

  return {
    ok: true,
    stroje: zasobaSkupina_(psk, kdo.sklad)
      .filter(s => s.stroj !== vyradit)
      .map(s => ({ stroj: s.stroj, nazev: s.nazev, lokace: s.lokace }))
  };
}

/** Příjem: skladník naskenoval stroj nebo doklad, vrátíme celý doklad. */
function apiDoklad_(kod, kdo) {
  if (!kod) throw new Error('Chybí kód.');

  const doklad = prijemNajdiDoklad_(kod);
  if (!doklad) {
    throw new Error('Doklad ani stroj „' + String(kod).toUpperCase().trim() +
      '" se v tabulce nenašel.');
  }

  // Doklad na jiný centrální sklad se jen ohlásí – rozhodnutí, jestli ho
  // přesto přijmout, nechává aplikace na skladníkovi. Doklad, co na CS vůbec
  // nemíří, se přijmout nedá; `naCS` už ze 33-prijem.js přišlo.
  doklad.mujSklad = doklad.doKod === kdo.sklad;

  return { ok: true, doklad: doklad };
}

/** Příjem jedné položky dokladu – s hrubou lokací z listu LOKACE. */
function apiPrijem_(psp, klic, lokace, kdo) {
  if (!psp) throw new Error('Chybí doklad.');
  if (!klic) throw new Error('Chybí položka.');

  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');

  try {
    const vysledek = prijemZapis_(psp, klic, lokace, kdo);
    return {
      ok: true,
      psp: vysledek.psp,
      klic: vysledek.klic,
      stroj: vysledek.stroj,
      nazev: vysledek.nazev,
      lokace: vysledek.lokace,
      zbyva: vysledek.zbyva,
      zprava: 'Přijato na ' + kdo.sklad + ', odloženo na ' + vysledek.lokace +
        '. Čeká na zaskladnění.'
    };
  } finally {
    zamek.releaseLock();
  }
}

/** Závada: poškozený kus se zapíše do evidence, nahlásí a k výdeji se nenabídne. */
function apiZavada_(psp, klic, lokace, popis, kdo) {
  if (!psp) throw new Error('Chybí doklad.');
  if (!klic) throw new Error('Chybí položka.');

  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');

  try {
    const vysledek = prijemZavada_(psp, klic, lokace, popis, kdo);
    return {
      ok: true,
      psp: vysledek.psp,
      klic: vysledek.klic,
      stroj: vysledek.stroj,
      zprava: 'Závada nahlášená. Stroj je v evidenci jako poškozený, k výdeji se nenabídne.'
    };
  } finally {
    zamek.releaseLock();
  }
}

/**
 * Vrácení přichystaného stroje zpátky do skladu.
 *
 * Nakládka nepřijela, pobočka si to rozmyslela, auto se nevešlo. Stroj stojí
 * u rampy a bez téhle cesty by tam zůstal navěky – v tabulce zamluvený,
 * ve skladu nenajitelný.
 *
 * Co se stane:
 *   • zámluva padá, stroj dostane stav „přijato" → objeví se v Zaskladnění
 *     s poznámkou, proč se vrátil, a skladník mu naskenuje regál
 *   • požadavek se vrátí do Přípravy („v přípravě"), takže ho může někdo
 *     vychystat znovu – i jiným kusem
 */
function apiVratDoSkladu_(id, duvod, kdo) {
  if (!id) throw new Error('Chybí ID požadavku.');

  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');

  try {
    const list = list_(LIST_ROTACE);
    const radek = najdiRadekPozadavku_(id);
    if (!radek) throw new Error('Požadavek ' + id + ' v tabulce není.');

    overSklad_(list, radek, kdo);

    const stav = list.getRange(radek, SL.STAV).getValue();
    if (stav !== STAV_K_VYDEJI) {
      throw new Error('Vrátit jde jen přichystaný požadavek (tenhle je: ' + stav + ').');
    }

    const text = String(duvod || 'nakládka neproběhla').trim();
    const uvolneno = zasobaUvolniPozadavek_(id, 'vráceno z nakládky – ' + text);

    list.getRange(radek, SL.STAV).setValue(STAV_V_PRIPRAVE);
    list.getRange(radek, SL.STROJ_SKUT).setValue('');
    list.getRange(radek, SL.PRICHYSTANO).setValue('');
    list.getRange(radek, SL.PRIPRAVENO).setValue('');

    const poznamka = list.getRange(radek, SL.POZNAMKA);
    const stavajici = String(poznamka.getValue() || '');
    const zapis = 'Vráceno do skladu ' + formatDatumCas_(new Date()) + ': ' + text;
    poznamka.setValue(stavajici ? stavajici + ' | ' + zapis : zapis);

    obarviRadek_(list, radek);

    zapisPohyb_({
      akce: 'VRÁCENO DO SKLADU', sklad: kdo.sklad, klic: id,
      stav: ZASOBA_PRIJATO, kdo: kdo.jmeno,
      poznamka: text + ', uvolněno kusů: ' + uvolneno
    });

    log_('VRÁCENO DO SKLADU', id, 'OK', text + ', uvolněno ' + uvolneno + ', ' + kdo.jmeno);

    return {
      ok: true,
      id: id,
      uvolneno: uvolneno,
      zprava: 'Vráceno. Stroj je v Zaskladnění – naskenuj mu regál. ' +
        'Požadavek čeká zpátky v Přípravě.'
    };
  } finally {
    zamek.releaseLock();
  }
}

/** Vychystání stroje k rampě – dvojí sken a výběr, kam se přichystal. */
function apiVyskladni_(id, stroj, lokace, prichystano, kdo, sada) {
  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');

  try {
    const vysledek = pripravaVyskladni_(id, stroj, lokace, prichystano, kdo, sada);
    return {
      ok: true,
      id: vysledek.id,
      stroj: vysledek.stroj,
      nahrada: vysledek.nahrada,
      pozadovany: vysledek.pozadovany,
      prichystano: vysledek.prichystano,
      zprava: 'Vyskladněno a přichystáno na ' + vysledek.prichystano +
        '. Teď čeká na nakládku ve Výdeji.'
    };
  } finally {
    zamek.releaseLock();
  }
}

/** Vychystání příslušenství – bez skenu ID, to příslušenství nemá. */
function apiVyskladniPrisl_(klic, lokace, prichystano, kdo) {
  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');

  try {
    const vysledek = pripravaVyskladniPrislusenstvi_(klic, lokace, prichystano, kdo);
    return {
      ok: true,
      klic: vysledek.klic,
      nazev: vysledek.nazev,
      prichystano: vysledek.prichystano,
      zprava: 'Příslušenství přichystáno na ' + vysledek.prichystano + '.'
    };
  } finally {
    zamek.releaseLock();
  }
}

/** Co na mém skladu čeká na regál. */
function apiKZaskladneni_(kdo) {
  return { ok: true, doklady: zaskladneniSeznam_(kdo.sklad), kdo: kdo };
}

/** Naskenovaná lokace se zapíše k položce. */
function apiZaskladni_(klic, lokace, kdo) {
  if (!klic) throw new Error('Chybí položka.');

  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');

  try {
    const vysledek = zaskladniPolozku_(klic, lokace, kdo);
    return {
      ok: true,
      klic: vysledek.klic,
      stroj: vysledek.stroj,
      lokace: vysledek.lokace,
      zprava: 'Zaskladněno na ' + vysledek.lokace + '.'
    };
  } finally {
    zamek.releaseLock();
  }
}

/** Skladník naskenoval stroj – zapíše se výdej. */
function apiVydej_(id, stroj, sada, kdo) {
  if (!id) throw new Error('Chybí ID požadavku.');
  if (!stroj) throw new Error('Chybí ID stroje.');

  const zamek = LockService.getScriptLock();
  if (!zamek.tryLock(15000)) throw new Error('Zkuste to prosím znovu, systém je zaneprázdněný.');

  try {
    const list = list_(LIST_ROTACE);
    const radek = najdiRadekPozadavku_(id);
    if (!radek) throw new Error('Požadavek ' + id + ' v tabulce není.');

    const sklad = overSklad_(list, radek, kdo);

    const stav = list.getRange(radek, SL.STAV).getValue();
    if (stav === STAV_NALOZENO || stav === STAV_UZAVRENO) {
      throw new Error('Tenhle požadavek už je odbavený (' + stav + ').');
    }
    if (stav === STAV_ZRUSENO) throw new Error('Požadavek byl stornovaný, nenakládat.');

    const naskenovany = String(stroj).toUpperCase().trim();
    const pozadovany = String(list.getRange(radek, SL.STROJ_POZ).getValue()).toUpperCase().trim();
    const psk = String(list.getRange(radek, SL.PSK).getValue()).toUpperCase().trim();

    const vZasobe = zasobaNajdiStroj_(naskenovany);
    if (!vZasobe) throw new Error('Stroj ' + naskenovany + ' není ve skladové zásobě.');
    if (vZasobe.stav === ZASOBA_PRIJATO) {
      throw new Error('Stroj ' + naskenovany + ' je přijatý, ale ještě nezaskladněný. ' +
        'Nejdřív mu v záložce Zaskladnění naskenuj regál.');
    }
    if (vZasobe.stav === ZASOBA_POSKOZENO) {
      throw new Error('Stroj ' + naskenovany + ' je vedený jako poškozený, vydat ho nelze.' +
        (vZasobe.poznamka ? ' (' + vZasobe.poznamka + ')' : ''));
    }
    // Přichystaný kus smí naložit jen ten požadavek, pro který se chystal.
    // Bez téhle kontroly by u rampy stál jeden stroj pro dvě pobočky.
    if (vZasobe.stav === ZASOBA_PRICHYSTANO &&
        vZasobe.pozadavek && vZasobe.pozadavek !== String(id).toUpperCase().trim()) {
      throw new Error('Stroj ' + naskenovany + ' je přichystaný pro požadavek ' +
        vZasobe.pozadavek + ', ne pro tenhle. Vezmi jiný kus.');
    }
    if (vZasobe.stav !== ZASOBA_NA_SKLADE && vZasobe.stav !== ZASOBA_PRICHYSTANO) {
      throw new Error('Stroj ' + naskenovany + ' je už vydaný.');
    }
    if (vZasobe.sklad !== sklad) throw new Error('Stroj ' + naskenovany + ' leží na ' + vZasobe.sklad + ', ne na ' + sklad + '.');

    // Náhrada se smí vzít jen ze stejné skupiny.
    if (naskenovany !== pozadovany && vZasobe.psk !== psk) {
      throw new Error('Stroj ' + naskenovany + ' je jiná skupina (' + vZasobe.psk + '), požadovaná je ' + psk + '.');
    }

    list.getRange(radek, SL.STROJ_SKUT).setValue(naskenovany);
    list.getRange(radek, SL.LOKACE).setValue(vZasobe.lokace);
    list.getRange(radek, SL.VYDEJ).setValue(new Date());
    list.getRange(radek, SL.STAV).setValue(STAV_NALOZENO);
    if (naskenovany !== pozadovany) {
      const poznamka = list.getRange(radek, SL.POZNAMKA);
      const stavajici = String(poznamka.getValue() || '');
      // Nepřepisovat – v poznámce už může být, proč původní kus nešel vydat.
      poznamka.setValue(stavajici ? stavajici + ' | Náhrada za ' + pozadovany
                                  : 'Náhrada za ' + pozadovany);
    }
    obarviRadek_(list, radek);

    zasobaOznacVydano_(vZasobe.radek);

    // Co skladník odklikl, že přiložil. Bez toho by se u reklamace nedalo
    // zjistit, jestli nabíječka jela s sebou, nebo zůstala na CS.
    const prilozeno = String(sada || '').split('|').map(t => t.trim()).filter(t => t);
    if (prilozeno.length) {
      const poznamka = list.getRange(radek, SL.POZNAMKA);
      const stavajici = String(poznamka.getValue() || '');
      const text = 'Přiloženo: ' + prilozeno.join(', ');
      poznamka.setValue(stavajici ? stavajici + ' | ' + text : text);
    }

    zapisPohyb_({
      akce: 'VÝDEJ', sklad: sklad, klic: vZasobe.klic, stroj: naskenovany,
      nazev: vZasobe.nazev, pp: vZasobe.pp, doklad: vZasobe.doklad,
      lokaceZ: vZasobe.lokace, stav: ZASOBA_VYDANO, kdo: kdo.jmeno,
      poznamka: 'požadavek ' + id + ', na ' + list.getRange(radek, SL.POBOCKA).getValue() +
        (naskenovany !== pozadovany ? ', náhrada za ' + pozadovany : '') +
        (prilozeno.length ? ' | přiloženo: ' + prilozeno.join(', ') : '')
    });

    log_('VÝDEJ', id, 'OK', naskenovany +
      (naskenovany !== pozadovany ? ' (náhrada za ' + pozadovany + ')' : '') +
      ', ' + kdo.jmeno + ', ' + kdo.sklad);

    // SO musí vědět, že má vystavit PSP – skladník s tím nemá nic společného.
    posliZadostOPsp_(list, radek, naskenovany, pozadovany, kdo);

    return {
      ok: true,
      id: id,
      stroj: naskenovany,
      nahrada: naskenovany !== pozadovany,
      pozadovany: pozadovany,
      lokace: vZasobe.lokace,
      zprava: 'Naloženo. Hotovo, o PSP se postará SO.'
    };

  } finally {
    zamek.releaseLock();
  }
}

/** SO vystavilo PSP – dopíše se, odejde odpověď a ticket se uzavře. */
/**
 * E-mail, že stroj odjel a je potřeba vystavit PSP.
 *
 * Adresa je ve vlastnosti skriptu `EMAIL_PSP` (klidně víc adres oddělených
 * čárkou) – do veřejného repozitáře osobní adresy nepatří.
 * Bez té vlastnosti se nic neposílá a jen se to zapíše do logu.
 */
function posliZadostOPsp_(list, radek, nalozeny, pozadovany, kdo) {
  const komu = vlastnost_('EMAIL_PSP');
  const hodnoty = list.getRange(radek, 1, 1, SL_POCET).getValues()[0];
  const id = hodnoty[SL.ID - 1];

  if (!komu) {
    log_('ŽÁDOST O PSP', id, 'PŘESKOČENO',
      'Není nastavená vlastnost EMAIL_PSP, e-mail se neposlal.');
    return;
  }

  const nahrada = nalozeny !== pozadovany;

  const predmet = 'Rotace: vystavit PSP – ' + hodnoty[SL.SKLAD - 1] +
    ' → ' + hodnoty[SL.POBOCKA - 1] + ', stroj ' + nalozeny;

  const telo = [
    'Stroj je naložený na vozidle a čeká na vystavení PSP.',
    '',
    'Sklad:              ' + hodnoty[SL.SKLAD - 1],
    'Na pobočku:         ' + hodnoty[SL.POBOCKA - 1],
    'ID stroje:          ' + nalozeny + (nahrada ? '   (náhrada za ' + pozadovany + ')' : ''),
    'Položka:            ' + (hodnoty[SL.NAZEV - 1] || hodnoty[SL.PSK - 1]),
    'Naloženo:           ' + formatDatumCas_(new Date()),
    'Termín nakládky:    ' + formatNakladku_(hodnoty[SL.NAKLADKA - 1]),
    'Naložil:            ' + kdo.jmeno,
    '',
    'ID požadavku:       ' + id,
    'Ticket helpdesku:   ' + (hodnoty[SL.TICKET - 1] || '—'),
    '',
    'Až bude PSP vystavené, stačí jeho číslo napsat do sloupce PSP',
    'u tohoto řádku v listu ROTACE. Zbytek proběhne sám:',
    'pobočce odejde odpověď a ticket na helpdesku se uzavře.'
  ].join('\n');

  try {
    MailApp.sendEmail({ to: komu, subject: predmet, body: telo });
    log_('ŽÁDOST O PSP', id, 'OK', komu);
  } catch (err) {
    log_('ŽÁDOST O PSP', id, 'CHYBA', err.message);
  }
}

/**
 * Dopsání PSP, odpověď pobočce a uzavření ticketu.
 *
 * **Jediná cesta, jak se požadavek uzavírá.** Volá ji hlídání tabulky
 * (`dokonciPodlePsp`), které běží v minutové kontrole.
 *
 * PSP vystavuje SO, ne skladník – ten o PSP vůbec neví a na čtečce se
 * nezadává. Číslo se napíše do sloupce PSP v listu ROTACE a zbytek
 * proběhne sám.
 */
function uzavriSPsp_(list, radek, psp, kdoText) {
  const stav = list.getRange(radek, SL.STAV).getValue();
  if (stav !== STAV_NALOZENO) {
    throw new Error('Požadavek není ve stavu „naloženo" (je: ' + stav + ').');
  }

  const hodnoty = list.getRange(radek, 1, 1, SL_POCET).getValues()[0];
  const id = hodnoty[SL.ID - 1];

  list.getRange(radek, SL.PSP).setValue(psp);
  list.getRange(radek, SL.STAV).setValue(STAV_UZAVRENO);
  list.getRange(radek, SL.UZAVRENO).setValue(new Date());
  obarviRadek_(list, radek);

  const vydej = hodnoty[SL.VYDEJ - 1];
  const text =
    '### ODPOVED ROTACE v1\n' +
    'ID pozadavku: ' + id + '\n' +
    'Stav: NALOZENO\n' +
    'Nas klic: ' + id + '\n' +
    'Sklad: ' + hodnoty[SL.SKLAD - 1] + '\n' +
    'Pobocka: ' + hodnoty[SL.POBOCKA - 1] + '\n' +
    'ID stroje pozadovane: ' + hodnoty[SL.STROJ_POZ - 1] + '\n' +
    'ID stroje nalozene: ' + hodnoty[SL.STROJ_SKUT - 1] + '\n' +
    'PSP: ' + psp + '\n' +
    'Nalozeno: ' + (vydej ? formatDatumCas_(new Date(vydej)) : '') + '\n' +
    'Nakladka: ' + formatNakladku_(hodnoty[SL.NAKLADKA - 1]) + '\n' +
    '### KONEC';

  const ticketId = hodnoty[SL.TICKET - 1];
  let odpoved = 'bez ticketu';

  if (ticketId) {
    try {
      const vysledekOdpovedi = rtOdpovez_(ticketId, text, hodnoty[SL.ODPOVED_NA - 1]);
      const vysledekUzavreni = rtUzavri_(ticketId);
      // Co RT doopravdy udělal, stojí na řádku s #, ne ve stavovém řádku.
      odpoved = 'ticket ' + ticketId +
        ' | odpověď: ' + rtHlaskaOdpovedi_(vysledekOdpovedi.text) +
        ' | uzavření: ' + rtHlaskaOdpovedi_(vysledekUzavreni.text);
    } catch (err) {
      odpoved = 'CHYBA: ' + err.message;
    }
  }

  log_('PSP A UZAVŘENÍ', id, 'OK', psp + ' | ' + odpoved + ' | ' + (kdoText || ''));

  return { helpdesk: odpoved };
}

/**
 * Hlídá tabulku: kde je stav „naloženo (čeká PSP)" a někdo dopsal číslo PSP,
 * odejde odpověď pobočce a ticket se uzavře.
 *
 * Běží jako součást minutové kontroly, takže se nemusí nic mačkat –
 * stačí číslo PSP napsat do sloupce PSP a nechat být.
 */
function dokonciPodlePsp() {
  const list = list_(LIST_ROTACE);
  const posledni = list.getLastRow();
  if (posledni < 2) return;

  const hodnoty = list.getRange(2, 1, posledni - 1, SL_POCET).getValues();

  hodnoty.forEach((radek, index) => {
    if (radek[SL.STAV - 1] !== STAV_NALOZENO) return;

    const psp = String(radek[SL.PSP - 1] || '').trim();
    if (!psp) return;

    try {
      uzavriSPsp_(list, index + 2, psp, 'dopsáno v tabulce');
    } catch (err) {
      log_('UZAVŘENÍ Z TABULKY', radek[SL.ID - 1], 'CHYBA', err.message);
    }
  });
}

function apiNesplneno_(id, duvod, kdo) {
  if (!id) throw new Error('Chybí ID požadavku.');

  const list = list_(LIST_ROTACE);
  const radek = najdiRadekPozadavku_(id);
  if (!radek) throw new Error('Požadavek ' + id + ' v tabulce není.');

  overSklad_(list, radek, kdo);

  list.getRange(radek, SL.STAV).setValue(STAV_NESPLNENO);
  list.getRange(radek, SL.POZNAMKA).setValue(duvod || '');
  list.getRange(radek, SL.UZAVRENO).setValue(new Date());
  obarviRadek_(list, radek);

  const ticketId = list.getRange(radek, SL.TICKET).getValue();
  if (ticketId) {
    const text =
      '### ODPOVED ROTACE v1\n' +
      'ID pozadavku: ' + id + '\n' +
      'Stav: NESPLNENO\n' +
      'Nas klic: ' + id + '\n' +
      'Duvod: ' + (duvod || 'NEUVEDEN') + '\n' +
      '### KONEC';
    try { rtOdpovez_(ticketId, text); rtUzavri_(ticketId); } catch (err) { /* zapsáno níž */ }
  }

  log_('NESPLNĚNO', id, 'OK', duvod || '');
  return { ok: true, id: id };
}
