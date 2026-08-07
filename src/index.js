const SESSION_COOKIE = 'alibaba_learning_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;
const MAX_BODY_BYTES = 120_000;
const PASSWORD_ITERATIONS = 40_000;

const STAGES = [
  { id: 'overview', label: '看懂全貌', question: '我到底在做哪门生意？' },
  { id: 'preparation', label: '准备入场', question: '产品、客户、交付能不能讲清楚？' },
  { id: 'account-and-membership', label: '账号与会员', question: '平台权益是否匹配当前目标？' },
  { id: 'product-and-operations', label: '商品与运营', question: '商品信息能不能被买家理解并信任？' },
  { id: 'acquisition', label: '获客与数据', question: '曝光、点击、询盘的瓶颈在哪里？' },
  { id: 'conversion', label: '转化成交', question: '询盘到报价再到成交的阻塞点是什么？' },
  { id: 'fulfillment-and-compliance', label: '履约合规', question: '订单能否安全、准时、合规交付？' },
  { id: 'internationalization', label: '国际化运营', question: '不同国家市场的打法差异是什么？' },
  { id: 'ai', label: 'AI 提效', question: '哪个重复动作值得先交给 Agent？' },
];

const EDITABLE_USERNAME = 'yanglei';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }
    return env.ASSETS.fetch(request);
  },
};

async function handleApi(request, env, url) {
  try {
    if (!env.DB) return problem(500, 'missing_binding', 'D1 binding DB is not configured.');

    if (request.method === 'GET' && url.pathname === '/api/health') {
      const users = await env.DB.prepare('SELECT COUNT(*) AS count FROM users').first();
      return ok({ ok: true, users: users?.count ?? 0, stages: STAGES.length });
    }

    if (request.method === 'POST' && url.pathname === '/api/bootstrap-admin') {
      return bootstrapAdmin(request, env);
    }

    if (request.method === 'POST' && url.pathname === '/api/login') {
      return login(request, env);
    }

    const auth = await authenticate(request, env);
    if (!auth.user) return problem(401, 'unauthorized', '请先登录。');
    const canEditRecords = canEditContent(auth.user);

    if (request.method === 'POST' && url.pathname === '/api/logout') {
      await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(auth.sessionId).run();
      return ok({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie(request) } });
    }

    if (request.method === 'GET' && url.pathname === '/api/session') {
      return ok({ user: publicUser(auth.user), stages: STAGES });
    }

    if (request.method === 'GET' && url.pathname === '/api/resources') {
      const result = await env.DB.prepare(
        'SELECT id, stage, type, title, url, use_case AS useCase, verified_at AS verifiedAt, source_meta_json AS sourceMetaJson FROM resources ORDER BY json_extract(source_meta_json, "$.priority"), title'
      ).all();
      return ok({ resources: result.results ?? [], stages: STAGES });
    }

    if (request.method === 'GET' && url.pathname === '/api/records') {
      if (!canEditRecords) return problem(403, 'forbidden', '游客账号仅可查看资料。');
      const stage = url.searchParams.get('stage');
      const sql = stage
        ? 'SELECT * FROM learning_records WHERE user_id = ? AND stage = ? ORDER BY created_at DESC LIMIT 100'
        : 'SELECT * FROM learning_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 100';
      const statement = stage ? env.DB.prepare(sql).bind(auth.user.id, stage) : env.DB.prepare(sql).bind(auth.user.id);
      const result = await statement.all();
      return ok({ records: (result.results ?? []).map(recordToApi) });
    }

    if (request.method === 'POST' && url.pathname === '/api/records') {
      if (!canEditRecords) return problem(403, 'forbidden', '游客账号仅可查看资料。');
      return createRecord(request, env, auth.user);
    }

    if (request.method === 'GET' && url.pathname === '/api/export') {
      if (!canEditRecords) return problem(403, 'forbidden', '游客账号仅可查看资料。');
      const result = await env.DB.prepare(
        'SELECT * FROM learning_records WHERE user_id = ? ORDER BY created_at DESC'
      ).bind(auth.user.id).all();
      return ok({
        exportedAt: new Date().toISOString(),
        owner: publicUser(auth.user),
        records: (result.results ?? []).map(recordToApi),
      });
    }

    return problem(404, 'not_found', '接口不存在。');
  } catch (error) {
    return problem(500, 'internal_error', error.message || '服务器错误。');
  }
}

