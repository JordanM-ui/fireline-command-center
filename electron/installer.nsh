; Extra step for the Windows setup wizard (named by "include" in installer.json).
; If a copy of Command Center is already installed, ask before replacing it.
; Yes: the wizard removes the old copy and installs this one. No: setup closes and the old copy stays.
; Saved settings, custom views and website sign-ins live outside the app folder and are kept either way.
!macro customInit
  ; Ask once: not in silent installs, and not again in the wizard's administrator restart.
  ${IfNot} ${Silent}
  ${AndIfNot} ${UAC_IsInnerInstance}
    ReadRegStr $R8 HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
    ${If} $R8 == ""
      ReadRegStr $R8 HKLM "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
    ${EndIf}
    ${If} $R8 != ""
      MessageBox MB_YESNO|MB_ICONQUESTION "Command Center version $R8 is already installed on this computer.$\r$\n$\r$\nRemove that copy and install version ${VERSION}?$\r$\n$\r$\nYour saved settings, custom views and website sign-ins are kept.$\r$\n$\r$\nYes: remove the old copy and continue.$\r$\nNo: close setup and keep the old copy." IDYES commandCenterReplaceOld
      Quit
      commandCenterReplaceOld:
    ${EndIf}
  ${EndIf}
!macroend
