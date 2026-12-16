# Chytrá rotace – zkušební provoz

> Postavené 21. 11. 2026 pro první zkušební rotaci.
> **Ostrého provozu se to nedotýká:** vlastní Apps Script projekt, vlastní
> webová aplikace, vlastní stránka pro čtečku, zápis jen do **cvičné kopie**
> tabulky. `Půjčovna_skript`, `WMS backend`, ostrá tabulka ani `index.html`
> se nemění.

## Co je kde

| | |
|---|---|
| Apps Script projekt | **Rotace robot TEST**, ID `1CCD6VLK1s2B9EeBdqkCmB8eK7o_JvHnr-93JN7Q-YxMLnynsmZrwAOct` |
| Cvičná tabulka | `1odBO21c-eRu-vIk3epKPO4st3C7JgXovlfu7h_PV360` |
| Kód robota | `rotace/apps-script/` (nahrává se přes `clasp push`) |
| Stránka pro čtečku | `rotace/index.html` → https://holubovajana07-wq.github.io/dek-wms/rotace/ |
| Záloha před zásahem | `GITHUB/_zalohy/2026-11-21/` (repozitář + stažený `Půjčovna_skript`) |

## Co robot dělá

1. Každou minutu se podívá do **vstupní fronty `Centralni sklad 1 - Uzice S095`**,
   kam požadavek spadne jako první. Bere živé ticketky (`__Active__`).
2. Vezme si jen ty, které mají v předmětu **ROTACE** *a zároveň* v těle náš blok.
   **Ničeho jiného v té frontě se nedotkne** – patří to kolegům.
3. Z těla přečte blok `### POZADAVEK ROTACE v1 … ### KONEC`.
4. Zapíše řádek do listu **`ROTACE`** a pobočce pošle odpověď **PRIJATO**.
5. **Přehodí ticket do fronty `Rotace stroju CS`**, aby v hlavní frontě nezaclánět.
6. Skladník na čtečce vidí prioritní nakládku, naskenuje stroj.
7. Po doplnění čísla PSP odejde odpověď **NALOZENO** a ticket se uzavře.

### Fronta `Rotace stroju CS` – zatím neexistuje

Robot ji **nepotřebuje k tomu, aby fungoval**. Když ji nenajde, požadavek
normálně zpracuje, jen ticket nechá ve vstupní frontě a zapíše to do logu.

Založení fronty je **nastavení celého firemního helpdesku**, ne naše věc.
RT to povolí jen správci a náš token to oprávnění skoro jistě nemá.
Dá se to zkusit funkcí **`zkusZalozitFrontu()`** – nic nepředstírá, vypíše
přesně to, co RT odpoví. Když to neprojde, **požádat správce helpdesku**;
obcházet to jinudy nemá smysl ani se nemá.

> Název mám v kódu bez diakritiky (`Rotace stroju CS`), protože RT si
> s diakritikou v názvech front přes API občas neporadí. Kdyby ji správce
> založil jinak, stačí přepsat `RT_FRONTA_ROTACE` v `apps-script/00-config.js`.

Skladová zásoba se drží v listu **`ZASOBA_CS`** – výdej z ní stroj odepíše.

## Nastavení – krok za krokem

### 1. Vlastnosti skriptu

