# GEPA 式提示词优化参考

这里的 GEPA 指 Genetic-Pareto prompt evolution：用真实输出轨迹和自然语言反思来改进提示词，并用多个指标保留更优版本。

## 什么时候使用

- 用户说 AI 整理不完整、太泛、没抓住重点。
- 学习记录字段经常缺失。
- JSON/YAML 不稳定。
- 回流叙述没有展开不同领域优势。
- 用户想把某个 prompt 升级成新默认版本。

## 轻量循环

1. 固定输入样本：选择 3-5 条真实 MD 学习笔记。
2. 保存基线 prompt：记录 `promptVersion`。
3. 评分输出：从 1-5 分评估准确性、完整性、可执行性、脱敏质量、可分享性。
4. 记录失败轨迹：写明漏掉的字段、误判的阶段、虚构的信息和不清楚的行动。
5. 反思改写：只改提示词中最影响结果的规则，不一次重写全部。
6. 对比新旧版本：同样输入跑一次，比较多指标而不是单一总分。
7. 晋升规则：新版本至少在 3 条真实笔记中更稳，才标记为 promoted。

## prompt_experiments 建议字段

```json
{
  "name": "foreign-trade-record-v2",
  "stage": "acquisition",
  "metric": {
    "accuracy": 4,
    "completeness": 5,
    "actionability": 4,
    "privacy": 5,
    "shareability": 4
  },
  "failure_trace": [
    "v1 没有区分资料事实和个人判断",
    "v1 对数据指标写得太泛"
  ],
  "reflection": "加入 Evidence/Finding/Action 约束后，行动更具体。",
  "decision": "tested"
}
```

## 改写原则

- 只基于真实失败案例改 prompt。
- 不因为一次输出好看就晋升。
- 不牺牲脱敏质量换取表达完整。
- 保留旧版本，方便回滚。
- 每个新 prompt 都要说明它解决了哪个失败模式。
