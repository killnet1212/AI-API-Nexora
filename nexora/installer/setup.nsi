; Nexora AI - NSIS setup wizard (Windows, user-level install)
Unicode true
CRCCheck on

!include "MUI2.nsh"

!define PRODUCT_NAME    "Nexora AI"
!define PRODUCT_VERSION "1.0.0"
!define PRODUCT_PUB     "Nexora"
!define PRODUCT_EXE     "NexoraAI.exe"
!define REG_UNINST      "Software\Microsoft\Windows\CurrentVersion\Uninstall\NexoraAI"
!define REG_APP         "Software\NexoraAI"

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "..\release\NexoraAI-Setup-${PRODUCT_VERSION}-current.exe"
InstallDir "$LOCALAPPDATA\Programs\NexoraAI"
InstallDirRegKey HKCU "${REG_APP}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ICON   "nexora.ico"
!define MUI_UNICON "nexora.ico"
!define MUI_ABORTWARNING

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${PRODUCT_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Zapustit ${PRODUCT_NAME}"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "English"

Section "Programma (obyazatelno)" SecMain
  SectionIn RO
  SetShellVarContext current

  SetOutPath "$INSTDIR"
  File /r "..\release\NexoraAI-win32-x64\*.*"
  File "nexora.ico"

  CreateShortCut "$DESKTOP\${PRODUCT_NAME}.lnk" "$INSTDIR\${PRODUCT_EXE}"
  CreateShortCut "$SMPROGRAMS\${PRODUCT_NAME}.lnk" "$INSTDIR\${PRODUCT_EXE}"

  WriteRegStr HKCU "${REG_UNINST}" "DisplayName" "${PRODUCT_NAME}"
  WriteRegStr HKCU "${REG_UNINST}" "DisplayVersion" "${PRODUCT_VERSION}"
  WriteRegStr HKCU "${REG_UNINST}" "Publisher" "${PRODUCT_PUB}"
  WriteRegStr HKCU "${REG_UNINST}" "DisplayIcon" "$INSTDIR\nexora.ico"
  WriteRegStr HKCU "${REG_UNINST}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${REG_UNINST}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${REG_UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${REG_UNINST}" "NoRepair" 1
  WriteRegDWORD HKCU "${REG_UNINST}" "EstimatedSize" 337920
  WriteRegStr HKCU "${REG_APP}" "InstallDir" "$INSTDIR"

  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  MessageBox MB_YESNO|MB_ICONQUESTION "Udalit takzhe dannye polzovatelya (chaty, API-kli, proekty)? NNet - dannye ostanutsya dlya povtornoy ustanovki." IDNO keep_data
    RMDir /r "$APPDATA\${PRODUCT_NAME}"
  keep_data:

  Delete "$INSTDIR\${PRODUCT_EXE}"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\nexora.ico"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.html"
  Delete "$INSTDIR\LICENSE*"
  RMDir "$INSTDIR"

  Delete "$DESKTOP\${PRODUCT_NAME}.lnk"
  Delete "$SMPROGRAMS\${PRODUCT_NAME}.lnk"
  RMDir "$SMPROGRAMS"

  DeleteRegKey HKCU "${REG_UNINST}"
  DeleteRegKey HKCU "${REG_APP}"
SectionEnd
