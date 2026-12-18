const COOKIE_NAME = "payvand_session";
const SESSION_DAYS = 7;

const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });


function livekitReady(env){
  return !!(env.LIVEKIT_URL&&env.LIVEKIT_API_KEY&&env.LIVEKIT_API_SECRET);
}
function livekitHttpUrl(env){
  const value=String(env.LIVEKIT_URL||"").trim();
  if(!/^wss:\/\//i.test(value))throw new Error("LIVEKIT_URL باید نشانی امن WebSocket و با wss:// شروع شود.");
  return value.replace(/^wss:/i,"https:").replace(/^ws:/i,"http:").replace(/\/+$/,"");
}
function livekitB64(value){
  const bytes=new TextEncoder().encode(typeof value==="string"?value:JSON.stringify(value));
  let binary="";
  for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
async function livekitJwt(env,identity,videoGrant,ttl=300,name=null){
  const now=Math.floor(Date.now()/1000);
  const header=livekitB64({alg:"HS256",typ:"JWT"});
  const claims={iss:env.LIVEKIT_API_KEY,sub:String(identity),nbf:now-5,iat:now,exp:now+ttl,video:videoGrant};
  if(name)claims.name=String(name).slice(0,80);
  const payload=livekitB64(claims);
  const body=header+"."+payload;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.LIVEKIT_API_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(body));
  const bytes=new Uint8Array(signature);let binary="";
  for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
  return body+"."+btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
async function livekitRoomRequest(env,method,grant,body){
  const token=await livekitJwt(env,"payvand-worker",grant,60);
  const response=await fetch(livekitHttpUrl(env)+"/twirp/livekit.RoomService/"+method,{
    method:"POST",
    headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify(body)
  });
  const raw=await response.text();
  let data={};try{data=raw?JSON.parse(raw):{}}catch{}
  if(!response.ok){
    const error=new Error(data.message||data.msg||("LiveKit "+method+" failed ("+response.status+")"));
    error.status=response.status;error.code=data.code||"LIVEKIT_API_ERROR";throw error;
  }
  return data;
}
async function livekitEnsureRoom(env,roomName){
  if(!livekitReady(env))return false;
  try{
    await livekitRoomRequest(env,"CreateRoom",{roomCreate:true},{name:roomName,maxParticipants:25,emptyTimeout:300,departureTimeout:20});
  }catch(error){
    if(error.status!==409&&error.code!=="already_exists"&&!/already exists/i.test(error.message))throw error;
  }
  return true;
}
async function livekitUpdateSources(env,roomName,userId,sources){
  if(!livekitReady(env))return;
  const safeSources=(Array.isArray(sources)?sources:[]).filter(x=>x==="camera"||x==="microphone");
  await livekitRoomRequest(env,"UpdateParticipant",{roomAdmin:true,room:roomName},{
    room:roomName,
    identity:"user-"+Number(userId),
    permission:{canSubscribe:true,canPublish:safeSources.length>0,canPublishSources:safeSources,canPublishData:false}
  });
}
async function livekitSyncParticipantPermissions(env,classId,roomId,userId){
  if(!livekitReady(env))return;
  const participant=await env.DB.prepare("SELECT can_speak AS canSpeak FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(roomId,userId).first();
  if(!participant)return;
  const rows=await env.DB.prepare("SELECT permission FROM classroom_participant_permissions WHERE room_id=? AND user_id=? AND enabled=1").bind(roomId,userId).all();
  const enabled=new Set((rows.results||[]).map(x=>x.permission));
  const sources=[];
  if(Number(participant.canSpeak)===1||enabled.has("microphone"))sources.push("microphone");
  if(enabled.has("camera"))sources.push("camera");
  await livekitUpdateSources(env,"payvand-class-"+Number(classId)+"-room-"+Number(roomId),userId,sources);
}
async function livekitParticipantToken(env,roomName,userId,displayName,sources){
  const safeSources=(Array.isArray(sources)?sources:[]).filter(x=>x==="camera"||x==="microphone");
  const token=await livekitJwt(env,"user-"+Number(userId),{
    roomJoin:true,room:roomName,canSubscribe:true,canPublish:safeSources.length>0,
    canPublishSources:safeSources,canPublishData:false
  },7200,displayName);
  return {token,identity:"user-"+Number(userId),displayName:String(displayName||"کاربر پیوند").slice(0,80),publishSources:safeSources};
}

async function hashPassword(password, saltHex = null) {
  let stage = "PASSWORD_SALT";
  try {
    const salt = saltHex
      ? Uint8Array.from(saltHex.match(/.{2}/g) || [], x => parseInt(x, 16))
      : crypto.getRandomValues(new Uint8Array(16));

    if (salt.length !== 16 || salt.some(x => !Number.isFinite(x))) {
      throw new Error("Invalid password salt");
    }

    stage = "PASSWORD_PBKDF2_IMPORT";
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );

    stage = "PASSWORD_PBKDF2_DERIVE";
    const derived = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      key,
      256
    );

    stage = "PASSWORD_FORMAT";
    const hash = Array.from(new Uint8Array(derived)).map(x => x.toString(16).padStart(2, "0")).join("");
    const saltString = Array.from(salt).map(x => x.toString(16).padStart(2, "0")).join("");
    return { hash, salt: saltString };
  } catch (error) {
    const wrapped = new Error(stage);
    wrapped.name = error?.name || "PasswordHashError";
    throw wrapped;
  }
}
async function sha256(value) {
  const data = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return Array.from(new Uint8Array(data))
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");
}

function getCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";

  const item = cookie
    .split(";")
    .map(x => x.trim())
    .find(x => x.startsWith(name + "="));

  return item
    ? item.slice(name.length + 1)
    : null;
}

function sessionCookie(token, maxAge) {
  return `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

async function getUser(request, env) {
  const token = getCookie(request, COOKIE_NAME);

  if (!token) return null;

  const tokenHash = await sha256(token);

  return await env.DB.prepare(`
    SELECT
      u.id,
      u.full_name,
      u.username,
      CASE WHEN u.role='owner' THEN 'creator' ELSE u.role END AS role,
      u.school_id
    FROM user_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
      AND s.expires_at > datetime('now')
      AND u.is_active = 1
  `)
    .bind(tokenHash)
    .first();
}


let chatSchemaReady = false;
async function ensureChatTables(env) {
  if (chatSchemaReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL DEFAULT 'private',
      title TEXT, direct_key TEXT, created_by INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS conversation_members (
      conversation_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL, body TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS platform_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,
      title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',read_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
  ]);
  const required = {
    conversations: {id:"INTEGER",type:"TEXT DEFAULT 'private'",title:"TEXT",direct_key:"TEXT",created_by:"INTEGER DEFAULT 0",created_at:"TEXT"},
    conversation_members: {conversation_id:"INTEGER",user_id:"INTEGER",joined_at:"TEXT"},
    chat_messages: {id:"INTEGER",conversation_id:"INTEGER",sender_id:"INTEGER",body:"TEXT DEFAULT ''",created_at:"TEXT"}
  };
  for (const [table, columns] of Object.entries(required)) {
    const info=await env.DB.prepare("PRAGMA table_info("+table+")").all();
    const names=new Set((info.results||[]).map(x=>x.name));
    for (const [name,definition] of Object.entries(columns)) {
      if(!names.has(name)) await env.DB.prepare("ALTER TABLE "+table+" ADD COLUMN "+name+" "+definition).run();
    }
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE conversations SET id=rowid WHERE id IS NULL"),
    env.DB.prepare("UPDATE chat_messages SET id=rowid WHERE id IS NULL"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages(conversation_id,id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_conversation_members_user ON conversation_members(user_id,conversation_id)"),
  ]);
  chatSchemaReady = true;
}

let profileSchemaReady = false;
async function ensureProfileTables(env) {
  if (profileSchemaReady) return;
  const columns = await env.DB.prepare("PRAGMA table_info(users)").all();
  const names = new Set((columns.results || []).map(x => x.name));
  if (!names.has("bio")) await env.DB.prepare("ALTER TABLE users ADD COLUMN bio TEXT").run();
  if (!names.has("avatar_data")) await env.DB.prepare("ALTER TABLE users ADD COLUMN avatar_data TEXT").run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS user_contacts (
    owner_id INTEGER NOT NULL,
    contact_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(owner_id, contact_id),
    CHECK(owner_id <> contact_id)
  )`).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_user_contacts_owner ON user_contacts(owner_id, contact_id)").run();
  profileSchemaReady = true;
}



let platformSchemaReady = false;

async function addClassMember(db,classId,userId,memberRole){
  const info=await db.prepare("PRAGMA table_info(platform_class_members)").all();
  const names=new Set((info.results||[]).map(c=>c.name));
  const values={class_id:Number(classId),user_id:Number(userId)};
  if(names.has("joined_at")) values.joined_at=new Date().toISOString();
  if(names.has("member_role")) values.member_role=memberRole||"student";
  if(names.has("role")) values.role=memberRole||"student";
  const keys=Object.keys(values);
  const sql="INSERT INTO platform_class_members("+keys.join(",")+") VALUES("+keys.map(()=>"?").join(",")+") ON CONFLICT(class_id,user_id) DO NOTHING";
  await db.prepare(sql).bind(...keys.map(k=>values[k])).run();
}

