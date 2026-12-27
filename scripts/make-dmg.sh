#!/bin/zsh
# Packs build/Grizzly.app into build/Grizzly-<version>.dmg (drag-to-Applications installer).
# Signing: uses the identity from $SIGN_IDENTITY (a "Developer ID Application: ..." certificate)
# if set, otherwise the app keeps its ad-hoc signature. Notarization runs only when a signed
# build and a notarytool keychain profile ($NOTARY_PROFILE) are both provided.
set -euo pipefail
cd "$(dirname "$0")/.."

OUT="${OUT:-build}"
APP="$OUT/Grizzly.app"
VERSION=$(tr -d '[:space:]' < VERSION)
REQUESTED_ARCH="${ARCH:-$(uname -m)}"
case "$REQUESTED_ARCH" in
    arm64) BUILD_ARCH=arm64; DMG_ARCH=arm64 ;;
    x86_64|x64) BUILD_ARCH=x86_64; DMG_ARCH=x64 ;;
    *) printf 'Unsupported architecture: %s\n' "$REQUESTED_ARCH" >&2; exit 1 ;;
esac
app_version() { /usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$APP/Contents/Info.plist"; }
if [[ ! -d "$APP" ]] || [[ "$(app_version)" != "$VERSION" ]] ||
   [[ "$(lipo -archs "$APP/Contents/MacOS/Grizzly")" != "$BUILD_ARCH" ]]; then
    ARCH="$BUILD_ARCH" OUT="$OUT" ./scripts/build-app.sh
fi

DMG="$OUT/Grizzly-$VERSION-$DMG_ARCH.dmg"
STAGE=$(mktemp -d)
DMG_WORK=""
trap 'rm -rf "$STAGE" "$DMG_WORK"' EXIT
DMG_WORK=$(mktemp -d "$OUT/.grizzly-dmg.XXXXXX")
CANDIDATE="$DMG_WORK/${DMG:t}"

if [[ -n "${SIGN_IDENTITY:-}" ]]; then
    APPEX="$APP/Contents/PlugIns/GrizzlyQuickLook.appex"
    codesign --force --options runtime --timestamp --sign "$SIGN_IDENTITY" \
        --entitlements QuickLook/QuickLook.entitlements "$APPEX"
    codesign --force --options runtime --timestamp --sign "$SIGN_IDENTITY" "$APP"
fi

codesign --verify --deep --strict "$APP"
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"
if [[ -z "${SIGN_IDENTITY:-}" || -z "${NOTARY_PROFILE:-}" ]]; then
cat > "$STAGE/Как открыть первый раз.txt" <<'EOF'
Перетащите Grizzly в папку Applications.

Приложение не нотаризовано Apple, поэтому при первом запуске macOS может его заблокировать.
Откройте его так: правый клик по Grizzly → «Открыть» → «Открыть».
Или выполните в Терминале:  xattr -dr com.apple.quarantine /Applications/Grizzly.app

Для быстрого просмотра (Quick Look в Finder) включите «Grizzly Quick Look» в:
Системные настройки → Объекты входа и расширения → Просмотр
(после обновления при необходимости выполните:  qlmanage -r)

The app is not notarized by Apple. On first launch: right-click Grizzly → Open → Open,
or run:  xattr -dr com.apple.quarantine /Applications/Grizzly.app

For Finder Quick Look, enable "Grizzly Quick Look" in:
System Settings → Login Items & Extensions → Quick Look
(after an update, run `qlmanage -r` if needed).
EOF
fi

hdiutil create -volname "Grizzly" -srcfolder "$STAGE" -format UDZO "$CANDIDATE" >/dev/null

if [[ -n "${SIGN_IDENTITY:-}" ]]; then
    codesign --force --sign "$SIGN_IDENTITY" "$CANDIDATE"
    if [[ -n "${NOTARY_PROFILE:-}" ]]; then
        xcrun notarytool submit "$CANDIDATE" --keychain-profile "$NOTARY_PROFILE" --wait
        xcrun stapler staple "$CANDIDATE"
    fi
fi

hdiutil verify "$CANDIDATE" >/dev/null
mv -f "$CANDIDATE" "$DMG"
echo "Built $DMG"
