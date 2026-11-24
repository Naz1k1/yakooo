#!/usr/bin/env bash
set -euo pipefail

fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

[[ $(uname -s) == Darwin ]] || fail 'Build the macOS bundle on macOS.'
case $(uname -m) in
    arm64) javafx_platform=mac-aarch64 ;;
    x86_64) javafx_platform=mac ;;
    *) fail 'Unsupported macOS architecture.' ;;
esac

jpackage_tool=${JAVA_HOME:+$JAVA_HOME/bin/}jpackage
command -v "$jpackage_tool" >/dev/null || fail 'Set JAVA_HOME or PATH to a JDK 21 installation with jpackage.'
jpackage_version=$("$jpackage_tool" --version)
[[ $jpackage_version == 21 || $jpackage_version == 21.* ]] || fail 'The macOS bundle uses JDK 21.'

project_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
work_dir=$(mktemp -d -t yakooo-package)
trap 'rm -rf "$work_dir"' EXIT
input_dir="$work_dir/app"
javafx_dir="$work_dir/javafx"
mkdir "$input_dir" "$javafx_dir"

mvn -f "$project_dir/pom.xml" -B -ntp package \
    org.apache.maven.plugins:maven-dependency-plugin:3.10.0:copy-dependencies \
    -DincludeScope=runtime -DoutputDirectory="$work_dir/dependencies"

artifact_id=''
project_version=''
while IFS='=' read -r property value; do
    case "$property" in
        artifactId) artifact_id=$value ;;
        version) project_version=$value ;;
    esac
done < "$project_dir/target/maven-archiver/pom.properties"
[[ -n $artifact_id && -n $project_version ]] || fail 'Cannot read the desktop artifact version.'
main_jar="$artifact_id-$project_version.jar"
cp "$project_dir/target/$main_jar" "$input_dir/"
for dependency in "$work_dir/dependencies/"*.jar; do
    case ${dependency##*/} in
        javafx-*-$javafx_platform.jar) cp "$dependency" "$javafx_dir/" ;;
        javafx-*.jar) ;;
        *) cp "$dependency" "$input_dir/" ;;
    esac
done
for component in base graphics controls; do
    jars=("$javafx_dir/javafx-$component-"*"-$javafx_platform.jar")
    [[ -f ${jars[0]} ]] || fail "Missing the macOS JavaFX $component library. Use a native JDK for this Mac."
done

logo="$project_dir/src/main/resources/com/yakooo/desktop/yakooo-logo.png"
icon_set="$work_dir/Yakooo.iconset"
icon_file="$work_dir/Yakooo.icns"
mkdir "$icon_set"
for size in 16 32 128 256 512; do
    sips -z "$size" "$size" "$logo" --out "$icon_set/icon_${size}x${size}.png" >/dev/null
    pixels=$((size * 2))
    sips -z "$pixels" "$pixels" "$logo" --out "$icon_set/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil --convert icns --output "$icon_file" "$icon_set"

output_dir=$(mktemp -d "$project_dir/target/macos.XXXXXXXX")
# macOS bundle versions must start with a positive number.
bundle_version=1.0.0
"$jpackage_tool" --type app-image --name Yakooo --app-version "$bundle_version" \
    --mac-package-identifier com.yakooo.desktop --icon "$icon_file" --dest "$output_dir" \
    --input "$input_dir" --app-content "$javafx_dir" \
    --main-jar "$main_jar" --main-class com.yakooo.desktop.PlannerApplication \
    --add-modules java.se,jdk.crypto.ec,jdk.localedata,jdk.unsupported,jdk.unsupported.desktop \
    --java-options '--module-path=$APPDIR/../javafx' --java-options '--add-modules=javafx.controls'

"$jpackage_tool" --type dmg --name Yakooo --app-version "$bundle_version" \
    --mac-package-identifier com.yakooo.desktop --icon "$icon_file" --dest "$output_dir" \
    --app-image "$output_dir/Yakooo.app"

printf '\nApp: %s\nDMG: %s\n' "$output_dir/Yakooo.app" "$output_dir/Yakooo-$bundle_version.dmg"