async function bootstrapAdmin(request, env) {
  const payload = await readJson(request);
  const count = await env.DB.prepare('SELECT COUNT(*) AS count FROM users').first();
  if ((count?.count ?? 0) > 0) return problem(409, 'already_bootstrapped', '管理员账号已存在。');
  const expectedBootstrapToken = String(env.ADMIN_BOOTSTRAP_TOKEN || '').trim();
  if (!expectedBootstrapToken) return problem(500, 'missing_bootstrap_token', '缺少 ADMIN_BOOTSTRAP_TOKEN。');
  if (!safeEqual(payload.bootstrapToken || '', expectedBootstrapToken)) {
    return problem(403, 'bad_bootstrap_token', '初始化口令不正确。');
  }

  const username = normalizeUsername(payload.username);
  const password = String(payload.password || '');
  const displayName = String(payload.displayName || username).trim().slice(0, 60);
  if (!username) return problem(400, 'bad_username', '账号只能包含字母、数字、点、横线和下划线。');
  if (password.length < 10) return problem(400, 'weak_password', '密码至少 10 位。');

  const salt = randomToken(16);
  const passwordHash = await hashPassword(username, password, salt);
  const userId = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO users (id, username, display_name, password_hash, password_salt, role) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(userId, username, displayName, passwordHash, salt, 'owner').run();
  await logEvent(env, userId, 'bootstrap_admin', { username });
  return ok({ user: { id: userId, username, displayName, role: 'owner' } });
}

async function login(request, env) {
  const payload = await readJson(request);
  const username = normalizeUsername(payload.username);
  const password = String(payload.password || '');
  const user = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  if (!user) return problem(401, 'bad_credentials', '账号或密码不正确。');

  const passwordHash = await hashPassword(username, password, user.password_salt);
  if (!safeEqual(passwordHash, user.password_hash)) {
    return problem(401, 'bad_credentials', '账号或密码不正确。');
  }

  const sessionId = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(sessionId, user.id, expiresAt).run();
  await env.DB.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').bind(new Date().toISOString(), new Date().toISOString(), user.id).run();
  await logEvent(env, user.id, 'login', { username });
  const cookieValue = `${sessionId}.${await sign(sessionId, env)}`;
  return ok({ user: publicUser(user) }, { headers: { 'Set-Cookie': sessionCookie(request, cookieValue) } });
}

async function createRecord(request, env, user) {
  const payload = await readJson(request);
  const sourceTitle = requiredText(payload.sourceTitle, 160, 'sourceTitle');
  const stage = String(payload.stage || '');
  if (!STAGES.some(item => item.id === stage)) return problem(400, 'bad_stage', '学习阶段不正确。');
  const rawMarkdown = requiredText(payload.rawMarkdown, 60_000, 'rawMarkdown');
  const sourceUrl = optionalText(payload.sourceUrl, 600);
  const yamlPayload = optionalText(payload.yamlPayload, 20_000);
  const reflectionMd = optionalText(payload.reflectionMd, 30_000);
  const aiGuidanceMd = optionalText(payload.aiGuidanceMd, 30_000);
  const promptVersion = optionalText(payload.promptVersion, 80);
  const shareStatus = ['private', 'sanitized', 'published'].includes(payload.shareStatus) ? payload.shareStatus : 'private';

  const jsonPayload = normalizeJsonText(payload.jsonPayload, 'jsonPayload');
  const mckinseyBriefJson = normalizeJsonText(payload.mckinseyBriefJson, 'mckinseyBriefJson');
  const domainAdvantagesJson = normalizeJsonText(payload.domainAdvantagesJson, 'domainAdvantagesJson');
  if (jsonPayload.error) return jsonPayload.error;
  if (mckinseyBriefJson.error) return mckinseyBriefJson.error;
  if (domainAdvantagesJson.error) return domainAdvantagesJson.error;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO learning_records (
      id, user_id, source_title, source_url, stage, raw_markdown, json_payload, yaml_payload,
      mckinsey_brief_json, domain_advantages_json, reflection_md, ai_guidance_md,
      prompt_version, share_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    user.id,
    sourceTitle,
    sourceUrl,
    stage,
    rawMarkdown,
    jsonPayload.value,
    yamlPayload,
    mckinseyBriefJson.value,
    domainAdvantagesJson.value,
    reflectionMd,
    aiGuidanceMd,
    promptVersion,
    shareStatus,
    now,
    now,
  ).run();

  const record = await env.DB.prepare('SELECT * FROM learning_records WHERE id = ?').bind(id).first();
  await logEvent(env, user.id, 'create_record', { recordId: id, stage, sourceTitle });
  return ok({ record: recordToApi(record) }, { status: 201 });
}

