# 工作区计费

按这台电脑上的 DSH 工作区，汇总本地会话日志里的模型 Token 用量，并估算人民币费用。

## 使用

1. 打开 DeepSeek Harness，点击左侧栏的 **工作区计费**。
2. 用「全部 / 今天 / 近 7 天 / 近 30 天」切换时间范围。
3. 顶部是估算费用与四类 Token 总量；下方按工作区列出费用，并从高到低排序。
4. 点击工作区名称展开会话明细，可以看到每个会话的调用次数、最近使用时间、Token 总量和估算费用。
5. 勾选工作区左侧的复选框，再点「隐藏所选」可以批量隐藏；也可以直接点该行末尾的「隐藏」。隐藏的工作区会进入列表下方默认收起的「已隐藏的工作区（N）」入口。
6. 点击这个入口按钮后才会展开已隐藏列表。在里面勾选后点「显示所选」可批量恢复，或点单行的「显示」恢复；收起入口后，已勾选的数量仍会显示在入口上。
7. 隐藏状态和勾选状态都会按 profile 保存在本机 storage 中，切换时间范围、收起/展开隐藏列表或重启后都会记住已选项。
8. 页面底部的「模型与单价」列出本次统计实际用到的模型和单价。需要最新账单请以服务商为准。

插件对会话日志只读：它不上传数据，也不会发起模型调用；只会把隐藏和勾选偏好保存在本机 DSH storage 中。统计接口只允许本机 owner 访问。隐藏只影响工作区列表，隐藏项仍计入顶部概览和模型合计。

## 统计口径

- 数据来源是已提交会话日志里的 `assistant/message` 事件所带的 provider `usage`，不是估算出来的上下文字符数。
- 四类 Token 互不重叠：`inputTokens`（未命中缓存的输入）、`cacheReadTokens`（缓存读取）、`cacheWriteTokens`（缓存写入）、`outputTokens`（输出）。合计是这四类之和；不会把 `reasoningTokens` 再加一次（它属于输出）。
- 主会话、子会话、旁支会话都会计入；没有 `usage` 的空白会话不会让工作区出现在列表里。
- 工作区优先按 DSH 的工作区归属分组；没有归属但有工作目录的会话按目录归组，未登记目录会标成「未登记」，没有目录的会话归入「未关联工作区」。
- fork / seed 日志中继承自父会话的旧事件（`seq < inheritedEventCount`）不会重复计入新会话。
- 时间范围按这台电脑的本地日历日划分；筛选的是每次模型调用事件发生的时间。
- 如果某个会话读取失败，页面会提示，并保留它上一次成功读取的结果（如有）；不会悄悄丢掉整个统计。

## 默认单价与金额

默认使用 2026-12-18 查阅的 [DeepSeek 官方 API 价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)，单位是 **人民币元 / 百万 tokens**，下表为高峰价：

| 模型 | 未缓存输入 | 缓存读取 | 缓存写入 | 输出 |
|---|---:|---:|---:|---:|
| `deepseek-flash` | ¥2.00 | ¥0.04 | ¥0 | ¥8.00 |
| `deepseek-v4-pro` | ¥9.00 | ¥0.30 | ¥0 | ¥27.00 |

- `deepseek-account` 与 `deepseek-official` 两个官方 provider 都使用上表；旧模型名 `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 按官方规则沿用 Flash 价。
- 默认做法是按北京时间区分高峰与闲时：周一至周五 09:00–12:00、14:00–18:00 为高峰，其余时间乘以 `offPeakMultiplier`（内置为 0.5，即官方闲时半价）。
- **这是估算，不是官方账单。** 当前版本没有建模中国法定节假日例外、活动优惠、免费额度，以及搜索/抓取、图片、语音等附加计费。
- 未配置单价的模型仍然计入 Token，但费用按 ¥0 计算，页面会明确提示；其 provider/model 键会出现在提示里。

## 自定义单价

如需调整默认价格，请编辑当前 profile 的 `cordis.patch.yml`（位于 `$DSH_PROFILE_DIR/cordis.patch.yml`，本机通常是 `~/.dsh/profiles/desktop/cordis.patch.yml`）：在顶层 YAML 数组里加入下面这样的覆盖项；若已有 `id: workspace-billing` 的块，直接修改它。同 id 的覆盖会替换整个 `config`，所以请保留 `timeAwarePricing` 和完整的 `priceOverrides`。保存后重新启用插件即可生效。键必须写成 `provider/model`；费率单位是 CNY / 百万 tokens；未写的字段沿用内置值，新模型未写的字段为 0。

```yaml
- id: workspace-billing
  name: '@local/dsh-workspace-billing'
  config:
    timeAwarePricing: true
    priceOverrides:
      deepseek-account/deepseek-flash:
        input: 2
        cacheRead: 0.04
        cacheWrite: 0
        output: 8
        offPeakMultiplier: 0.5
      my-provider/my-model:
        input: 1.5
        cacheRead: 0
        cacheWrite: 0
        output: 6
        offPeakMultiplier: 1
```

`timeAwarePricing: false` 会关闭时段区别，所有调用都使用配置的固定单价。

## 限制与隐私

- 需要 DSH 0.4.0-alpha.1 及以上、0.4 系列；仅支持 Web 界面的侧栏入口（桌面应用的界面也是 Web 界面）。工作区显示的路径是它默认环境的主目录。
- 统计依赖日志里已经写入的 provider `usage`。如果某次调用没有 usage、会话被删除，或日志来自不兼容的格式，就不会出现在统计里。
- 金额只读取本地 session 日志并在本机计算；插件本身不发起网络请求。插件展示本地工作区标题与路径，因此统计接口只允许 owner 访问。
- 价格会变化。升级或更换计费方案后请在配置里覆盖单价，并核对页面上的价格参考日期。
