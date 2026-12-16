// ============================================================
// Startovní skladová zásoba pro 1. fázi rotace
// ============================================================
// Soupis z pujcovny (export R2R, stav ke dni 16. 12. 2026): co ten den
// lezelo na CS2 Uzice (S096) a CS1 Prostejov (S093). 76 stroju.
//
// Zapisuji se ve stavu PRIJATO s lokaci nezaskladneno - kde presne stroje
// stoji, nevime. Sklad je musi projit a kazdemu naskenovat regal v zalozce
// Zaskladneni. Je to zaroven prvni inventura, kterou stejne potrebujeme.
//
// Radek: ID stroje, PSK, nazev, sklad, PP, cislo PUJ
// ============================================================

const ZASOBA_START = [
  ["67XM", "PSK0053", "Bruska na beton pr. 150 mm", "S093", "PP00009", "PUJ-24-02538"],
  ["72FM", "PSK0053", "Bruska na beton pr. 150 mm", "S093", "PP00009", "PUJ-25-02675"],
  ["9F9Y", "PSK0079", "Čistič koberců a potahů", "S093", "PP00364", "PUJ-26-03655"],
  ["4N3Y", "PSK0083", "Čistič vysokotlaký 150/500", "S093", "PP00109", "PUJ-16-02342"],
  ["57SB", "PSK0089", "Deska vibrační reverzní 200 kg", "S093", "PP00098", "PUJ-23-02007"],
  ["9RK9", "PSK0089", "Deska vibrační reverzní 200 kg", "S093", "PP00098", "PUJ-22-02853"],
  ["4B7T", "PSK0090", "Deska vibrační jednosměrná do 100 kg", "S093", "PP00094", "PUJ-22-05068"],
  ["9X7J", "PSK0090", "Deska vibrační jednosměrná do 100 kg", "S093", "PP00094", "PUJ-25-08154"],
  ["2F1V", "PSK0157", "Elektrocentrála do 5 kVA", "S093", "PP00019", "PUJ-22-08616"],
  ["5FY4", "PSK0157", "Elektrocentrála do 5 kVA", "S093", "PP00019", "PUJ-21-10251"],
  ["2R7Z", "PSK0161", "Elektrocentrála 5-10 kVA", "S093", "PP01354", "PUJ-26-01033"],
  ["42ZV", "PSK0161", "Elektrocentrála 5-10 kVA", "S093", "PP01354", "PUJ-23-00059"],
  ["1FT5", "PSK0164", "Fréza drážkovací", "S093", "PP00022", "PUJ-26-03235"],
  ["2RD5", "PSK0164", "Fréza drážkovací", "S093", "PP00022", "PUJ-25-02829"],
  ["1J5P", "PSK0224", "Kladivo bourací 12 kg", "S093", "PP00027", "PUJ-23-02549"],
  ["6PA8", "PSK0224", "Kladivo bourací 12 kg", "S093", "PP00027", "PUJ-24-01211"],
  ["45KP", "PSK0225", "Kladivo bourací 15 kg", "S093", "PP00593", "PUJ-24-01208"],
  ["5U1M", "PSK0225", "Kladivo bourací 15 kg", "S093", "PP00593", "PUJ-26-01958"],
  ["19AX", "PSK0227", "Kladivo bourací 5 kg", "S093", "PP00030", "PUJ-23-03720"],
  ["33JP", "PSK0227", "Kladivo bourací 5 kg", "S093", "PP00030", "PUJ-26-01253"],
  ["34EA", "PSK0228", "Kladivo bourací 8 kg", "S093", "PP00031", "PUJ-25-02149"],
  ["74BS", "PSK0228", "Kladivo bourací 8 kg", "S093", "PP00031", "PUJ-25-07081"],
  ["3P1F", "PSK0242", "Kladivo kombi/vrtací 6 kg", "S093", "PP00306", "PUJ-26-02688"],
  ["6YH8", "PSK0242", "Kladivo kombi/vrtací 6 kg", "S093", "PP00306", "PUJ-23-02588"],
  ["6S1X", "PSK0243", "Kladivo kombi/vrtací 9 kg", "S093", "PP00032", "PUJ-24-02307"],
  ["8F4U", "PSK0243", "Kladivo kombi/vrtací 9 kg", "S093", "PP00032", "PUJ-23-03656"],
  ["2AT7", "PSK0283", "Laser rotační samonivelační", "S093", "PP01626", "PUJ-26-04411"],
  ["34ZU", "PSK0283", "Laser rotační samonivelační", "S093", "PP01626", "PUJ-25-00050"],
  ["3Y7M", "PSK0402", "Pěch vibrační 70 kg", "S093", "PP00100", "PUJ-24-00387"],
  ["6FF8", "PSK0402", "Pěch vibrační 70 kg", "S093", "PP00100", "PUJ-24-00454"],
  ["5DA1", "PSK0415", "Pila rozbrušovací s odsáváním pr. 300 mm", "S093", "PP00322", "PUJ-25-01198"],
  ["87MY", "PSK0415", "Pila rozbrušovací s odsáváním pr. 300 mm", "S093", "PP00322", "PUJ-25-03072"],
  ["41TJ", "PSK0598", "Lišta vibrační benzínová 2 m", "S093", "PP01173", "PUJ-22-02891"],
  ["44RT", "PSK0598", "Lišta vibrační benzínová 2 m", "S093", "PP01173", "PUJ-23-02303"],
  ["2VT6", "PSK0599", "Vibrátor ponorný pr. 35 mm", "S093", "PP00101", "PUJ-21-06615"],
  ["8VJ6", "PSK0599", "Vibrátor ponorný pr. 35 mm", "S093", "PP00101", "PUJ-24-03337"],
  ["1Z5T", "PSK0648", "Vysavač průmyslový 40-60 l/s", "S093", "PP00107", "PUJ-23-03789"],
  ["8JP8", "PSK0648", "Vysavač průmyslový 40-60 l/s", "S093", "PP00107", "PUJ-26-01308"],
  ["6SR4", "PSK0053", "Bruska na beton pr. 150 mm", "S096", "PP00009", "PUJ-23-02601"],
  ["75BV", "PSK0079", "Čistič koberců a potahů", "S096", "PP00364", "PUJ-26-03658"],
  ["8U5J", "PSK0083", "Čistič vysokotlaký 150/500", "S096", "PP00110", "PUJ-20-09320"],
  ["9CP2", "PSK0083", "Čistič vysokotlaký 150/500", "S096", "PP00109", "PUJ-003498"],
  ["3A5A", "PSK0089", "Deska vibrační reverzní 200 kg", "S096", "PP00098", "PUJ-26-02111"],
  ["9MT7", "PSK0089", "Deska vibrační reverzní 200 kg", "S096", "PP00098", "PUJ-26-02154"],
  ["3TR1", "PSK0090", "Deska vibrační jednosměrná do 100 kg", "S096", "PP00094", "PUJ-25-02785"],
  ["9E5J", "PSK0090", "Deska vibrační jednosměrná do 100 kg", "S096", "PP00094", "PUJ-22-05118"],
  ["1BF3", "PSK0157", "Elektrocentrála do 5 kVA", "S096", "PP00019", "PUJ-21-10279"],
  ["6JR6", "PSK0157", "Elektrocentrála do 5 kVA", "S096", "PP00019", "PUJ-21-03107"],
  ["5DM8", "PSK0161", "Elektrocentrála 5-10 kVA", "S096", "PP00018", "PUJ-21-03174"],
  ["79KZ", "PSK0161", "Elektrocentrála 5-10 kVA", "S096", "PP01354", "PUJ-23-00041"],
  ["75TK", "PSK0164", "Fréza drážkovací", "S096", "PP00022", "PUJ-25-02428"],
  ["92VU", "PSK0164", "Fréza drážkovací", "S096", "PP00022", "PUJ-25-03647"],
  ["38DU", "PSK0224", "Kladivo bourací 12 kg", "S096", "PP00027", "PUJ-24-02479"],
  ["5N4H", "PSK0224", "Kladivo bourací 12 kg", "S096", "PP00027", "PUJ-26-00518"],
  ["4PY7", "PSK0225", "Kladivo bourací 15 kg", "S096", "PP00593", "PUJ-25-02587"],
  ["8V2Y", "PSK0225", "Kladivo bourací 15 kg", "S096", "PP00593", "PUJ-25-07274"],
  ["47CH", "PSK0227", "Kladivo bourací 5 kg", "S096", "PP00030", "PUJ-26-02910"],
  ["7AJ4", "PSK0227", "Kladivo bourací 5 kg", "S096", "PP00030", "PUJ-25-07080"],
  ["43YE", "PSK0228", "Kladivo bourací 8 kg", "S096", "PP00031", "PUJ-25-02572"],
  ["9A1C", "PSK0228", "Kladivo bourací 8 kg", "S096", "PP00031", "PUJ-25-03539"],
  ["44JU", "PSK0242", "Kladivo kombi/vrtací 6 kg", "S096", "PP00306", "PUJ-26-03254"],
  ["54JK", "PSK0242", "Kladivo kombi/vrtací 6 kg", "S096", "PP00306", "PUJ-25-02147"],
  ["52AU", "PSK0243", "Kladivo kombi/vrtací 9 kg", "S096", "PP00032", "PUJ-26-02343"],
  ["79JZ", "PSK0243", "Kladivo kombi/vrtací 9 kg", "S096", "PP00032", "PUJ-26-02389"],
  ["52SA", "PSK0283", "Laser rotační samonivelační", "S096", "PP01626", "PUJ-25-00495"],
  ["88TM", "PSK0283", "Laser rotační samonivelační", "S096", "PP00040", "PUJ-25-02940"],
  ["3KN5", "PSK0402", "Pěch vibrační 70 kg", "S096", "PP00100", "PUJ-25-02361"],
  ["64JX", "PSK0402", "Pěch vibrační 70 kg", "S096", "PP00100", "PUJ-22-03365"],
  ["3K1F", "PSK0415", "Pila rozbrušovací s odsáváním pr. 300 mm", "S096", "PP00322", "PUJ-25-02175"],
  ["9S2U", "PSK0415", "Pila rozbrušovací s odsáváním pr. 300 mm", "S096", "PP00322", "PUJ-25-02179"],
  ["2CC9", "PSK0598", "Lišta vibrační benzínová 2 m", "S096", "PP01173", "PUJ-22-04181"],
  ["2VF4", "PSK0598", "Lišta vibrační benzínová 2 m", "S096", "PP00099", "PUJ-21-10939"],
  ["21BX", "PSK0599", "Vibrátor ponorný pr. 35 mm", "S096", "PP00101", "PUJ-24-03347"],
  ["84VC", "PSK0599", "Vibrátor ponorný pr. 35 mm", "S096", "PP00101", "PUJ-24-01630"],
  ["58AZ", "PSK0648", "Vysavač průmyslový 40-60 l/s", "S096", "PP00107", "PUJ-26-02568"],
  ["6C1N", "PSK0648", "Vysavač průmyslový 40-60 l/s", "S096", "PP00107", "PUJ-25-06411"],
];