async function authenticate(request, env) {
  const cookie = parseCookie(request.headers.get('Cookie') || '')[SESSION_COOKIE];
  if (!cookie) return {};
  const [sessionId, signature] = cookie.split('.');
  if (!sessionId || !signature) return {};
  const expected = await sign(sessionId, env);
  if (!safeEqual(signature, expected)) return {};

  const row = await env.DB.prepare(
    `SELECT sessions.id AS session_id, users.*
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.id = ? AND sessions.expires_at > ?`
  ).bind(sessionId, new Date().toISOString()).first();
  if (!row) return {};
  return { sessionId: row.session_id, user: row };
}

async function readJson(request) {
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > MAX_BODY_BYTES) throw new Error('请求内容过大。');
  return request.json();
}

function recordToApi(record) {
  return {
    id: record.id,
    sourceTitle: record.source_title,
    sourceUrl: record.source_url,
    stage: record.stage,
    rawMarkdown: record.raw_markdown,
    jsonPayload: parseMaybeJson(record.json_payload),
    yamlPayload: record.yaml_payload,
    mckinseyBrief: parseMaybeJson(record.mckinsey_brief_json),
    domainAdvantages: parseMaybeJson(record.domain_advantages_json),
    reflectionMd: record.reflection_md,
    aiGuidanceMd: record.ai_guidance_md,
    promptVersion: record.prompt_version,
    shareStatus: record.share_status,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

function parseMaybeJson(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function normalizeJsonText(value, fieldName) {
  const text = optionalText(value, 30_000);
  if (!text) return { value: null };
  try {
    return { value: JSON.stringify(JSON.parse(text)) };
  } catch {
    return { error: problem(400, 'bad_json', `${fieldName} 不是有效 JSON。`) };
  }
}

function requiredText(value, maxLength, fieldName) {
  const text = String(value || '').trim();
  if (!text) throw new Error(`${fieldName} 不能为空。`);
  if (text.length > maxLength) throw new Error(`${fieldName} 超过长度限制。`);
  return text;
}

function optionalText(value, maxLength) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (text.length > maxLength) throw new Error('字段超过长度限制。');
  return text;
}

function normalizeUsername(value) {
  const username = String(value || '').trim().toLowerCase();
  return /^[a-z0-9._-]{3,40}$/.test(username) ? username : '';
}

function canEditContent(user) {
  return String(user?.username || '') === EDITABLE_USERNAME;
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
    canEditRecords: canEditContent(user),
  };
}

async function logEvent(env, userId, eventType, event) {
  await env.DB.prepare('INSERT INTO system_events (id, user_id, event_type, event_json) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), userId || null, eventType, JSON.stringify(event || {}))
    .run();
}

function ok(payload, init = {}) {
  return json(payload, { status: init.status || 200, headers: init.headers });
}

function problem(status, code, message) {
  return json({ error: { code, message } }, { status });
}

function json(payload, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(payload), { status: init.status || 200, headers });
}

function parseCookie(cookieHeader) {
  return Object.fromEntries(cookieHeader.split(';').map(part => {
    const index = part.indexOf('=');
    if (index === -1) return ['', ''];
    return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
  }).filter(([key]) => key));
}

function sessionCookie(request, value) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
}

function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

function randomToken(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

async function hashPassword(username, password, salt) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: encoder.encode(`${username}:${salt}`),
    iterations: PASSWORD_ITERATIONS,
    hash: 'SHA-256',
  }, key, 256);
  return base64url(new Uint8Array(bits));
}

async function sign(value, env) {
  const sessionSecret = String(env.SESSION_SECRET || '').trim();
  if (!sessionSecret) throw new Error('缺少 SESSION_SECRET。');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(sessionSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return base64url(new Uint8Array(signature));
}

function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function safeEqual(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  let result = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    result |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return result === 0;
}
