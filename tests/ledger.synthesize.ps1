# One local synthetic voice sample per UTF-8 fixture, without a microphone or network.
param(
  [Parameter(Mandatory=$true)][string]$OutDir,
  [string]$Cases = (Join-Path $PSScriptRoot "ledger.voice-cases.json"),
  [int]$Rotate = 0
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
New-Item -Path $OutDir -ItemType Directory -Force | Out-Null
$OutDir = (Resolve-Path -LiteralPath $OutDir).Path
$voices = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
  $names = @($voices.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'zh-CN' } | ForEach-Object { $_.VoiceInfo.Name })
  if ($names.Length -eq 0) { throw "Install a Chinese offline voice first." }
  $source = Get-Content -LiteralPath $Cases -Raw -Encoding utf8 | ConvertFrom-Json
  $wav = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
  for ($i=0; $i -lt $source.Count; $i++) {
    $name = $names[($i+$Rotate) % $names.Length]
    $voices.SelectVoice($name)
    $voices.Rate = @(-1,0,1)[($i+$Rotate) % 3]
    $dest = Join-Path $OutDir ('{0:D2}.wav' -f ($i+1))
    $voices.SetOutputToWaveFile($dest,$wav)
    $voices.Speak($source[$i][0])
    $voices.SetOutputToNull()
    Write-Host ('{0:D2} {1} rate={2}' -f ($i+1),$name,$voices.Rate)
  }
} finally {
  $voices.Dispose()
}