/**
 * Jednorázově: přehraje ZASOBA_CS soupisem z půjčovny.
 *
 * ⚠ CO JE V LISTU, SE SMAŽE. Pouští se ručně z editoru, než se začne
 * doopravdy skenovat.
 *
 * Stroje se zapisují ve stavu „přijato" s lokací „nezaskladněno" – kde
 * přesně stojí, nevíme, a vymýšlet si lokaci by bylo horší než ji neznat.
 * Sklad je musí projít a každému naskenovat regál v záložce Zaskladnění.
 * Je to zároveň první inventura, kterou stejně potřebujeme.
 *
 * Dokud stroj nemá regál, k výdeji se nenabídne.
 */
function naplnZasobuZeSoupisu() {
  const list = list_(LIST_ZASOBA);

  if (list.getLastRow() > 1) {
    list.getRange(2, 1, list.getLastRow() - 1, ZS_POCET).clearContent().setBackground(null);
  }

  const ted = new Date();
  const radky = ZASOBA_START.map(function (r) {
    // r = [ID stroje, PSK, název, sklad, PP, číslo PUJ]
    return [
      r[0], r[1], r[2], r[3], LOKACE_NEZASKLADNENO, ZASOBA_PRIJATO, ted,
      r[4], '', 'ze soupisu půjčovny ' + r[5], r[0], ''
    ];
  });

  list.getRange(2, 1, radky.length, ZS_POCET).setValues(radky);
  list.getRange(2, 1, radky.length, ZS_POCET).setBackground('#fff2cc');
  SpreadsheetApp.flush();

  const pocty = {};
  radky.forEach(function (r) { pocty[r[3]] = (pocty[r[3]] || 0) + 1; });

  const zprava = 'Zásoba přehraná ze soupisu: ' + radky.length + ' strojů (' +
    Object.keys(pocty).sort().map(function (s) { return s + ' ' + pocty[s]; }).join(', ') +
    '). Všechny čekají na zaskladnění.';

  log_('NAPLNĚNÍ ZÁSOBY', '', 'OK', zprava);
  Logger.log(zprava);
  return zprava;
}
