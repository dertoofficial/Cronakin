Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
Name "Cronakin ${VERSION}"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Cronakin"
Icon "..\assets\kingdom.ico"
UninstallIcon "..\assets\kingdom.ico"
SetCompressor /SOLID lzma
SetCompressorDictSize 32
CRCCheck force
VIProductVersion "${WINDOWS_VERSION}"
VIAddVersionKey "ProductName" "Cronakin"
VIAddVersionKey "FileDescription" "Cronakin Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "kunov"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cronakin"
!define MUI_ICON "..\assets\kingdom.ico"
!define MUI_UNICON "..\assets\kingdom.ico"
!define MUI_WELCOMEPAGE_TITLE "Установка Cronakin"
!define MUI_WELCOMEPAGE_TEXT "Версия ${VERSION} для Windows x64.$\r$\n$\r$\nИгра установится для текущего пользователя. Перед обновлением закрой Cronakin."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Cronakin.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить Cronakin"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Для игры требуется 64-разрядная Windows."
    Abort
  ${EndIf}
FunctionEnd

Section "Cronakin"
  SetOutPath "$INSTDIR"
  File /r /x screenshots "${SOURCE}\*.*"
  CreateDirectory "$INSTDIR\screenshots"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} $INSTDIR == "$LOCALAPPDATA\Programs\Cronakin"
    CreateShortcut "$SMPROGRAMS\Cronakin.lnk" "$INSTDIR\Cronakin.exe"
    WriteRegStr HKCU "${KEY}" "DisplayName" "Cronakin"
    WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${KEY}" "Publisher" "kunov"
    WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Cronakin.exe"
    WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegDWORD HKCU "${KEY}" "NoModify" 1
    WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${EndIf}
SectionEnd

Section "Uninstall"
  ${If} $INSTDIR == "$LOCALAPPDATA\Programs\Cronakin"
    Delete "$SMPROGRAMS\Cronakin.lnk"
    DeleteRegKey HKCU "${KEY}"
  ${EndIf}
  !include "${REMOVAL}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR\screenshots"
  RMDir "$INSTDIR"
SectionEnd
