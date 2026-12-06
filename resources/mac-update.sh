#!/bin/bash
# macOS 未签名应用的原地更新：Squirrel.Mac 会校验代码签名，ad-hoc 构建无法通过，
# 因此由主进程下载 zip 后调用本脚本：等旧进程退出 → 备份 → 替换 → 启动。
# 失败时回滚并打开下载页，参数依次为 PID、ZIP、目标 .app、日志文件。
set -u

PID="$1"
ZIP="$2"
TARGET="$3"
LOG="$4"
RELEASES_URL="https://github.com/tagecode/free-video/releases/latest"

exec >>"$LOG" 2>&1
echo "[$(date '+%Y-%m-%d %H:%M:%S')] start pid=$PID zip=$ZIP target=$TARGET"

for _ in $(seq 1 600); do
  kill -0 "$PID" 2>/dev/null || break
  sleep 0.2
done
# 再等一会儿，确保旧进程已退出、文件句柄释放
sleep 1

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/freevideo-update.XXXXXX")" || exit 1

if ! /usr/bin/ditto -x -k "$ZIP" "$STAGE"; then
  echo "unzip failed"
  /usr/bin/open "$RELEASES_URL"
  exit 1
fi

NEW_APP="$STAGE/Free Video.app"
if [ ! -d "$NEW_APP" ]; then
  NEW_APP="$(/usr/bin/find "$STAGE" -maxdepth 3 -name '*.app' -type d -print -quit)"
fi
if [ -z "${NEW_APP:-}" ] || [ ! -d "$NEW_APP" ]; then
  echo "app bundle not found in zip"
  /usr/bin/open "$RELEASES_URL"
  exit 1
fi

/usr/bin/xattr -dr com.apple.quarantine "$NEW_APP" 2>/dev/null

BACKUP="$TARGET.backup.$$"
if ! /bin/mv "$TARGET" "$BACKUP"; then
  echo "cannot move current app (read-only install location?)"
  /usr/bin/open "$RELEASES_URL"
  exit 1
fi

if /usr/bin/ditto "$NEW_APP" "$TARGET"; then
  /usr/bin/xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null
  rm -rf "$BACKUP" "$STAGE"
  echo "installed"
  /usr/bin/open "$TARGET"
  exit 0
fi

echo "copy failed, restoring backup"
rm -rf "$TARGET"
/bin/mv "$BACKUP" "$TARGET"
/usr/bin/open "$RELEASES_URL"
exit 1
