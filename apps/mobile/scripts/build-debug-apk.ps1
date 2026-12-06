$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$androidDirectory = Join-Path $PSScriptRoot '..\android'
$sdkRoot = if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } elseif ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$java = Get-Command java -ErrorAction SilentlyContinue

if (-not $java) { throw '找不到 Java。请先安装 JDK 21 或更高版本，并设置 JAVA_HOME / PATH。' }
$javaVersion = (& java -version 2>&1 | Select-Object -First 1).ToString()
if ($javaVersion -notmatch '"(?<major>\d+)') { throw "无法识别 Java 版本：$javaVersion" }
if ([int]$Matches.major -lt 21) { throw "当前 Java 版本低于 21：$javaVersion。请先切换 JAVA_HOME / PATH 到 JDK 21 或更高版本。" }
if (-not (Test-Path -LiteralPath $sdkRoot)) { throw "找不到 Android SDK：$sdkRoot。请安装 Android SDK 并设置 ANDROID_SDK_ROOT。" }
if (-not (Test-Path -LiteralPath (Join-Path $androidDirectory 'gradlew.bat'))) { throw 'Android 项目缺少 Gradle 构建脚本，请先运行 Capacitor 同步。' }

Push-Location $projectRoot
try {
    pnpm build
    if ($LASTEXITCODE -ne 0) { throw '网页和服务构建失败。' }
    pnpm --filter @connect/mobile exec cap sync android
    if ($LASTEXITCODE -ne 0) { throw 'Capacitor Android 同步失败。' }
    Push-Location $androidDirectory
    try {
        .\gradlew.bat --no-daemon assembleDebug
        if ($LASTEXITCODE -ne 0) { throw 'Android APK 构建失败。' }
    }
    finally { Pop-Location }
}
finally { Pop-Location }

$apk = Join-Path $androidDirectory 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path -LiteralPath $apk)) { throw '构建命令完成，但没有找到 APK 文件。' }
Write-Output "APK: $apk"
