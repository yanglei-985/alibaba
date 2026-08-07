PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'editor', 'viewer')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  stage TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  use_case TEXT NOT NULL,
  verified_at TEXT,
  source_meta_json TEXT CHECK (source_meta_json IS NULL OR json_valid(source_meta_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS learning_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  source_title TEXT NOT NULL,
  source_url TEXT,
  stage TEXT NOT NULL CHECK (stage IN (
    'overview',
    'preparation',
    'account-and-membership',
    'product-and-operations',
    'acquisition',
    'conversion',
    'fulfillment-and-compliance',
    'internationalization',
    'ai'
  )),
  raw_markdown TEXT NOT NULL,
  json_payload TEXT CHECK (json_payload IS NULL OR json_valid(json_payload)),
  yaml_payload TEXT,
  mckinsey_brief_json TEXT CHECK (mckinsey_brief_json IS NULL OR json_valid(mckinsey_brief_json)),
  domain_advantages_json TEXT CHECK (domain_advantages_json IS NULL OR json_valid(domain_advantages_json)),
  reflection_md TEXT,
  ai_guidance_md TEXT,
  prompt_version TEXT,
  share_status TEXT NOT NULL DEFAULT 'private' CHECK (share_status IN ('private', 'sanitized', 'published')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS record_versions (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  version_note TEXT NOT NULL,
  snapshot_json TEXT NOT NULL CHECK (json_valid(snapshot_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (record_id) REFERENCES learning_records(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS prompt_experiments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  stage TEXT,
  base_prompt TEXT NOT NULL,
  candidate_prompt TEXT NOT NULL,
  metric_json TEXT CHECK (metric_json IS NULL OR json_valid(metric_json)),
  feedback_md TEXT,
  gepa_trace_json TEXT CHECK (gepa_trace_json IS NULL OR json_valid(gepa_trace_json)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'tested', 'promoted', 'archived')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS system_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  event_type TEXT NOT NULL,
  event_json TEXT CHECK (event_json IS NULL OR json_valid(event_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_learning_records_user_stage ON learning_records(user_id, stage, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_records_share_status ON learning_records(share_status);
CREATE INDEX IF NOT EXISTS idx_prompt_experiments_user_status ON prompt_experiments(user_id, status, created_at DESC);

INSERT OR REPLACE INTO resources (id, stage, type, title, url, use_case, verified_at, source_meta_json) VALUES
('portal', 'overview', '官方基地', '阿里巴巴线上自助学习基地', 'https://peixun.alibaba.com/', '查看最新动态、市场机会、新手必学、商品与商机、转化成交、履约合规、国际化运营等总入口', '2026-08-07', '{"origin":"alibaba-training","priority":1}'),
('starter-handbook', 'preparation', '语雀文档', '新手商家成长宝典', 'https://peixun-alibaba.yuque.com/pt97wp/ikibpk', '建立从入场到成长的基础认知，适合作为第一份系统材料', '2026-08-07', '{"origin":"yuque","priority":2}'),
('operations-wiki', 'product-and-operations', '语雀文档', '商家运营成长语雀', 'https://www.yuque.com/zhangyiliang-aqgsd/know', '需要查具体运营问题时作为知识库入口', '2026-08-07', '{"origin":"yuque","priority":3}'),
('launch-events', 'product-and-operations', '语雀文档', '全网发布会（近期升级）', 'https://peixun-alibaba.yuque.com/pt97wp/kxivq8', '跟进平台产品、规则和运营方向的更新', '2026-08-07', '{"origin":"yuque","priority":4}'),
('ai-assistant-docs', 'ai', '语雀文档', 'AI 生意助手', 'https://www.yuque.com/jixue-bpssi/wofnz4', '学习 AI 生意助手的入口、能力和使用方式', '2026-08-07', '{"origin":"yuque","priority":5}'),
('export-pass', 'account-and-membership', '会员手册', '出口通', 'https://www.yuque.com/youyang-xo5vz/mygc51', '开通或评估“出口通”前，先了解服务内容与适用边界', '2026-08-07', '{"origin":"yuque","priority":6}'),
('gold-supplier', 'account-and-membership', '会员手册', '金品诚企', 'https://www.yuque.com/crystal-gu7dh/dbafwm', '评估金品诚企前，整理权益、门槛和待确认问题', '2026-08-07', '{"origin":"yuque","priority":7}'),
('course-starter', 'preparation', '直播视频', '新商家入门必修课', 'https://peixun.alibaba.com/series/detail_CSY19YYD.htm', '适合刚开始操作平台的商家，边看边完成首轮设置', '2026-08-07', '{"origin":"alibaba-training","priority":8}'),
('course-data', 'acquisition', '直播视频', '数据参谋系列课', 'https://peixun.alibaba.com/series/detail_CS000YJTU.htm', '建立曝光、点击、询盘等指标的观察习惯', '2026-08-07', '{"origin":"alibaba-training","priority":9}'),
('course-ai', 'ai', '直播视频', 'AI 生意助手指南', 'https://peixun.alibaba.com/series/detail_CS0012RU2.htm', '把 AI 能力放进选品、发布、分析和跟进流程', '2026-08-07', '{"origin":"alibaba-training","priority":10}'),
('course-promotion', 'acquisition', '直播视频', '全站推新建与优化', 'https://peixun.alibaba.com/series/detail_CS0012MFL.htm', '学习推广计划的建立、检查和优化入口', '2026-08-07', '{"origin":"alibaba-training","priority":11}'),
('course-conversion', 'conversion', '直播视频', '成交转化系列课程', 'https://peixun.alibaba.com/series/detail_CS00133EP.htm', '优化询盘响应、报价跟进和成交前的关键动作', '2026-08-07', '{"origin":"alibaba-training","priority":12}'),
('accio-agenthub', 'ai', 'Agent 平台', 'Accio Work AgentHub', 'https://agenthub.accio-ai.com/search?q=&sort=newest&page=0&starredOnly=false&type=AGENT', '搜索可复用的智能体，优先选择能减少重复劳动且可人工复核的流程', '2026-08-07', '{"origin":"accio","priority":13}');
