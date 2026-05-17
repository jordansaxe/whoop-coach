#!/usr/bin/env bash
# Sets up whoop-coach as a launchd service that starts on login and auto-restarts.
# Run this once on the Mac Mini (directly or via SSH).
#
# Usage: bash scripts/setup-launchd.sh

set -euo pipefail

PLIST_LABEL="com.whoopcoach"
PLIST_PATH="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"

# Resolve absolute paths on this machine
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COACH_DIR="$(dirname "$SCRIPT_DIR")"
NODE_PATH="$(which node)"
LOG_DIR="$COACH_DIR/logs"

if [ -z "$NODE_PATH" ]; then
  echo "Error: node not found in PATH. Install Node.js first."
  exit 1
fi

mkdir -p "$LOG_DIR"

echo "Installing launchd agent..."
echo "  Coach directory : $COACH_DIR"
echo "  Node binary     : $NODE_PATH"
echo "  Plist location  : $PLIST_PATH"
echo "  Logs            : $LOG_DIR"

cat > "$PLIST_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${PLIST_LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_PATH}</string>
    <string>${COACH_DIR}/dist/index.js</string>
  </array>

  <key>WorkingDirectory</key>
  <string>${COACH_DIR}</string>

  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>$(dirname "$NODE_PATH"):/usr/local/bin:/usr/bin:/bin</string>
  </dict>

  <!-- Start automatically when the user logs in -->
  <key>RunAtLoad</key>
  <true/>

  <!-- Restart automatically if it crashes -->
  <key>KeepAlive</key>
  <true/>

  <!-- Wait 5s before restarting after a crash -->
  <key>ThrottleInterval</key>
  <integer>5</integer>

  <!-- Log stdout and stderr -->
  <key>StandardOutPath</key>
  <string>${LOG_DIR}/coach.log</string>
  <key>StandardErrorPath</key>
  <string>${LOG_DIR}/coach.error.log</string>
</dict>
</plist>
EOF

# Unload existing agent if running, then load fresh
if launchctl list | grep -q "$PLIST_LABEL" 2>/dev/null; then
  echo "Stopping existing service..."
  launchctl unload "$PLIST_PATH" 2>/dev/null || true
fi

launchctl load -w "$PLIST_PATH"

echo ""
echo "Done! The WHOOP coach is now running as a background service."
echo ""
echo "Useful commands:"
echo "  View logs      : tail -f $LOG_DIR/coach.log"
echo "  Stop service   : launchctl unload $PLIST_PATH"
echo "  Start service  : launchctl load -w $PLIST_PATH"
echo "  Remove service : launchctl unload $PLIST_PATH && rm $PLIST_PATH"
