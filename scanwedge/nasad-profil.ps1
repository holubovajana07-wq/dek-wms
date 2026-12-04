# ============================================================
#  Nasazení profilu skeneru na čtečku
# ============================================================
#  Nahraje WMS_scanner_property.xml do autoimport složky na čtečce,
#  ověří, že si ho ScanWedge načetl, a zapíše to do seznamu hotových kusů.
#
#  Použití: připojit JEDNU čtečku kabelem a spustit
#      .\nasad-profil.ps1
#
#  Když je připojených víc, nasadí se na všechny.
#  Co se udělalo, se zapisuje do nasazeni-skeneru.csv vedle skriptu.
# ============================================================

$ErrorActionPreference = 'Stop'

$slozka  = Split-Path -Parent $MyInvocation.MyCommand.Path
$profil  = Join-Path $slozka 'WMS_scanner_property.xml'
$seznam  = Join-Path $slozka 'nasazeni-skeneru.csv'
$cil     = '/sdcard/enterprise/scanwedge/autoimport/'

# --- najít adb -------------------------------------------------
$adb = $null
foreach ($cesta in @(
    "$env:USERPROFILE\Downloads\platform-tools-latest-windows\platform-tools\adb.exe",
    "$env:USERPROFILE\Downloads\platform-tools\adb.exe",
    "C:\platform-tools\adb.exe"
)) {
    if (Test-Path $cesta) { $adb = $cesta; break }
}
if (-not $adb) { $adb = (Get-Command adb -ErrorAction SilentlyContinue).Source }
if (-not $adb) { Write-Host "adb.exe se nenašlo. Rozbal platform-tools do Stažených souborů." -ForegroundColor Red; exit 1 }

if (-not (Test-Path $profil)) { Write-Host "Chybí $profil" -ForegroundColor Red; exit 1 }

# --- připojené čtečky ------------------------------------------
$radky = & $adb devices
$ctecky = @()
foreach ($r in $radky) {
    if ($r -match '^(\S+)\s+device$') { $ctecky += $matches[1] }
    if ($r -match '^(\S+)\s+unauthorized$') {
        Write-Host "Čtečka $($matches[1]): na displeji potvrď dotaz na ladění USB." -ForegroundColor Yellow
    }
}

if ($ctecky.Count -eq 0) {
    Write-Host ""
    Write-Host "Žádná čtečka není vidět." -ForegroundColor Yellow
    Write-Host "  1. kabel do počítače (datový, ne jen nabíjecí)"
    Write-Host "  2. na čtečce zapnuté Ladění USB (Nastavení - Pro vyvojare)"
    Write-Host "  3. potvrzený dotaz 'Povolit ladeni' + zatrzeno vzdy"
    Write-Host "  4. v horní liště přepnout USB z nabíjení na Přenos souborů"
    exit 1
}

Write-Host ""
Write-Host "Připojené čtečky: $($ctecky.Count)" -ForegroundColor Cyan
Write-Host ""

# --- nasazení --------------------------------------------------
foreach ($ctecka in $ctecky) {

    $model = (& $adb -s $ctecka shell getprop ro.product.model).Trim()
    Write-Host "--- $ctecka  ($model)"

    # Chrome musí na čtečce být, profil se váže na něj.
    $chrome = & $adb -s $ctecka shell pm list packages com.android.chrome
    if (-not $chrome) {
        Write-Host "    POZOR: Chrome na čtečce není, profil se nebude mít k čemu vázat." -ForegroundColor Yellow
    }

    & $adb -s $ctecka shell mkdir -p $cil 2>$null | Out-Null
    & $adb -s $ctecka push $profil $cil | Out-Null

    Start-Sleep -Seconds 3

    # ScanWedge soubor po načtení SMAŽE. Prázdná složka = hotovo.
    $zbylo = & $adb -s $ctecka shell "ls $cil"

    if ($zbylo) {
        Write-Host "    NENAČTENO - soubor ve složce zůstal: $zbylo" -ForegroundColor Red
        $vysledek = 'NENACTENO'
    } else {
        Write-Host "    OK - profil načten" -ForegroundColor Green
        $vysledek = 'OK'
    }

    $zaznam = '{0};{1};{2};{3}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), $ctecka, $model, $vysledek
    if (-not (Test-Path $seznam)) { 'Datum;Seriove cislo;Model;Vysledek' | Out-File -Encoding utf8 $seznam }
    Add-Content -Path $seznam -Value $zaznam -Encoding UTF8
}

Write-Host ""
Write-Host "Zapsáno do $seznam" -ForegroundColor Cyan
Write-Host ""
Write-Host "Zbyva na cteckce overit:" -ForegroundColor Cyan
Write-Host "  Output mode - Keyboard output, Enter Key, zapnute pipnuti"
Write-Host "  (profil resi jen zapnuti skeneru, ne vystupni rezim)"
