PRAGMA foreign_keys = ON;

INSERT OR REPLACE INTO resources (
  id,
  stage,
  type,
  title,
  url,
  use_case,
  verified_at,
  source_meta_json
) VALUES (
  'awb-checklist',
  'ai',
  '使用指南',
  'AWB 新手上手清单',
  'https://awb-checklist.site.accio.ai/',
  '按真实业务场景查找推荐智能体、示例 prompt 和运行效果，快速上手 Accio Work × Agent Hub。',
  '2026-08-28',
  '{"origin":"accio","priority":14}'
);
