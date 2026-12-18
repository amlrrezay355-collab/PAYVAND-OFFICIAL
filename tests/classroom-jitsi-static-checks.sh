#!/usr/bin/env bash
set -euo pipefail

node --check src/index.js
node --check public/portal.js

grep -Fq 'https://meet.jit.si/external_api.js' public/portal.js
grep -Fq 'new JitsiMeetExternalAPI("meet.jit.si"' public/portal.js
grep -Fq 'api.addListener("videoConferenceJoined"' public/portal.js
grep -Fq 'jitsiApi.dispose()' public/portal.js
grep -Fq 'jitsiRoomName:joined.jitsiRoomName' public/portal.js
grep -Fq 'classroomListRefreshTimer=setInterval(refresh,5000)' public/portal.js

grep -Fq 'CREATE TABLE IF NOT EXISTS classroom_jitsi_rooms' src/index.js
grep -Fq 'crypto.randomUUID().replace(/-/g,"")' src/index.js
grep -Fq 'if(action==="jitsi-ready"&&method==="POST")' src/index.js
grep -Fq 'last_seen>=?' src/index.js
grep -Fq 'j.ready=1' src/index.js
grep -Fq 'if(Number(room.hostId)!==Number(me.id)&&!Number(jitsiState?.ready||0))' src/index.js
grep -Fq 'max_participants) VALUES(?,?,' src/index.js

echo "Jitsi classroom static checks passed."
