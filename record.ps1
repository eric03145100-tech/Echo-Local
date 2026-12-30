$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Mic {
 [DllImport("winmm.dll",CharSet=CharSet.Unicode)]
 public static extern int mciSendString(string command, IntPtr result, int size, IntPtr callback);
 [DllImport("kernel32.dll")]
 public static extern uint SetThreadExecutionState(uint request);
}
'@
function Invoke-EchoAudio([string]$cmd){
 $code=[Mic]::mciSendString($cmd,[IntPtr]::Zero,0,[IntPtr]::Zero)
 if($code -ne 0){throw "Audio error $code"}
}
Invoke-EchoAudio 'open new type waveaudio alias echorec'
try{
 [void][Mic]::SetThreadExecutionState(2147483649)
 Invoke-EchoAudio 'record echorec'
 [IO.File]::WriteAllText($env:ECHO_READY,'')
 while(![IO.File]::Exists($env:ECHO_STOP)){Start-Sleep -Milliseconds 200}
 Invoke-EchoAudio 'stop echorec'
 Invoke-EchoAudio ('save echorec "'+$env:ECHO_WAV+'"')
}finally{
 [void][Mic]::SetThreadExecutionState(2147483648)
 Invoke-EchoAudio 'close echorec'
}
