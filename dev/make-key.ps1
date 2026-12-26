# Makes the signing key of the Android app and stores it for GitHub, on the owner's computer.
# The password is typed here, is never shown, and is not written to a file.
# Usage, in the folder of the project: powershell -ExecutionPolicy Bypass -File dev\make-key.ps1
param([string]$Folder = (Join-Path $env:USERPROFILE 'spendly-key'))
$ErrorActionPreference = 'Stop'
$openssl = @((Get-Command openssl -ErrorAction SilentlyContinue).Source, "$env:ProgramFiles\Git\usr\bin\openssl.exe", "$env:ProgramFiles\Git\mingw64\bin\openssl.exe") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $openssl) { throw 'OpenSSL was not found. It comes with Git for Windows.' }
$file = Join-Path $Folder 'spendly.keystore'
if (Test-Path $file) { throw "There is already a key at $file. It is not replaced: apps signed with it could never be updated again." }

function Read-Secret($text) { [Net.NetworkCredential]::new('', (Read-Host $text -AsSecureString)).Password }
$first = Read-Secret 'Choose a password for the key (at least 12 letters or digits)'
if ($first -notmatch '^[\x21-\x7e]{12,}$') { throw 'Use at least 12 characters: English letters, digits and signs, without spaces.' }
if ((Read-Secret 'The same password again') -cne $first) { throw 'The two passwords are not the same. Nothing was made.' }

New-Item -ItemType Directory -Force $Folder | Out-Null
$secretPart = Join-Path $Folder 'private.tmp'; $openPart = Join-Path $Folder 'public.tmp'
$env:SPENDLY_KEY_PASSWORD = $first
$made = $false
# OpenSSL writes its progress as errors, so only its result counts here.
$ErrorActionPreference = 'Continue'
try {
  & $openssl req -x509 -newkey rsa:4096 -sha256 -days 11000 -subj '/CN=Spendly' -passout env:SPENDLY_KEY_PASSWORD -keyout $secretPart -out $openPart 2>$null
  if ($LASTEXITCODE -eq 0) {
    & $openssl pkcs12 -export -name spendly -inkey $secretPart -in $openPart -passin env:SPENDLY_KEY_PASSWORD -passout env:SPENDLY_KEY_PASSWORD -out $file 2>$null
    $made = $LASTEXITCODE -eq 0
  }
} finally { Remove-Item $secretPart, $openPart -Force -ErrorAction SilentlyContinue; Remove-Item Env:SPENDLY_KEY_PASSWORD }
$ErrorActionPreference = 'Stop'
if (-not $made) { Remove-Item $file -Force -ErrorAction SilentlyContinue; throw 'The key could not be made.' }
Write-Host "The key is at $file"

if ((Read-Host 'Store it for GitHub now, so GitHub can build the release? (y/n)') -eq 'y') {
  [Convert]::ToBase64String([IO.File]::ReadAllBytes($file)) | gh secret set ANDROID_KEYSTORE_BASE64
  if ($LASTEXITCODE -ne 0) { throw 'GitHub did not take the key. Sign in with "gh auth login" and store it by hand.' }
  $first | gh secret set ANDROID_KEYSTORE_PASSWORD
  if ($LASTEXITCODE -ne 0) { throw 'GitHub did not take the password. Store it by hand as ANDROID_KEYSTORE_PASSWORD.' }
  Write-Host 'GitHub has the key and the password. Nobody can read them there again, not even you.'
}
Write-Host 'Now copy the key to a second safe place, such as a USB stick, and keep the password in a password manager.'
Write-Host 'If either is lost, people cannot update the app they have installed.'