Otevřít [projekt Rotace robot TEST](https://script.google.com/d/1CCD6VLK1s2B9EeBdqkCmB8eK7o_JvHnr-93JN7Q-YxMLnynsmZrwAOct/edit)
→ **Nastavení projektu → Vlastnosti skriptu → Přidat vlastnost**:

| Název | Hodnota |
|---|---|
| `SHEET_ID` | `1odBO21c-eRu-vIk3epKPO4st3C7JgXovlfu7h_PV360` |
| `RT_TOKEN` | **zkopírovat z projektu `Půjčovna_skript`** (Nastavení projektu → Vlastnosti skriptu) |
| `EMAIL_PSP` | adresa, kam chodí upozornění „stroj naložen, vystavit PSP" (víc adres oddělit čárkou) |
| `EMAIL_ZAVADY` | adresa, kam chodí hlášení poškozených strojů z příjmu. Když chybí, použije se `EMAIL_PSP` |
| `TSC_USERNAME` / `TSC_PASSWORD` | přihlášení do TSC, **zkopírovat z projektu TSC Dispečer**. Bez nich se poznámka na rezervaci jen zaloguje |
| `TSC_ZAPIS` | `ANO` = psát do ostrého TSC. Cokoli jiného (i chybějící) = jen nanečisto do logu |

> `ROTACE_TOKEN` se od verze 2.0 nepoužívá – nahradilo ho přihlašování skladníků.
> Můžeš ho smazat. `ROTACE_SECRET` se vyrobí samo při prvním přihlášení.

> 🔒 `RT_TOKEN` je přístup do firemního helpdesku. Kopíruj ho **přímo mezi
> projekty v prohlížeči** – neposílej ho do chatu, do e-mailu ani do repozitáře.

### 2. Založit listy a naplnit zkušební zásobu

V editoru nahoře vybrat funkci a dát **Spustit**. Při prvním spuštění
Google požádá o oprávnění – potvrdit.

1. `nastavTabulku()` – založí listy `ROTACE`, `ZASOBA_CS`, `ROTACE_LOG`, `ROTACE_CONTROL`
2. `naplnZkusebniZasobu()` – nasype 42 vymyšlených strojů v 16 skupinách
3. `nastavUzivatele()` – založí list `UZIVATELE` a dva zkušební skladníky
   (jednoho pro každý sklad) s náhodným PINem. **PINy se vypíšou do protokolu
   spuštění – přečíst je tam.** V listu se dají kdykoli přepsat.
4. `kontrolaNastaveni()` – vypíše, co je hotové a co chybí

### List `UZIVATELE`

Ten list **už v tabulce je** – patří WMS a má sloupce `Jméno | PIN | Aktivní`.
Rotace k němu potřebuje navíc **`Sklad`**.

`nastavUzivatele()` proto:

- přidá sloupec **`Sklad` na konec** (nikdy doprostřed – WMS by si mohlo
  hledat sloupce podle pozice a rozbilo by se),
- stávajícím skladníkům předvyplní **`S096`**, protože WMS dnes běží jen na CS2,
- nic jiného nepřepíše.

**Kdo patří na S093, toho přepiš ručně** – v listu, nebo hromadně:

```javascript
prirazSklad(['Novák Jan', 'Svoboda Petr'], 'S093')
```

Sloupce se čtou **podle názvů v hlavičce**, ne podle pořadí, takže se dají
kdykoli přeházet. Kdo má `Aktivní` = `NE`, v seznamu se neobjeví.

### 3. Zkoušky nanečisto (nic se neodešle)

- `testRozebrani()` – rozebere vzorový požadavek. V protokolu musí být
  `Kontrola: v pořádku`.
- `testHelpdesk()` – ověří, že se dostaneme na helpdesk a vidíme do vstupní
  fronty. Musí vypsat seznam ticketů, ne chybu.
- `testFronty()` – ukáže, jestli token vidí na obě fronty a jestli
  `Rotace stroju CS` vůbec existuje.
- `zkusZalozitFrontu()` – **jediná funkce, která něco mění v helpdesku.**
  Pokus o založení fronty; vypíše odpověď RT. Když neprojde, je to v pořádku –
  frontu založí správce.

### 4. Nasadit webovou aplikaci

**Nasadit → Nové nasazení → typ Webová aplikace**

| | |
|---|---|
| Spustit jako | já |
| Kdo má přístup | kdokoli |

Zkopírovat adresu, která končí `/exec`.

> U **tohohle** projektu se „Nové nasazení" použít smí – je nový a žádná čtečka
> si jeho adresu zatím nepamatuje. (U `WMS backend` to pořád platí: tam jen
> **Verze: Nová**, jinak se čtečkám rozbije spojení.)

### ⚠ Otevřený editor přepíše nahraný kód

Když je v prohlížeči **otevřená karta s editorem Apps Scriptu** a mezitím se
kód nahraje přes `clasp push`, editor si pořád drží svou starší kopii –
a při první akci ji uloží zpátky. Nově přidané soubory přitom **zmizí**.

Stalo se to 21. 11. 2026: zmizel `32-naskladneni.js` a `50-setup.js` se vrátil
o verzi zpět. Pozná se to tak, že funkce vypíše hlášku ze starého kódu.

**Pravidlo: po každém `clasp push` dát v editoru F5**, než se tam cokoli spustí.
Když si nejsi jistá, co na serveru je, dá se to zkontrolovat stažením do
prázdné složky:

```powershell
clasp clone 1CCD6VLK1s2B9EeBdqkCmB8eK7o_JvHnr-93JN7Q-YxMLnynsmZrwAOct
```

### ⚠ Po KAŽDÉ změně kódu znovu nasadit

**Apps Script posílá do webové aplikace tu verzi kódu, se kterou bylo nasazení
vytvořeno.** `clasp push` nahraje kód do editoru, ale webová aplikace dál běží
po starém, dokud se nasazení neaktualizuje.

Pozná se to podle hlášek, které v aktuálním kódu vůbec nejsou –
třeba `Není nastavená vlastnost ROTACE_TOKEN` z dávno smazané funkce.

**Nasadit → Spravovat nasazení → ⚙ (tužka) → Verze: Nová → Nasadit.**

### Verze: dvě čísla, která musí sedět

Čtečka a robot se nasazují zvlášť — čtečka přes GitHub Pages, robot přes
Apps Script. Každý má proto svoje číslo:

| Kde | Co |
|---|---|
| `index.html`, konstanta `VERZE` | čtečka |
| `00-config.js`, konstanta `VERZE_BACKENDU` | robot (`ping` ji jen vrací) |

**Při změně zvedni obě.** V aplikaci pod ozubeným kolečkem jsou obě vidět
vedle sebe a když se rozejdou, appka to červeně řekne. Stará čtečka proti
novému robotovi totiž vypadá, že jede, a selže až na první akci, kterou
server nezná.

Adresa zůstane stejná, v `konfigurace.js` se nic nemění.

### 5. Vložit adresu do stránky

Do `rotace/konfigurace.js` vyplnit `ROTACE_URL = 'https://script.google.com/.../exec';`,
pak v GitHub Desktopu **Commit to main** a **Push origin**.

### 6. Spustit robota

1. `zacniTed()` – robot bude brát jen požadavky vzniklé **od téhle chvíle**.
   Bez toho by první běh prohledával celý včerejšek ve vstupní frontě skladu,
   kam chodí spousta věcí, které s rotací nemají nic společného.
2. `nastavSpoust()` – od té chvíle kouká do helpdesku každou minutu.

> Apps Script neumí „po 2 minutách" – povolené jsou 1, 5, 10, 15 a 30.
> Bereme 1 minutu. Kdyby začal docházet denní limit spouští,
> přepnout na `nastavSpoustUsporna()` (5 minut).

Zastavit se dá kdykoli funkcí `zrusSpoust()`.

### 7. Čtečka

Na čtečce otevřít **https://holubovajana07-wq.github.io/dek-wms/rotace/**
a přidat na plochu jako druhou aplikaci (vedle DEK WMS).

**Přihlášení má tři kroky:**

1. **Vyber sklad** – S096 Úžice, nebo S093 Prostějov
2. **Vyber jméno** – nabídnou se jen skladníci **toho skladu**
3. **Zadej PIN** – čtyři číslice na velké klávesnici

Platnost přihlášení je **12 hodin**, pak se přihlašuje znovu.
Pět chybných PINů = pauza 5 minut.

> ⚠ **Sklad se bere z přihlášení, ne z adresy.** Skladník z Prostějova tedy
> nevidí úžické požadavky, ani kdyby si adresu přepsal. Stejně je chráněný
> i výdej: požadavek z cizího skladu odbavit nejde.

PIN se do čtečky nikdy neposílá – ověřuje se na serveru a zpátky jde jen
podepsaný klíč, ve kterém je jméno, sklad a platnost.

### Lišta: Příjem, Zaskladnění, Příprava, Výdej

Dole je lišta se záložkami — pořadí je cesta stroje skladem:

| Záložka | Co se děje | Stav potom |
|---|---|---|
| **Příjem** | zboží dorazilo, odloží se na hrubou lokaci | `přijato` |
| **Zaskladnění** | naskenuje se regál | `na skladě` |
| **Příprava** | vychystá se podle požadavku k rampě | požadavek `k výdeji` |
| **Výdej** | naloží se na auto | `vydáno` |

Na přihlašovací obrazovce lišta není.

### Příjem jde podle dokladu

Skladník naskenuje **stroj nebo doklad**, aplikace z listu `DATA` vytáhne celé
PSP se všemi položkami — **stroje i příslušenství** — a on je jednu po druhé
přijme. U každé vybere **hrubou lokaci** (kam ji odložil) a položka přibude
do `ZASOBA_CS` pod sklad, na který je přihlášený, ve stavu **`přijato`**.

> ⚠ **Přijato ≠ volné k výdeji.** Dokud položka nemá regál, k výdeji se
> nenabídne — nikdo by ji ve skladu nenašel. Uvolní ji až zaskladnění.

Proč podle dokladu a ne jen podle QR stroje: **v QR kódu je pouhé ID stroje.**
Na dokladu je k němu i název položky a kód `PP`, takže se zásoba plní kompletní
a nic se nedopisuje ručně.

> ⚠ **Do zásoby patří jen doklad s vykládkou na CS (`S09x`).** Stroj, co jede
> z pobočky na pobočku přes CS, jen projíždí — ten se odbavuje ve WMS a příjem
> ho odmítne. Je to jediné místo, kde se tohle rozhoduje (`miriNaCS_`).

> ⚠ **Zapisuje se jen do `ZASOBA_CS` a `ZAVADY`.** Časy příjmu a výdeje v listu
> `DATA` patří WMS — dva zapisovatelé nad jedním sloupcem = dvojí příjem.
> Na skladech, kde WMS neběží, zůstanou ty sloupce prázdné; zásobě to nevadí.

Doklad na **jiný centrální sklad**, než na jaký je skladník přihlášený, se
nezakáže — jen se nahoře objeví žlutý pruh a zboží se přijme na sklad
z přihlášení.

### Dvě různé lokace, nezaměnit

| Kde | Co to je | Odkud | Jak se zadává |
|---|---|---|---|
| **Příjem** | hrubá lokace — kam skladník zboží odložil u rampy | list **`LOKACE`** | vybere se z tlačítek |
| **Zaskladnění** | skutečný regál, např. `H1-I-12-03` | seznam 208 kódů | **naskenuje** se štítek |

List `LOKACE` patří WMS a má hlavičku
`Lokace | Aktivní | Strojů teď | Které stroje | Stav | Přepočítáno`.
Rotace mu přidala **sedmý sloupec `Sklad`**, aby měl každý sklad svoje místa.
Přidává se **na konec**, takže WMS, které čte sloupce 1 a 2, o něm neví
a nic se mu nerozbije.

- **Prázdný `Sklad`** = lokace platí pro všechny sklady.
- Řádky, co tam byly před tím, dostanou při `nastavTabulku()` **`S096`** —
  patří CS2, jedinému skladu, kde dosud běželo WMS.
- **Aktivní = NE** lokaci vypne, stejně jako ve WMS.

Pro CS1 Úžice (`S095`) a CS1 Prostějov (`S093`) tam zatím **nic není** —
dokud se lokace nedopíšou, příjem na těch skladech nepůjde dokončit a řekne to.
Kontrola: spustit `prehledLokaci()`.

### Závada: stroj přijel poškozený

U každé nepřijaté položky je vedle tlačítka **Přijmout** i **Závada**.
Po klepnutí se dá napsat, co je rozbité (nepovinně), a nahlásit.

Pak se stane trojí:

1. položka se zapíše do `ZASOBA_CS` ve stavu **`poškozeno`** s poznámkou —
   **k výdeji se nikdy nenabídne**, ale v evidenci je;
2. přibude řádek do listu **`ZAVADY`** — čas, sklad, doklad, odkud jede,
   ID stroje, položka, popis závady, kdo hlásil;
3. odejde **e-mail** na adresu z vlastnosti skriptu `EMAIL_ZAVADY`
   (není-li, použije se `EMAIL_PSP`; bez obou se jen zapíše do logu).

### Zaskladnění: doplnit regál

Záložka **Zaskladnění** ukazuje doklady, u kterých něco má stav `přijato`,
a jen pro vlastní sklad. U každého je vidět, **kde to leží** — hrubá lokace
z příjmu, aby skladník věděl, kam pro to jít. Po klepnutí na doklad se vypíšou
všechny jeho položky včetně příslušenství. U každé se naskenuje **štítek
regálu**; tím se hrubá lokace přepíše na regál a položka se stává
**volnou k výdeji**.

> Poškozený kus se tu nenabízí — uskladnit se nedá. Zůstane tam, kam ho
> skladník odložil, a drží si stav `poškozeno`.

Kód se porovnává proti **seznamu 208 lokací** (`H1-I-06-00` až `H1-I-31-06`
a `V1-H-01` až `V1-I-13`) — stejnému, jaký se tiskne v `lokace.html`. Neplatný
kód projít nemůže. Když je štítek odřený, je vedle skenu tlačítko **Vybrat
ze seznamu**.

Proč dva kroky a ne jeden: při příjmu stojí skladník u auta a potřebuje hlavně
odbavit doklad. Regály obchází až potom, s vozíkem. Jeden krok by ho nutil
rozhodnout o místě dřív, než ví, kam se co vejde.

### Příprava: vychystat k rampě

Požadavek z helpdesku se zapíše do listu `ROTACE` ve stavu **`v přípravě`** —
**už nejde rovnou na nakládku**. Skladník ho vidí v záložce Příprava,
**seřazené podle pobočky**, i s regálem, kde stroj leží.

Vyskladnění je **dvojí potvrzení**:

1. naskenuje **stroj** — držím v ruce ten správný kus,
2. naskenuje **lokaci** — a beru ho ze správného regálu.

Když se naskenovaná lokace neshoduje s tím, co má stroj v tabulce, aplikace
zastaví. Radši o krok zpátky, než poslat pobočce jiný stroj.

Pak vybere **kam ho přichystal** (hrubá lokace), aby nakládka věděla, kde si
ho vyzvednout. Tím požadavek z Přípravy zmizí, překlopí se na `k výdeji`
a objeví se ve Výdeji jako červený urgent.

**Náhradní kus projde** — stejné pravidlo jako u výdeje: musí být ze stejné
skupiny a ze stejného skladu. Zapíše se do sloupce „ID stroje skutečné".

**Příslušenství** se vychystává zvlášť, pod strojem. Požadavek od půjčovny
mluví jen o stroji, takže jediná vazba, kterou máme, je **doklad, na kterém
stroj na CS přijel** — příslušenství ze stejného dokladu se nabídne k němu.
ID stroje nemá, proto se u něj skenuje jen lokace.

### Poznámka na rezervaci v TSC

Jakmile se požadavek zapíše do tabulky, robot zkusí přidat poznámku
k rezervaci, která na pobočku pojede — aby to dispečink viděl dřív,
než mu to u rampy řekne skladník.

Formát držíme stejný jako appka TSC Dispečer: segmenty oddělené ` // `,
urgent jako `{pobočka} {kategorie} {text}` — pro nás tedy
**`P130 Půjčovna rotace 9JT9`**. V textu je **ID stroje, ne název** — název
je dlouhý a dva podobné stroje se v něm pletou.

**Rezervace se hledá podle dvojice sklad + pobočka**, ne jen podle pobočky.
Všechny tři centrální sklady jsou v TSC v jednom tenantu, takže rezervace
jednoho dne jsou ze všech tří. Sklad ale **není na rezervaci — je na rampě**
(`Resource.BranchOfficeId`), takže se dotahuje přes ni; mapa ramp se drží
šest hodin v mezipaměti.

Když ten den ze zadaného skladu na pobočku nic nejede, **poznámka se
nezapíše nikam** a požadavek zůstane ve stavu `čeká na rezervaci`. Sáhnout
po rezervaci jiného skladu by znamenalo poslat urgent cizímu dispečerovi.

**Zapisuje se vázanou akcí `Patch`, a to slovesem PUT:**

```
PUT /Reservation(<guid>)/Patch        tělo { "Note": "…" }
```

Ano, PUT na akci jménem Patch. Je to jediná kombinace, kterou TSC přijme —
vyzkoušeno všech devět (`tscTest8Slovesa`, 16. 12. 2026):

| Adresa | POST | PATCH | PUT |
|---|---|---|---|
| `/Reservation(id)/Patch` | 405 | 405 | **204 ✅** |
| `/Reservation(id)/TSC.API.ODATA.Patch` | 404 | 404 | 404 |
| `/Reservation(id)` | 405 | 404 | 404 |

**Jmenný prostor se do adresy nepíše**, i když je akce v metadatech uvedená
v `TSC.API.ODATA`. S ním je výsledek 404.

Akce bere 32 parametrů — `Note` a 30 vlastních polí (`ExtCustomFieldVarchar*`).
Nic jiného se jí zapsat nedá, takže **se nemůže omylem přepsat čas, rampa
ani dopravce**. Id rezervace je GUID, ne číslo.

> ⚠ **TSC je ostrý systém, proto je zápis ve výchozím stavu vypnutý.**
> Robot najde rezervaci a do `ROTACE_LOG` zapíše, co by napsal.
> Doopravdy začne zapisovat až po nastavení `TSC_ZAPIS` = `ANO`.
> Přihlášení patří do `TSC_USERNAME` / `TSC_PASSWORD`.

### Jak TSC vyzkoušet

TSC je **ostrý systém**, proto se nezkouší „spustím to a uvidím". Testy
v `16-tsc-test.js` jdou po krocích a **zapisují až poslední dva**:

| Funkce | Co dělá | Píše? |
|---|---|---|
| `tscTest1Prihlaseni()` | ověří jméno a heslo | ne |
| `tscTest2Rezervace()` | vypíše rezervace dne i se skladem, pobočkami a poznámkami | ne |
| `tscTest3Nanecisto()` | ukáže přesně, co by se zapsalo | ne |
| `tscTest4Zapis()` | zapíše do **jedné** rezervace, jejíž Id zadáš | **ano** |
| `tscTest5Uklid()` | odebere náš segment, zbytek poznámky nechá | **ano** |
| `tscTest6Rozhrani()` | vypíše, co rozhraní umí — když zápis nejde | ne |
| `tscTest7Akce()` | vypíše, jak se volá akce `Patch` | ne |
| `tscTest8Slovesa()` | projde adresy × slovesa; posílá tutéž poznámku, takže nic nemění | zdánlivě |

Co se nastavuje, je nahoře v souboru (`TEST_TSC_DEN`, `TEST_TSC_POBOCKA`,
`TEST_TSC_STROJ`, `TEST_TSC_REZERVACE`) — Apps Script neumí funkci při
spuštění předat parametry.

> **Test 2 je ten důležitý.** Tam se pozná, jestli vidíme totéž co
> dispečink a hlavně **jak jsou v datech zapsané pobočky** — podle nich se
> rezervace hledá a je to jediné, co může nenápadně nesedět.

> `tscTest4Zapis()` si rezervaci schválně **nehledá sám** — Id musíš opsat
> z testu 2. Je to pojistka, aby zkouška netrefila rezervaci, o které nevíš.

Rychlá zkouška nanečisto celou cestou: `zkusTscPoznamku()`.

**Jak dopadl zápis, je vidět na řádku požadavku** ve sloupci `TSC`:

| Hodnota | Co znamená | Zkusí se znovu |
|---|---|---|
| `zapsáno …` | hotovo | ne |
| `čeká na rezervaci …` | rezervace na ten den ještě není | **ano** |
| `CHYBA – …` | TSC neodpovědělo nebo odmítlo | **ano** |
| `nanečisto …` | zápis je vypnutý | ne |
| `bez přístupu …` | nejsou vyplněné `TSC_USERNAME` | **ano** |

Požadavek obvykle přijde **dřív, než dispečer rezervaci vůbec založí** —
jediný pokus při zápisu by tím pádem skoro vždy minul. Proto v minutové
kontrole běží **dohlídka `dohlednejTsc()`**: projde požadavky, u kterých se
poznámka ještě nezapsala, a zkouší to znovu, dokud termín nakládky neuplyne.

Popis API je v AI OS: `02_datove-zdroje/tsc-api.md`
a `10_doprava/tsc/rezervace-dispecer.md`.

### Zámluva: jeden kus pro jeden požadavek

Vychystaný stroj dostane stav **`přichystáno`** a do sloupce `Pro požadavek`
se zapíše ID požadavku. Od té chvíle ho **žádný jiný požadavek nedostane** —
ani jako náhradu ze stejné skupiny. Výdej cizí zámluvu odmítne.

Bez toho by u rampy stál jeden stroj pro dvě pobočky.

Zámluva padá, když stroj odjede, když přijde **storno** požadavku, nebo když
se stroj **vrátí do skladu**.

### Vrácení do skladu

Nakládka nepřijela, auto se nevešlo, pobočka si to rozmyslela. Ve Výdeji je
na kartě tlačítko **Vrátit do skladu** a výběr důvodu. Pak:

- zámluva padá a stroj dostane stav **`přijato`** → objeví se v **Zaskladnění**
  s poznámkou, proč se vrátil, a skladník mu naskenuje regál;
- požadavek se vrátí do **Přípravy** a dá se vychystat znovu, klidně jiným kusem.

> Stroj se nevrací rovnou mezi volné schválně — stojí u rampy, ne v regále.
> Kdyby se vrátil jako `na skladě`, svítila by v tabulce lokace u rampy
> jako regál a nikdo by ho pak nenašel.

### Co jede se strojem: list `SADY`

Půjčovna dodala soupis vazeb pro 1. fázi (681 řádků). Tři druhy:

| Typ vazby | Co to je | V aplikaci |
|---|---|---|
| **Příslušenství** | jede se strojem **vždy** — kufr, akumulátor, nabíječka | **předzaškrtnuté** |
| **Doplňky** | jen někdy, určuje PM — vozík, redukce | zaškrtne skladník |
| **Související** | stroje, co jedou spolu — pila + kotouč | zaškrtne skladník |

Při výdeji se pod strojem vypíšou a skladník **odklikne, co přiložil**.
Zapíše se to do poznámky požadavku i do `ROTACE_POHYBY` — bez toho by se
při reklamaci nedalo zjistit, jestli nabíječka jela s sebou.

Vazby žijí **v listu, ne v kódu** — PM je bude měnit a kvůli každé změně
se nebude nasazovat nová verze. Naplní se jednorázově funkcí `naplnSady()`.

> Tenhle soupis je zároveň hledaný **převodník PSK ↔ PP** — má obojí
> na jednom řádku.

### Inventura

Pátá záložka na čtečce. Dva druhy:

| Druh | Co počítá | Odkud se bere soupis |
|---|---|---|
| **Kusy na skladě** | vlastní zásoba rotace | `ZASOBA_CS` pro můj sklad |
| **Stroje v převozu** | přijaté na CS, čekají na odeslání jinam | list `DATA` |

**Soupis se pořídí při zahájení a uloží se.** To je to podstatné: během
inventury se dál vydává a přijímá. Kdyby se „co mělo být" počítalo až na
konci, vyšly by rozdíly, které nikdo neudělal — stroj vydaný v poledne by
chyběl, i když odjel správně.

Při zahájení se tedy do listu `INVENTURA` zapíšou všechny očekávané položky
se stavem `čeká` a skladník je jen překlápí. Z toho výstup padá sám:

- **co mělo být a není** = řádky, co zůstaly ve stavu `čeká` → při uzavření `chybí`
- **co je a nemělo být** = řádky `navíc` a `dopřijato`

Počítá se **po lokacích**, ne celý sklad naráz — seznam lokací s počítadlem,
po rozkliknutí položky se zaškrtávátky.

> **Sken vs. zaškrtnutí.** Sloupec `Jak` v listu rozlišuje `sken` a `ručně`.
> Sken je důkaz, odklik je tvrzení. Bez toho by nikdo nezjistil, jestli
> skladník u regálu vůbec byl.

Do inventury patří i **poškozené a přichystané** kusy — fyzicky na skladě
leží a bez nich by vyšly jako chybějící.

#### Stroj nalezený jinde

Není rozdíl, je to **přeskladnění**. Zapíše se jako `nalezeno jinde` a zásobě
se rovnou opraví lokace. Nezaskladněný kus nalezený na regále se tím zároveň
zaskladní.

Mimo inventuru je na výběrové obrazovce **Přeskladnit stroj** — naskenuje se
stroj a nová lokace. Bez toho by se lokace opravila až při příští inventuře.

#### Něco navíc: dopříjem

Skladník naskenuje stroj nebo PSP, co v soupisu není. Když se to najde
v listu `DATA`, **dopřijme se** — zapíše se datum a čas příjmu a položka
se přidá do zásoby, pokud doklad míří na CS.

> ⚠ **Tohle je jediné místo, kde rotace píše do WMS listu `DATA`.** Jinde se
> tomu důsledně vyhýbáme. Tady to jinak nejde: dopříjem musí být vidět i ve
> WMS, jinak bude zásilka pořád vedená jako nepřijatá.
>
> Dvě pojistky: píše se jen do **prázdné** buňky (co už WMS zapsal, zůstane)
> a celé se to vypne vlastností `INVENTURA_ZAPIS_DATA` = `NE`.

#### Chybí doklad PSP

Z inventury doklady nevznikají — vystavit PSP umí jen odbyt. Tlačítko
**Není doklad PSP** pošle e-mail na `EMAIL_DOKLADY` s tím, co vytisknout.

#### Uzavření

Spočítá se, zapíše do listu `INVENTURY` a odejde e-mail na `EMAIL_INVENTURA`
se třemi seznamy: co chybí, co je navíc, co se našlo jinde.

Vlastnosti skriptu: `EMAIL_INVENTURA` (výsledek), `EMAIL_DOKLADY` (žádost
o vytištění PSP), `INVENTURA_ZAPIS_DATA` (`NE` vypne zápis do `DATA`).
Bez e-mailových adres se použije `EMAIL_PSP`.

> Na jeden sklad a druh může běžet **jen jedna** inventura. Druhá se nezahájí,
> dokud se první neuzavře. Hlídá to zámek (`sZamkem_`), ne jen kontrola —
> mezi „běží už nějaká?" a zápisem nového běhu nesmí nikdo proklouznout.
> Pod zámkem je i odškrtávání, dopříjem, přeskladnění a uzavření, takže si
> dva skladníci při současném počítání nepřepíšou řádky.

> ⚠ **Omezení u převozu:** list `DATA` neříká, na **kterém** CS zásilka leží —
> zná jen odkud a kam jede. Soupis je proto společný pro obě CS a co se
> nenajde tady, může ležet na druhém skladu. Stojí to v e-mailu s výsledkem.

### Historie: list `ROTACE_POHYBY`

Zásoba ukazuje jen **stav teď**. Jakmile se přepíše, předchozí hodnota je pryč
— a při reklamaci nebo inventuře je první otázka, kdo co kam dal a kdy.
Proto každý krok skladníka nechá řádek v listu **`ROTACE_POHYBY`**:

`Čas | Akce | Sklad | Klíč | ID stroje | Název | PP | Doklad | Lokace z | Lokace na | Stav po akci | Kdo | Poznámka`

Akce: **PŘÍJEM**, **ZASKLADNĚNÍ**, **ZÁVADA**, **VÝDEJ**.

> ⚠ **Vlastní list, ne WMS `POHYBY`.** Do toho zapisuje WMS a dva zapisovatelé
> nad jedním listem = rozsypaná historie. Robot se podle `ROTACE_POHYBY`
> nerozhoduje, jen se tam zapisuje. Když zápis selže, práce skladníka
> pokračuje a chyba jde do `ROTACE_LOG` — stroj na autě je důležitější
> než řádek v tabulce.

Přehled: spustit `prehledPohybu()`.

### Stavy v `ZASOBA_CS`

| Stav | Co znamená | K výdeji |
|---|---|---|
| `přijato` | na CS, odloženo na hrubé lokaci, bez regálu | ne |
| `na skladě` | zaskladněno na regále | **ano** |
| `přichystáno` | vychystáno u rampy, zamluveno pro požadavek | jen pro ten požadavek |
| `poškozeno` | přijelo s vadou, jen evidence | ne |
| `vydáno` | odjelo na pobočku | ne |

### Stavy požadavku v listu `ROTACE`

| Stav | Kde ho skladník vidí |
|---|---|
| `v přípravě` | Příprava — čeká na vychystání |
| `k výdeji` | Výdej — přichystáno, čeká na auto |
| `naloženo (čeká PSP)` | nikde, čeká na SO |
| `uzavřeno` / `zrušeno` / `nesplněno` | nikde |

### Příslušenství v zásobě

Příslušenství **nemá ID stroje**, a přesto se zaskladňuje. Identitu řádku proto
drží sloupec **`Klíč`**: u stroje je to jeho ID, u příslušenství
`<PSP>#<pořadí na dokladu>`. Výdej pracuje dál jen se stroji, takže se ho to
netýká — a náhradní kus se nabízí jen z řádků, které ID stroje mají.

#### PSK × PP — dvojí číslování téže položky

Požadavek od půjčovny nese skupinu jako **`PSK`** (`PSK0089`), doklad v listu
`DATA` tutéž položku jako **`PP`** (`PP00098`). Jsou to dvě číslování téhož
katalogu a **převodník mezi nimi zatím nemáme**.

Proto zásoba drží oba kódy vedle sebe: `PSK` přijde z požadavku, `PP` z dokladu
při příjmu. Náhradní kus se hledá podle **obojího**, aby se oba světy potkaly.
Až půjčovna pošle převodník, dá se jedna z cest zrušit.

### Výdej vždy potvrzuje skladník

Sken stroje jen **napíše ID do pole**. Neodešle se sám a Enter z čtečky se
spolkne — naložení se potvrdí až tlačítkem **Potvrdit naložení**.

Je to schválně: výdej je nevratný. Zapíše čas, odepíše stroj ze skladové
zásoby a pošle SO e-mail, že má vystavit PSP. Jeden dotek navíc je levnější
než rozbitá zásoba.

> Do 10. 12. 2026 se sken odesílal sám po 250 ms. Stroj se tím naložil,
> aniž to kdokoli potvrdil — a stejně se chovalo i ručně napsané ID
> od čtvrtého znaku.

### Seznam se obnovuje sám

Skladník nemusí na nic klikat. Na obrazovce se seznamem se **každých 30 vteřin**
načte znovu, a když se čtečka vrátí z pozadí (odemknutí), načte se hned.

Když **přibude nová nakládka**, čtečka **pípne a zavibruje** a nahoře se objeví
pruh „Přibyla nová nakládka".

Obnovování běží **jen na seznamu**. Jakmile skladník otevře konkrétní nakládku,
skenuje nebo zadává PSP, obnovování se zastaví – jinak by mu seznam přepsal
rozdělanou práci. Po návratu na seznam se zase rozběhne.

Výpadek wifi při tichém obnovení se nehlásí, zkusí se to za půl minuty znovu.

> **Skutečné notifikace** (upozornění, když je aplikace zavřená) webová stránka
> na Androidu neumí bez push serveru. Dokud je Rotace webová aplikace, platí:
> **musí být otevřená**. Proto je rozumné nechat čtečku na téhle obrazovce.
> Notifikace by uměl až nativní obal – viz `docs/scanwedge-profily.md`,
> kapitola o tom, proč jsme obal nakonec nepotřebovali kvůli skeneru.

> Skener si poradí sám, pokud je na čtečce nahraný profil `WMS` –
> ten se váže na Chrome, takže platí i pro tuhle stránku.
> Viz `docs/scanwedge-profily.md`.

## Zkušební požadavek

Poslat na **help.cs@dek.cz** – předmět i tělo přesně takhle:

```
Předmět: ROTACE EXR-26-00001

### POZADAVEK ROTACE v1
ID pozadavku: EXR-26-00001
Akce: NOVY
Sklad: S096
Pobocka: P350
ID stroje: 4XAB
PSK: PSK0090
Nazev: Deska vibracni jednosmerna do 120 kg
Nakladka: 2026-11-23 13:00
Odpoved na: jana.prochazkova@dek-cz.com
Rezim: TEST
### KONEC
```

Stroj `4XAB` je ve zkušební zásobě na `S096`, lokace `A1`.
Ze stejné skupiny tam leží i `7K2M` a `9QD4` – na nich se dá vyzkoušet náhrada.

Do minuty se má objevit řádek v listu `ROTACE` (žlutý) a do helpdesku odpověď
`Stav: PRIJATO`.

## Jak poznat, že to jede

| Kde | Co tam má být |
|---|---|
| List `ROTACE` | žlutý řádek, stav `k výdeji` |
| List `ROTACE_LOG` | `NOVÝ POŽADAVEK` a `ODPOVĚĎ PRIJATO` |
| Helpdesk | komentář s blokem `### ODPOVED ROTACE v1` |

> ⚠ **Uzavřený ticket zmizí z přehledu fronty.** Běžný pohled filtruje
> `Status = '__Active__'`, a `resolved` mezi aktivní nepatří. Když tedy
> požadavek po uzavření ve frontě nevidíš, **je to v pořádku – právě proto**.
> Hledat ho se dá přes `Status = 'resolved'`, nebo přímo podle čísla ticketu
> ze sloupce `Ticket` v listu `ROTACE`.
>
> Odpověď jde zároveň e-mailem žadateli, tedy na adresu, ze které požadavek přišel,
> a **v kopii na adresu ze sloupce `Odpověď na`** (z pole `Odpoved na` v požadavku).
>
> ⚠ **Při zkoušení vlastním požadavkem e-mail nepřijde.** Robot píše pod účtem,
> jehož token má v `RT_TOKEN`. Když je to tentýž člověk, který požadavek poslal,
> RT mu vlastní text mailem nepřeposílá – jen ho zapíše do ticketu.
> Ověřeno 21. 11. 2026 (ticket 2466735: Creator i Requestor tentýž).
> V provozu, kdy žádá pobočka, to nenastane. Na doložení slouží `testKopie()`,
> která pošle kopii na jinou adresu.
| Čtečka | karta s červeným pruhem a velkým `4XAB` |
| Po skenu | řádek zčervená, stav `naloženo (čeká PSP)`, stroj v `ZASOBA_CS` je `vydáno` |
| Po zadání PSP | řádek zezelená, stav `uzavřeno`, ticket v helpdesku `resolved` |

### PSP se zadává jen v tabulce, ne na čtečce

**PSP vystavuje SO. Skladník s ním nemá nic společného** a na čtečce se
nezadává — po naložení se vrací rovnou na seznam.

Místo toho odejde **e-mail**, že stroj je na vozidle a je potřeba vystavit PSP.
Adresa je ve vlastnosti skriptu **`EMAIL_PSP`** (víc adres oddělit čárkou).
Bez ní se nic neposílá a zapíše se to jen do logu — osobní adresy do
veřejného repozitáře nepatří.

V e-mailu je sklad, pobočka, ID naloženého stroje (a za co je případně
náhradou), položka, čas naložení, termín nakládky, kdo nakládal, ID požadavku
a číslo ticketu.

> ⚠ **Odesílání pošty potřebuje vlastní oprávnění.** Když se do skriptu přidá
> posílání e-mailů, Google si o svolení řekne znovu – a dokud se nepotvrdí,
> e-mail prostě neodejde. **Po potvrzení spustit `nastavSpoust()` znovu**,
> protože spouště běží s oprávněním, které platilo při jejich založení.
> Ověřit se to dá funkcí `testEmailPsp()`.
>
> ⚠ **Strop je 100 e-mailů denně** a posílá se **ze soukromého účtu**, pod kterým
> skript běží. Firemní filtry to můžou odkládat do spamu. Souvisí to s tím,
> co je o politice 7.2 zapsané u půjčovny – do ostrého provozu to chce
> firemní účet.

**Uzavření:** číslo PSP napsat do sloupce `PSP` u červeného řádku v listu
`ROTACE`. Do minuty robot odešle pobočce odpověď `NALOZENO`, uzavře ticket
a řádek zezelená. Je to **jediná cesta**, jak se požadavek uzavírá.

### Barvy v listu `ROTACE`

**Řádek** drží barvu podle stavu:

| Barva | Stav |
|---|---|
| žlutá | `k výdeji` – čeká na skladníka |
| červená | `naloženo (čeká PSP)` |
| zelená | `uzavřeno` |
| šedá | `zrušeno` nebo `nesplněno` |

**Buňka s ID stroje** navíc zoranžoví, když požadovaný stroj nesedí se
skladovou zásobou – není v ní, je už vydaný, leží na jiném skladu, nebo má
jinou skupinu. Důvod je v komentáři buňky i v Poznámce, včetně toho,
**kolik kusů ze stejné skupiny je k dispozici** jako náhrada.

Zásoba se mění, takže stroj může přestat být dostupný i po zapsání požadavku.
Přepočítat všechny čekající řádky umí **`prekontrolujDostupnost()`** –
spustit ručně, nebo si na ni dát vlastní časovou spoušť (stačí po hodině).

## Co tady ještě není

- **TSC** – zápis urgentu k rezervaci (vědomě odloženo)
- **aplikace půjčovny** – požadavek se zatím píše ručně
- **příjem na CS** – zásoba se zatím plní jen zkušebními daty;
  do ostrého provozu bude potřeba inventura skenem
- **sloučení s WMS** – dnes je to samostatná stránka vedle DEK WMS.
  Až se proces usadí, patří obrazovka do `index.html` jako další záložka.

## Když něco nejde

| Příznak | Kde hledat |
|---|---|
| Řádek se neobjeví | `ROTACE_LOG`; `kontrolaNastaveni()`; sedí předmět s `ROTACE`? |
| Ticket zůstal v hlavní frontě | fronta `Rotace stroju CS` neexistuje – viz výše; v logu je `FRONTA NEEXISTUJE` |
| `Permission Denied` u přesunu | token nemá právo zapisovat do cílové fronty – řeší správce helpdesku |
| `Chybí vlastnost skriptu …` | krok 1 |
| V seznamu jmen nikdo není | v listu `UZIVATELE` není nikdo s tím skladem a `Aktivní` = ANO |
| `Špatný PIN` i se správným | sedí `Sklad` u toho jména v listu `UZIVATELE`? |
| `Přihlášení vypršelo` | normální po 12 hodinách – přihlásit se znovu |
| `Tenhle požadavek patří skladu …` | skladník je přihlášený pod druhým skladem |
| `Stroj … není ve skladové zásobě` | `naplnZkusebniZasobu()` neproběhl |
| Helpdesk vrací chybu | `RT_TOKEN` se nezkopíroval správně |
| Sken nepadá do pole | profil skeneru – `docs/scanwedge-profily.md` |
