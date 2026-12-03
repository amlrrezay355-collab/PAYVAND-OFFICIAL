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
      { name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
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
          { name: "PBKDF2", salt: new Uint8Array(16), iterations: 310000, hash: "SHA-256" },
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
        { name: "PBKDF2", salt: new Uint8Array(16), iterations: 310000, hash: "SHA-256" },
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
