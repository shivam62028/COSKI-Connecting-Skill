param([string]$Sdk="$env:LOCALAPPDATA\Android\Sdk",[string]$BundleTool="$PSScriptRoot\..\..\bundletool.jar")
$ErrorActionPreference='Stop'
$tools=Join-Path $Sdk 'build-tools\35.0.0'
$platform=Join-Path $Sdk 'platforms\android-34\android.jar'
if ((Get-FileHash $BundleTool).Hash -ne 'A099CFA1543F55593BC2ED16A70A7C67FE54B1747BB7301F37FDFD6D91028E29') {throw 'Expected Google bundletool 1.18.3'}
function Invoke-BuildTool {
 $program=$args[0]
 $options=$args[1..($args.Count-1)]
 & $program @options
 if ($LASTEXITCODE -ne 0) { throw "$program failed with $LASTEXITCODE" }
}
$keys=Join-Path $env:LOCALAPPDATA 'COSKI-Android'
$store=Join-Path $keys 'upload.p12'
$secret=Join-Path $keys 'upload.dpapi'
$out=Join-Path $PSScriptRoot 'build'
$tmp=Join-Path $out ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Force $keys,$out,$tmp,"$tmp\classes","$tmp\dex","$tmp\base","$tmp\base\manifest" | Out-Null
# Keep the existing SDK-only build. Check each AndroidX archive before extraction.
$deps=Join-Path $out 'deps'
New-Item -ItemType Directory -Force $deps | Out-Null
function Get-CoskiLibrary([string]$path,[string]$sha256) {
 $file=Join-Path $deps (Split-Path $path -Leaf)
 if(!(Test-Path -LiteralPath $file)){
   Invoke-WebRequest "https://dl.google.com/dl/android/maven2/$path" -OutFile $file -UseBasicParsing
 }
 if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $sha256){throw "Unexpected checksum for $path"}
 if($file.EndsWith('.jar')){return $file}
 $dir=Join-Path $tmp ([IO.Path]::GetFileNameWithoutExtension($file))
 [IO.Compression.ZipFile]::ExtractToDirectory($file,$dir)
 return (Join-Path $dir 'classes.jar')
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$libs=@(
 Get-CoskiLibrary 'androidx/browser/browser/1.8.0/browser-1.8.0.aar' '2D6167B33BF6A064C37501501543702349E850AC62C732D1EFA4E71063675456'
 Get-CoskiLibrary 'androidx/core/core/1.13.1/core-1.13.1.aar' '2C27DE199535675005553066597A4B20FA1EEA7C228AB4EF6B32B5FE39CA1F59'
 Get-CoskiLibrary 'androidx/annotation/annotation/1.2.0/annotation-1.2.0.jar' '9029262BDDCE116E6D02BE499E4AFDBA21F24C239087B76B3B57D7E98B490A36'
 Get-CoskiLibrary 'androidx/collection/collection/1.1.0/collection-1.1.0.jar' '632A0E5407461DE774409352940E292A291037724207A787820C77DAF7D33B72'
)
Push-Location $PSScriptRoot
try{
 if(!(Test-Path $secret) -and !(Test-Path $store)){
    $bytes=New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [Convert]::ToBase64String($bytes) | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString | Set-Content $secret
    $newStore=$true
 }
 $env:COSKI_SIGNING_PASSWORD=(New-Object System.Net.NetworkCredential('upload',(Get-Content $secret | ConvertTo-SecureString))).Password
 if(!(Test-Path $store)){
    Invoke-BuildTool keytool -genkeypair -keystore $store -storetype PKCS12 -alias upload '-storepass:env' COSKI_SIGNING_PASSWORD -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=COSKI Upload'
 }
 Invoke-BuildTool "$tools\aapt2.exe" compile --dir res -o "$tmp\res.zip"
 $common=@('-I',$platform,'--manifest','AndroidManifest.xml',"$tmp\res.zip")
 Invoke-BuildTool "$tools\aapt2.exe" link -o "$tmp\unsigned.apk" --java "$tmp\gen" @common
 Invoke-BuildTool "$tools\aapt2.exe" link --proto-format -o "$tmp\proto.zip" @common
 Invoke-BuildTool javac -encoding UTF-8 -source 8 -target 8 -classpath ($libs -join [IO.Path]::PathSeparator) -bootclasspath "$platform;$tools\core-lambda-stubs.jar" -d "$tmp\classes" "$tmp\gen\in\coski\learn\R.java" src/MainActivity.java src/LauncherActivity.java
 Invoke-BuildTool jar cf "$tmp\classes.jar" -C "$tmp\classes" .
 Invoke-BuildTool "$tools\d8.bat" --min-api 26 --lib $platform --output "$tmp\dex" "$tmp\classes.jar" @libs
 Invoke-BuildTool jar uf "$tmp\unsigned.apk" -C "$tmp\dex" classes.dex
 Invoke-BuildTool "$tools\zipalign.exe" -f 4 "$tmp\unsigned.apk" "$tmp\aligned.apk"
 Invoke-BuildTool "$tools\apksigner.bat" sign --ks $store --ks-pass env:COSKI_SIGNING_PASSWORD --out "$out\COSKI.apk" "$tmp\aligned.apk"
 Invoke-BuildTool "$tools\apksigner.bat" verify --verbose "$out\COSKI.apk"
 Expand-Archive "$tmp\proto.zip" "$tmp\base" -Force
 Move-Item -LiteralPath "$tmp\base\AndroidManifest.xml" -Destination "$tmp\base\manifest\AndroidManifest.xml"
 Copy-Item "$tmp\dex" "$tmp\base" -Recurse
 Invoke-BuildTool jar cMf "$tmp\base.zip" -C "$tmp\base" .
 '{"compression":{"uncompressedGlob":["res/raw/*.mp4"]}}' | Set-Content -Encoding ascii "$tmp\config.json"
 Invoke-BuildTool java -jar $BundleTool build-bundle "--modules=$tmp\base.zip" "--output=$out\COSKI.aab" "--config=$tmp\config.json" --overwrite
 Invoke-BuildTool jarsigner -keystore $store '-storepass:env' COSKI_SIGNING_PASSWORD "$out\COSKI.aab" upload
 Invoke-BuildTool java -jar $BundleTool validate "--bundle=$out\COSKI.aab"
} finally {
 Remove-Item Env:COSKI_SIGNING_PASSWORD -ErrorAction SilentlyContinue
 Pop-Location
}

