#!/usr/bin/env bash
# Starts Priced In: the server, the glasses app, and the Even Hub simulator,
# all in this one terminal. Ctrl+C stops all three.
#
#   ./start.sh            server + app + simulator
#   ./start.sh --debug    same, with the simulator's detailed logs

cd "$(dirname "$0")"
ROOT="$(pwd)"

# Install packages the first time (or after an update added new ones).
for dir in server app; do
	if [ ! -d "$ROOT/$dir/node_modules" ]; then
		echo "Installing $dir packages…"
		(cd "$ROOT/$dir" && npm install --silent) || exit 1
	fi
done

if [ ! -f "$ROOT/server/.env" ]; then
	echo "server/.env is missing. Copy server/.env.example to server/.env and add your keys."
	exit 1
fi
[ -f "$ROOT/app/.env.local" ] || cp "$ROOT/app/.env.example" "$ROOT/app/.env.local"

pids=()
stop() {
	echo ""
	echo "Stopping Priced In…"
	for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null; done
	wait 2>/dev/null
	exit 0
}
trap stop INT TERM

# Each line of output is labelled with where it came from.
label() { sed -u "s/^/[$1] /"; }

(cd "$ROOT/server" && npm start 2>&1 | label server) &
pids+=($!)

(cd "$ROOT/app" && npm run dev 2>&1 | label app) &
pids+=($!)

# Wait until the server and the app answer before opening the simulator.
for _ in $(seq 1 40); do
	if curl -s -o /dev/null http://localhost:8787/health && curl -s -o /dev/null http://localhost:5173; then break; fi
	sleep 0.5
done

if [ "$1" = "--debug" ]; then
	(cd "$ROOT/app" && RUST_LOG=debug npm run simulate 2>&1 | label glasses) &
else
	(cd "$ROOT/app" && npm run simulate 2>&1 | label glasses) &
fi
pids+=($!)

echo ""
echo "Priced In is running. Say a prediction, or type one in the phone screen. Ctrl+C stops everything."
echo ""
wait
