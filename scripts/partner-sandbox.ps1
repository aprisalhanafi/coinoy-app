#requires -Version 7.2
param(
    [Parameter(Mandatory)]
    [ValidateSet('prepare-bri','bri','checkout','checkout-status','xendit-webhook','xendit-receipt')]
    [string] $Action,
    [string] $Reference,
    [string] $Session
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$docs = Join-Path $project 'docs'
$publicFile = Join-Path $docs 'coinoy-bri-sandbox-public.pem'
$credentialStore = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Coinoy/partner-sandbox'
$privateFile = Join-Path $credentialStore 'bri-sandbox.dpapi'
$runner = Join-Path $PSScriptRoot 'partner-sandbox.mjs'

function Read-Secret([string] $Label) {
    return [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString $Label)).Password
}

function Read-BriPrivateKey {
    if (!(Test-Path -LiteralPath $privateFile -PathType Leaf)) { throw 'Jalankan prepare-bri di profil Windows ini.' }
    $encryptedPem = (Get-Content -LiteralPath $privateFile -Raw).Trim() | ConvertTo-SecureString
    return [System.Net.NetworkCredential]::new('', $encryptedPem).Password
}

function Invoke-Partner([string] $Mode, [hashtable] $Payload) {
    $encoded = $Payload | ConvertTo-Json -Compress -Depth 5
    $encoded | & node $runner $Mode
    if ($LASTEXITCODE -ne 0) { throw 'Uji mitra berhenti. Periksa hasil di atas.' }
}

function Assert-Staging {
    $config = Get-Content -LiteralPath (Join-Path $project 'wrangler.jsonc') -Raw | ConvertFrom-Json
    $staging = $config.env.staging
    if ($staging.name -ne 'coinoy-staging' -or $staging.vars.COINOY_STAGING -ne '1' -or
        $staging.d1_databases[0].database_id -ne '84c93ffb-0c28-4bda-bcaf-e3473639a22c' -or
        $config.d1_databases[0].database_id -eq $staging.d1_databases[0].database_id) {
        throw 'Target konfigurasi bukan Coinoy staging.'
    }
}

if ($Action -eq 'prepare-bri') {
    if (!(Test-Path -LiteralPath $privateFile -PathType Leaf)) {
        if (Test-Path -LiteralPath $publicFile) { throw 'Public key sudah ada. Pulihkan kunci dari profil Windows yang membuatnya atau koordinasikan rotasi dengan BRIAPI.' }
        New-Item -ItemType Directory -Path $credentialStore -Force | Out-Null
        $rsa = [System.Security.Cryptography.RSA]::Create(2048)
        try {
            $protected = ConvertTo-SecureString -String $rsa.ExportPkcs8PrivateKeyPem() -AsPlainText -Force | ConvertFrom-SecureString
            New-Item -ItemType File -Path $privateFile -Value $protected | Out-Null
        } finally {
            $rsa.Dispose()
        }
    }
    $publicPem = (Invoke-Partner 'bri-public-key' @{ privateKey=(Read-BriPrivateKey) } | ConvertFrom-Json).publicKey
    if (Test-Path -LiteralPath $publicFile) {
        if ((Get-Content -LiteralPath $publicFile -Raw).Trim() -ne $publicPem.Trim()) { throw 'Public key tidak cocok dengan kunci di profil Windows ini.' }
    } else {
        New-Item -ItemType Directory -Path $docs -Force | Out-Null
        Set-Content -LiteralPath $publicFile -Value $publicPem.Trim() -Encoding ascii
    }
    Write-Output $publicFile
    return
}

if ($Action -eq 'bri') {
    $privateKey = Read-BriPrivateKey
    Invoke-Partner 'bri' @{
        privateKey = $privateKey
        clientId = Read-Host 'Client ID sandbox BRIAPI'
        clientSecret = Read-Secret 'Client secret sandbox BRIAPI'
        partnerId = Read-Host 'Partner ID sandbox BRIAPI'
        channelId = Read-Host 'Channel ID sandbox BRIAPI'
        testAccount = Read-Secret 'Nomor rekening uji yang diberikan BRIAPI'
        from = Read-Host 'Tanggal dari data uji (YYYY-MM-DD)'
        to = Read-Host 'Tanggal sampai data uji (YYYY-MM-DD)'
    }
    return
}

if ($Reference -and $Reference -cnotmatch '^coinoy-sbx-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') { throw 'Referensi uji Coinoy tidak valid.' }
if ($Session -and $Session -cnotmatch '^ps-[a-f0-9]{24}$') { throw 'ID sesi uji Xendit tidak valid.' }

if ($Action -eq 'checkout') {
    if (!$Reference) { $Reference = 'coinoy-sbx-' + [guid]::NewGuid().ToString() }
    Write-Host "Referensi checkout uji $Reference"
    Invoke-Partner 'checkout' @{ apiKey=(Read-Secret 'Secret API key Xendit Test Mode'); reference=$Reference }
    return
}

if ($Action -in 'checkout-status','xendit-receipt' -and (!$Session -or !$Reference)) {
    throw 'Isi ID sesi dan referensi dari hasil checkout.'
}
if ($Action -eq 'checkout-status') {
    Invoke-Partner 'checkout-status' @{ apiKey=(Read-Secret 'Secret API key Xendit Test Mode'); session=$Session; reference=$Reference }
    return
}

Assert-Staging
$wrangler = Join-Path $project 'node_modules/wrangler/bin/wrangler.js'
Push-Location -LiteralPath $project
try {
    if ($Action -eq 'xendit-webhook') {
        $business = Read-Host 'Business ID dari dasbor Xendit Test Mode'
        $callback = Read-Secret 'Webhook verification token dari Xendit Test Mode'
        if ($business -notmatch '^[a-f0-9]{24}$' -or $callback -notmatch '^[!-~]{16,256}$') { throw 'Periksa Business ID dan token webhook Test Mode.' }
        @{ XENDIT_TEST_BUSINESS_ID=$business; XENDIT_TEST_WEBHOOK_TOKEN=$callback } |
            ConvertTo-Json -Compress | & node $wrangler secret bulk --env staging
    } else {
        $statement = "SELECT session_id, reference_id, status, received_at FROM xendit_test_receipts WHERE session_id = '$Session' AND reference_id = '$Reference'"
        & node $wrangler d1 execute coinoy-staging --env staging --remote --command $statement --json
    }
    if ($LASTEXITCODE -ne 0) { throw 'Wrangler belum menyelesaikan operasi staging.' }
} finally {
    Pop-Location
}