async function ensurePlatformTables(env) {
  if (platformSchemaReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      join_code TEXT NOT NULL UNIQUE,
      teacher_id INTEGER NOT NULL,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS platform_class_members (
      class_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(class_id,user_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS class_teachers (class_id INTEGER NOT NULL,teacher_id INTEGER NOT NULL,assigned_by INTEGER NOT NULL DEFAULT 0,assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(class_id,teacher_id))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'all',
      class_id INTEGER,
      author_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS announcement_reads(announcement_id INTEGER NOT NULL,user_id INTEGER NOT NULL,read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(announcement_id,user_id))"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      due_at TEXT,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS assignment_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(assignment_id,user_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS class_timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL,
      weekday INTEGER NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      room TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      created_by INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS digital_library (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'عمومی',
      resource_url TEXT NOT NULL,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_group_members (
      group_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(group_id,user_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_group_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),

    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '', created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_channel_members (
      channel_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(channel_id,user_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_channel_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, channel_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL, body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),    env.DB.prepare(`CREATE TABLE IF NOT EXISTS platform_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_quizzes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', class_id INTEGER, created_by INTEGER NOT NULL, due_at TEXT, duration_minutes INTEGER NOT NULL DEFAULT 30, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_quiz_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, quiz_id INTEGER NOT NULL, prompt TEXT NOT NULL, options_json TEXT NOT NULL DEFAULT '[]', correct_index INTEGER NOT NULL DEFAULT -1, question_type TEXT NOT NULL DEFAULT 'mcq'
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_quiz_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, quiz_id INTEGER NOT NULL, user_id INTEGER NOT NULL, score INTEGER NOT NULL, total INTEGER NOT NULL, answers_json TEXT NOT NULL, submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS school_quiz_events(id INTEGER PRIMARY KEY AUTOINCREMENT,quiz_id INTEGER NOT NULL,user_id INTEGER NOT NULL,event_type TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS support_tickets(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,subject TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS support_messages(id INTEGER PRIMARY KEY AUTOINCREMENT,ticket_id INTEGER NOT NULL,sender_id INTEGER NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS classroom_rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,class_id INTEGER NOT NULL,host_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',max_participants INTEGER NOT NULL DEFAULT 30,
      started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,ended_at TEXT
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS classroom_jitsi_rooms (
      room_id INTEGER PRIMARY KEY,room_name TEXT NOT NULL UNIQUE,
      ready INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_classroom_one_live_per_class
      ON classroom_rooms(class_id) WHERE status='live'`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS classroom_participants (
      room_id INTEGER NOT NULL,user_id INTEGER NOT NULL,display_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'student',can_speak INTEGER NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,last_seen TEXT NOT NULL,left_at TEXT,
      PRIMARY KEY(room_id,user_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS classroom_signals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL,from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,signal_type TEXT NOT NULL,payload TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_classroom_signals_recipient ON classroom_signals(room_id,to_user_id,id)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS classroom_chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL,sender_id INTEGER NOT NULL,
      sender_name TEXT NOT NULL,message TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_classroom_chat_room ON classroom_chat_messages(room_id,id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS classroom_requests(id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL,user_id INTEGER NOT NULL,display_name TEXT NOT NULL,request_type TEXT NOT NULL DEFAULT 'help',status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,handled_at TEXT)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_classroom_requests_room ON classroom_requests(room_id,status,id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS classroom_participant_permissions(room_id INTEGER NOT NULL,user_id INTEGER NOT NULL,permission TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0,updated_by INTEGER NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(room_id,user_id,permission))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS classroom_board_events(id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL,user_id INTEGER NOT NULL,event_json TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_classroom_board_events ON classroom_board_events(room_id,id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS classroom_materials(id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL,uploader_id INTEGER NOT NULL,file_name TEXT NOT NULL,mime_type TEXT NOT NULL,data_url TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
  ]);
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS class_representatives(class_id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,assigned_by INTEGER NOT NULL,assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS daily_class_tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,class_id INTEGER NOT NULL,day_key TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',created_by INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(class_id,day_key))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS daily_task_submissions(id INTEGER PRIMARY KEY AUTOINCREMENT,task_id INTEGER NOT NULL,user_id INTEGER NOT NULL,content TEXT NOT NULL,submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(task_id,user_id))")
  ]);
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS school_group_admins(group_id INTEGER NOT NULL,user_id INTEGER NOT NULL,appointed_by INTEGER NOT NULL,PRIMARY KEY(group_id,user_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS school_channel_admins(channel_id INTEGER NOT NULL,user_id INTEGER NOT NULL,appointed_by INTEGER NOT NULL,PRIMARY KEY(channel_id,user_id))")
  ]);
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_media_files(
      id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'عمومی',file_name TEXT NOT NULL,mime_type TEXT NOT NULL,
      file_data TEXT NOT NULL,uploaded_by INTEGER NOT NULL,class_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS school_attendance(
      id INTEGER PRIMARY KEY AUTOINCREMENT,class_id INTEGER NOT NULL,user_id INTEGER NOT NULL,
      attendance_date TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('present','absent','late','excused')),
      note TEXT NOT NULL DEFAULT '',recorded_by INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(class_id,user_id,attendance_date)
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_school_media_created ON school_media_files(created_at DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_school_attendance_class_date ON school_attendance(class_id,attendance_date)")
  ]);
  const additions={platform_class_members:{joined_at:"TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP",member_role:"TEXT NOT NULL DEFAULT 'student'"},school_quizzes:{due_at:"TEXT",duration_minutes:"INTEGER NOT NULL DEFAULT 30"},school_quiz_questions:{question_type:"TEXT NOT NULL DEFAULT 'mcq'"},school_groups:{photo_data:"TEXT",is_closed:"INTEGER NOT NULL DEFAULT 0",class_id:"INTEGER"},school_channels:{photo_data:"TEXT",is_closed:"INTEGER NOT NULL DEFAULT 0"},school_group_messages:{media_data:"TEXT",media_name:"TEXT",media_type:"TEXT"},school_channel_posts:{media_data:"TEXT",media_name:"TEXT",media_type:"TEXT"}};
  for(const [table,cols] of Object.entries(additions)){const info=await env.DB.prepare("PRAGMA table_info("+table+")").all();const names=new Set((info.results||[]).map(x=>x.name));for(const [col,def] of Object.entries(cols)){if(!names.has(col))await env.DB.prepare("ALTER TABLE "+table+" ADD COLUMN "+col+" "+def).run();}}
  // Preserve old memberships while isolating platform classes from legacy foreign keys.
  const legacyInfo=await env.DB.prepare("PRAGMA table_info(class_members)").all();
  const legacyNames=new Set((legacyInfo.results||[]).map(x=>x.name));
  if(legacyNames.has("class_id")&&legacyNames.has("user_id")){
    const legacyRole=legacyNames.has("member_role")?"member_role":(legacyNames.has("role")?"role":null);
    const legacyJoined=legacyNames.has("joined_at")?"joined_at":null;
    const roleExpr=legacyRole?legacyRole:"'student'";
    const joinedExpr=legacyJoined?legacyJoined:"CURRENT_TIMESTAMP";
    await env.DB.prepare("INSERT OR IGNORE INTO platform_class_members(class_id,user_id,member_role,joined_at) SELECT class_id,user_id,"+roleExpr+","+joinedExpr+" FROM class_members").run();
  }
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_platform_class_members_user ON platform_class_members(user_id,class_id)").run();
  await env.DB.prepare("INSERT OR IGNORE INTO class_teachers(class_id,teacher_id,assigned_by) SELECT id,teacher_id,created_by FROM school_classes WHERE teacher_id IS NOT NULL").run();
  const defaultClassOwner=await env.DB.prepare("SELECT id FROM users ORDER BY CASE WHEN role IN ('creator','owner') THEN 0 WHEN role IN ('admin','school_admin') THEN 1 WHEN role='teacher' THEN 2 ELSE 3 END,id LIMIT 1").first();
  if(defaultClassOwner){
    const defaults=[["هفتم / کلاس ۱","PV7A1"],["هفتم / کلاس ۲","PV7A2"],["هشتم / کلاس ۱","PV8A1"],["هشتم / کلاس ۲","PV8A2"],["نهم / کلاس ۱","PV9A1"],["نهم / کلاس ۲","PV9A2"]];
    await env.DB.batch(defaults.map(([name,code])=>env.DB.prepare("INSERT INTO school_classes(name,subject,description,join_code,teacher_id,created_by) SELECT ?,'','کلاس رسمی پایه',?,?,? WHERE NOT EXISTS(SELECT 1 FROM school_classes WHERE name=?)").bind(name,code,defaultClassOwner.id,defaultClassOwner.id,name)));
    for(const [name] of defaults){const cls=await env.DB.prepare("SELECT id FROM school_classes WHERE name=?").bind(name).first();if(cls)await addClassMember(env.DB,cls.id,defaultClassOwner.id,defaultClassOwner.role||"owner");}
    await env.DB.batch(defaults.map(([name])=>env.DB.prepare("INSERT INTO school_groups(title,description,created_by,class_id) SELECT c.name,?, ?,c.id FROM school_classes c WHERE c.name=? AND NOT EXISTS(SELECT 1 FROM school_groups g WHERE g.class_id=c.id)").bind("گروه گفت‌وگوی رسمی کلاس",defaultClassOwner.id,name)));
    await env.DB.batch(defaults.map(([name])=>env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT g.id,m.user_id FROM school_groups g JOIN school_classes c ON c.id=g.class_id JOIN platform_class_members m ON m.class_id=c.id WHERE c.name=?").bind(name)));
  }
    const managers=await env.DB.prepare("SELECT id,role FROM users WHERE is_active=1 AND role IN ('creator','owner','admin','school_admin')").all();
  const allClasses=await env.DB.prepare("SELECT id FROM school_classes").all();
  const managerStatements=[];
  for(const m of (managers.results||[])) for(const c of (allClasses.results||[])){
    managerStatements.push(env.DB.prepare("INSERT OR IGNORE INTO platform_class_members(class_id,user_id,member_role) VALUES(?,?,?)").bind(c.id,m.id,m.role));
    managerStatements.push(env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,? FROM school_groups WHERE class_id=?").bind(m.id,c.id));
  }
  for(let i=0;i<managerStatements.length;i+=80) await env.DB.batch(managerStatements.slice(i,i+80));
  platformSchemaReady = true;
}

const isPlatformManager = user => ["admin","school_admin","creator","owner"].includes(String(user?.role || "").toLowerCase());
const isPlatformTeacher = user => isPlatformManager(user) || String(user?.role || "").toLowerCase() === "teacher";
const makeJoinCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5))).map(x => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("");
const iranDayKey=()=>{const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const v=Object.fromEntries(p.map(x=>[x.type,x.value]));return v.year+"-"+v.month+"-"+v.day;};
const iranNextDayKey=()=>{const [y,m,d]=iranDayKey().split("-").map(Number);return new Date(Date.UTC(y,m-1,d+1)).toISOString().slice(0,10);};

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/health") {
    return json({
      success: true,
      app: "PAYVAND",
      server: "active",
      build: "2026-12-06-chatfix-47658fb"
    });
  }

  // REGISTER
  if (method === "POST" && path === "/api/register") {
    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        success: false,
        message: "اطلاعات ارسالی معتبر نیست."
      }, 400);
    }

    const fullName = String(body.fullName || "").trim();
    const username = String(body.username || "")
      .trim()
      .toLowerCase();

    const password = String(body.password || "");
    const phone = String(body.phone || "").trim() || null;
    const requestedRole=String(body.role||"student").trim().toLowerCase();
    const roleCode=String(body.roleCode||"");
    const roleEnv={teacher:"PAYVAND_TEACHER_CODE",admin:"PAYVAND_ADMIN_CODE",creator:"PAYVAND_CREATOR_CODE"};
    if(!["student","teacher","admin","creator"].includes(requestedRole))return json({success:false,message:"نقش انتخاب‌شده معتبر نیست."},400);
    if(requestedRole!=="student"){const expected=env[roleEnv[requestedRole]];if(!expected||!roleCode||roleCode!==expected)return json({success:false,message:"کد رسمی این نقش اشتباه است یا هنوز توسط سازنده در تنظیمات سرور ثبت نشده است."},403);}

    if (fullName.length < 2 || fullName.length > 80) {
      return json({
        success: false,
        message: "نام باید بین ۲ تا ۸۰ حرف باشد."
      }, 400);
    }

    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      return json({
        success: false,
        message: "نام کاربری باید ۳ تا ۲۴ حرف انگلیسی، عدد یا زیرخط باشد."
      }, 400);
    }

    if (password.length < 10 || password.length > 128) {
      return json({
        success: false,
        message: "رمز عبور باید حداقل ۱۰ نویسه داشته باشد."
      }, 400);
    }

    if (phone && phone.length > 20) {
      return json({
        success: false,
        message: "شماره تلفن معتبر نیست."
      }, 400);
    }

    let registrationStage = "DATABASE_CHECK";

    try {
      const existing = await env.DB.prepare(`
        SELECT id
        FROM users
        WHERE username = ?
           OR (? IS NOT NULL AND phone = ?)
        LIMIT 1
      `)
        .bind(username, phone, phone)
        .first();

      if (existing) {
        return json({
          success: false,
          message: "این نام کاربری یا شماره تلفن قبلاً ثبت شده است."
        }, 409);
      }

      registrationStage = "PASSWORD_HASH";
      const passwordData = await hashPassword(password);

      registrationStage = "USER_INSERT";
      if(requestedRole==="creator"){
        const existingCreator=await env.DB.prepare("SELECT id FROM users WHERE role IN ('creator','owner') LIMIT 1").first();
        if(existingCreator)return json({success:false,message:"حساب سازنده از قبل وجود دارد؛ حساب فعلی سازنده حفظ می‌شود."},409);
      }
      const result = await env.DB.prepare(`
        INSERT INTO users (
          full_name,
          username,
          phone,
          password_hash,
          role,
          is_active
        )
        VALUES (?, ?, ?, ?, ?, 1)
      `)
        .bind(
          fullName,
          username,
          phone,
          `${passwordData.salt}:${passwordData.hash}`,
          requestedRole
        )
        .run();

      return json({
        success: true,
        message: "ثبت‌نام با موفقیت انجام شد.",
        userId: result.meta.last_row_id
      }, 201);

    } catch (error) {
      const errorText = String(error?.message || "").toLowerCase();
      let diagnostic = registrationStage;

      if (error?.message && String(error.message).startsWith("PASSWORD_")) {
        diagnostic = String(error.message) + "_" + String(error.name || "ERROR").toUpperCase();
      } else if (errorText.includes("no such table")) diagnostic += "_TABLE_MISSING";
      else if (errorText.includes("no such column")) diagnostic += "_COLUMN_MISSING";
      else if (errorText.includes("unique")) diagnostic += "_DUPLICATE_VALUE";
      else if (errorText.includes("constraint")) diagnostic += "_CONSTRAINT_FAILURE";
      else if (errorText.includes("binding") || errorText.includes("undefined") || errorText.includes("prepare")) diagnostic += "_DATABASE_BINDING_OR_ACCESS";
      else if (errorText.includes("crypto") || errorText.includes("subtle")) diagnostic += "_CRYPTO_ERROR";
      else diagnostic += "_UNCLASSIFIED";

      console.error("PAYVAND REGISTRATION ERROR:", error);

      return json({
        success: false,
        message: "ثبت‌نام انجام نشد؛ کد تشخیصی خطا را برای پشتیبانی ارسال کن.",
        diagnostic
      }, 500);
    }
  }

  // LOGIN
  if (method === "POST" && path === "/api/login") {
    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        success: false,
        message: "اطلاعات ارسالی معتبر نیست."
      }, 400);
    }

    const username = String(body.username || "")
      .trim()
      .toLowerCase();

    const password = String(body.password || "");

    if (!username || !password) {
      return json({
        success: false,
        message: "نام کاربری و رمز عبور را وارد کن."
      }, 400);
    }

    const user = await env.DB.prepare(`
      SELECT
        id,
        full_name,
        username,
        password_hash,
        role,
        school_id
      FROM users
      WHERE username = ?
        AND is_active = 1
    `)
      .bind(username)
      .first();

    if (!user || !user.password_hash.includes(":")) {
      return json({
        success: false,
        message: "نام کاربری یا رمز عبور اشتباه است."
      }, 401);
    }

    const [salt, savedHash] = user.password_hash.split(":");

    const calculated = await hashPassword(password, salt);

    if (calculated.hash !== savedHash) {
      return json({
        success: false,
        message: "نام کاربری یا رمز عبور اشتباه است."
      }, 401);
    }

    const tokenBytes = crypto.getRandomValues(
      new Uint8Array(32)
    );

    const token = Array.from(tokenBytes)
      .map(x => x.toString(16).padStart(2, "0"))
      .join("");

    await ensurePlatformTables(env);
    const representative=await env.DB.prepare("SELECT 1 FROM class_representatives WHERE user_id=? LIMIT 1").bind(user.id).first();
    const tokenHash = await sha256(token);

    const expiresAt = new Date(
      Date.now() + SESSION_DAYS * 86400000
    ).toISOString();

    await env.DB.prepare(`
      INSERT INTO user_sessions (
        user_id,
        token_hash,
        expires_at
      )
      VALUES (?, ?, ?)
    `)
      .bind(user.id, tokenHash, expiresAt)
      .run();

    return json({
      success: true,
      message: "ورود موفق بود.",
      user: {
        id: user.id,
        fullName: user.full_name,
        username: user.username,
        role: representative ? "representative" : user.role,
        schoolId: user.school_id
      }
    }, 200, {
      "Set-Cookie": sessionCookie(
        token,
        SESSION_DAYS * 86400
      )
    });
  }

  // CURRENT USER
  if (method === "GET" && path === "/api/me") {
    const user = await getUser(request, env);

    if (!user) {
      return json({
        success: false,
        message: "وارد حساب نشده‌ای."
      }, 401);
    }
    await ensurePlatformTables(env);
    const representative=await env.DB.prepare("SELECT 1 FROM class_representatives WHERE user_id=? LIMIT 1").bind(user.id).first();
    return json({
      success: true,
      user: {
        id: user.id,
        fullName: user.full_name,
        username: user.username,
        role: representative ? "representative" : user.role,
        schoolId: user.school_id
      }
    });
  }

  // LOGOUT
  if (method === "POST" && path === "/api/logout") {
    const token = getCookie(request, COOKIE_NAME);

    if (token) {
      await env.DB.prepare(`
        DELETE FROM user_sessions
        WHERE token_hash = ?
      `)
        .bind(await sha256(token))
        .run();
    }

    return json({
      success: true,
      message: "از حساب خارج شدی."
    }, 200, {
      "Set-Cookie": sessionCookie("", 0)
    });
  }



  // PERSONAL STUDY PLANNER: private per-student plan
  if (path === "/api/platform/study-planner" && (method === "GET" || method === "PUT")) {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    const rep=await env.DB.prepare("SELECT 1 AS ok FROM class_representatives WHERE user_id=? LIMIT 1").bind(me.id).first().catch(()=>null);
    if (!["student","representative"].includes(String(me.role||"").toLowerCase()) && !rep) return json({success:false,message:"این بخش مخصوص دانش‌آموزان است."},403);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS student_study_plans (user_id INTEGER PRIMARY KEY, plan_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    if (method === "GET") {
      const row=await env.DB.prepare("SELECT plan_json AS plan,updated_at AS updatedAt FROM student_study_plans WHERE user_id=?").bind(me.id).first();
      let plan=null;try{plan=row?.plan?JSON.parse(row.plan):null}catch{}
      return json({success:true,plan,updatedAt:row?.updatedAt||null});
    }
    let body;try{body=await request.json()}catch{return json({success:false,message:"اطلاعات برنامه معتبر نیست."},400)}
    const preferences=body.preferences&&typeof body.preferences==="object"?body.preferences:{},days=Array.isArray(body.days)?body.days:[];
    if(days.length!==7)return json({success:false,message:"برنامه باید برای هفت روز هفته تنظیم شود."},400);
    const cleanDays=days.map(d=>({day:String(d?.day||"").slice(0,20),items:(Array.isArray(d?.items)?d.items:[]).slice(0,12).map(x=>({time:String(x?.time||"").slice(0,5),title:String(x?.title||"").trim().slice(0,100)})).filter(x=>x.title)}));
    const cleanPreferences={start:String(preferences.start||"").slice(0,5),end:String(preferences.end||"").slice(0,5),schoolDays:String(preferences.schoolDays||"").slice(0,100),schoolHours:String(preferences.schoolHours||"").slice(0,100),gradesText:String(preferences.gradesText||"").slice(0,2000),about:String(preferences.about||"").slice(0,2000)};
    const jsonText=JSON.stringify({preferences:cleanPreferences,days:cleanDays});
    if(jsonText.length>20000)return json({success:false,message:"حجم برنامه بیش از حد مجاز است."},400);
    await env.DB.prepare("INSERT INTO student_study_plans(user_id,plan_json,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET plan_json=excluded.plan_json,updated_at=CURRENT_TIMESTAMP").bind(me.id,jsonText).run();
    return json({success:true,message:"برنامه ذخیره شد.",plan:{preferences:cleanPreferences,days:cleanDays}});
  }

  // PROFILE: read own profile
  if (method === "GET" && path === "/api/profile") {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    await ensurePlatformTables(env);
    await ensureProfileTables(env);
    const profile = await env.DB.prepare(`
      SELECT id,full_name AS fullName,username,CASE WHEN EXISTS(SELECT 1 FROM class_representatives r WHERE r.user_id=users.id) THEN 'representative' ELSE role END AS role,bio,avatar_data AS avatarData,created_at AS createdAt
      FROM users WHERE id=? AND is_active=1
    `).bind(me.id).first();
    return json({success:true,profile});
  }

  // PROFILE: update own profile
  if (method === "PUT" && path === "/api/profile") {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    await ensureProfileTables(env);
    let body;
    try { body=await request.json(); } catch { return json({success:false,message:"اطلاعات ارسالی معتبر نیست."},400); }
    const fullName=String(body.fullName || "").trim();
    const username=String(body.username || "").trim().toLowerCase();
    const bio=String(body.bio || "").trim();
    const avatarData=body.avatarData == null ? null : String(body.avatarData);
    if(fullName.length<2 || fullName.length>80) return json({success:false,message:"نام نمایشی باید بین ۲ تا ۸۰ نویسه باشد."},400);
    if(!/^[a-z0-9_]{3,24}$/.test(username)) return json({success:false,message:"نام کاربری باید ۳ تا ۲۴ حرف انگلیسی، عدد یا زیرخط باشد."},400);
    if(bio.length>160) return json({success:false,message:"بیوگرافی حداکثر ۱۶۰ نویسه باشد."},400);
    if(avatarData && (!/^data:image\/(jpeg|png|webp);base64,/.test(avatarData) || avatarData.length>420000))
      return json({success:false,message:"عکس معتبر نیست یا حجم آن زیاد است. یک عکس کوچک‌تر انتخاب کن."},400);
    try {
      await env.DB.prepare(`
        UPDATE users SET full_name=?,username=?,bio=?,avatar_data=COALESCE(?,avatar_data)
        WHERE id=?
      `).bind(fullName,username,bio,avatarData,me.id).run();
    } catch(error) {
      const msg=String(error?.message||"").toLowerCase();
      if(msg.includes("unique")) return json({success:false,message:"این نام کاربری قبلاً انتخاب شده است."},409);
      throw error;
    }
    const profile=await env.DB.prepare(`
      SELECT id,full_name AS fullName,username,role,bio,avatar_data AS avatarData,created_at AS createdAt
      FROM users WHERE id=?
    `).bind(me.id).first();
    return json({success:true,message:"پروفایل ذخیره شد.",profile});
  }

  // CONTACTS: list saved contacts
  if (method === "GET" && path === "/api/contacts") {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    await ensureProfileTables(env);
    const rows=await env.DB.prepare(`
      SELECT u.id,u.full_name AS fullName,u.username,u.bio,u.avatar_data AS avatarData
      FROM user_contacts c JOIN users u ON u.id=c.contact_id
      WHERE c.owner_id=? AND u.is_active=1 ORDER BY u.full_name
    `).bind(me.id).all();
    return json({success:true,contacts:rows.results||[]});
  }

  // CONTACTS: add by stable numeric user ID
  if (method === "POST" && path === "/api/contacts") {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    await ensureProfileTables(env);
    let body;
    try { body=await request.json(); } catch { return json({success:false,message:"درخواست نامعتبر است."},400); }
    const contactId=Number(body.userId);
    if(!Number.isSafeInteger(contactId)||contactId<1) return json({success:false,message:"شناسه عددی معتبر وارد کن."},400);
    if(contactId===me.id) return json({success:false,message:"نمی‌توانی خودت را به مخاطبان اضافه کنی."},400);
    const target=await env.DB.prepare("SELECT id,full_name AS fullName,username FROM users WHERE id=? AND is_active=1").bind(contactId).first();
    if(!target) return json({success:false,message:"کاربری با این شناسه پیدا نشد."},404);
    await env.DB.prepare("INSERT OR IGNORE INTO user_contacts(owner_id,contact_id) VALUES(?,?)").bind(me.id,contactId).run();
    return json({success:true,message:"مخاطب اضافه شد.",contact:target});
  }

  // CONTACTS: remove saved contact
  if (method === "DELETE" && path.startsWith("/api/contacts/")) {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    await ensureProfileTables(env);
    const contactId=Number(path.slice("/api/contacts/".length));
    if(!Number.isSafeInteger(contactId)||contactId<1) return json({success:false,message:"شناسه مخاطب معتبر نیست."},400);
    await env.DB.prepare("DELETE FROM user_contacts WHERE owner_id=? AND contact_id=?").bind(me.id,contactId).run();
    return json({success:true,message:"مخاطب حذف شد."});
  }

  // CHAT: search registered users
  if (method === "GET" && path === "/api/users/search") {
    const me = await getUser(request, env);
    if (!me) return json({ success:false, message:"ابتدا وارد حساب شو." }, 401);
    const q = (url.searchParams.get("q") || "").trim().slice(0,60);
    if (q.length < 2) return json({ success:true, users:[] });
    const users = await env.DB.prepare(`
      SELECT id, full_name AS fullName, username, role
      FROM users
      WHERE is_active = 1 AND id <> ?
        AND (username LIKE ? OR full_name LIKE ?)
      ORDER BY full_name LIMIT 20
    `).bind(me.id, "%" + q + "%", "%" + q + "%").all();
    return json({ success:true, users:users.results || [] });
  }

  // CHAT: list conversations
  if (method === "GET" && path === "/api/conversations") {
    const me = await getUser(request, env);
    if (!me) return json({ success:false, message:"ابتدا وارد حساب شو." }, 401);
    await ensureChatTables(env);
    const rows = await env.DB.prepare(`
      SELECT c.rowid AS id, c.type, c.title, c.created_at AS createdAt,
        (SELECT u.full_name FROM conversation_members cm
          JOIN users u ON u.id = cm.user_id
          WHERE cm.conversation_id=c.rowid AND cm.user_id<>? LIMIT 1) AS otherName,
        (SELECT u.username FROM conversation_members cm
          JOIN users u ON u.id = cm.user_id
          WHERE cm.conversation_id=c.rowid AND cm.user_id<>? LIMIT 1) AS otherUsername,
        (SELECT m.body FROM chat_messages m WHERE m.conversation_id=c.rowid
          ORDER BY m.id DESC LIMIT 1) AS lastMessage,
        (SELECT m.created_at FROM chat_messages m WHERE m.conversation_id=c.rowid
          ORDER BY m.id DESC LIMIT 1) AS lastAt
      FROM conversations c
      JOIN conversation_members mine ON mine.conversation_id=c.rowid
      WHERE mine.user_id=?
      ORDER BY COALESCE(lastAt,c.created_at) DESC LIMIT 100
    `).bind(me.id,me.id,me.id).all();
    return json({ success:true, conversations:rows.results || [] });
  }

  // CHAT: open or create a private conversation by username
  if (method === "POST" && path === "/api/conversations") {
    const me = await getUser(request, env);
    if (!me) return json({ success:false, message:"ابتدا وارد حساب شو." }, 401);
    await ensureChatTables(env);
    let body;
    try { body=await request.json(); } catch { return json({success:false,message:"درخواست نامعتبر است."},400); }
    const username=String(body.username || "").trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({success:false,message:"نام کاربری معتبر نیست."},400);
    const other=await env.DB.prepare("SELECT id,full_name AS fullName,username FROM users WHERE username=? AND is_active=1").bind(username).first();
    if (!other) return json({success:false,message:"کاربری با این نام پیدا نشد."},404);
    if (other.id===me.id) return json({success:false,message:"نمی‌توانی با خودت گفت‌وگو بسازی."},400);
    const pair=[Number(me.id),Number(other.id)].sort((a,b)=>a-b);
    const directKey=pair.join(":");
    const schema=await env.DB.prepare("PRAGMA table_info(conversations)").all();
    const cols=new Set((schema.results||[]).map(x=>x.name));
    let conv=null;
    if(cols.has("direct_key")) conv=await env.DB.prepare("SELECT rowid AS id FROM conversations WHERE direct_key=? ORDER BY rowid LIMIT 1").bind(directKey).first();
    // Older PAYVAND databases stored the two participants directly on conversations.
    if(!conv && cols.has("user1_id") && cols.has("user2_id")) {
      conv=await env.DB.prepare("SELECT rowid AS id FROM conversations WHERE (user1_id=? AND user2_id=?) OR (user1_id=? AND user2_id=?) ORDER BY rowid LIMIT 1").bind(pair[0],pair[1],pair[1],pair[0]).first();
    }
    if (!conv) {
      const values={};
      if(cols.has("type")) values.type="private";
      if(cols.has("direct_key")) values.direct_key=directKey;
      if(cols.has("created_by")) values.created_by=me.id;
      if(cols.has("user1_id")) values.user1_id=pair[0];
      if(cols.has("user2_id")) values.user2_id=pair[1];
      if(cols.has("participant1_id")) values.participant1_id=pair[0];
      if(cols.has("participant2_id")) values.participant2_id=pair[1];
      if(cols.has("user_a_id")) values.user_a_id=pair[0];
      if(cols.has("user_b_id")) values.user_b_id=pair[1];
      const now=new Date().toISOString();
      for (const name of ["created_at","updated_at"]) if(cols.has(name)) values[name]=now;
      const required=(schema.results||[]).filter(c=>c.notnull && c.dflt_value==null && !c.pk && !(c.name in values));
      if(required.length) throw new Error("CONVERSATION_SCHEMA_REQUIRED_"+required.map(c=>c.name).join("_"));
      const keys=Object.keys(values);
      if(!keys.length) throw new Error("CONVERSATION_SCHEMA_UNSUPPORTED");
      const sql="INSERT INTO conversations("+keys.join(",")+") VALUES("+keys.map(()=>"?").join(",")+")";
      const created=await env.DB.prepare(sql).bind(...keys.map(k=>values[k])).run();
      const createdId=Number(created?.meta?.last_row_id || 0);
      if(createdId>0) conv=await env.DB.prepare("SELECT rowid AS id FROM conversations WHERE rowid=?").bind(createdId).first();
    }
    if (!conv || !Number.isSafeInteger(Number(conv.id)) || Number(conv.id)<1) throw new Error("CONVERSATION_INSERT_NOT_VISIBLE");
    const memberSchema=await env.DB.prepare("PRAGMA table_info(conversation_members)").all();
    const memberCols=memberSchema.results||[];
    const memberNames=new Set(memberCols.map(c=>c.name));
    const memberValues={conversation_id:Number(conv.id),user_id:null};
    const joinedAt=new Date().toISOString();
    for(const name of ["joined_at","created_at","added_at"]) if(memberNames.has(name)) memberValues[name]=joinedAt;
    for(const name of ["role","member_role"]) if(memberNames.has(name)) memberValues[name]="member";
    for(const name of ["is_admin","is_owner"]) if(memberNames.has(name)) memberValues[name]=0;
    const memberRequired=memberCols.filter(c=>c.notnull && c.dflt_value==null && !c.pk && !(c.name in memberValues));
    if(memberRequired.length) throw new Error("MEMBERSHIP_SCHEMA_REQUIRED_"+memberRequired.map(c=>c.name).join("_"));
    const memberKeys=Object.keys(memberValues);
    const memberSql="INSERT OR IGNORE INTO conversation_members("+memberKeys.join(",")+") VALUES("+memberKeys.map(()=>"?").join(",")+")";
    try {
      await env.DB.batch([
        env.DB.prepare(memberSql).bind(...memberKeys.map(k=>k==="user_id"?me.id:memberValues[k])),
        env.DB.prepare(memberSql).bind(...memberKeys.map(k=>k==="user_id"?other.id:memberValues[k]))
      ]);
    } catch(error) {
      throw new Error("MEMBERSHIP_INSERT_FAILED_"+String(error?.message||error).slice(0,100));
    }
    return json({success:true,conversationId:Number(conv.id),other:{fullName:other.fullName,username:other.username}});
  }

  // CHAT: fetch messages (membership checked)
  if (method === "GET" && path === "/api/messages") {
    const me = await getUser(request, env);
    if (!me) return json({ success:false, message:"ابتدا وارد حساب شو." }, 401);
    await ensureChatTables(env);
    const conversationId=Number(url.searchParams.get("conversationId"));
    if (!Number.isSafeInteger(conversationId) || conversationId<1) return json({success:false,message:"گفت‌وگو معتبر نیست."},400);
    const member=await env.DB.prepare("SELECT 1 AS ok FROM conversation_members WHERE conversation_id=? AND user_id=?").bind(conversationId,me.id).first();
    if (!member) return json({success:false,message:"به این گفت‌وگو دسترسی نداری."},403);
    const rows=await env.DB.prepare(`
      SELECT m.rowid AS id,m.body,m.created_at AS createdAt,m.sender_id AS senderId,
        u.full_name AS senderName,u.username AS senderUsername
      FROM chat_messages m JOIN users u ON u.id=m.sender_id
      WHERE m.conversation_id=? ORDER BY m.id DESC LIMIT 100
    `).bind(conversationId).all();
    return json({success:true,messages:(rows.results || []).reverse()});
  }

  // CHAT: send a text message
  if (method === "POST" && path === "/api/messages") {
    const me = await getUser(request, env);
    if (!me) return json({ success:false, message:"ابتدا وارد حساب شو." }, 401);
    await ensureChatTables(env);
    let body;
    try { body=await request.json(); } catch { return json({success:false,message:"درخواست نامعتبر است."},400); }
    const conversationId=Number(body.conversationId);
    const message=String(body.message || "").trim();
    if (!Number.isSafeInteger(conversationId) || conversationId<1) return json({success:false,message:"گفت‌وگو معتبر نیست."},400);
    if (!message || message.length>4000) return json({success:false,message:"متن پیام باید بین ۱ تا ۴۰۰۰ نویسه باشد."},400);
    const member=await env.DB.prepare("SELECT 1 AS ok FROM conversation_members WHERE conversation_id=? AND user_id=?").bind(conversationId,me.id).first();
    if (!member) return json({success:false,message:"به این گفت‌وگو دسترسی نداری."},403);
    const saved=await env.DB.prepare("INSERT INTO chat_messages(conversation_id,sender_id,body) VALUES(?,?,?)").bind(conversationId,me.id,message).run();
    const recipients=await env.DB.prepare("SELECT user_id FROM conversation_members WHERE conversation_id=? AND user_id<>?").bind(conversationId,me.id).all();
    if(recipients.results?.length) await env.DB.batch(recipients.results.map(row=>env.DB.prepare("INSERT INTO platform_notifications(user_id,title,body) VALUES(?,?,?)").bind(Number(row.user_id),"پیام جدید از "+me.full_name,message.slice(0,180))));
    return json({success:true,message:{id:saved.meta.last_row_id,body:message,senderId:me.id,senderName:me.full_name,createdAt:new Date().toISOString()}},201);
  }


  // CHAT: edit or delete only the current user's own message
  const messageAction = path.match(/^\/api\/messages\/(\d+)$/);
  if (messageAction && (method === "PUT" || method === "DELETE")) {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    await ensureChatTables(env);
    const messageId = Number(messageAction[1]);
    if (!Number.isSafeInteger(messageId) || messageId < 1) return json({success:false,message:"شناسه پیام معتبر نیست."},400);
    const existing = await env.DB.prepare(
      "SELECT rowid AS id,conversation_id AS conversationId,sender_id AS senderId FROM chat_messages WHERE rowid=?"
    ).bind(messageId).first();
    if (!existing) return json({success:false,message:"پیام پیدا نشد."},404);
    const member = await env.DB.prepare(
      "SELECT 1 AS ok FROM conversation_members WHERE conversation_id=? AND user_id=?"
    ).bind(existing.conversationId,me.id).first();
    if (!member || Number(existing.senderId) !== Number(me.id)) {
      return json({success:false,message:"فقط می‌توانی پیام خودت را تغییر بدهی یا حذف کنی."},403);
    }
    if (method === "PUT") {
      let body;
      try { body = await request.json(); } catch { return json({success:false,message:"درخواست نامعتبر است."},400); }
      const message = String(body.message || "").trim();
      if (!message || message.length > 4000) return json({success:false,message:"متن پیام باید بین ۱ تا ۴۰۰۰ نویسه باشد."},400);
      await env.DB.prepare("UPDATE chat_messages SET body=? WHERE rowid=? AND sender_id=?").bind(message,messageId,me.id).run();
      return json({success:true,message:"پیام ویرایش شد."});
    }
    await env.DB.prepare("DELETE FROM chat_messages WHERE rowid=? AND sender_id=?").bind(messageId,me.id).run();
    return json({success:true,message:"پیام حذف شد."});
  }


  // PLATFORM: additive schema and safe first-time creator claim via Cloudflare secret
  if (path.startsWith("/api/platform/")) {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    // Creator claim only needs the existing users table. Keep unrelated platform
    // migrations out of this critical first-account activation path.
    if (method === "POST" && path === "/api/platform/claim-creator") {
      const first = await env.DB.prepare("SELECT id FROM users ORDER BY id ASC LIMIT 1").first();
      const existingCreator = await env.DB.prepare("SELECT id FROM users WHERE role='owner' LIMIT 1").first();
      const current = await env.DB.prepare("SELECT role FROM users WHERE id=?").bind(me.id).first();
      if (!first || Number(first.id) !== Number(me.id) || existingCreator ||
          !current || ["admin","creator","owner","vip"].includes(String(current.role).toLowerCase())) {
        return json({success:false,message:"فعال‌سازی خودکار سازنده فقط برای نخستین حساب ثبت‌شده و در صورت نبود سازنده امکان‌پذیر است."},403);
      }
      await env.DB.prepare("UPDATE users SET role='owner' WHERE id=?").bind(me.id).run();
      return json({success:true,message:"نقش سازنده فعال شد؛ یک بار خارج و دوباره وارد شو."});
    }

    await ensurePlatformTables(env);

    const elevated=["creator","owner","admin","school_admin"].includes(String(me.role||"").toLowerCase());
    const staff=["creator","owner","admin","school_admin","teacher"].includes(String(me.role||"").toLowerCase());

    const classroomAccess=async classId=>{
      const cls=await env.DB.prepare("SELECT id,name,teacher_id AS teacherId FROM school_classes WHERE id=?").bind(classId).first();
      if(!cls)return {error:404,message:"کلاس پیدا نشد."};
      const manager=isPlatformManager(me),assigned=Number(cls.teacherId)===Number(me.id)||!!(await env.DB.prepare("SELECT 1 FROM class_teachers WHERE class_id=? AND teacher_id=?").bind(classId,me.id).first());
      const member=!!(await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(classId,me.id).first());
      if(!manager&&!assigned&&!member)return {error:403,message:"فقط اعضای همان کلاس می‌توانند وارد اتاق شوند."};
      return {cls,manager,assigned,member,canHost:manager||assigned};
    };
    const classroomNow=()=>new Date().toISOString();
    const classroomCutoff=seconds=>new Date(Date.now()-seconds*1000).toISOString();

    if(path==="/api/platform/classrooms"&&method==="GET"){
      const cutoff=classroomCutoff(40);
      const rows=await env.DB.prepare(`SELECT r.id AS roomId,r.class_id AS classId,r.host_id AS hostId,
        r.started_at AS startedAt,r.max_participants AS maxParticipants,c.name AS className,
        (SELECT COUNT(*) FROM classroom_participants p WHERE p.room_id=r.id AND p.left_at IS NULL AND p.last_seen>=?) AS participantCount
        FROM classroom_rooms r JOIN school_classes c ON c.id=r.class_id
        WHERE r.status='live' AND EXISTS(SELECT 1 FROM classroom_jitsi_rooms j WHERE j.room_id=r.id AND j.ready=1)
        AND (?=1 OR c.teacher_id=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=?))
        ORDER BY r.started_at DESC`).bind(cutoff,isPlatformManager(me)?1:0,me.id,me.id).all();
      return json({success:true,rooms:rows.results||[]});
    }

    const classroomPermissionRoute=path.match(/^\/api\/platform\/classrooms\/(\d+)\/participants\/(\d+)\/permission$/);
    if(classroomPermissionRoute&&method==="POST"){
      const classId=Number(classroomPermissionRoute[1]),targetId=Number(classroomPermissionRoute[2]);
      const access=await classroomAccess(classId);
      if(access.error)return json({success:false,message:access.message},access.error);
      const room=await env.DB.prepare("SELECT id,host_id FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
      if(!room)return json({success:false,message:"کلاس مجازی فعال نیست."},404);
      if(!access.canHost)return json({success:false,message:"فقط دبیران کلاس یا مدیر می‌توانند اجازه صحبت بدهند."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const canSpeak=b.canSpeak===true?1:0;
      const changed=await env.DB.prepare("UPDATE classroom_participants SET can_speak=? WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(canSpeak,room.id,targetId).run();
      if(!changed.meta.changes)return json({success:false,message:"شرکت‌کننده در کلاس فعال نیست."},404);
      await env.DB.prepare("INSERT INTO classroom_participant_permissions(room_id,user_id,permission,enabled,updated_by) VALUES(?,?,'microphone',?,?) ON CONFLICT(room_id,user_id,permission) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP").bind(room.id,targetId,canSpeak,me.id).run();
      if(livekitReady(env)){
        try{await livekitSyncParticipantPermissions(env,classId,room.id,targetId);}
        catch(error){return json({success:false,message:"مجوز رسانه‌ای به‌روزرسانی نشد: "+error.message},502);}
      }
      return json({success:true,canSpeak:!!canSpeak});
    }

    const classroomRoute=path.match(/^\/api\/platform\/classrooms\/(\d+)(?:\/(start|join|leave|end|heartbeat|participants|signals|chat|ice|requests|permissions|board|materials|livekit-token|jitsi-ready))?$/);
    if(classroomRoute){
      const classId=Number(classroomRoute[1]),action=classroomRoute[2]||"status";
      const access=await classroomAccess(classId);
      if(access.error)return json({success:false,message:access.message},access.error);
      if(action==="start"&&method==="POST"){
        if(!access.canHost)return json({success:false,message:"فقط دبیر همان کلاس، مدیر یا سازنده می‌تواند کلاس را شروع کند."},403);
        const old=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(old&&Number(old.hostId)!==Number(me.id))return json({success:false,message:"این کلاس هم‌اکنون توسط دبیر دیگری در حال برگزاری است."},409);
        if(old)return json({success:true,roomId:old.id,hostId:old.hostId,isHost:true,message:"اتاق فعال قبلی بازیابی شد."});
        try{
          const created=await env.DB.prepare("INSERT INTO classroom_rooms(class_id,host_id,status,max_participants) VALUES(?,?,'live',25)").bind(classId,me.id).run();
          const roomId=Number(created.meta.last_row_id),now=classroomNow();
          if(livekitReady(env)){
            try{await livekitEnsureRoom(env,"payvand-class-"+Number(classId)+"-room-"+Number(roomId));}
            catch(error){
              await env.DB.prepare("UPDATE classroom_rooms SET status='ended',ended_at=CURRENT_TIMESTAMP WHERE id=?").bind(roomId).run();
              return json({success:false,message:"ساخت اتاق رسانه‌ای انجام نشد: "+error.message},502);
            }
          }
          await env.DB.prepare("INSERT INTO classroom_participants(room_id,user_id,display_name,role,can_speak,last_seen) VALUES(?,?,?,?,1,?)")
            .bind(roomId,me.id,String(me.full_name||me.username||"دبیر").slice(0,80),"teacher",now).run();
          await env.DB.prepare("DELETE FROM classroom_signals WHERE created_at<datetime('now','-1 hour')").run();
          return json({success:true,roomId,hostId:me.id,isHost:true,message:"کلاس مجازی شروع شد."},201);
        }catch(error){
          const active=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
          if(active)return json({success:false,message:"یک اتاق فعال برای این کلاس وجود دارد."},409);
          throw error;
        }
      }
      if(action==="join"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId,max_participants AS maxParticipants,started_at AS startedAt FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"هنوز دبیر کلاس را شروع نکرده است."},404);
        const jitsiState=await env.DB.prepare("SELECT ready FROM classroom_jitsi_rooms WHERE room_id=?").bind(room.id).first();
        if(Number(room.hostId)!==Number(me.id)&&!Number(jitsiState?.ready||0))return json({success:false,message:"دبیر هنوز اتصال تصویری را آماده نکرده است."},425);
        const host=await env.DB.prepare("SELECT last_seen FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,room.hostId).first();
        if(!host||host.last_seen<classroomCutoff(75)){
          await env.DB.prepare("UPDATE classroom_rooms SET status='ended',ended_at=CURRENT_TIMESTAMP WHERE id=? AND status='live'").bind(room.id).run();
          return json({success:false,message:"ارتباط دبیر قطع شده و کلاس پایان یافته است."},410);
        }
        const now=classroomNow(),cutoff=classroomCutoff(40);
        await env.DB.prepare("UPDATE classroom_participants SET left_at=CURRENT_TIMESTAMP WHERE room_id=? AND left_at IS NULL AND last_seen<? AND user_id<>?").bind(room.id,cutoff,room.hostId).run();
        const existing=await env.DB.prepare("SELECT user_id FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM classroom_participants WHERE room_id=? AND left_at IS NULL AND last_seen>=?").bind(room.id,cutoff).first();
        if(!existing&&Number(count?.n||0)>=Math.min(25,Number(room.maxParticipants||25)))return json({success:false,message:"ظرفیت کلاس تکمیل است؛ حداکثر ۲۵ نفر می‌توانند وارد شوند."},409);
        const isHost=Number(room.hostId)===Number(me.id),role=isHost?"teacher":(access.manager?"manager":(access.assigned?"teacher":"student")),initialCanSpeak=isHost||access.manager||access.assigned;
        await env.DB.prepare(`INSERT INTO classroom_participants(room_id,user_id,display_name,role,can_speak,last_seen)
          VALUES(?,?,?,?,?,?) ON CONFLICT(room_id,user_id) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,last_seen=excluded.last_seen,left_at=NULL`)
          .bind(room.id,me.id,String(me.full_name||me.username||"کاربر پیوند").slice(0,80),role,initialCanSpeak?1:0,now).run();
        let jitsiRoom=await env.DB.prepare("SELECT room_name AS roomName FROM classroom_jitsi_rooms WHERE room_id=?").bind(room.id).first();
        if(!jitsiRoom){
          const roomName="payvand-"+crypto.randomUUID().replace(/-/g,"");
          await env.DB.prepare("INSERT OR IGNORE INTO classroom_jitsi_rooms(room_id,room_name) VALUES(?,?)").bind(room.id,roomName).run();
          jitsiRoom=await env.DB.prepare("SELECT room_name AS roomName FROM classroom_jitsi_rooms WHERE room_id=?").bind(room.id).first();
        }
        return json({success:true,roomId:room.id,classId,hostId:room.hostId,isHost,isTeacher:!!access.assigned,isManager:!!access.manager,canSpeak:initialCanSpeak,jitsiRoomName:jitsiRoom?.roomName||null,participantCount:Number(count?.n||0)+(existing?0:1),maxParticipants:25});
      }
      if(action==="jitsi-ready"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس مجازی فعال نیست."},410);
        if(Number(room.hostId)!==Number(me.id))return json({success:false,message:"فقط دبیر برگزارکننده می‌تواند کلاس را فعال کند."},403);
        const host=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL AND last_seen>=?").bind(room.id,me.id,classroomCutoff(75)).first();
        if(!host)return json({success:false,message:"ابتدا باید اتصال دبیر به کلاس برقرار و فعال باشد."},409);
        const updated=await env.DB.prepare("UPDATE classroom_jitsi_rooms SET ready=1 WHERE room_id=?").bind(room.id).run();
        if(!updated.meta.changes)return json({success:false,message:"شناسهٔ اتاق تصویری پیدا نشد."},409);
        return json({success:true,message:"ورود کلاس برای اعضا فعال شد."});
      }
      if(action==="livekit-token"&&method==="POST"){
        if(!livekitReady(env))return json({success:false,code:"LIVEKIT_NOT_CONFIGURED",message:"اتصال امن موتور رسانه‌ای هنوز روی سرور پیوند تنظیم نشده است."},503);
        const room=await env.DB.prepare("SELECT id,host_id AS hostId,max_participants AS maxParticipants FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس مجازی فعال نیست."},410);
        const active=await env.DB.prepare("SELECT can_speak AS canSpeak,display_name AS displayName FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!active)return json({success:false,message:"ابتدا باید عضو کلاس شوی."},403);
        const permissionRows=await env.DB.prepare("SELECT permission FROM classroom_participant_permissions WHERE room_id=? AND user_id=? AND enabled=1").bind(room.id,me.id).all();
        const enabled=new Set((permissionRows.results||[]).map(x=>x.permission));
        const sources=[];
        if(access.canHost||Number(active.canSpeak)===1||enabled.has("microphone"))sources.push("microphone");
        if(access.canHost||enabled.has("camera"))sources.push("camera");
        const roomName="payvand-class-"+Number(classId)+"-room-"+Number(room.id);
        try{
          await livekitEnsureRoom(env,roomName);
          const issued=await livekitParticipantToken(env,roomName,me.id,active.displayName,sources);
          return json({success:true,wsUrl:env.LIVEKIT_URL,roomName,maxParticipants:25,...issued});
        }catch(error){
          return json({success:false,message:"صدور مجوز امن کلاس انجام نشد: "+error.message},502);
        }
      }
      if(action==="ice"&&method==="POST"){
        if(!env.TURNIX_API_TOKEN)return json({success:false,message:"تنظیم امن TURN در سرور انجام نشده است."},503);
        let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست اتصال نامعتبر است."},400)}
        const peerUserId=Number(b.peerUserId);
        if(!Number.isSafeInteger(peerUserId)||peerUserId<=0||peerUserId===Number(me.id))return json({success:false,message:"شرکت‌کننده مقصد معتبر نیست."},400);
        const room=await env.DB.prepare("SELECT id FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const members=await env.DB.prepare("SELECT user_id FROM classroom_participants WHERE room_id=? AND user_id IN (?,?) AND left_at IS NULL").bind(room.id,me.id,peerUserId).all();
        const activeIds=new Set((members.results||[]).map(x=>Number(x.user_id)));
        if(!activeIds.has(Number(me.id))||!activeIds.has(peerUserId))return json({success:false,message:"هر دو شرکت‌کننده باید در کلاس فعال باشند."},403);
        const authHeaders={Authorization:"Bearer "+env.TURNIX_API_TOKEN};
        let usageResponse;
        try{
          usageResponse=await fetch("https://turnix.io/api/v1/usage/current",{headers:authHeaders,signal:AbortSignal.timeout(10000)});
        }catch{return json({success:false,message:"بررسی سهمیه رایگان TURN انجام نشد؛ برای جلوگیری از هزینه، اتصال واسط غیرفعال ماند."},503)}
        if(!usageResponse.ok)return json({success:false,message:"وضعیت طرح رایگان TURN قابل تأیید نیست؛ برای جلوگیری از هزینه، اتصال واسط غیرفعال ماند."},503);
        const usage=await usageResponse.json();
        if(String(usage.current_plan||"").toUpperCase()!=="FREE"||usage.is_overage_available!==false){
          return json({success:false,message:"طرح حساب Turnix به‌صورت رایگانِ بدون هزینه مازاد تأیید نشد؛ اتصال واسط برای جلوگیری از هزینه متوقف شد."},503);
        }
        const safeLabel=value=>String(value).replace(/[^A-Za-z0-9_-]/g,"").slice(0,48);
        const clientIp=request.headers.get("CF-Connecting-IP");
        let turnResponse;
        try{
          turnResponse=await fetch("https://turnix.io/api/v1/credentials/ice",{
            method:"POST",
            headers:{...authHeaders,"Content-Type":"application/json",...(clientIp?{"X-TURN-CLIENT-IP":clientIp}:{})},
            body:JSON.stringify({ttl:3600,room:safeLabel("class-"+classId),initiator_client:safeLabel("user-"+me.id),receiver_client:safeLabel("user-"+peerUserId)}),
            signal:AbortSignal.timeout(10000)
          });
        }catch{return json({success:false,message:"ارتباط با سرویس TURN برقرار نشد."},502)}
        if(!turnResponse.ok){
          if(turnResponse.status===429)return json({success:false,message:"سهمیه رایگان TURN به پایان رسیده است؛ اتصال مستقیم همچنان امتحان می‌شود."},503);
          return json({success:false,message:"سرویس TURN اعتبارنامه اتصال صادر نکرد."},502);
        }
        const turnData=await turnResponse.json();
        if(!Array.isArray(turnData.iceServers)||!turnData.iceServers.length)return json({success:false,message:"پاسخ سرویس TURN معتبر نیست."},502);
        return json({success:true,iceServers:turnData.iceServers,expiresAt:turnData.expiresAt||null});
      }
      if(action==="heartbeat"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس پایان یافته است."},410);
        const updated=await env.DB.prepare("UPDATE classroom_participants SET last_seen=? WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(classroomNow(),room.id,me.id).run();
        if(!updated.meta.changes)return json({success:false,message:"عضویت فعال کلاس پیدا نشد."},403);
        return json({success:true});
      }
      if(action==="participants"&&method==="GET"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId,started_at AS startedAt,max_participants AS maxParticipants FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,ended:true,message:"کلاس پایان یافته است."},410);
        const cutoff=classroomCutoff(40);
        const host=await env.DB.prepare("SELECT last_seen FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,room.hostId).first();
        if(!host||host.last_seen<classroomCutoff(75)){
          await env.DB.prepare("UPDATE classroom_rooms SET status='ended',ended_at=CURRENT_TIMESTAMP WHERE id=? AND status='live'").bind(room.id).run();
          return json({success:false,ended:true,message:"ارتباط دبیر قطع شده و کلاس پایان یافته است."},410);
        }
        await env.DB.prepare("UPDATE classroom_participants SET left_at=CURRENT_TIMESTAMP WHERE room_id=? AND left_at IS NULL AND last_seen<? AND user_id<>?").bind(room.id,cutoff,room.hostId).run();
        const rows=await env.DB.prepare("SELECT user_id AS userId,display_name AS displayName,role,can_speak AS canSpeak,last_seen AS lastSeen FROM classroom_participants WHERE room_id=? AND left_at IS NULL AND last_seen>=? ORDER BY CASE WHEN user_id=? THEN 0 ELSE 1 END,joined_at").bind(room.id,cutoff,room.hostId).all();
        return json({success:true,roomId:room.id,hostId:room.hostId,participants:(rows.results||[]).map(p=>({...p,canSpeak:!!p.canSpeak,isHost:Number(p.userId)===Number(room.hostId)})),participantCount:(rows.results||[]).length,maxParticipants:25});
      }
      if(action==="requests"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const active=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!active)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
        if(b.requestId){
          if(!access.canHost)return json({success:false,message:"فقط دبیران کلاس می‌توانند درخواست‌ها را بررسی کنند."},403);
          const requestId=Number(b.requestId),status=b.grant===true?"granted":"denied";
          const item=await env.DB.prepare("SELECT id,user_id AS userId,request_type AS requestType FROM classroom_requests WHERE id=? AND room_id=? AND status='pending'").bind(requestId,room.id).first();
          if(!item)return json({success:false,message:"درخواست در انتظار پیدا نشد."},404);
          const permissionMap={microphone:"microphone",camera:"camera",board:"board",materials:"materials",screen:"screen"};
          const permission=permissionMap[item.requestType]||"help";
          await env.DB.prepare("UPDATE classroom_requests SET status=?,handled_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,requestId).run();
          if(status==="granted"&&permission!=="help"){
            await env.DB.prepare("INSERT INTO classroom_participant_permissions(room_id,user_id,permission,enabled,updated_by) VALUES(?,?,?,1,?) ON CONFLICT(room_id,user_id,permission) DO UPDATE SET enabled=1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP").bind(room.id,item.userId,permission,me.id).run();
            if(permission==="microphone")await env.DB.prepare("UPDATE classroom_participants SET can_speak=1 WHERE room_id=? AND user_id=?").bind(room.id,item.userId).run();
          }
          if(livekitReady(env)&&permission!=="help"){
            try{await livekitSyncParticipantPermissions(env,classId,room.id,item.userId);}
            catch(error){return json({success:false,message:"مجوز رسانه‌ای به‌روزرسانی نشد: "+error.message},502);}
          }
          return json({success:true,status,permission});
        }
        const type=String(b.requestType||"help");
        if(!["help","microphone","camera","board","materials","screen"].includes(type))return json({success:false,message:"نوع درخواست معتبر نیست."},400);
        if(access.canHost)return json({success:false,message:"دبیر نیازی به درخواست دسترسی ندارد."},400);
        const existing=await env.DB.prepare("SELECT id FROM classroom_requests WHERE room_id=? AND user_id=? AND request_type=? AND status='pending'").bind(room.id,me.id,type).first();
        if(existing)return json({success:true,requestId:existing.id,message:"درخواست قبلی هنوز در انتظار بررسی است."});
        const saved=await env.DB.prepare("INSERT INTO classroom_requests(room_id,user_id,display_name,request_type) SELECT ?,?,display_name,? FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id,type,room.id,me.id).run();
        return json({success:true,requestId:Number(saved.meta.last_row_id),message:"درخواست برای دبیر ارسال شد."},201);
      }
      if(action==="requests"&&method==="GET"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        if(!access.canHost)return json({success:false,message:"فقط دبیران کلاس درخواست‌ها را می‌بینند."},403);
        const rows=await env.DB.prepare("SELECT id,user_id AS userId,display_name AS displayName,request_type AS requestType,created_at AS createdAt FROM classroom_requests WHERE room_id=? AND status='pending' ORDER BY id DESC LIMIT 30").bind(room.id).all();
        return json({success:true,requests:rows.results||[]});
      }
      if(action==="permissions"&&method==="GET"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const active=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!active)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        const rows=await env.DB.prepare("SELECT user_id AS userId,permission,enabled FROM classroom_participant_permissions WHERE room_id=? AND (user_id=? OR ?=1 OR ?=2)").bind(room.id,me.id,access.canHost?1:0,access.canHost?2:0).all();
        return json({success:true,permissions:rows.results||[]});
      }
      if(action==="permissions"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        if(!access.canHost)return json({success:false,message:"فقط دبیران کلاس می‌توانند دسترسی‌ها را تغییر دهند."},403);
        let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
        const userId=Number(b.userId),permission=String(b.permission||""),enabled=b.enabled===true?1:0;
        if(!Number.isSafeInteger(userId)||!["microphone","camera","board","materials","screen","chat"].includes(permission))return json({success:false,message:"دسترسی انتخاب‌شده معتبر نیست."},400);
        const active=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,userId).first();
        if(!active)return json({success:false,message:"شرکت‌کننده فعال نیست."},404);
        await env.DB.prepare("INSERT INTO classroom_participant_permissions(room_id,user_id,permission,enabled,updated_by) VALUES(?,?,?,?,?) ON CONFLICT(room_id,user_id,permission) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP").bind(room.id,userId,permission,enabled,me.id).run();
        if(permission==="microphone")await env.DB.prepare("UPDATE classroom_participants SET can_speak=? WHERE room_id=? AND user_id=?").bind(enabled,room.id,userId).run();
        if(livekitReady(env)){
          try{await livekitSyncParticipantPermissions(env,classId,room.id,userId);}
          catch(error){return json({success:false,message:"مجوز رسانه‌ای به‌روزرسانی نشد: "+error.message},502);}
        }
        return json({success:true,userId,permission,enabled:!!enabled});
      }
      if(action==="board"&&method==="GET"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const active=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!active)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        const after=Math.max(0,Number(url.searchParams.get("after")||0)||0);
        const rows=await env.DB.prepare("SELECT id,event_json AS event,user_id AS userId FROM classroom_board_events WHERE room_id=? AND id>? ORDER BY id ASC LIMIT 100").bind(room.id,after).all();
        return json({success:true,events:(rows.results||[]).map(x=>({...x,event:(()=>{try{return JSON.parse(x.event)}catch{return {}}})()}))});
      }
      if(action==="board"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const active=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!active)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        let b;try{b=await request.json()}catch{return json({success:false,message:"داده تخته معتبر نیست."},400)}
        const event=b.event||{},kind=String(event.type||"");
        const canDraw=access.canHost||!!(await env.DB.prepare("SELECT 1 FROM classroom_participant_permissions WHERE room_id=? AND user_id=? AND permission='board' AND enabled=1").bind(room.id,me.id).first());
        if(!canDraw)return json({success:false,message:"برای نوشتن روی تخته باید دبیر اجازه بدهد."},403);
        if(!["stroke","text","clear"].includes(kind))return json({success:false,message:"نوع عملیات تخته معتبر نیست."},400);
        const encoded=JSON.stringify(event);
        if(encoded.length>12000)return json({success:false,message:"عملیات تخته بیش از حد بزرگ است."},413);
        const saved=await env.DB.prepare("INSERT INTO classroom_board_events(room_id,user_id,event_json) VALUES(?,?,?)").bind(room.id,me.id,encoded).run();
        return json({success:true,id:Number(saved.meta.last_row_id)},201);
      }
      if(action==="materials"&&method==="GET"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const active=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!active)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        const canView=true;
        if(!canView)return json({success:false,message:"برای مشاهده فایل‌های درس باید دبیر دسترسی بدهد."},403);
        const id=Number(url.searchParams.get("id")||0);
        if(id){const item=await env.DB.prepare("SELECT id,file_name AS fileName,mime_type AS mimeType,data_url AS dataUrl FROM classroom_materials WHERE room_id=? AND id=?").bind(room.id,id).first();return item?json({success:true,material:item}):json({success:false,message:"فایل پیدا نشد."},404);}
        const rows=await env.DB.prepare("SELECT id,file_name AS fileName,mime_type AS mimeType,created_at AS createdAt FROM classroom_materials WHERE room_id=? ORDER BY id DESC LIMIT 20").bind(room.id).all();
        return json({success:true,materials:rows.results||[]});
      }
      if(action==="materials"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        if(!access.canHost)return json({success:false,message:"فقط دبیران کلاس می‌توانند فایل آموزشی بارگذاری کنند."},403);
        let b;try{b=await request.json()}catch{return json({success:false,message:"فایل معتبر نیست."},400)}
        const name=String(b.fileName||"فایل آموزشی").replace(/[<>\r\n]/g,"").slice(0,120),mime=String(b.mimeType||""),data=String(b.dataUrl||"");
        if(!["image/png","image/jpeg","image/webp","application/pdf"].includes(mime)||!data.startsWith("data:"+mime+";base64,")||data.length>1400000)return json({success:false,message:"فقط تصویر PNG/JPG/WEBP یا PDF تا حجم تقریبی ۱ مگابایت مجاز است."},400);
        const saved=await env.DB.prepare("INSERT INTO classroom_materials(room_id,uploader_id,file_name,mime_type,data_url) VALUES(?,?,?,?,?)").bind(room.id,me.id,name,mime,data).run();
        return json({success:true,id:Number(saved.meta.last_row_id),fileName:name,mimeType:mime},201);
      }
      if(action==="chat"&&method==="GET"){
        const room=await env.DB.prepare("SELECT id FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const member=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!member)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        const after=Math.max(0,Number(url.searchParams.get("after")||0)||0);
        const rows=await env.DB.prepare("SELECT id,sender_id AS senderId,sender_name AS senderName,message,created_at AS createdAt FROM classroom_chat_messages WHERE room_id=? AND id>? ORDER BY id ASC LIMIT 100").bind(room.id,after).all();
        return json({success:true,messages:rows.results||[]});
      }
      if(action==="chat"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const member=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!member)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        let b;try{b=await request.json()}catch{return json({success:false,message:"پیام نامعتبر است."},400)}
        const message=String(b.message||"").trim().slice(0,500);
        if(!message)return json({success:false,message:"متن پیام خالی است."},400);
        const senderName=String(me.full_name||me.username||"کاربر").slice(0,80);
        const saved=await env.DB.prepare("INSERT INTO classroom_chat_messages(room_id,sender_id,sender_name,message) VALUES(?,?,?,?)").bind(room.id,me.id,senderName,message).run();
        return json({success:true,message:{id:Number(saved.meta.last_row_id),senderId:Number(me.id),senderName,message,createdAt:new Date().toISOString()}},201);
      }
      if(action==="signals"&&method==="GET"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const member=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!member)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        const after=Math.max(0,Number(url.searchParams.get("after")||0)||0);
        const rows=await env.DB.prepare("SELECT id,from_user_id AS fromUserId,signal_type AS type,payload FROM classroom_signals WHERE room_id=? AND to_user_id=? AND id>? AND created_at>datetime('now','-10 minutes') ORDER BY id ASC LIMIT 100").bind(room.id,me.id,after).all();
        return json({success:true,signals:(rows.results||[]).map(x=>({...x,payload:(()=>{try{return JSON.parse(x.payload)}catch{return {}}})()}))});
      }
      if(action==="signals"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:false,message:"کلاس فعال نیست."},410);
        const sender=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,me.id).first();
        if(!sender)return json({success:false,message:"ابتدا وارد کلاس شو."},403);
        let b;try{b=await request.json()}catch{return json({success:false,message:"پیام اتصال معتبر نیست."},400)}
        const toUserId=Number(b.toUserId),type=String(b.type||"");
        if(!Number.isSafeInteger(toUserId)||toUserId===Number(me.id)||!["offer","answer","candidate","hand","ice-restart-request"].includes(type))return json({success:false,message:"پیام اتصال نامعتبر است."},400);
        if(Number(me.id)!==Number(room.hostId)&&toUserId!==Number(room.hostId))return json({success:false,message:"ارتباط مستقیم فقط بین دبیر و شرکت‌کننده مجاز است."},403);
        const target=await env.DB.prepare("SELECT 1 FROM classroom_participants WHERE room_id=? AND user_id=? AND left_at IS NULL").bind(room.id,toUserId).first();
        if(!target)return json({success:false,message:"گیرنده در کلاس فعال نیست."},404);
        const payload=JSON.stringify(b.payload??{});
        if(payload.length>48000)return json({success:false,message:"بسته اتصال بیش از حد بزرگ است."},413);
        await env.DB.prepare("INSERT INTO classroom_signals(room_id,from_user_id,to_user_id,signal_type,payload) VALUES(?,?,?,?,?)").bind(room.id,me.id,toUserId,type,payload).run();
        return json({success:true});
      }
      if(action==="leave"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:true});
        await env.DB.prepare("UPDATE classroom_participants SET left_at=CURRENT_TIMESTAMP WHERE room_id=? AND user_id=?").bind(room.id,me.id).run();
        if(Number(room.hostId)===Number(me.id)){
          await env.DB.prepare("UPDATE classroom_rooms SET status='ended',ended_at=CURRENT_TIMESTAMP WHERE id=?").bind(room.id).run();
          if(livekitReady(env))try{await livekitRoomRequest(env,"DeleteRoom",{roomAdmin:true,room:"payvand-class-"+Number(classId)+"-room-"+Number(room.id)},{room:"payvand-class-"+Number(classId)+"-room-"+Number(room.id)});}catch{}
        }
        return json({success:true});
      }
      if(action==="end"&&method==="POST"){
        const room=await env.DB.prepare("SELECT id,host_id AS hostId FROM classroom_rooms WHERE class_id=? AND status='live' ORDER BY id DESC LIMIT 1").bind(classId).first();
        if(!room)return json({success:true});
        if(!access.manager&&Number(room.hostId)!==Number(me.id))return json({success:false,message:"فقط دبیر برگزارکننده یا مدیر می‌تواند کلاس را پایان دهد."},403);
        await env.DB.prepare("UPDATE classroom_rooms SET status='ended',ended_at=CURRENT_TIMESTAMP WHERE id=?").bind(room.id).run();
        await env.DB.prepare("UPDATE classroom_participants SET left_at=CURRENT_TIMESTAMP WHERE room_id=? AND left_at IS NULL").bind(room.id).run();
        if(livekitReady(env))try{await livekitRoomRequest(env,"DeleteRoom",{roomAdmin:true,room:"payvand-class-"+Number(classId)+"-room-"+Number(room.id)},{room:"payvand-class-"+Number(classId)+"-room-"+Number(room.id)});}catch{}
        return json({success:true,message:"کلاس پایان یافت."});
      }
      return json({success:false,message:"درخواست کلاس مجازی معتبر نیست."},405);
    }
    if(path==="/api/platform/media"&&method==="GET"){
      const rows=await env.DB.prepare("SELECT f.id,f.title,f.description,f.category,f.file_name AS fileName,f.mime_type AS mimeType,f.created_at AS createdAt,u.full_name AS uploaderName,f.uploaded_by AS uploadedBy FROM school_media_files f JOIN users u ON u.id=f.uploaded_by ORDER BY f.id DESC LIMIT 100").all();
      return json({success:true,items:(rows.results||[]).map(x=>({...x,canDelete:elevated||Number(x.uploadedBy)===Number(me.id)}))});
    }
    if(path==="/api/platform/media"&&method==="POST"){
      if(!staff)return json({success:false,message:"فقط معلم یا مدیر مجاز به بارگذاری فایل است."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"اطلاعات فایل معتبر نیست."},400)}
      const title=String(b.title||"").trim(),description=String(b.description||"").trim(),category=String(b.category||"عمومی").trim(),fileName=String(b.fileName||"").trim(),mimeType=String(b.mimeType||"application/octet-stream"),fileData=String(b.fileData||"");
      if(title.length<2||title.length>100||description.length>400||fileName.length<1||fileName.length>180)return json({success:false,message:"عنوان، توضیحات یا نام فایل معتبر نیست."},400);
      if(!/^data:(image\/(png|jpeg|webp|gif)|application\/pdf|audio\/[a-z0-9.+-]+|video\/(mp4|webm)|text\/plain);base64,[A-Za-z0-9+/=]+$/i.test(fileData)||fileData.length>900000)return json({success:false,message:"نوع فایل پشتیبانی نمی‌شود یا حجم آن بیش از حد مجاز است."},400);
      const saved=await env.DB.prepare("INSERT INTO school_media_files(title,description,category,file_name,mime_type,file_data,uploaded_by) VALUES(?,?,?,?,?,?,?)").bind(title,description,category,fileName,mimeType,fileData,me.id).run();
      return json({success:true,id:saved.meta.last_row_id,message:"فایل بارگذاری شد."},201);
    }
    const mediaDownload=path.match(/^\/api\/platform\/media\/(\d+)\/download$/);
    if(mediaDownload&&method==="GET"){
      const file=await env.DB.prepare("SELECT file_name AS fileName,mime_type AS mimeType,file_data AS fileData FROM school_media_files WHERE id=?").bind(Number(mediaDownload[1])).first();
      if(!file)return json({success:false,message:"فایل پیدا نشد."},404);
      const encoded=String(file.fileData||"").split(",")[1]||"",binary=atob(encoded),bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      const safeName=String(file.fileName||"download").replace(/[\\r\\n"]/g,"_");
      return new Response(bytes,{headers:{"Content-Type":file.mimeType||"application/octet-stream","Content-Length":String(bytes.length),"Content-Disposition":"inline; filename*=UTF-8''"+encodeURIComponent(safeName),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    }
    const mediaDelete=path.match(/^\/api\/platform\/media\/(\d+)$/);
    if(mediaDelete&&method==="DELETE"){
      const file=await env.DB.prepare("SELECT uploaded_by FROM school_media_files WHERE id=?").bind(Number(mediaDelete[1])).first();
      if(!file)return json({success:false,message:"فایل پیدا نشد."},404);
      if(!elevated&&Number(file.uploaded_by)!==Number(me.id))return json({success:false,message:"فقط بارگذار فایل یا مدیر می‌تواند آن را حذف کند."},403);
      await env.DB.prepare("DELETE FROM school_media_files WHERE id=?").bind(Number(mediaDelete[1])).run();
      return json({success:true,message:"فایل حذف شد."});
    }
    if(path==="/api/platform/attendance"&&method==="GET"){
      const classId=Number(url.searchParams.get("classId")||0),date=String(url.searchParams.get("date")||new Date().toISOString().slice(0,10));
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return json({success:false,message:"تاریخ معتبر نیست."},400);
      if(!classId){
        const own=await env.DB.prepare("SELECT a.id,a.class_id AS classId,c.name AS className,a.attendance_date AS date,a.status,a.note FROM school_attendance a JOIN school_classes c ON c.id=a.class_id WHERE a.user_id=? ORDER BY a.attendance_date DESC LIMIT 120").bind(me.id).all();
        return json({success:true,records:own.results||[]});
      }
      const cls=await env.DB.prepare("SELECT id,name,teacher_id AS teacherId FROM school_classes WHERE id=?").bind(classId).first();
      if(!cls)return json({success:false,message:"کلاس پیدا نشد."},404);
      const isTeacher=Number(cls.teacherId)===Number(me.id),member=await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(classId,me.id).first();
      if(!elevated&&!isTeacher&&!member)return json({success:false,message:"به این کلاس دسترسی نداری."},403);
      if(!elevated&&!isTeacher){
        const own=await env.DB.prepare("SELECT a.id,a.class_id AS classId,c.name AS className,a.attendance_date AS date,a.status,a.note FROM school_attendance a JOIN school_classes c ON c.id=a.class_id WHERE a.user_id=? AND a.class_id=? ORDER BY a.attendance_date DESC LIMIT 120").bind(me.id,classId).all();
        return json({success:true,records:own.results||[]});
      }
      const rows=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,a.status,a.note FROM platform_class_members m JOIN users u ON u.id=m.user_id LEFT JOIN school_attendance a ON a.class_id=m.class_id AND a.user_id=m.user_id AND a.attendance_date=? WHERE m.class_id=? AND u.is_active=1 ORDER BY u.full_name").bind(date,classId).all();
      return json({success:true,className:cls.name,roster:rows.results||[]});
    }
    if(path==="/api/platform/attendance"&&method==="POST"){
      if(!staff)return json({success:false,message:"فقط معلم یا مدیر می‌تواند حضور و غیاب ثبت کند."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"اطلاعات ارسالی معتبر نیست."},400)}
      const classId=Number(b.classId),date=String(b.date||""),records=Array.isArray(b.records)?b.records:[];
      if(!Number.isSafeInteger(classId)||classId<1||!/^\d{4}-\d{2}-\d{2}$/.test(date)||records.length>100)return json({success:false,message:"کلاس، تاریخ یا فهرست دانش‌آموزان معتبر نیست."},400);
      const cls=await env.DB.prepare("SELECT teacher_id AS teacherId FROM school_classes WHERE id=?").bind(classId).first();
      if(!cls)return json({success:false,message:"کلاس پیدا نشد."},404);
      if(!elevated&&Number(cls.teacherId)!==Number(me.id))return json({success:false,message:"فقط معلم همان کلاس یا مدیر مجاز است."},403);
      const statements=[];
      for(const row of records){
        const userId=Number(row.userId),status=String(row.status||"");
        if(!Number.isSafeInteger(userId)||!["present","absent","late","excused"].includes(status))return json({success:false,message:"وضعیت یکی از دانش‌آموزان معتبر نیست."},400);
        const member=await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(classId,userId).first();
        if(!member) return json({success:false,message:"یکی از کاربران عضو این کلاس نیست."},400);
        const note=String(row.note||"").trim().slice(0,240);
        statements.push(env.DB.prepare("INSERT INTO school_attendance(class_id,user_id,attendance_date,status,note,recorded_by) VALUES(?,?,?,?,?,?) ON CONFLICT(class_id,user_id,attendance_date) DO UPDATE SET status=excluded.status,note=excluded.note,recorded_by=excluded.recorded_by,created_at=CURRENT_TIMESTAMP").bind(classId,userId,date,status,note,me.id));
      }
      if(statements.length)await env.DB.batch(statements);
      return json({success:true,message:"حضور و غیاب ذخیره شد.",count:statements.length});
    }
    if(path==="/api/platform/support"&&method==="GET"){
      const isCreator=["creator","owner"].includes(String(me.role||"").toLowerCase());
      const tickets=await env.DB.prepare("SELECT t.id,t.user_id AS userId,t.subject,t.status,t.created_at AS createdAt,t.updated_at AS updatedAt,u.full_name AS fullName,u.username FROM support_tickets t JOIN users u ON u.id=t.user_id WHERE (?=1 OR t.user_id=?) ORDER BY CASE WHEN t.status='open' THEN 0 ELSE 1 END,t.updated_at DESC LIMIT 200").bind(isCreator?1:0,me.id).all();
      const messages=await env.DB.prepare("SELECT m.id,m.ticket_id AS ticketId,m.sender_id AS senderId,m.body,m.created_at AS createdAt,u.full_name AS senderName,CASE WHEN u.role IN ('creator','owner') THEN 1 ELSE 0 END AS isStaff FROM support_messages m JOIN users u ON u.id=m.sender_id JOIN support_tickets t ON t.id=m.ticket_id WHERE (?=1 OR t.user_id=?) ORDER BY m.id ASC").bind(isCreator?1:0,me.id).all();
      return json({success:true,tickets:tickets.results||[],messages:messages.results||[],isCreator});
    }
    if(path==="/api/platform/support"&&method==="POST"){
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const subject=String(b.subject||"").trim(),body=String(b.body||"").trim();
      if(subject.length<3||subject.length>120||body.length<5||body.length>4000)return json({success:false,message:"موضوع باید ۳ تا ۱۲۰ نویسه و متن پیام ۵ تا ۴۰۰۰ نویسه باشد."},400);
      const saved=await env.DB.prepare("INSERT INTO support_tickets(user_id,subject,status) VALUES(?,?,'open')").bind(me.id,subject).run();
      const ticketId=Number(saved.meta.last_row_id);
      await env.DB.prepare("INSERT INTO support_messages(ticket_id,sender_id,body) VALUES(?,?,?)").bind(ticketId,me.id,body).run();
      return json({success:true,ticketId,message:"درخواست پشتیبانی ثبت شد."},201);
    }
    const supportMessageRoute=path.match(/^\/api\/platform\/support\/(\d+)\/messages$/);
    if(supportMessageRoute&&method==="POST"){
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const body=String(b.body||"").trim();
      if(body.length<2||body.length>4000)return json({success:false,message:"متن پیام باید بین ۲ تا ۴۰۰۰ نویسه باشد."},400);
      const ticketId=Number(supportMessageRoute[1]),ticket=await env.DB.prepare("SELECT id,user_id,status FROM support_tickets WHERE id=?").bind(ticketId).first();
      if(!ticket)return json({success:false,message:"درخواست پشتیبانی پیدا نشد."},404);
      const isCreator=["creator","owner"].includes(String(me.role||"").toLowerCase());
      if(!isCreator&&Number(ticket.user_id)!==Number(me.id))return json({success:false,message:"به این درخواست دسترسی نداری."},403);
      await env.DB.prepare("INSERT INTO support_messages(ticket_id,sender_id,body) VALUES(?,?,?)").bind(ticketId,me.id,body).run();
      await env.DB.prepare("UPDATE support_tickets SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(isCreator?"answered":"open",ticketId).run();
      return json({success:true,message:"پیام پشتیبانی ثبت شد."});
    }

    if(path==="/api/platform/notifications"&&method==="GET"){
      const rows=await env.DB.prepare("SELECT id,title,body,read_at AS readAt,created_at AS createdAt FROM platform_notifications WHERE user_id=? ORDER BY id DESC LIMIT 50").bind(me.id).all();
      const unread=await env.DB.prepare("SELECT COUNT(*) AS n FROM platform_notifications WHERE user_id=? AND read_at IS NULL").bind(me.id).first();
      return json({success:true,notifications:rows.results||[],unread:Number(unread?.n||0)});
    }
    const notificationRead=path.match(/^\/api\/platform\/notifications\/(\d+)\/read$/);
    if(notificationRead&&method==="POST"){
      await env.DB.prepare("UPDATE platform_notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").bind(Number(notificationRead[1]),me.id).run();
      return json({success:true});
    }
    if(path==="/api/platform/notifications/read-all"&&method==="POST"){
      await env.DB.prepare("UPDATE platform_notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=? AND read_at IS NULL").bind(me.id).run();
      return json({success:true});
    }

    if (method === "GET" && path === "/api/platform/overview") {
      const [classes, assignments, announcements, library, unread] = await Promise.all([
        env.DB.prepare(`SELECT COUNT(*) AS n FROM school_classes c
          WHERE c.teacher_id=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=?)`).bind(me.id,me.id).first(),
        env.DB.prepare(`SELECT COUNT(*) AS n FROM school_assignments a
          WHERE EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=a.class_id AND m.user_id=?) OR a.created_by=?`).bind(me.id,me.id).first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM school_announcements WHERE audience='all' OR author_id=?").bind(me.id).first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM digital_library").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM platform_notifications WHERE user_id=? AND read_at IS NULL").bind(me.id).first()
      ]);
      const posts = await env.DB.prepare(`SELECT a.id,a.title,a.body,a.created_at AS createdAt,u.full_name AS authorName
        FROM school_announcements a JOIN users u ON u.id=a.author_id
        WHERE a.audience='all' OR a.author_id=?
        ORDER BY a.id DESC LIMIT 8`).bind(me.id).all();
      return json({success:true,role:me.role,stats:{classes:classes?.n||0,assignments:assignments?.n||0,announcements:announcements?.n||0,library:library?.n||0,unread:unread?.n||0},announcements:posts.results||[]});
    }

    if (method === "GET" && path === "/api/platform/classes") {
      const seedOwner=await env.DB.prepare("SELECT id FROM users ORDER BY CASE WHEN role IN ('creator','owner') THEN 0 WHEN role IN ('admin','school_admin') THEN 1 WHEN role='teacher' THEN 2 ELSE 3 END,id LIMIT 1").first();
      if(seedOwner){
        const seeds=[["هفتم / کلاس ۱","PV7A1"],["هفتم / کلاس ۲","PV7A2"],["هشتم / کلاس ۱","PV8A1"],["هشتم / کلاس ۲","PV8A2"],["نهم / کلاس ۱","PV9A1"],["نهم / کلاس ۲","PV9A2"]];
        await env.DB.batch(seeds.map(([name,code])=>env.DB.prepare("INSERT INTO school_classes(name,subject,description,join_code,teacher_id,created_by) SELECT ?,'','کلاس رسمی پایه',?,?,? WHERE NOT EXISTS(SELECT 1 FROM school_classes WHERE name=?)").bind(name,code,seedOwner.id,seedOwner.id,name)));
        for(const [name] of seeds){const cls=await env.DB.prepare("SELECT id FROM school_classes WHERE name=?").bind(name).first();if(cls)await addClassMember(env.DB,cls.id,seedOwner.id,seedOwner.role||"owner");}
      }
      await env.DB.prepare("INSERT INTO school_groups(title,description,created_by,class_id) SELECT c.name,'گروه گفت‌وگوی رسمی کلاس',c.created_by,c.id FROM school_classes c WHERE NOT EXISTS(SELECT 1 FROM school_groups g WHERE g.class_id=c.id)").run();
      await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT g.id,m.user_id FROM school_groups g JOIN platform_class_members m ON m.class_id=g.class_id WHERE g.class_id IS NOT NULL").run();
      const rows=await env.DB.prepare(`SELECT c.id,c.name,c.subject,c.description,c.join_code AS joinCode,c.teacher_id AS teacherId,
        u.full_name AS teacherName,(SELECT group_concat(tu.full_name,'|||') FROM class_teachers ct JOIN users tu ON tu.id=ct.teacher_id WHERE ct.class_id=c.id AND tu.is_active=1) AS teacherNames,c.created_at AS createdAt,(SELECT g.id FROM school_groups g WHERE g.class_id=c.id LIMIT 1) AS groupId,EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=?) AS isMember,EXISTS(SELECT 1 FROM class_teachers ct2 WHERE ct2.class_id=c.id AND ct2.teacher_id=?) AS isTeacher
        FROM school_classes c JOIN users u ON u.id=c.teacher_id
        WHERE (?=1 OR c.teacher_id=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=?))
        ORDER BY CASE WHEN c.name LIKE 'هفتم%' THEN 1 WHEN c.name LIKE 'هشتم%' THEN 2 WHEN c.name LIKE 'نهم%' THEN 3 ELSE 4 END,c.name`).bind(me.id,me.id,isPlatformManager(me)?1:0,me.id,me.id).all();
      return json({success:true,classes:(rows.results||[]).map(c=>({...c,joinCode:isPlatformTeacher(me)?c.joinCode:null}))});
    }

    if (method === "POST" && path === "/api/platform/classes") {
      if (!isPlatformTeacher(me)) return json({success:false,message:"فقط معلم یا مدیر می‌تواند کلاس بسازد."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const name=String(b.name||"").trim(),subject=String(b.subject||"").trim(),description=String(b.description||"").trim();
      if(name.length<2||name.length>80||subject.length>60||description.length>500)return json({success:false,message:"اطلاعات کلاس معتبر نیست."},400);
      let code=makeJoinCode();
      const saved=await env.DB.prepare("INSERT INTO school_classes(name,subject,description,join_code,teacher_id,created_by) VALUES(?,?,?,?,?,?)")
        .bind(name,subject,description,code,me.id,me.id).run();
      await addClassMember(env.DB,saved.meta.last_row_id,me.id,me.role||"teacher");
      if(String(me.role)==="teacher") await env.DB.prepare("INSERT OR IGNORE INTO class_teachers(class_id,teacher_id,assigned_by) VALUES(?,?,?)").bind(saved.meta.last_row_id,me.id,me.id).run();
      const group=await env.DB.prepare("INSERT INTO school_groups(title,description,created_by,class_id) VALUES(?,?,?,?)").bind(name,"گروه گفت‌وگوی رسمی کلاس",me.id,saved.meta.last_row_id).run();
      await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(group.meta.last_row_id,me.id).run();
      const managers=await env.DB.prepare("SELECT id,role FROM users WHERE is_active=1 AND role IN ('creator','owner','admin','school_admin')").all();
      const managerLinks=[];
      for(const manager of (managers.results||[])){managerLinks.push(env.DB.prepare("INSERT OR IGNORE INTO platform_class_members(class_id,user_id,member_role) VALUES(?,?,?)").bind(saved.meta.last_row_id,manager.id,manager.role));managerLinks.push(env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(group.meta.last_row_id,manager.id));}
      if(managerLinks.length)await env.DB.batch(managerLinks);
      return json({success:true,class:{id:saved.meta.last_row_id,name,subject,joinCode:code,groupId:group.meta.last_row_id},message:"کلاس و گروه گفت‌وگوی آن ساخته شدند."},201);
    }

    if (method === "POST" && path === "/api/platform/classes/join") {
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const code=String(b.code||"").trim().toUpperCase();
      const c=await env.DB.prepare("SELECT id,name,subject FROM school_classes WHERE join_code=?").bind(code).first();
      if(!c)return json({success:false,message:"کد کلاس پیدا نشد."},404);
      if(!isPlatformTeacher(me)){
        const other=await env.DB.prepare("SELECT c.name FROM platform_class_members m JOIN school_classes c ON c.id=m.class_id WHERE m.user_id=? AND m.class_id<>? LIMIT 1").bind(me.id,c.id).first();
        if(other)return json({success:false,message:"حساب دانش‌آموز فقط می‌تواند عضو یک کلاس باشد. برای تغییر کلاس، از مدیر مدرسه بخواه."},409);
      }
      await addClassMember(env.DB,c.id,me.id,me.role||"student");
      await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,? FROM school_groups WHERE class_id=?").bind(me.id,c.id).run();
      return json({success:true,message:"به کلاس و گروه گفت‌وگوی آن پیوستی.",class:c});
    }

    const cm=path.match(/^\/api\/platform\/classes\/(\d+)\/members$/);
    if(cm&&method==="GET"){
      const cid=Number(cm[1]),ok=await env.DB.prepare("SELECT 1 FROM school_classes WHERE id=? AND (?=1 OR EXISTS(SELECT 1 FROM class_teachers ct WHERE ct.class_id=school_classes.id AND ct.teacher_id=?))").bind(cid,isPlatformManager(me)?1:0,me.id).first();
      if(!ok)return json({success:false,message:"دسترسی ندارید."},403);
      const rows=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,u.username,CASE WHEN r.user_id=u.id THEN 'representative' ELSE u.role END AS role,CASE WHEN r.user_id=u.id THEN 1 ELSE 0 END AS isRepresentative FROM platform_class_members m JOIN users u ON u.id=m.user_id LEFT JOIN class_representatives r ON r.class_id=m.class_id WHERE m.class_id=? ORDER BY u.full_name").bind(cid).all();
      const available=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,u.username FROM users u WHERE u.role IN ('student','representative') AND u.is_active=1 ORDER BY u.full_name").all();
      const availableTeachers=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,u.username,EXISTS(SELECT 1 FROM class_teachers ct WHERE ct.class_id=? AND ct.teacher_id=u.id) AS isAssigned FROM users u WHERE u.role='teacher' AND u.is_active=1 ORDER BY u.full_name").bind(cid).all();
      const classTeachers=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,u.username FROM class_teachers ct JOIN users u ON u.id=ct.teacher_id WHERE ct.class_id=? ORDER BY u.full_name").bind(cid).all();
      return json({success:true,members:rows.results||[],availableStudents:available.results||[],availableTeachers:availableTeachers.results||[],classTeachers:classTeachers.results||[]});
    }
    const classTeacher=path.match(/^\/api\/platform\/classes\/(\d+)\/teacher$/);
    if(classTeacher&&method==="PUT"){
      if(!isPlatformManager(me))return json({success:false,message:"فقط مدیر یا سازنده می‌تواند دبیران کلاس را تعیین کند."},403);
      let body;try{body=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const cid=Number(classTeacher[1]),ids=Array.isArray(body.userIds)?[...new Set(body.userIds.map(Number))]:[Number(body.userId)];
      const cls=await env.DB.prepare("SELECT id FROM school_classes WHERE id=?").bind(cid).first();
      if(!cls||ids.length>30||ids.some(x=>!Number.isSafeInteger(x)||x<1))return json({success:false,message:"کلاس یا فهرست دبیران معتبر نیست."},400);
      const teachers=ids.length?await env.DB.prepare("SELECT id FROM users WHERE id IN ("+ids.map(()=>"?").join(",")+") AND role='teacher' AND is_active=1").bind(...ids).all():{results:[]};
      if((teachers.results||[]).length!==ids.length)return json({success:false,message:"یکی از حساب‌های انتخاب‌شده دبیر فعال نیست."},400);
      const old=await env.DB.prepare("SELECT teacher_id AS id FROM class_teachers WHERE class_id=?").bind(cid).all();
      const statements=[env.DB.prepare("DELETE FROM class_teachers WHERE class_id=?").bind(cid)];
      for(const uid of ids){
        statements.push(env.DB.prepare("INSERT INTO class_teachers(class_id,teacher_id,assigned_by) VALUES(?,?,?)").bind(cid,uid,me.id));
        statements.push(env.DB.prepare("INSERT OR IGNORE INTO platform_class_members(class_id,user_id,member_role) VALUES(?,?,'teacher')").bind(cid,uid));
        statements.push(env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,? FROM school_groups WHERE class_id=?").bind(uid,cid));
      }
      if(ids.length)statements.push(env.DB.prepare("UPDATE school_classes SET teacher_id=? WHERE id=?").bind(ids[0],cid));
      else {const fallback=await env.DB.prepare("SELECT id FROM users WHERE role IN ('creator','owner','admin','school_admin') AND is_active=1 ORDER BY id LIMIT 1").first();if(fallback)statements.push(env.DB.prepare("UPDATE school_classes SET teacher_id=? WHERE id=?").bind(fallback.id,cid));}
      for(const oldTeacher of (old.results||[])){
        if(!ids.includes(Number(oldTeacher.id))){
          statements.push(env.DB.prepare("DELETE FROM platform_class_members WHERE class_id=? AND user_id=? AND member_role='teacher'").bind(cid,oldTeacher.id));
          statements.push(env.DB.prepare("DELETE FROM school_group_members WHERE group_id IN (SELECT id FROM school_groups WHERE class_id=?) AND user_id=?").bind(cid,oldTeacher.id));
        }
      }
      await env.DB.batch(statements);
      return json({success:true,teacherIds:ids,message:ids.length+" دبیر برای کلاس ثبت شدند."});
    }
    if(cm&&method==="POST"){
      if(!isPlatformManager(me))return json({success:false,message:"فقط مدیر یا سازنده می‌تواند دانش‌آموزان را به کلاس اختصاص دهد."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const cid=Number(cm[1]),uid=Number(b.userId),action=String(b.action||"add");
      const cls=await env.DB.prepare("SELECT id FROM school_classes WHERE id=?").bind(cid).first();
      const student=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role IN ('student','representative') AND is_active=1").bind(uid).first();
      if(!cls||!student)return json({success:false,message:"کلاس یا حساب دانش‌آموز معتبر نیست."},404);
      if(action==="add"){
        await env.DB.prepare("INSERT INTO school_groups(title,description,created_by,class_id) SELECT c.name,'گروه گفت‌وگوی رسمی کلاس',c.created_by,c.id FROM school_classes c WHERE c.id=? AND NOT EXISTS(SELECT 1 FROM school_groups g WHERE g.class_id=c.id)").bind(cid).run();
        await env.DB.batch([
          env.DB.prepare("DELETE FROM school_group_members WHERE group_id IN (SELECT id FROM school_groups WHERE class_id IN (SELECT class_id FROM platform_class_members WHERE user_id=? AND class_id<>?)) AND user_id=?").bind(uid,cid,uid),
          env.DB.prepare("DELETE FROM class_representatives WHERE user_id=? AND class_id<>?").bind(uid,cid),
          env.DB.prepare("DELETE FROM platform_class_members WHERE user_id=? AND class_id<>?").bind(uid,cid)
        ]);
        // Use a non-IGNORE insert so database constraint problems are surfaced
        // instead of silently turning into a misleading "membership not saved".
        try {
          const target=await env.DB.prepare("SELECT role FROM users WHERE id=?").bind(uid).first();
          await addClassMember(env.DB,cid,uid,target?.role||"student");
        } catch (insertError) {
          const existing=await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(cid,uid).first();
          if(!existing) return json({success:false,message:"ثبت عضویت در پایگاه داده با خطای محدودیت روبه‌رو شد؛ مدیر باید ساختار جدول اعضای کلاس را بررسی کند.",diagnostic:String(insertError?.message||insertError).slice(0,240)},500);
        }
        const membership=await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(cid,uid).first();
        if(!membership)return json({success:false,message:"سرور نتوانست عضویت را تأیید کند؛ ساختار جدول اعضای کلاس نیاز به بررسی دارد."},500);
        await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,? FROM school_groups WHERE class_id=?").bind(uid,cid).run();
        const groupMembership=await env.DB.prepare("SELECT 1 FROM school_group_members gm JOIN school_groups g ON g.id=gm.group_id WHERE g.class_id=? AND gm.user_id=?").bind(cid,uid).first();
        return json({success:true,member:true,groupMember:!!groupMembership,message:groupMembership?"دانش‌آموز به کلاس و گروه گفت‌وگوی آن اضافه شد.":"عضویت در کلاس ثبت شد؛ گروه گفت‌وگو هنوز آماده نیست."});
      }else if(action==="remove"){
        // Remove dependent representative/group rows before the class membership.
        await env.DB.batch([
          env.DB.prepare("DELETE FROM class_representatives WHERE class_id=? AND user_id=?").bind(cid,uid),
          env.DB.prepare("DELETE FROM school_group_members WHERE group_id IN (SELECT id FROM school_groups WHERE class_id=?) AND user_id=?").bind(cid,uid),
          env.DB.prepare("DELETE FROM platform_class_members WHERE class_id=? AND user_id=?").bind(cid,uid)
        ]);
        const still=await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(cid,uid).first();
        if(still)return json({success:false,message:"عضویت هنوز در پایگاه داده باقی مانده است؛ حذف تأیید نشد."},500);
      }else return json({success:false,message:"عملیات نامعتبر است."},400);
      return json({success:true,message:"دانش‌آموز از کلاس برداشته شد."});
    }
    const cr=path.match(/^\/api\/platform\/classes\/(\d+)\/representative$/);
    if(cr&&method==="PUT"){
      if(!isPlatformManager(me))return json({success:false,message:"فقط مدیر یا سازنده می‌تواند نماینده تعیین کند."},403);
      const cid=Number(cr[1]);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const uid=Number(b.userId),member=await env.DB.prepare("SELECT u.role FROM platform_class_members m JOIN users u ON u.id=m.user_id WHERE m.class_id=? AND m.user_id=?").bind(cid,uid).first();
      if(!member)return json({success:false,message:"کاربر عضو این کلاس نیست."},400);
      if(!["student","representative"].includes(String(member.role).toLowerCase()))return json({success:false,message:"فقط دانش‌آموز می‌تواند نماینده کلاس شود."},400);
      const old=await env.DB.prepare("SELECT user_id FROM class_representatives WHERE class_id=?").bind(cid).first();
      await env.DB.prepare("INSERT INTO class_representatives(class_id,user_id,assigned_by) VALUES(?,?,?) ON CONFLICT(class_id) DO UPDATE SET user_id=excluded.user_id,assigned_by=excluded.assigned_by,assigned_at=CURRENT_TIMESTAMP").bind(cid,uid,me.id).run();
      if(old&&Number(old.user_id)!==uid){const still=await env.DB.prepare("SELECT 1 FROM class_representatives WHERE user_id=?").bind(old.user_id).first();if(!still)await env.DB.prepare("UPDATE users SET role='student' WHERE id=? AND role='representative'").bind(old.user_id).run();}
      return json({success:true,message:"نماینده کلاس تعیین شد."});
    }
    if(cr&&method==="DELETE"){
      if(!isPlatformManager(me))return json({success:false,message:"فقط مدیر یا سازنده می‌تواند نماینده را عزل کند."},403);
      const cid=Number(cr[1]),old=await env.DB.prepare("SELECT user_id FROM class_representatives WHERE class_id=?").bind(cid).first();
      await env.DB.prepare("DELETE FROM class_representatives WHERE class_id=?").bind(cid).run();
      if(old){const still=await env.DB.prepare("SELECT 1 FROM class_representatives WHERE user_id=?").bind(old.user_id).first();if(!still)await env.DB.prepare("UPDATE users SET role='student' WHERE id=? AND role='representative'").bind(old.user_id).run();}
      return json({success:true,message:"نماینده عزل شد."});
    }
    if(path==="/api/platform/daily-tasks"&&method==="GET"){
      const day=iranDayKey(),cid=Number(url.searchParams.get("classId"))||0,isManager=isPlatformManager(me);
      const rows=await env.DB.prepare("SELECT t.id,t.class_id AS classId,t.day_key AS dayKey,t.title,t.description,t.created_by AS createdBy,t.created_at AS createdAt,c.name AS className,u.full_name AS authorName,x.content AS mySubmission,(SELECT COUNT(*) FROM daily_task_submissions z WHERE z.task_id=t.id) AS submissionCount FROM daily_class_tasks t JOIN school_classes c ON c.id=t.class_id JOIN users u ON u.id=t.created_by LEFT JOIN daily_task_submissions x ON x.task_id=t.id AND x.user_id=? WHERE t.day_key IN (?,?) AND (?=0 OR t.class_id=?) AND (?=1 OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=t.class_id AND m.user_id=?)) ORDER BY c.name").bind(me.id,day,iranNextDayKey(),cid,cid,isManager?1:0,me.id).all();
      const classes=await env.DB.prepare("SELECT c.id,c.name,r.user_id AS representativeId FROM school_classes c LEFT JOIN class_representatives r ON r.class_id=c.id WHERE (?=1 OR r.user_id=?) ORDER BY c.name").bind(isManager?1:0,me.id).all();
      return json({success:true,dayKey:day,nextDayKey:iranNextDayKey(),tasks:rows.results||[],classes:classes.results||[]});
    }
    if(path==="/api/platform/daily-tasks"&&method==="POST"){
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const cid=Number(b.classId),title=String(b.title||"").trim(),description=String(b.description||"").trim();
      const c=await env.DB.prepare("SELECT sc.teacher_id AS teacherId,cr.user_id AS representativeId FROM school_classes sc LEFT JOIN class_representatives cr ON cr.class_id=sc.id WHERE sc.id=?").bind(cid).first();
      if(!c)return json({success:false,message:"کلاس پیدا نشد."},404);
      if(!isPlatformManager(me)&&Number(c.representativeId)!==me.id)return json({success:false,message:"فقط نماینده همان کلاس یا مدیر و سازنده می‌توانند تکلیف روز آینده را ثبت کنند."},403);
      if(title.length<2||title.length>140||description.length>4000)return json({success:false,message:"عنوان یا شرح تکلیف معتبر نیست."},400);
      const day=iranNextDayKey();
      await env.DB.prepare("INSERT INTO daily_class_tasks(class_id,day_key,title,description,created_by) VALUES(?,?,?,?,?) ON CONFLICT(class_id,day_key) DO UPDATE SET title=excluded.title,description=excluded.description,created_by=excluded.created_by,created_at=CURRENT_TIMESTAMP").bind(cid,day,title,description,me.id).run();
      return json({success:true,dayKey:day,message:"تکلیف روز آینده ثبت شد."});
    }
    
    const dailyTaskDelete=path.match(/^\/api\/platform\/daily-tasks\/(\d+)$/);
    if(dailyTaskDelete&&method==="DELETE"){
      const id=Number(dailyTaskDelete[1]);
      const task=await env.DB.prepare("SELECT created_by AS createdBy FROM daily_class_tasks WHERE id=?").bind(id).first();
      if(!task)return json({success:false,message:"تکلیف پیدا نشد."},404);
      if(!isPlatformManager(me)&&Number(task.createdBy)!==me.id)return json({success:false,message:"فقط ثبت‌کننده یا مدیر می‌تواند این تکلیف را حذف کند."},403);
      await env.DB.prepare("DELETE FROM daily_task_submissions WHERE task_id=?").bind(id).run();
      await env.DB.prepare("DELETE FROM daily_class_tasks WHERE id=?").bind(id).run();
      return json({success:true,message:"تکلیف و پاسخ‌های آن حذف شد."});
    }
    const ds=path.match(/^\/api\/platform\/daily-tasks\/(\d+)\/submissions$/);
    if(ds&&method==="POST"){
      const tid=Number(ds[1]);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const content=String(b.content||"").trim(),task=await env.DB.prepare("SELECT class_id AS classId,day_key AS dayKey FROM daily_class_tasks WHERE id=?").bind(tid).first();
      if(!task||task.dayKey!==iranDayKey())return json({success:false,message:"تکلیف امروز پیدا نشد."},404);
      if(content.length<1||content.length>5000)return json({success:false,message:"پاسخ معتبر نیست."},400);
      const member=await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(task.classId,me.id).first();
      if(!member)return json({success:false,message:"فقط اعضای کلاس می‌توانند پاسخ بدهند."},403);
      await env.DB.prepare("INSERT INTO daily_task_submissions(task_id,user_id,content) VALUES(?,?,?) ON CONFLICT(task_id,user_id) DO UPDATE SET content=excluded.content,submitted_at=CURRENT_TIMESTAMP").bind(tid,me.id,content).run();
      return json({success:true,message:"پاسخ ثبت شد."});
    }


    if (method === "GET" && path === "/api/platform/announcements") {
      const rows=await env.DB.prepare(`SELECT a.id,a.title,a.body,a.audience,a.class_id AS classId,a.author_id AS authorId,a.created_at AS createdAt,
        u.full_name AS authorName,CASE WHEN r.user_id IS NULL THEN 0 ELSE 1 END AS isRead
        FROM school_announcements a JOIN users u ON u.id=a.author_id
        LEFT JOIN announcement_reads r ON r.announcement_id=a.id AND r.user_id=?
        WHERE a.audience='all' OR a.author_id=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=a.class_id AND m.user_id=?)
        ORDER BY a.id DESC LIMIT 100`).bind(me.id,me.id,me.id).all();
      return json({success:true,announcements:rows.results||[]});
    }

    const announcementDelete=path.match(/^\/api\/platform\/announcements\/(\d+)$/);
    if(announcementDelete&&method==="DELETE"){
      const id=Number(announcementDelete[1]);
      const row=await env.DB.prepare("SELECT author_id AS authorId FROM school_announcements WHERE id=?").bind(id).first();
      if(!row)return json({success:false,message:"اعلان پیدا نشد."},404);
      if(!isPlatformManager(me)&&Number(row.authorId)!==me.id)return json({success:false,message:"فقط ثبت‌کننده یا مدیر می‌تواند این اعلان را حذف کند."},403);
      await env.DB.prepare("DELETE FROM announcement_reads WHERE announcement_id=?").bind(id).run();
      await env.DB.prepare("DELETE FROM school_announcements WHERE id=?").bind(id).run();
      return json({success:true,message:"اعلان حذف شد."});
    }
    const announcementRead=path.match(/^\/api\/platform\/announcements\/(\d+)\/read$/);
    if(announcementRead&&method==="POST"){
      const id=Number(announcementRead[1]);
      const allowed=await env.DB.prepare(`SELECT a.id FROM school_announcements a WHERE a.id=? AND (a.audience='all' OR a.author_id=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=a.class_id AND m.user_id=?))`).bind(id,me.id,me.id).first();
      if(!allowed)return json({success:false,message:"این اطلاعیه در دسترس شما نیست."},404);
      await env.DB.prepare("INSERT OR IGNORE INTO announcement_reads(announcement_id,user_id) VALUES(?,?)").bind(id,me.id).run();
      return json({success:true});
    }

    if (method === "POST" && path === "/api/platform/announcements") {
      if(!isPlatformTeacher(me))return json({success:false,message:"اجازه انتشار اطلاعیه نداری."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const title=String(b.title||"").trim(),body=String(b.body||"").trim();
      if(title.length<2||title.length>120||body.length<2||body.length>5000)return json({success:false,message:"عنوان یا متن اطلاعیه معتبر نیست."},400);
      const isCreator=["creator","owner"].includes(String(me.role||"").toLowerCase());
      const audience=isCreator&&b.audience==="all"?"all":"class";
      const classId=audience==="class"?Number(b.classId)||null:null;
      if(audience==="all"&&!isCreator)return json({success:false,message:"فقط سازنده می‌تواند اعلان سراسری منتشر کند."},403);
      if(audience==="class"){
        if(!classId)return json({success:false,message:"کلاس اعلان را انتخاب کن."},400);
        const owns=await env.DB.prepare("SELECT 1 AS ok FROM school_classes c WHERE c.id=? AND (c.teacher_id=? OR ?=1 OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=?))").bind(classId,me.id,isPlatformManager(me)?1:0,me.id).first();
        if(!owns)return json({success:false,message:"اجازه انتشار در این کلاس را نداری."},403);
      }
      const result=await env.DB.prepare("INSERT INTO school_announcements(title,body,audience,class_id,author_id) VALUES(?,?,?,?,?)").bind(title,body,audience,classId,me.id).run();
      const recipients=audience==="all"
        ? await env.DB.prepare("SELECT id AS user_id FROM users WHERE is_active=1 AND id<>?").bind(me.id).all()
        : await env.DB.prepare("SELECT m.user_id FROM platform_class_members m JOIN users u ON u.id=m.user_id WHERE m.class_id=? AND u.is_active=1 AND m.user_id<>?").bind(classId,me.id).all();
      if(recipients.results?.length) await env.DB.batch(recipients.results.map(row=>env.DB.prepare("INSERT INTO platform_notifications(user_id,title,body) VALUES(?,?,?)").bind(Number(row.user_id),"اعلان جدید: "+title,body.slice(0,180))));
      return json({success:true,id:result.meta.last_row_id,message:"اطلاعیه منتشر شد و برای اعضای مخاطب اعلان ثبت شد."},201);
    }

    if (method === "GET" && path === "/api/platform/assignments") {
      const rows=await env.DB.prepare(`SELECT a.id,a.title,a.description,a.due_at AS dueAt,a.class_id AS classId,
        c.name AS className,u.full_name AS teacherName,
        s.content AS mySubmission,s.submitted_at AS submittedAt
        FROM school_assignments a JOIN school_classes c ON c.id=a.class_id JOIN users u ON u.id=a.created_by
        LEFT JOIN assignment_submissions s ON s.assignment_id=a.id AND s.user_id=?
        WHERE a.created_by=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=a.class_id AND m.user_id=?)
        ORDER BY a.id DESC LIMIT 100`).bind(me.id,me.id,me.id).all();
      return json({success:true,assignments:rows.results||[]});
    }

    if (method === "POST" && path === "/api/platform/assignments") {
      if(!isPlatformTeacher(me))return json({success:false,message:"فقط معلم یا مدیر می‌تواند تکلیف تعریف کند."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const classId=Number(b.classId),title=String(b.title||"").trim(),description=String(b.description||"").trim(),dueAt=String(b.dueAt||"").trim()||null;
      const owns=await env.DB.prepare("SELECT 1 AS ok FROM school_classes c WHERE c.id=? AND (c.teacher_id=? OR ?=1 OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=?))").bind(classId,me.id,isPlatformManager(me)?1:0,me.id).first();
      if(!owns||title.length<2||title.length>120||description.length>5000)return json({success:false,message:"اطلاعات تکلیف یا کلاس معتبر نیست."},400);
      const result=await env.DB.prepare("INSERT INTO school_assignments(class_id,title,description,due_at,created_by) VALUES(?,?,?,?,?)").bind(classId,title,description,dueAt,me.id).run();
      return json({success:true,id:result.meta.last_row_id,message:"تکلیف ثبت شد."},201);
    }

    if (method === "POST" && path === "/api/platform/submissions") {
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const assignmentId=Number(b.assignmentId),content=String(b.content||"").trim();
      if(!assignmentId||content.length<1||content.length>5000)return json({success:false,message:"متن پاسخ معتبر نیست."},400);
      const allowed=await env.DB.prepare(`SELECT 1 AS ok FROM school_assignments a JOIN platform_class_members m ON m.class_id=a.class_id
        WHERE a.id=? AND m.user_id=?`).bind(assignmentId,me.id).first();
      if(!allowed)return json({success:false,message:"به این تکلیف دسترسی نداری."},403);
      await env.DB.prepare(`INSERT INTO assignment_submissions(assignment_id,user_id,content) VALUES(?,?,?)
        ON CONFLICT(assignment_id,user_id) DO UPDATE SET content=excluded.content,submitted_at=CURRENT_TIMESTAMP`).bind(assignmentId,me.id,content).run();
      return json({success:true,message:"پاسخ تکلیف ذخیره شد."});
    }

    if (method === "GET" && path === "/api/platform/timetable") {
      const rows=await env.DB.prepare(`SELECT t.id,t.weekday,t.start_time AS startTime,t.end_time AS endTime,t.room,t.subject,
        c.name AS className FROM class_timetable t JOIN school_classes c ON c.id=t.class_id
        WHERE t.created_by=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=t.class_id AND m.user_id=?)
        ORDER BY t.weekday,t.start_time`).bind(me.id,me.id).all();
      return json({success:true,entries:rows.results||[]});
    }

    if (method === "POST" && path === "/api/platform/timetable") {
      if(!isPlatformTeacher(me))return json({success:false,message:"اجازه ویرایش برنامه هفتگی نداری."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const classId=Number(b.classId),weekday=Number(b.weekday),start=String(b.startTime||""),end=String(b.endTime||""),room=String(b.room||"").slice(0,80),subject=String(b.subject||"").slice(0,80);
      const owns=await env.DB.prepare("SELECT 1 AS ok FROM school_classes c WHERE c.id=? AND (c.teacher_id=? OR ?=1 OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=?))").bind(classId,me.id,isPlatformManager(me)?1:0,me.id).first();
      if(!owns||weekday<0||weekday>6||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||start>=end)return json({success:false,message:"زمان یا کلاس معتبر نیست."},400);
      await env.DB.prepare("INSERT INTO class_timetable(class_id,weekday,start_time,end_time,room,subject,created_by) VALUES(?,?,?,?,?,?,?)").bind(classId,weekday,start,end,room,subject,me.id).run();
      return json({success:true,message:"برنامه ثبت شد."},201);
    }

    if (method === "GET" && path === "/api/platform/library") {
      const locked=await env.DB.prepare(`SELECT q.id,q.title,q.due_at AS dueAt FROM school_quizzes q
        JOIN platform_class_members m ON m.class_id=q.class_id AND m.user_id=?
        WHERE q.due_at IS NOT NULL AND julianday(q.created_at)<=julianday('now') AND julianday(q.due_at)>julianday('now')
        ORDER BY julianday(q.due_at) LIMIT 1`).bind(me.id).first();
      if(locked)return json({success:false,locked:true,exam:{id:locked.id,title:locked.title,dueAt:locked.dueAt},message:"تا پایان آزمون فعال کلاس، کتابخانه موقتاً در دسترس نیست."},423);
      const rows=await env.DB.prepare("SELECT id,title,description,category,resource_url AS url,created_at AS createdAt FROM digital_library ORDER BY id DESC LIMIT 200").all();
      return json({success:true,items:rows.results||[]});
    }

    if (method === "POST" && path === "/api/platform/library") {
      if(!isPlatformTeacher(me))return json({success:false,message:"فقط معلم یا مدیر می‌تواند منبع اضافه کند."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const title=String(b.title||"").trim(),description=String(b.description||"").trim(),category=String(b.category||"عمومی").trim(),resourceUrl=String(b.url||"").trim();
      const internal=resourceUrl.match(/^\/api\/platform\/media\/(\d+)\/download$/);
      let validUrl=false;if(internal){const file=await env.DB.prepare("SELECT mime_type FROM school_media_files WHERE id=?").bind(Number(internal[1])).first();validUrl=String(file?.mime_type||"").toLowerCase()==="application/pdf";}else{try{const parsed=new URL(resourceUrl);validUrl=["https:","http:"].includes(parsed.protocol)}catch{validUrl=false}}
      if(!validUrl||title.length<2||title.length>140||description.length>1000)return json({success:false,message:"لینک معتبر یا فایل PDF موجود انتخاب کن و اطلاعات منبع را بررسی کن."},400);
      const result=await env.DB.prepare("INSERT INTO digital_library(title,description,category,resource_url,created_by) VALUES(?,?,?,?,?)").bind(title,description,category,resourceUrl,me.id).run();
      return json({success:true,id:result.meta.last_row_id,message:"منبع به کتابخانه اضافه شد."},201);
    }

    if (method === "GET" && path === "/api/platform/users") {
      if(!isPlatformManager(me))return json({success:false,message:"فقط مدیر یا سازنده به فهرست کاربران دسترسی دارد."},403);
      const rows=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,u.username,CASE WHEN EXISTS(SELECT 1 FROM class_representatives r WHERE r.user_id=u.id) THEN 'representative' ELSE u.role END AS role,u.is_active AS isActive,u.created_at AS createdAt FROM users u ORDER BY u.id DESC LIMIT 300").all();
      return json({success:true,users:rows.results||[]});
    }

    const studentStatusAction=path.match(/^\/api\/platform\/users\/(\d+)\/status$/);
    if(studentStatusAction&&method==="PUT"){
      if(String(me.role||"").toLowerCase()!=="creator")return json({success:false,message:"فقط سازنده می‌تواند حساب دانش‌آموز را تعلیق یا فعال کند."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const targetId=Number(studentStatusAction[1]),active=b.active===true;
      if(targetId===Number(me.id))return json({success:false,message:"نمی‌توانی حساب خودت را از این بخش تغییر دهی."},400);
      const target=await env.DB.prepare("SELECT id,role FROM users WHERE id=?").bind(targetId).first();
      if(!target)return json({success:false,message:"دانش‌آموز پیدا نشد."},404);
      if(!["student","representative"].includes(String(target.role||"").toLowerCase()))return json({success:false,message:"فقط حساب دانش‌آموز قابل تعلیق است."},403);
      await env.DB.prepare("UPDATE users SET is_active=? WHERE id=?").bind(active?1:0,targetId).run();
      if(!active)await env.DB.prepare("DELETE FROM user_sessions WHERE user_id=?").bind(targetId).run();
      return json({success:true,message:active?"حساب فعال شد.":"حساب تعلیق شد."});
    }
    const deleteStudentAction=path.match(/^\/api\/platform\/users\/(\d+)$/);
    if(deleteStudentAction&&method==="DELETE"){
      if(String(me.role||"").toLowerCase()!=="creator")return json({success:false,message:"فقط سازنده می‌تواند حساب دانش‌آموز را حذف کند."},403);
      const targetId=Number(deleteStudentAction[1]);
      if(targetId===Number(me.id))return json({success:false,message:"حذف حساب سازنده از این بخش مجاز نیست."},400);
      const target=await env.DB.prepare("SELECT id,role FROM users WHERE id=?").bind(targetId).first();
      if(!target)return json({success:false,message:"دانش‌آموز پیدا نشد."},404);
      if(!["student","representative"].includes(String(target.role||"").toLowerCase()))return json({success:false,message:"فقط حساب دانش‌آموز قابل حذف است."},403);
      await env.DB.batch([
        env.DB.prepare("DELETE FROM user_sessions WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM user_contacts WHERE owner_id=? OR contact_id=?").bind(targetId,targetId),
        env.DB.prepare("DELETE FROM platform_class_members WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM class_members WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_group_admins WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_channel_admins WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM platform_notifications WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM class_representatives WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_group_members WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_channel_members WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM announcement_reads WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM assignment_submissions WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM daily_task_submissions WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_quiz_attempts WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_quiz_events WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM support_messages WHERE sender_id=? OR ticket_id IN (SELECT id FROM support_tickets WHERE user_id=?)").bind(targetId,targetId),
        env.DB.prepare("DELETE FROM support_tickets WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_group_messages WHERE sender_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM school_channel_posts WHERE sender_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM chat_messages WHERE sender_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM conversation_members WHERE user_id=?").bind(targetId),
        env.DB.prepare("DELETE FROM users WHERE id=?").bind(targetId)
      ]);
      return json({success:true,message:"حساب دانش‌آموز حذف شد."});
    }
    const roleAction=path.match(/^\/api\/platform\/users\/(\d+)\/role$/);
    if(roleAction&&method==="PUT"){
      if(!isPlatformManager(me))return json({success:false,message:"اجازه تغییر نقش نداری."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const targetId=Number(roleAction[1]),role=String(b.role||"");
      if(!["student","teacher","admin"].includes(role))return json({success:false,message:"نقش انتخاب‌شده معتبر نیست."},400);
      const assignedRep=await env.DB.prepare("SELECT 1 FROM class_representatives WHERE user_id=? LIMIT 1").bind(targetId).first();
      if(assignedRep)return json({success:false,message:"ابتدا نمایندگی این کاربر را از بخش کلاس‌ها بردار."},409);
      if(role==="admin"&&String(me.role).toLowerCase()!=="creator")return json({success:false,message:"فقط سازنده می‌تواند مدیر تعیین کند."},403);
      if(targetId===me.id)return json({success:false,message:"نقش حساب خودت را از این بخش تغییر نده."},400);
      const target=await env.DB.prepare("SELECT role FROM users WHERE id=?").bind(targetId).first();
      if(!target)return json({success:false,message:"کاربر پیدا نشد."},404);
      if(["creator","admin"].includes(String(target.role).toLowerCase())&&String(me.role).toLowerCase()!=="creator")return json({success:false,message:"فقط سازنده می‌تواند نقش مدیر یا سازنده را تغییر دهد."},403);
      await env.DB.prepare("UPDATE users SET role=? WHERE id=?").bind(role,targetId).run();
      return json({success:true,message:"نقش کاربر به‌روزرسانی شد."});
    }


    if (method === "GET" && path === "/api/platform/quizzes") {
      const rows=await env.DB.prepare(`SELECT q.id,q.title,q.description,q.class_id AS classId,q.due_at AS dueAt,q.duration_minutes AS durationMinutes,q.created_at AS createdAt,
        u.full_name AS teacherName,q.created_by AS createdBy,
        (q.created_by=? OR ?=1 OR EXISTS(SELECT 1 FROM school_classes c WHERE c.id=q.class_id AND (c.teacher_id=? OR EXISTS(SELECT 1 FROM platform_class_members mt WHERE mt.class_id=c.id AND mt.user_id=? AND mt.member_role='teacher')))) AS canReview,
        (SELECT COUNT(*) FROM school_quiz_questions x WHERE x.quiz_id=q.id) AS questionCount,
        EXISTS(SELECT 1 FROM school_quiz_attempts a WHERE a.quiz_id=q.id AND a.user_id=?) AS submitted,
        (SELECT score*1.0/NULLIF(total,0) FROM school_quiz_attempts a WHERE a.quiz_id=q.id AND a.user_id=? ORDER BY a.id DESC LIMIT 1) AS lastScore
        FROM school_quizzes q JOIN users u ON u.id=q.created_by
        WHERE q.class_id IS NULL OR q.created_by=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=q.class_id AND m.user_id=?)
        ORDER BY q.id DESC`).bind(me.id,isPlatformManager(me)?1:0,me.id,me.id,me.id,me.id,me.id,me.id).all();
      return json({success:true,quizzes:rows.results||[]});
    }
    if (method === "POST" && path === "/api/platform/quizzes") {
      if(!isPlatformTeacher(me))return json({success:false,message:"فقط معلم یا مدیر می‌تواند آزمون بسازد."},403);
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const title=String(b.title||"").trim(),description=String(b.description||"").trim(),classId=b.classId?Number(b.classId):null;
      const questions=Array.isArray(b.questions)?b.questions:[],dueAt=String(b.dueAt||"").trim(),durationMinutes=Number(b.durationMinutes||30);
      if(title.length<2||title.length>120||description.length>1000||!classId||questions.length<1||questions.length>50||!dueAt||!Number.isFinite(Date.parse(dueAt))||Date.parse(dueAt)<=Date.now()||!Number.isInteger(durationMinutes)||durationMinutes<5||durationMinutes>240)return json({success:false,message:"عنوان، کلاس، مهلت، مدت یا تعداد سؤال‌ها معتبر نیست."},400);
      if(classId){
        const owns=await env.DB.prepare("SELECT 1 AS ok FROM school_classes c WHERE c.id=? AND (c.teacher_id=? OR ?=1 OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=? AND m.member_role='teacher'))").bind(classId,me.id,isPlatformManager(me)?1:0,me.id).first();
        if(!owns)return json({success:false,message:"کلاس انتخاب‌شده متعلق به شما نیست."},403);
      }
      const saved=await env.DB.prepare("INSERT INTO school_quizzes(title,description,class_id,created_by,due_at,duration_minutes) VALUES(?,?,?,?,?,?)").bind(title,description,classId,me.id,new Date(Date.parse(dueAt)).toISOString(),durationMinutes).run();
      const statements=[];
      for(const q of questions){
        const prompt=String(q.prompt||"").trim(),type=String(q.type||"mcq"),options=Array.isArray(q.options)?q.options.map(x=>String(x).trim()):[],correct=Number(q.correctIndex);
        const validMcq=type==="mcq"&&options.length>=2&&options.length<=6&&!options.some(x=>!x||x.length>180)&&Number.isInteger(correct)&&correct>=0&&correct<options.length;
        const validEssay=type==="essay"&&options.length===0;
        if(prompt.length<2||prompt.length>500||(!validMcq&&!validEssay)){
          await env.DB.prepare("DELETE FROM school_quizzes WHERE id=?").bind(saved.meta.last_row_id).run();
          return json({success:false,message:"یکی از سؤال‌ها یا گزینه‌ها معتبر نیست."},400);
        }
        statements.push(env.DB.prepare("INSERT INTO school_quiz_questions(quiz_id,prompt,options_json,correct_index,question_type) VALUES(?,?,?,?,?)").bind(saved.meta.last_row_id,prompt,JSON.stringify(options),type==="mcq"?correct:-1,type));
      }
      if(statements.length)await env.DB.batch(statements);
      return json({success:true,id:saved.meta.last_row_id,message:"آزمون ساخته شد."},201);
    }
    const quizEvent=path.match(/^\/api\/platform\/quizzes\/(\d+)\/events$/);
    if(quizEvent&&method==="POST"){
      const quizId=Number(quizEvent[1]);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const eventType=String(b.event||"");
      if(!["visibility_hidden","window_blur"].includes(eventType))return json({success:false,message:"رویداد نامعتبر است."},400);
      const quiz=await env.DB.prepare("SELECT id,due_at AS dueAt FROM school_quizzes WHERE id=? AND EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=school_quizzes.class_id AND m.user_id=?)").bind(quizId,me.id).first();
      if(!quiz||!quiz.dueAt||Date.parse(quiz.dueAt)<=Date.now())return json({success:false,message:"آزمون فعال نیست."},403);
      if(await env.DB.prepare("SELECT 1 FROM school_quiz_attempts WHERE quiz_id=? AND user_id=?").bind(quizId,me.id).first())return json({success:false,message:"پاسخ آزمون قبلاً ثبت شده است."},409);
      const recent=await env.DB.prepare("SELECT 1 FROM school_quiz_events WHERE quiz_id=? AND user_id=? AND julianday(created_at)>julianday('now','-2 seconds') LIMIT 1").bind(quizId,me.id).first();
      if(!recent)await env.DB.prepare("INSERT INTO school_quiz_events(quiz_id,user_id,event_type) VALUES(?,?,?)").bind(quizId,me.id,eventType).run();
      return json({success:true});
    }
    const quizResults=path.match(/^\/api\/platform\/quizzes\/(\d+)\/results$/);
    if(quizResults&&method==="GET"){
      const quizId=Number(quizResults[1]);
      const quiz=await env.DB.prepare("SELECT id,title,created_by AS createdBy,class_id AS classId FROM school_quizzes WHERE id=?").bind(quizId).first();
      if(!quiz)return json({success:false,message:"آزمون پیدا نشد."},404);
      const allowed=await env.DB.prepare(`SELECT 1 AS ok FROM school_classes c WHERE c.id=? AND (?=c.teacher_id OR ?=1 OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=c.id AND m.user_id=? AND m.member_role='teacher'))`).bind(quiz.classId,me.id,isPlatformManager(me)?1:0,me.id).first();
      if(quiz.createdBy!==me.id&&!allowed)return json({success:false,message:"فقط معلم همین کلاس یا مدیر می‌تواند پاسخ‌ها را بررسی کند."},403);
      const rows=await env.DB.prepare(`SELECT a.user_id AS userId,u.full_name AS studentName,u.username AS username,a.score,a.total,a.answers_json AS answersJson,a.submitted_at AS submittedAt,
        (SELECT COUNT(*) FROM school_quiz_events e WHERE e.quiz_id=a.quiz_id AND e.user_id=a.user_id) AS focusLossCount
        FROM school_quiz_attempts a JOIN users u ON u.id=a.user_id WHERE a.quiz_id=? ORDER BY a.submitted_at DESC`).bind(quizId).all();
      const qs=await env.DB.prepare("SELECT id,prompt,question_type AS type,options_json AS optionsJson,correct_index AS correctIndex FROM school_quiz_questions WHERE quiz_id=? ORDER BY id").bind(quizId).all();
      const focusEvents=await env.DB.prepare(`SELECT e.user_id AS userId,u.full_name AS studentName,u.username,COUNT(*) AS focusLossCount,MAX(e.created_at) AS lastEvent
        FROM school_quiz_events e JOIN users u ON u.id=e.user_id WHERE e.quiz_id=? GROUP BY e.user_id ORDER BY lastEvent DESC`).bind(quizId).all();
      return json({success:true,quiz,questions:(qs.results||[]).map(q=>({...q,options:JSON.parse(q.optionsJson||"[]")})),attempts:(rows.results||[]).map(a=>({...a,answers:JSON.parse(a.answersJson||"{}")})),focusEvents:focusEvents.results||[]});
    }
    const quizDetail=path.match(/^\/api\/platform\/quizzes\/(\d+)$/);
    if(quizDetail&&method==="GET"){
      const quizId=Number(quizDetail[1]);
      const quiz=await env.DB.prepare(`SELECT q.id,q.title,q.description,q.class_id AS classId,q.created_by AS createdBy,q.due_at AS dueAt
        FROM school_quizzes q WHERE q.id=? AND (q.class_id IS NULL OR q.created_by=? OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=q.class_id AND m.user_id=?))`).bind(quizId,me.id,me.id).first();
      if(!quiz)return json({success:false,message:"آزمون پیدا نشد یا دسترسی نداری."},404);
      if(quiz.dueAt&&Date.parse(quiz.dueAt)<=Date.now()&&quiz.createdBy!==me.id)return json({success:false,message:"مهلت این آزمون به پایان رسیده است."},410);
      const qs=await env.DB.prepare("SELECT id,prompt,options_json AS optionsJson,question_type AS type FROM school_quiz_questions WHERE quiz_id=? ORDER BY id").bind(quizId).all();
      return json({success:true,quiz,questions:(qs.results||[]).map(q=>({id:q.id,prompt:q.prompt,type:q.type||"mcq",options:JSON.parse(q.optionsJson||"[]")}))});
    }
    if(quizDetail&&method==="POST"){
      const quizId=Number(quizDetail[1]);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const quiz=await env.DB.prepare(`SELECT q.id,q.class_id AS classId,q.created_by AS createdBy,q.due_at AS dueAt
        FROM school_quizzes q WHERE q.id=? AND (q.class_id IS NULL OR EXISTS(SELECT 1 FROM platform_class_members m WHERE m.class_id=q.class_id AND m.user_id=?))`).bind(quizId,me.id).first();
      if(!quiz)return json({success:false,message:"این آزمون برای کلاس شما نیست."},403);
      if(quiz.dueAt&&Date.parse(quiz.dueAt)<=Date.now())return json({success:false,message:"مهلت این آزمون به پایان رسیده است."},410);
      if(await env.DB.prepare("SELECT 1 FROM school_quiz_attempts WHERE quiz_id=? AND user_id=?").bind(quizId,me.id).first())return json({success:false,message:"پاسخ این آزمون قبلاً ثبت شده است."},409);
      const qs=await env.DB.prepare("SELECT id,correct_index AS correctIndex,question_type AS type,options_json AS optionsJson FROM school_quiz_questions WHERE quiz_id=?").bind(quizId).all();
      if(!qs.results?.length)return json({success:false,message:"سؤال‌های آزمون پیدا نشد."},404);
      const answers=b.answers&&typeof b.answers==="object"?b.answers:{},clean={};let score=0,autoTotal=0;
      for(const q of qs.results){
        if(q.type==="essay"){const value=String(answers[q.id]||"").trim();if(value)clean[q.id]=value.slice(0,5000);}
        else {const value=Number(answers[q.id]),options=JSON.parse(q.optionsJson||"[]");if(Number.isInteger(value)&&value>=0&&value<options.length){clean[q.id]=value;autoTotal++;if(value===q.correctIndex)score++;}}
      }
      if(Object.keys(clean).length!==qs.results.length)return json({success:false,message:"لطفاً به همه سؤال‌ها پاسخ بده."},400);
      await env.DB.prepare("INSERT INTO school_quiz_attempts(quiz_id,user_id,score,total,answers_json) VALUES(?,?,?,?,?)").bind(quizId,me.id,score,autoTotal,JSON.stringify(clean)).run();
      return json({success:true,score,total:autoTotal,essayCount:qs.results.filter(q=>q.type==="essay").length,message:"پاسخ‌ها ثبت شد. سؤال‌های تشریحی پس از بررسی معلم نمره می‌گیرند."});
    }
    {
    const siteCreator=String(me.role||"").toLowerCase()==="creator";
    const gRole=async id=>{const x=await env.DB.prepare("SELECT id,created_by,title,description,photo_data,is_closed,class_id FROM school_groups WHERE id=?").bind(id).first();if(!x)return null;const a=await env.DB.prepare("SELECT 1 FROM school_group_admins WHERE group_id=? AND user_id=?").bind(id,me.id).first();return {...x,isOwner:Number(x.created_by)===Number(me.id),isAdmin:!!a,canManage:isPlatformManager(me)||Number(x.created_by)===Number(me.id)||!!a};};
    const cRole=async id=>{const x=await env.DB.prepare("SELECT id,created_by,title,description,photo_data,is_closed FROM school_channels WHERE id=?").bind(id).first();if(!x)return null;const a=await env.DB.prepare("SELECT 1 FROM school_channel_admins WHERE channel_id=? AND user_id=?").bind(id,me.id).first();return {...x,isOwner:Number(x.created_by)===Number(me.id),isAdmin:!!a,canManage:siteCreator||Number(x.created_by)===Number(me.id)||!!a,canPost:Number(x.created_by)===Number(me.id)||!!a};};
    const media=b=>{const d=String(b.mediaData||"");if(!d)return {data:null,name:null,type:null};const m=d.match(/^data:((?:image\/(?:png|jpeg|webp|gif)|video\/mp4|video\/webm|application\/pdf|text\/plain|application\/zip|application\/msword|application\/vnd.ms-excel|application\/vnd.ms-powerpoint|application\/vnd\.openxmlformats-officedocument\.[a-zA-Z0-9.+-]+));base64,/);if(!m||d.length>5600000)throw Error("bad media");return {data:d,name:String(b.mediaName||"پیوست").slice(0,120),type:m[1]};};
    const gr=path.match(/^\/api\/platform\/groups\/(\d+)\/manage$/);
    if(gr&&method==="POST"){const id=+gr[1],g=await gRole(id);if(!g)return json({success:false,message:"گروه پیدا نشد."},404);if(!g.canManage)return json({success:false,message:"اجازه مدیریت نداری."},403);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}const a=b.action;if(a==="edit"){const t=String(b.title??g.title).trim(),d=String(b.description??g.description).trim(),p=String(b.photoData??g.photo_data??"");if(t.length<2||t.length>100||d.length>500||p.length>1400000||(p&&!/^data:image\/(?:png|jpeg|webp);base64,/.test(p)))return json({success:false,message:"اطلاعات گروه معتبر نیست."},400);await env.DB.prepare("UPDATE school_groups SET title=?,description=?,photo_data=? WHERE id=?").bind(t,d,p||null,id).run();}else if(a==="close"||a==="reopen")await env.DB.prepare("UPDATE school_groups SET is_closed=? WHERE id=?").bind(a==="close"?1:0,id).run();else if(a==="appoint"||a==="revoke"){const uid=+b.userId,m=await env.DB.prepare("SELECT 1 FROM school_group_members WHERE group_id=? AND user_id=?").bind(id,uid).first();if(!m)return json({success:false,message:"کاربر عضو گروه نیست."},404);if(a==="appoint")await env.DB.prepare("INSERT OR IGNORE INTO school_group_admins(group_id,user_id,appointed_by) VALUES(?,?,?)").bind(id,uid,me.id).run();else await env.DB.prepare("DELETE FROM school_group_admins WHERE group_id=? AND user_id=?").bind(id,uid).run();}else if(a==="remove-member"){const uid=+b.userId;if(uid===Number(g.created_by))return json({success:false,message:"سازنده قابل حذف نیست."},400);if(!g.isOwner&&!siteCreator){const ad=await env.DB.prepare("SELECT 1 FROM school_group_admins WHERE group_id=? AND user_id=?").bind(id,uid).first();if(ad)return json({success:false,message:"فقط سازنده می‌تواند مدیر را عزل کند."},403);}await env.DB.batch([env.DB.prepare("DELETE FROM school_group_members WHERE group_id=? AND user_id=?").bind(id,uid),env.DB.prepare("DELETE FROM school_group_admins WHERE group_id=? AND user_id=?").bind(id,uid)]);}else return json({success:false,message:"عملیات ناشناخته است."},400);return json({success:true});}
    const gd=path.match(/^\/api\/platform\/groups\/(\d+)$/);if(gd&&method==="DELETE"){const id=+gd[1],g=await gRole(id);if(!g)return json({success:false,message:"گروه پیدا نشد."},404);if(!g.canManage)return json({success:false,message:"اجازه حذف نداری."},403);await env.DB.batch([env.DB.prepare("DELETE FROM school_group_messages WHERE group_id=?").bind(id),env.DB.prepare("DELETE FROM school_group_members WHERE group_id=?").bind(id),env.DB.prepare("DELETE FROM school_group_admins WHERE group_id=?").bind(id),env.DB.prepare("DELETE FROM school_groups WHERE id=?").bind(id)]);return json({success:true});}
    const cr=path.match(/^\/api\/platform\/channels\/(\d+)\/manage$/);
    if(cr&&method==="POST"){const id=+cr[1],c=await cRole(id);if(!c)return json({success:false,message:"کانال پیدا نشد."},404);if(!c.canManage)return json({success:false,message:"اجازه مدیریت نداری."},403);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}const a=b.action;if(a==="edit"){const t=String(b.title??c.title).trim(),d=String(b.description??c.description).trim(),p=String(b.photoData??c.photo_data??"");if(t.length<2||t.length>100||d.length>500||p.length>1400000||(p&&!/^data:image\/(?:png|jpeg|webp);base64,/.test(p)))return json({success:false,message:"اطلاعات کانال معتبر نیست."},400);await env.DB.prepare("UPDATE school_channels SET title=?,description=?,photo_data=? WHERE id=?").bind(t,d,p||null,id).run();}else if(a==="close"||a==="reopen")await env.DB.prepare("UPDATE school_channels SET is_closed=? WHERE id=?").bind(a==="close"?1:0,id).run();else if(a==="appoint"||a==="revoke"){const uid=+b.userId,m=await env.DB.prepare("SELECT 1 FROM school_channel_members WHERE channel_id=? AND user_id=?").bind(id,uid).first();if(!m)return json({success:false,message:"کاربر عضو کانال نیست."},404);if(a==="appoint")await env.DB.prepare("INSERT OR IGNORE INTO school_channel_admins(channel_id,user_id,appointed_by) VALUES(?,?,?)").bind(id,uid,me.id).run();else await env.DB.prepare("DELETE FROM school_channel_admins WHERE channel_id=? AND user_id=?").bind(id,uid).run();}else if(a==="remove-member"){const uid=+b.userId;if(uid===Number(c.created_by))return json({success:false,message:"سازنده قابل حذف نیست."},400);await env.DB.batch([env.DB.prepare("DELETE FROM school_channel_members WHERE channel_id=? AND user_id=?").bind(id,uid),env.DB.prepare("DELETE FROM school_channel_admins WHERE channel_id=? AND user_id=?").bind(id,uid)]);}else return json({success:false,message:"عملیات ناشناخته است."},400);return json({success:true});}
    const cd=path.match(/^\/api\/platform\/channels\/(\d+)$/);if(cd&&method==="DELETE"){const id=+cd[1],c=await cRole(id);if(!c)return json({success:false,message:"کانال پیدا نشد."},404);if(!siteCreator&&!c.canManage)return json({success:false,message:"اجازه حذف کانال را نداری."},403);await env.DB.batch([env.DB.prepare("DELETE FROM school_channel_posts WHERE channel_id=?").bind(id),env.DB.prepare("DELETE FROM school_channel_members WHERE channel_id=?").bind(id),env.DB.prepare("DELETE FROM school_channel_admins WHERE channel_id=?").bind(id),env.DB.prepare("DELETE FROM school_channels WHERE id=?").bind(id)]);return json({success:true});}
    if(path==="/api/platform/channels"&&method==="GET"){if(siteCreator)await env.DB.prepare("INSERT OR IGNORE INTO school_channel_members(channel_id,user_id) SELECT id,? FROM school_channels").bind(me.id).run();const q=await env.DB.prepare("SELECT c.id,c.title,c.description,c.photo_data AS photoData,c.is_closed AS isClosed,c.created_at AS createdAt,u.full_name AS ownerName,(SELECT COUNT(*) FROM school_channel_members m WHERE m.channel_id=c.id) AS memberCount,EXISTS(SELECT 1 FROM school_channel_members m WHERE m.channel_id=c.id AND m.user_id=?) AS isMember,(c.created_by=?) AS isOwner,EXISTS(SELECT 1 FROM school_channel_admins a WHERE a.channel_id=c.id AND a.user_id=?) AS isAdmin FROM school_channels c JOIN users u ON u.id=c.created_by ORDER BY c.id DESC").bind(me.id,me.id,me.id).all();return json({success:true,channels:q.results||[]});}
    if(path==="/api/platform/channels"&&method==="POST"){let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}const t=String(b.title||"").trim(),d=String(b.description||"").trim();if(t.length<2||t.length>100||d.length>500)return json({success:false,message:"نام یا توضیحات نامعتبر است."},400);const x=await env.DB.prepare("INSERT INTO school_channels(title,description,created_by) VALUES(?,?,?)").bind(t,d,me.id).run();await env.DB.prepare("INSERT INTO school_channel_members(channel_id,user_id) VALUES(?,?)").bind(x.meta.last_row_id,me.id).run();return json({success:true,id:x.meta.last_row_id},201);}
    const cj=path.match(/^\/api\/platform\/channels\/(\d+)\/join$/);if(cj&&method==="POST"){const id=+cj[1],c=await cRole(id);if(!c)return json({success:false,message:"کانال پیدا نشد."},404);const already=await env.DB.prepare("SELECT 1 FROM school_channel_members WHERE channel_id=? AND user_id=?").bind(id,me.id).first();if(!already&&+c.is_closed)return json({success:false,message:"کانال بسته است."},403);await env.DB.prepare("INSERT OR IGNORE INTO school_channel_members(channel_id,user_id) VALUES(?,?)").bind(id,me.id).run();return json({success:true});}
    const channelMembers=path.match(/^\/api\/platform\/channels\/(\d+)\/members$/);
    if(channelMembers&&method==="GET"){const id=Number(channelMembers[1]),c=await cRole(id);if(!c)return json({success:false,message:"کانال پیدا نشد."},404);const member=await env.DB.prepare("SELECT 1 FROM school_channel_members WHERE channel_id=? AND user_id=?").bind(id,me.id).first();if(!member)return json({success:false,message:"ابتدا عضو کانال شو."},403);const q=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,u.username,EXISTS(SELECT 1 FROM school_channel_admins a WHERE a.channel_id=? AND a.user_id=u.id) AS isAdmin FROM school_channel_members m JOIN users u ON u.id=m.user_id WHERE m.channel_id=? ORDER BY u.full_name").bind(id,id).all();return json({success:true,members:q.results||[],canManage:c.canManage,isOwner:c.isOwner});}
    const cp=path.match(/^\/api\/platform\/channels\/(\d+)\/posts$/);if(cp&&(method==="GET"||method==="POST")){const id=+cp[1],c=await cRole(id);if(!c)return json({success:false,message:"کانال پیدا نشد."},404);const m=await env.DB.prepare("SELECT 1 FROM school_channel_members WHERE channel_id=? AND user_id=?").bind(id,me.id).first();if(!m)return json({success:false,message:"ابتدا عضو کانال شو."},403);if(method==="GET"){const q=await env.DB.prepare("SELECT p.id,p.body,p.media_data AS mediaData,p.media_name AS mediaName,p.media_type AS mediaType,p.created_at AS createdAt,u.full_name AS senderName,p.sender_id AS senderId FROM school_channel_posts p JOIN users u ON u.id=p.sender_id WHERE p.channel_id=? ORDER BY p.id DESC LIMIT 100").bind(id).all();return json({success:true,posts:(q.results||[]).reverse(),canPost:c.canPost,canManage:c.canManage,isOwner:c.isOwner,isAdmin:c.isAdmin,isClosed:!!c.is_closed,title:c.title,description:c.description,photoData:c.photo_data});}if(+c.is_closed)return json({success:false,message:"کانال بسته است."},403);if(!c.canPost)return json({success:false,message:"فقط سازنده کانال و مدیران آن می‌توانند پیام بگذارند."},403);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}let f;try{f=media(b)}catch{return json({success:false,message:"فایل نامعتبر یا بیش از حد بزرگ است."},400)}const body=String(b.body||"").trim();if(!body&&!f.data)return json({success:false,message:"متن یا فایل لازم است."},400);if(body.length>4000)return json({success:false,message:"متن طولانی است."},400);const x=await env.DB.prepare("INSERT INTO school_channel_posts(channel_id,sender_id,body,media_data,media_name,media_type) VALUES(?,?,?,?,?,?)").bind(id,me.id,body,f.data,f.name,f.type).run();const recipients=await env.DB.prepare("SELECT user_id FROM school_channel_members WHERE channel_id=? AND user_id<>?").bind(id,me.id).all();if(recipients.results?.length)await env.DB.batch(recipients.results.map(row=>env.DB.prepare("INSERT INTO platform_notifications(user_id,title,body) VALUES(?,?,?)").bind(Number(row.user_id),"پست جدید در کانال "+c.title,(body||"یک فایل جدید منتشر شد").slice(0,180))));return json({success:true,id:x.meta.last_row_id},201);}
      await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT g.id,m.user_id FROM school_groups g JOIN platform_class_members m ON m.class_id=g.class_id WHERE g.class_id IS NOT NULL").run();
      if(isPlatformManager(me))await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,? FROM school_groups WHERE class_id IS NOT NULL").bind(me.id).run();
    if(path==="/api/platform/groups"&&method==="GET"){let old=await env.DB.prepare("SELECT id FROM school_groups WHERE title='کلاس 8/2' ORDER BY id LIMIT 1").first();if(!old){const owner=await env.DB.prepare("SELECT id FROM users WHERE role='owner' ORDER BY id LIMIT 1").first(),uid=Number(owner?.id||me.id),x=await env.DB.prepare("INSERT INTO school_groups(title,description,created_by) VALUES(?,?,?)").bind("کلاس 8/2","گروه گفت‌وگو و هماهنگی کلاس هشتم / ۲",uid).run();old={id:x.meta.last_row_id};await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(old.id,uid).run();}await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,created_by FROM school_groups WHERE id=?").bind(old.id).run();if(siteCreator)await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,? FROM school_groups").bind(me.id).run();const q=await env.DB.prepare("SELECT g.id,g.title,g.description,g.photo_data AS photoData,g.is_closed AS isClosed,g.class_id AS classId,u.full_name AS ownerName,(SELECT COUNT(*) FROM school_group_members m WHERE m.group_id=g.id) AS memberCount,EXISTS(SELECT 1 FROM school_group_members m WHERE m.group_id=g.id AND m.user_id=?) AS isMember,(g.created_by=?) AS isOwner,EXISTS(SELECT 1 FROM school_group_admins a WHERE a.group_id=g.id AND a.user_id=?) AS isAdmin FROM school_groups g JOIN users u ON u.id=g.created_by WHERE (g.class_id IS NULL AND (?=1 OR EXISTS(SELECT 1 FROM school_group_members gm WHERE gm.group_id=g.id AND gm.user_id=?))) OR (g.class_id IS NOT NULL AND (?=1 OR EXISTS(SELECT 1 FROM platform_class_members cm WHERE cm.class_id=g.class_id AND cm.user_id=?))) ORDER BY CASE WHEN g.title='کلاس 8/2' THEN 0 ELSE 1 END,g.id DESC").bind(me.id,me.id,me.id,isPlatformManager(me)?1:0,me.id,isPlatformManager(me)?1:0,me.id).all();return json({success:true,groups:q.results||[]});}
    if(path==="/api/platform/groups"&&method==="POST"){if(!staff)return json({success:false,message:"فقط معلم، مدیر یا سازنده می‌تواند گروه جدید بسازد."},403);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}const t=String(b.title||"").trim(),d=String(b.description||"").trim();if(t.length<2||t.length>100||d.length>500)return json({success:false,message:"نام گروه نامعتبر است."},400);const x=await env.DB.prepare("INSERT INTO school_groups(title,description,created_by) VALUES(?,?,?)").bind(t,d,me.id).run();await env.DB.prepare("INSERT INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(x.meta.last_row_id,me.id).run();return json({success:true,id:x.meta.last_row_id},201);}
    const gj=path.match(/^\/api\/platform\/groups\/(\d+)\/join$/);if(gj&&method==="POST"){const id=+gj[1],g=await gRole(id);if(!g)return json({success:false,message:"گروه پیدا نشد."},404);if(g.class_id&&!isPlatformManager(me)){const cm=await env.DB.prepare("SELECT 1 FROM platform_class_members WHERE class_id=? AND user_id=?").bind(g.class_id,me.id).first();if(!cm)return json({success:false,message:"فقط دانش‌آموزان همان کلاس می‌توانند وارد گروه شوند."},403);}const already=await env.DB.prepare("SELECT 1 FROM school_group_members WHERE group_id=? AND user_id=?").bind(id,me.id).first();if(!already&&+g.is_closed)return json({success:false,message:"گروه بسته است."},403);await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(id,me.id).run();return json({success:true});}
    const gp=path.match(/^\/api\/platform\/groups\/(\d+)\/messages$/);if(gp&&(method==="GET"||method==="POST")){const id=+gp[1],g=await gRole(id);if(!g)return json({success:false,message:"گروه پیدا نشد."},404);if(isPlatformManager(me)&&g.class_id)await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(id,me.id).run();const m=await env.DB.prepare("SELECT 1 FROM school_group_members WHERE group_id=? AND user_id=?").bind(id,me.id).first();if(!m)return json({success:false,message:"ابتدا عضو گروه شو."},403);if(method==="GET"){const q=await env.DB.prepare("SELECT m.id,m.body,m.media_data AS mediaData,m.media_name AS mediaName,m.media_type AS mediaType,m.created_at AS createdAt,u.full_name AS senderName,m.sender_id AS senderId FROM school_group_messages m JOIN users u ON u.id=m.sender_id WHERE m.group_id=? ORDER BY m.id DESC LIMIT 100").bind(id).all();return json({success:true,messages:(q.results||[]).reverse(),canManage:g.canManage,isOwner:g.isOwner,isAdmin:g.isAdmin,isClosed:!!g.is_closed,photoData:g.photo_data});}if(+g.is_closed)return json({success:false,message:"گروه بسته است."},403);let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}let f;try{f=media(b)}catch{return json({success:false,message:"فایل نامعتبر یا بیش از حد بزرگ است."},400)}const body=String(b.body||"").trim();if(!body&&!f.data)return json({success:false,message:"متن یا فایل لازم است."},400);if(body.length>4000)return json({success:false,message:"متن طولانی است."},400);const x=await env.DB.prepare("INSERT INTO school_group_messages(group_id,sender_id,body,media_data,media_name,media_type) VALUES(?,?,?,?,?,?)").bind(id,me.id,body,f.data,f.name,f.type).run();const recipients=await env.DB.prepare("SELECT user_id FROM school_group_members WHERE group_id=? AND user_id<>?").bind(id,me.id).all();if(recipients.results?.length)await env.DB.batch(recipients.results.map(row=>env.DB.prepare("INSERT INTO platform_notifications(user_id,title,body) VALUES(?,?,?)").bind(Number(row.user_id),"پیام جدید در گروه "+g.title,(body||"یک فایل جدید ارسال شد").slice(0,180))));return json({success:true,id:x.meta.last_row_id},201);}
    }
    if (path === "/api/platform/channels" && method === "GET") {
      const rows=await env.DB.prepare(`SELECT c.id,c.title,c.description,c.created_at AS createdAt,u.full_name AS ownerName,
        (SELECT COUNT(*) FROM school_channel_members m WHERE m.channel_id=c.id) AS memberCount,
        EXISTS(SELECT 1 FROM school_channel_members m WHERE m.channel_id=c.id AND m.user_id=?) AS isMember
        FROM school_channels c JOIN users u ON u.id=c.created_by ORDER BY c.id DESC`).bind(me.id).all();
      return json({success:true,channels:rows.results||[]});
    }
    if (path === "/api/platform/channels" && method === "POST") {
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const title=String(b.title||"").trim(),description=String(b.description||"").trim();
      if(title.length<2||title.length>100||description.length>500)return json({success:false,message:"نام یا توضیحات کانال معتبر نیست."},400);
      const saved=await env.DB.prepare("INSERT INTO school_channels(title,description,created_by) VALUES(?,?,?)").bind(title,description,me.id).run();
      await env.DB.prepare("INSERT INTO school_channel_members(channel_id,user_id) VALUES(?,?)").bind(saved.meta.last_row_id,me.id).run();
      return json({success:true,id:saved.meta.last_row_id,message:"کانال ساخته شد."},201);
    }
    const channelJoin=path.match(/^\/api\/platform\/channels\/(\d+)\/join$/);
    if(channelJoin&&method==="POST"){
      const channelId=Number(channelJoin[1]),exists=await env.DB.prepare("SELECT id FROM school_channels WHERE id=?").bind(channelId).first();
      if(!exists)return json({success:false,message:"کانال پیدا نشد."},404);
      await env.DB.prepare("INSERT OR IGNORE INTO school_channel_members(channel_id,user_id) VALUES(?,?)").bind(channelId,me.id).run();
      return json({success:true,message:"عضویت در کانال انجام شد."});
    }
    const channelPosts=path.match(/^\/api\/platform\/channels\/(\d+)\/posts$/);
    if(channelPosts&&(method==="GET"||method==="POST")){
      const channelId=Number(channelPosts[1]),member=await env.DB.prepare("SELECT 1 FROM school_channel_members WHERE channel_id=? AND user_id=?").bind(channelId,me.id).first();
      if(!member)return json({success:false,message:"برای مشاهده یا انتشار باید عضو کانال باشی."},403);
      if(method==="GET"){
        const rows=await env.DB.prepare("SELECT p.id,p.body,p.created_at AS createdAt,u.full_name AS senderName,p.sender_id AS senderId FROM school_channel_posts p JOIN users u ON u.id=p.sender_id WHERE p.channel_id=? ORDER BY p.id DESC LIMIT 100").bind(channelId).all();
        return json({success:true,posts:(rows.results||[]).reverse()});
      }
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const body=String(b.body||"").trim();if(!body||body.length>4000)return json({success:false,message:"متن پیام معتبر نیست."},400);
      const saved=await env.DB.prepare("INSERT INTO school_channel_posts(channel_id,sender_id,body) VALUES(?,?,?)").bind(channelId,me.id,body).run();
      const recipients=await env.DB.prepare("SELECT user_id FROM school_channel_members WHERE channel_id=? AND user_id<>?").bind(channelId,me.id).all();
      if(recipients.results?.length)await env.DB.batch(recipients.results.map(row=>env.DB.prepare("INSERT INTO platform_notifications(user_id,title,body) VALUES(?,?,?)").bind(Number(row.user_id),"پست جدید در کانال",body.slice(0,180))));
      return json({success:true,id:saved.meta.last_row_id,message:"پیام کانال منتشر شد."},201);
    }

    const groupMessages=path.match(/^\/api\/platform\/groups\/(\d+)\/messages$/);
    if(groupMessages&&(method==="GET"||method==="POST")){
      const groupId=Number(groupMessages[1]),member=await env.DB.prepare("SELECT 1 AS ok FROM school_group_members WHERE group_id=? AND user_id=?").bind(groupId,me.id).first();
      if(!member)return json({success:false,message:"ابتدا باید عضو این گروه باشی."},403);
      if(method==="GET"){
        const rows=await env.DB.prepare(`SELECT m.id,m.body,m.created_at AS createdAt,u.full_name AS senderName,m.sender_id AS senderId FROM school_group_messages m JOIN users u ON u.id=m.sender_id WHERE m.group_id=? ORDER BY m.id DESC LIMIT 100`).bind(groupId).all();
        return json({success:true,messages:(rows.results||[]).reverse()});
      }
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const body=String(b.body||"").trim();if(!body||body.length>4000)return json({success:false,message:"متن پیام معتبر نیست."},400);
      const saved=await env.DB.prepare("INSERT INTO school_group_messages(group_id,sender_id,body) VALUES(?,?,?)").bind(groupId,me.id,body).run();
      const group=await env.DB.prepare("SELECT title FROM school_groups WHERE id=?").bind(groupId).first();
      const recipients=await env.DB.prepare("SELECT user_id FROM school_group_members WHERE group_id=? AND user_id<>?").bind(groupId,me.id).all();
      if(recipients.results?.length)await env.DB.batch(recipients.results.map(row=>env.DB.prepare("INSERT INTO platform_notifications(user_id,title,body) VALUES(?,?,?)").bind(Number(row.user_id),"پیام جدید در گروه "+(group?.title||""),body.slice(0,180))));
      return json({success:true,id:saved.meta.last_row_id,message:"پیام گروه ارسال شد."},201);
    }
    const groupJoin=path.match(/^\/api\/platform\/groups\/(\d+)\/join$/);
    if(groupJoin&&method==="POST"){
      const groupId=Number(groupJoin[1]),exists=await env.DB.prepare("SELECT id FROM school_groups WHERE id=?").bind(groupId).first();
      if(!exists)return json({success:false,message:"گروه پیدا نشد."},404);
      await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(groupId,me.id).run();
      return json({success:true,message:"عضویت در گروه انجام شد."});
    }

    if (method === "GET" && path === "/api/platform/groups") {
      let group=await env.DB.prepare("SELECT id FROM school_groups WHERE title='کلاس 8/2' ORDER BY id LIMIT 1").first();
      if(!group){const owner=await env.DB.prepare("SELECT id FROM users WHERE role='owner' ORDER BY id LIMIT 1").first();const ownerId=Number(owner?.id||me.id);const ins=await env.DB.prepare("INSERT INTO school_groups(title,description,created_by) VALUES(?,?,?)").bind("کلاس 8/2","گروه گفت‌وگو و هماهنگی کلاس هشتم / ۲",ownerId).run();group={id:ins.meta.last_row_id};await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(group.id,ownerId).run();}
      if(group)await env.DB.prepare("INSERT OR IGNORE INTO school_group_members(group_id,user_id) SELECT id,created_by FROM school_groups WHERE id=?").bind(group.id).run();
      const rows=await env.DB.prepare("SELECT g.id,g.title,g.description,u.full_name AS ownerName,(SELECT COUNT(*) FROM school_group_members gm WHERE gm.group_id=g.id) AS memberCount,EXISTS(SELECT 1 FROM school_group_members m WHERE m.group_id=g.id AND m.user_id=?) AS isMember FROM school_groups g JOIN users u ON u.id=g.created_by ORDER BY CASE WHEN g.title='کلاس 8/2' THEN 0 ELSE 1 END,g.id DESC").bind(me.id).all();
      return json({success:true,groups:rows.results||[]});
    }


    const groupMembersRoute=path.match(/^\/api\/platform\/groups\/(\d+)\/members$/);
    if(groupMembersRoute&&method==="GET"){
      const gid=Number(groupMembersRoute[1]),member=await env.DB.prepare("SELECT 1 FROM school_group_members WHERE group_id=? AND user_id=?").bind(gid,me.id).first();
      if(!member)return json({success:false,message:"ابتدا عضو گروه شو."},403);
      const rows=await env.DB.prepare("SELECT u.id,u.full_name AS fullName,u.username,u.role,EXISTS(SELECT 1 FROM school_group_admins a WHERE a.group_id=? AND a.user_id=u.id) AS isAdmin FROM school_group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY u.full_name").bind(gid,gid).all();
      return json({success:true,members:rows.results||[]});
    }
    const groupLeaveRoute=path.match(/^\/api\/platform\/groups\/(\d+)\/leave$/);
    if(groupLeaveRoute&&method==="POST"){
      const gid=Number(groupLeaveRoute[1]),g=await env.DB.prepare("SELECT created_by FROM school_groups WHERE id=?").bind(gid).first();
      if(!g)return json({success:false,message:"گروه پیدا نشد."},404);
      if(Number(g.created_by)===Number(me.id))return json({success:false,message:"سازنده گروه نمی‌تواند از گروه خارج شود."},400);
      await env.DB.prepare("DELETE FROM school_group_members WHERE group_id=? AND user_id=?").bind(gid,me.id).run();
      return json({success:true,message:"از گروه خارج شدی."});
    }

    if (method === "POST" && path === "/api/platform/groups") {
      let b;try{b=await request.json()}catch{return json({success:false,message:"درخواست نامعتبر است."},400)}
      const title=String(b.title||"").trim(),description=String(b.description||"").trim();
      if(title.length<2||title.length>100||description.length>500)return json({success:false,message:"نام گروه معتبر نیست."},400);
      const saved=await env.DB.prepare("INSERT INTO school_groups(title,description,created_by) VALUES(?,?,?)").bind(title,description,me.id).run();
      await env.DB.prepare("INSERT INTO school_group_members(group_id,user_id) VALUES(?,?)").bind(saved.meta.last_row_id,me.id).run();
      return json({success:true,id:saved.meta.last_row_id,message:"گروه ساخته شد."},201);
    }

    return json({success:false,message:"بخش موردنظر پیوند پیدا نشد."},404);
  }

  return json({
    success: false,
    message: "مسیر موردنظر پیدا نشد."
  }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env);
      } catch (error) {
        console.error("PAYVAND API ERROR:", error);
        const detail=String(error?.message||"").toLowerCase();
        const route = (request.method + "_" + url.pathname.replace(/^\/api\//, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")).toUpperCase().slice(0, 42);
        const errorType = String(error?.name || "ERROR").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 18);
        let reason="UNCLASSIFIED";
        if(detail.includes("conversation_insert_not_visible"))reason="CONVERSATION_INSERT_NOT_VISIBLE";
        else if(detail.includes("no such table"))reason="TABLE_MISSING";
        else if(detail.includes("no such column"))reason="COLUMN_MISSING";
        else if(detail.includes("unique"))reason="DUPLICATE_CONSTRAINT";
        else if(detail.includes("constraint"))reason="DATA_CONSTRAINT";
        else if(detail.includes("database")||detail.includes("d1"))reason="DATABASE_FAILURE";
        else if(detail.includes("not authorized")||detail.includes("permission"))reason="PERMISSION_FAILURE";
        const detailCode=String(error?.message||"").replace(/[^a-zA-Z0-9_ .:-]/g,"").replace(/\\s+/g,"_").toUpperCase().slice(0,65);
        const diagnostic=("API_"+route+"_"+reason+"_"+errorType+"_"+detailCode).slice(0,150);
        return json({
          success: false,
          message: "خطای داخلی سرور رخ داد.",
          diagnostic
        }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
