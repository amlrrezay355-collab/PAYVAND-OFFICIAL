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
      u.role,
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
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'direct',
      title TEXT,
      direct_key TEXT UNIQUE,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS conversation_members (
      conversation_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (conversation_id, user_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation
      ON chat_messages(conversation_id, id)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_conversation_members_user
      ON conversation_members(user_id, conversation_id)`)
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

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/crypto-check") {
    const results = {};
    try {
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode("payvand-check"));
      results.digest = "OK";
    } catch (error) {
      results.digest = error?.name || "ERROR";
    }
    try {
      const hmacKey = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode("payvand-check"),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      );
      await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode("test"));
      results.hmac = "OK";
    } catch (error) {
      results.hmac = error?.name || "ERROR";
    }
    try {
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode("payvand-check"),
        { name: "PBKDF2" },
        false,
        ["deriveBits"]
      );
      results.pbkdf2Import = "OK";
      try {
        await crypto.subtle.deriveBits(
          { name: "PBKDF2", salt: new Uint8Array(16), iterations: 100000, hash: "SHA-256" },
          key,
          256
        );
        results.pbkdf2DeriveBits310k = "OK";
      } catch (error) {
        results.pbkdf2DeriveBits310k = error?.name || "ERROR";
      }
    } catch (error) {
      results.pbkdf2Import = error?.name || "ERROR";
    }
    try {
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode("payvand-check"),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
      );
      const derived = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: new Uint8Array(16), iterations: 100000, hash: "SHA-256" },
        key,
        { name: "HMAC", hash: "SHA-256", length: 256 },
        true,
        ["sign"]
      );
      await crypto.subtle.exportKey("raw", derived);
      results.pbkdf2DeriveKey310k = "OK";
    } catch (error) {
      results.pbkdf2DeriveKey310k = error?.name || "ERROR";
    }
    return json({ success: true, checks: results });
  }

  if (method === "GET" && path === "/api/health") {
    return json({
      success: true,
      app: "PAYVAND",
      server: "active"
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
      const result = await env.DB.prepare(`
        INSERT INTO users (
          full_name,
          username,
          phone,
          password_hash,
          role,
          is_active
        )
        VALUES (?, ?, ?, ?, 'student', 1)
      `)
        .bind(
          fullName,
          username,
          phone,
          `${passwordData.salt}:${passwordData.hash}`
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
        role: user.role,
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

    return json({
      success: true,
      user: {
        id: user.id,
        fullName: user.full_name,
        username: user.username,
        role: user.role,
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



  // PROFILE: read own profile
  if (method === "GET" && path === "/api/profile") {
    const me = await getUser(request, env);
    if (!me) return json({success:false,message:"ابتدا وارد حساب شو."},401);
    await ensureProfileTables(env);
    const profile = await env.DB.prepare(`
      SELECT id,full_name AS fullName,username,role,bio,avatar_data AS avatarData,created_at AS createdAt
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
        UPDATE users SET full_name=?,username=?,bio=?,avatar_data=?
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
      SELECT c.id, c.type, c.title, c.created_at AS createdAt,
        (SELECT u.full_name FROM conversation_members cm
          JOIN users u ON u.id = cm.user_id
          WHERE cm.conversation_id=c.id AND cm.user_id<>? LIMIT 1) AS otherName,
        (SELECT u.username FROM conversation_members cm
          JOIN users u ON u.id = cm.user_id
          WHERE cm.conversation_id=c.id AND cm.user_id<>? LIMIT 1) AS otherUsername,
        (SELECT m.body FROM chat_messages m WHERE m.conversation_id=c.id
          ORDER BY m.id DESC LIMIT 1) AS lastMessage,
        (SELECT m.created_at FROM chat_messages m WHERE m.conversation_id=c.id
          ORDER BY m.id DESC LIMIT 1) AS lastAt
      FROM conversations c
      JOIN conversation_members mine ON mine.conversation_id=c.id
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
    const directKey=[me.id,other.id].sort((a,b)=>a-b).join(":");
    let conv=await env.DB.prepare("SELECT id FROM conversations WHERE direct_key=?").bind(directKey).first();
    if (!conv) {
      const created=await env.DB.prepare("INSERT OR IGNORE INTO conversations(type,direct_key,created_by) VALUES('direct',?,?)").bind(directKey,me.id).run();
      conv=await env.DB.prepare("SELECT id FROM conversations WHERE direct_key=?").bind(directKey).first();
      if (conv) {
        await env.DB.batch([
          env.DB.prepare("INSERT OR IGNORE INTO conversation_members(conversation_id,user_id) VALUES(?,?)").bind(conv.id,me.id),
          env.DB.prepare("INSERT OR IGNORE INTO conversation_members(conversation_id,user_id) VALUES(?,?)").bind(conv.id,other.id)
        ]);
      }
    }
    return json({success:true,conversationId:conv.id,other:{fullName:other.fullName,username:other.username}});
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
      SELECT m.id,m.body,m.created_at AS createdAt,m.sender_id AS senderId,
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
      "SELECT id,conversation_id AS conversationId,sender_id AS senderId FROM chat_messages WHERE id=?"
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
      await env.DB.prepare("UPDATE chat_messages SET body=? WHERE id=? AND sender_id=?").bind(message,messageId,me.id).run();
      return json({success:true,message:"پیام ویرایش شد."});
    }
    await env.DB.prepare("DELETE FROM chat_messages WHERE id=? AND sender_id=?").bind(messageId,me.id).run();
    return json({success:true,message:"پیام حذف شد."});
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

        return json({
          success: false,
          message: "خطای داخلی سرور رخ داد."
        }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
