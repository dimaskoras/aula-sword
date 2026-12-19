; Releases from the app updater carry --updated, including the 1.0.3 updater.
!macro customInit
  ${if} ${isUpdated}
    ${if} $hasPerUserInstallation == "1"
    ${orIf} $hasPerMachineInstallation == "1"
      SetSilent silent
    ${endif}
  ${endif}
!macroend

!macro customInstall
  Delete "$DESKTOP\Aula Sword.lnk"
  Delete "$SMPROGRAMS\Aula Sword.lnk"
  ${ifNot} ${isUpdated}
    nsExec::ExecToLog '"$INSTDIR\Sword.exe" --prepare-sword'
    Pop $0
  ${endIf}
!macroend

; Uninstall (not update): give the official AULA drivers their exe names and autostart entries back,
; and take the aula command's folder off the user PATH (the app adds it, see src/main/cliPath.ts).
!macro customUnInstall
  ${ifNot} ${isUpdated}
    nsExec::Exec 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\resources\vendor-restore.ps1"'
    Pop $0
    nsExec::Exec `powershell.exe -NoProfile -WindowStyle Hidden -Command "$$d = '$INSTDIR\resources\bin'; $$p = [Environment]::GetEnvironmentVariable('Path', 'User'); [Environment]::SetEnvironmentVariable('Path', (($$p -split ';' | Where-Object { $$_ -and $$_.TrimEnd('\') -ine $$d }) -join ';'), 'User')"`
    Pop $0
    ; the autostart task (src/main/autostartTask.ts)
    nsExec::Exec `powershell.exe -NoProfile -WindowStyle Hidden -Command "Unregister-ScheduledTask -TaskName 'Sword' -Confirm:$$false -ErrorAction SilentlyContinue"`
    Pop $0
  ${endIf}
!macroend
