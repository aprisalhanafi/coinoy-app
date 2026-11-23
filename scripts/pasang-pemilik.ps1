$ErrorActionPreference = 'Stop'
$storePath = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'RuangDana'
$deploymentPath = Join-Path $storePath 'deployment.json'
$recoveryPath = Join-Path $storePath 'pemulihan.dpapi'
if (!(Test-Path -LiteralPath $deploymentPath) -or !(Test-Path -LiteralPath $recoveryPath)) {
    throw 'Setup perangkat pemilik hanya tersedia di komputer tempat Ruang Dana dipasang.'
}
$site = (Get-Content -LiteralPath $deploymentPath -Raw | ConvertFrom-Json).Url
if ($site -notmatch '^https://ruang-dana\.[a-z0-9-]+\.workers\.dev$') { throw 'Alamat Ruang Dana tidak valid.' }
$protected = (Get-Content -LiteralPath $recoveryPath -Raw).Trim() | ConvertTo-SecureString
$key = [System.Net.NetworkCredential]::new('', $protected).Password
if ($key -notmatch '^[A-Za-z0-9_-]{43}$') { throw 'Kode pemulihan tidak valid.' }
$target = [UriBuilder]::new($site)
$target.Fragment = 'pasang=' + $key
Start-Process -FilePath $target.Uri.AbsoluteUri
