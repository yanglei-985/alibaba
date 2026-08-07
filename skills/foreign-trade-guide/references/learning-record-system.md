# 学习记录系统参考

用这份参考把用户新增的 MD 学习笔记整理成可写入 D1 的学习记录。输出要适合复盘，也要适合未来脱敏分享。

## 记录字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| sourceTitle | text | 学习资料、课程或笔记标题 |
| sourceUrl | text | 原始链接，可为空 |
| stage | enum | overview / preparation / account-and-membership / product-and-operations / acquisition / conversion / fulfillment-and-compliance / internationalization / ai |
| rawMarkdown | markdown | 用户原始 MD，不擅自改写事实 |
| jsonPayload | JSON text | 问题、证据、洞察、动作、指标 |
| yamlPayload | YAML text | 人类易编辑的标签、假设、复盘节奏 |
| mckinseyBriefJson | JSON text | Situation / Complication / Key question / Recommendation |
| domainAdvantagesJson | JSON text | 不同领域优势回流 |
| aiGuidanceMd | markdown | AI 回流叙述 |
| reflectionMd | markdown | 执行后复盘 |
| promptVersion | text | 使用的 prompt 版本 |
| shareStatus | enum | private / sanitized / published |

## 麦肯锡式整理步骤

1. 写清本次学习解决的经营问题。
2. 用 MECE 方式拆成市场、产品、平台、数据、转化、履约、AI 和分享分支。
3. 标注初始假设：用户现在最可能卡在哪里。
4. 抽取证据：只写资料或用户明确提供的信息。
5. 归纳洞察：区分“事实”“推断”“待核实”。
6. 生成 3 个以内行动：每个行动要有产出物和指标。
7. 写复盘问题：为下一轮学习或执行收集信息。

## JSON 输出模板

```json
{
  "problem": "",
  "stage": "",
  "hypothesis": [],
  "evidence": [
    {
      "source": "",
      "fact": "",
      "confidence": "high|medium|low"
    }
  ],
  "findings": [],
  "actions": [
    {
      "task": "",
      "output": "",
      "metric": "",
      "due": ""
    }
  ],
  "risks": [],
  "review_questions": []
}
```

## YAML 输出模板

```yaml
stage:
source:
tags: []
hypothesis:
next_review:
  cadence:
  question:
privacy:
  share_status: private
  redact:
    - customer
    - price
    - order
    - account
```

## 回流叙述结构

按以下 6 个方向展开，每个方向 1-3 句即可：

- 外贸经营：影响产品、市场、报价、交付或利润的点。
- 平台运营：影响商品发布、关键词、数据参谋、推广或活动的点。
- 转化成交：影响询盘回复、报价模板、样品、跟进或信任建立的点。
- 合规风控：需要核实的认证、知识产权、报关、税务、合同或平台规则。
- AI Agent：哪些动作适合交给 AI，哪些必须人工复核。
- 内容分享：哪些内容可脱敏分享，哪些必须保持私密。
