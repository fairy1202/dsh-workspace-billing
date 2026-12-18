/* Workspace billing · DSH Client module (sidebar entry + main panel). */
window.__ModuleLoader__.load({
  id: '@local/dsh-workspace-billing',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const NS = 'workspaceBilling'
    const RANGES = ['all', 'today', '7d', '30d']

    const ZH = {
      panel: '工作区计费',
      title: '工作区计费',
      subtitle: '按这台电脑上的工作区，查看模型 Token 用量和估算费用。',
      refresh: '刷新',
      refreshing: '刷新中…',
      refreshShort: '正在刷新…',
      refreshFailed: '刷新失败，显示的是上一次结果。',
      rangeGroup: '时间范围',
      'range.all': '全部',
      'range.today': '今天',
      'range.7d': '近 7 天',
      'range.30d': '近 30 天',
      updatedAt: '更新于 {time}',
      loading: '正在汇总本机会话…',
      loadingHint: '首次加载会读取会话日志，之后会复用缓存。',
      loadError: '无法读取用量统计',
      loadErrorWithStatus: '统计接口返回 HTTP {status}。',
      networkError: '无法连接本地统计接口。',
      invalidResponse: '统计接口返回了无法识别的内容。',
      retry: '重试',
      details: '详情',
      overview: '用量概览',
      estimatedCost: '估算费用',
      currencyCode: 'CNY',
      heroMeta: '{workspaces} 个工作区 · {sessions} 个会话 · {calls} 次模型调用',
      estimateNote: '基于会话日志中的服务商 usage 估算，不是官方账单。',
      tokenUsage: 'Token 用量',
      totalTokens: '总 Tokens',
      tokenInput: '未缓存输入',
      tokenCacheRead: '缓存读取',
      tokenCacheWrite: '缓存写入',
      tokenOutput: '输出',
      colInput: '未缓存输入',
      colCacheRead: '缓存读取',
      colCacheWrite: '缓存写入',
      colOutput: '输出',
      shareOfTotal: '占 {percent}',
      byWorkspace: '按工作区',
      byWorkspaceHint: '按估算费用从高到低排列；点工作区名称展开会话明细，勾选后可批量隐藏。',
      colWorkspace: '工作区',
      colTotal: '合计',
      colCost: '估算费用',
      colActions: '操作',
      workspaceMeta: '{sessions} 个会话 · {calls} 次调用',
      hide: '隐藏',
      show: '显示',
      hideSelected: '隐藏所选',
      showSelected: '显示所选',
      clearSelection: '清除选择',
      selectedCount: '已选 {count} 项',
      batchActions: '批量操作',
      batchActionsVisible: '工作区批量操作',
      batchActionsHidden: '已隐藏工作区批量操作',
      selectAllVisible: '选择全部显示中的工作区',
      selectAllHidden: '选择全部已隐藏的工作区',
      selectNamed: '选择工作区 {name}',
      hideNamed: '隐藏工作区 {name}',
      showNamed: '显示工作区 {name}',
      savingPreferences: '正在保存…',
      preferencesFailed: '显示/隐藏设置未保存：{message}。请重试。',
      hiddenDone: '已隐藏 {count} 个工作区',
      shownDone: '已显示 {count} 个工作区',
      hiddenInHero: '{count} 个已隐藏，仍计入合计',
      hiddenTitle: '已隐藏的工作区（{count}）',
      showHiddenList: '展开已隐藏的工作区列表',
      hideHiddenList: '收起已隐藏的工作区列表',
      hiddenHint: '这些工作区已从上方列表移出，但仍计入概览和模型合计。勾选后可批量显示，或点击「显示」移回列表；已隐藏列表跟随当前时间范围。',
      allHidden: '所有工作区都已隐藏',
      allHiddenHint: '点击下方「已隐藏的工作区」按钮，查看并恢复它们。',
      expand: '展开会话明细',
      collapse: '收起会话明细',
      sessionDetails: '会话明细',
      sessionDetailsHint: '所选时间范围内有模型调用的会话',
      untitledSession: '未命名会话',
      sessionMeta: '{calls} 次调用 · 最近使用 {time}',
      'origin.subagent': '子会话',
      'origin.side': '旁支会话',
      'origin.rewind': '回退会话',
      unregistered: '未登记',
      unassignedWorkspace: '未关联工作区',
      unassignedHint: '没有记录工作目录的会话',
      modelSection: '模型与单价',
      modelSectionHint: '这里只列出所选时间范围内有调用的模型。',
      modelProvider: '服务商',
      modelMeta: '{calls} 次调用 · {tokens} tokens',
      unpriced: '未配置单价',
      unpricedBanner: '有模型未配置单价：{models}。它们的 tokens 已计入，但费用按 ¥0 计算。请在插件配置的 priceOverrides 中添加对应 provider/model 的单价。',
      rates: '未缓存输入 {input} · 缓存读取 {cacheRead} · 缓存写入 {cacheWrite} · 输出 {output} / 百万 tokens',
      offPeakTag: '闲时 ×{factor}',
      priceReference: '内置单价参考 DeepSeek 官方 API 价格（读取于 {date}）。',
      priceTimeNote: '时段计价已开启：北京时间工作日 09:00–12:00、14:00–18:00 为高峰；其他时间应用模型的闲时倍率。',
      priceFlatNote: '时段计价已关闭，所有调用均按配置单价计算。',
      priceCaveat: '估算不含中国法定节假日例外、活动优惠、免费额度，以及搜索/抓取、图片、语音等附加计费；实际账单以服务商为准。',
      customizedNote: '已应用自定义单价；未覆盖的模型仍使用内置参考价。',
      officialLink: '打开 DeepSeek 官方价格页',
      noCalls: '这个时间范围内还没有模型调用',
      noCallsHint: '开始使用 DSH 对话后，用量会出现在这里。',
      noCallsFilteredHint: '所选时间范围内没有调用；可以换个时间范围，或查看全部时间。',
      noDataWithWarnings: '没有读到可用的模型用量记录',
      noDataWithWarningsHint: '请展开上方的读取警告查看详情，或稍后重试。',
      unpricedShort: '含未定价模型',
      viewAll: '查看全部时间',
      warningsTitle: '{count} 项读取警告，统计可能不完整',
      staleNote: '（已回退到上次成功读取的数据）',
      footerPrivacy: '只读取本机会话日志，不会上传数据，也不会发起模型调用。',
      footerTimezone: '日期按 {timezone} 时区划分。',
    }

    const EN = {
      panel: 'Workspace billing',
      title: 'Workspace billing',
      subtitle: 'Review model token usage and estimated cost by workspace on this computer.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      refreshShort: 'Refreshing…',
      refreshFailed: 'Refresh failed; showing the previous result.',
      rangeGroup: 'Time range',
      'range.all': 'All',
      'range.today': 'Today',
      'range.7d': 'Last 7 days',
      'range.30d': 'Last 30 days',
      updatedAt: 'Updated {time}',
      loading: 'Summing local sessions…',
      loadingHint: 'The first load reads session logs; later loads reuse the cache.',
      loadError: 'Could not load usage statistics',
      loadErrorWithStatus: 'The statistics endpoint returned HTTP {status}.',
      networkError: 'Could not reach the local statistics endpoint.',
      invalidResponse: 'The statistics endpoint returned an unrecognized response.',
      retry: 'Retry',
      details: 'Details',
      overview: 'Usage overview',
      estimatedCost: 'Estimated cost',
      currencyCode: 'CNY',
      heroMeta: '{workspaces} workspaces · {sessions} sessions · {calls} model calls',
      estimateNote: 'Estimated from provider usage recorded in session logs; not an official bill.',
      tokenUsage: 'Token usage',
      totalTokens: 'Total tokens',
      tokenInput: 'Uncached input',
      tokenCacheRead: 'Cache read',
      tokenCacheWrite: 'Cache write',
      tokenOutput: 'Output',
      colInput: 'Uncached input',
      colCacheRead: 'Cache read',
      colCacheWrite: 'Cache write',
      colOutput: 'Output',
      shareOfTotal: '{percent} of total',
      byWorkspace: 'By workspace',
      byWorkspaceHint: 'Sorted by estimated cost. Select a workspace name for sessions, or check rows to hide them together.',
      colWorkspace: 'Workspace',
      colTotal: 'Total',
      colCost: 'Estimated cost',
      colActions: 'Actions',
      workspaceMeta: '{sessions} sessions · {calls} calls',
      hide: 'Hide',
      show: 'Show',
      hideSelected: 'Hide selected',
      showSelected: 'Show selected',
      clearSelection: 'Clear selection',
      selectedCount: '{count} selected',
      batchActions: 'Bulk actions',
      batchActionsVisible: 'Visible workspace bulk actions',
      batchActionsHidden: 'Hidden workspace bulk actions',
      selectAllVisible: 'Select all visible workspaces',
      selectAllHidden: 'Select all hidden workspaces',
      selectNamed: 'Select workspace {name}',
      hideNamed: 'Hide workspace {name}',
      showNamed: 'Show workspace {name}',
      savingPreferences: 'Saving…',
      preferencesFailed: 'The hidden state was not saved: {message}. Try again.',
      hiddenDone: 'Hid {count} workspaces',
      shownDone: 'Shown {count} workspaces',
      hiddenInHero: '{count} hidden, still included',
      hiddenTitle: 'Hidden workspaces ({count})',
      showHiddenList: 'Show hidden workspaces',
      hideHiddenList: 'Hide hidden workspaces list',
      hiddenHint: 'These workspaces are removed from the list above but still count in the overview and model totals. Select rows to show them together, or use Show to move one back. The hidden list follows the selected time range.',
      allHidden: 'All workspaces are hidden',
      allHiddenHint: 'Use the Hidden workspaces button below to view and restore them.',
      expand: 'Show session details',
      collapse: 'Hide session details',
      sessionDetails: 'Session details',
      sessionDetailsHint: 'Sessions with model usage in the selected range',
      untitledSession: 'Untitled session',
      sessionMeta: '{calls} calls · last used {time}',
      'origin.subagent': 'Subagent',
      'origin.side': 'Side chat',
      'origin.rewind': 'Rewind',
      unregistered: 'Unregistered',
      unassignedWorkspace: 'No workspace',
      unassignedHint: 'Sessions without a working directory',
      modelSection: 'Models and prices',
      modelSectionHint: 'Only models used in the selected range appear here.',
      modelProvider: 'Provider',
      modelMeta: '{calls} calls · {tokens} tokens',
      unpriced: 'No price set',
      unpricedBanner: 'No price is set for {models}. Their tokens are included, but cost is ¥0. Add a provider/model price under priceOverrides in the plugin configuration.',
      rates: 'Uncached input {input} · Cache read {cacheRead} · Cache write {cacheWrite} · Output {output} / million tokens',
      offPeakTag: 'Off-peak ×{factor}',
      priceReference: 'Bundled prices reference DeepSeek’s official API pricing (checked {date}).',
      priceTimeNote: 'Time-of-day pricing is on: Beijing weekdays 09:00–12:00 and 14:00–18:00 are peak; other times use each model’s off-peak multiplier.',
      priceFlatNote: 'Time-of-day pricing is off; all calls use the configured rates.',
      priceCaveat: 'The estimate excludes Chinese public-holiday exceptions, promotions, free allowances, and extras such as search/fetch, images, and speech. Your provider’s bill is authoritative.',
      customizedNote: 'Custom prices are applied; uncovered models still use bundled reference prices.',
      officialLink: 'Open the official DeepSeek pricing page',
      noCalls: 'No model calls in this time range',
      noCallsHint: 'Usage will appear here after you start a DSH conversation.',
      noCallsFilteredHint: 'No calls fall in the selected range. Try another range or view all time.',
      noDataWithWarnings: 'No readable model usage was found',
      noDataWithWarningsHint: 'Review the read warnings above, or try again later.',
      unpricedShort: 'Includes unpriced models',
      viewAll: 'View all time',
      warningsTitle: '{count} read warning(s); totals may be incomplete',
      staleNote: ' (showing the last successful reading)',
      footerPrivacy: 'Reads local session logs only. It uploads no data and makes no model calls.',
      footerTimezone: 'Days are based on the {timezone} time zone.',
    }

    const CSS = `
.wb, .wb * { box-sizing: border-box; }
.wb-page { width: 100%; height: 100%; min-height: 0; overflow: auto; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 1.5; }
.wb-content { width: 100%; max-width: 1032px; margin: 0 auto; padding: calc(28px + var(--dsh-frame-top-clearance, 0px)) clamp(20px, 4vw, 48px) 48px; }
.wb h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }
.wb h2 { margin: 0; font-size: 15px; line-height: 22px; font-weight: 500; }
.wb p { margin: 0; }
.wb-page :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.wb-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px 16px; margin-bottom: 16px; }
.wb .wb-sub { margin-top: 4px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.wb-actions { flex: none; display: flex; align-items: center; gap: 8px; }
.wb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 20px; white-space: nowrap; cursor: pointer; }
.wb-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.wb-btn:disabled { opacity: 0.6; cursor: default; }
.wb-btnSmall { height: 28px; padding: 0 10px; font-size: 12px; }
.wb-spin { animation: wb-rotate 0.9s linear infinite; }
@keyframes wb-rotate { to { transform: rotate(360deg); } }
.wb-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 16px; margin-bottom: 16px; }
.wb-chipGroup { display: flex; flex-wrap: wrap; gap: 4px; }
.wb-chip { height: 28px; padding: 0 10px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; line-height: 20px; white-space: nowrap; cursor: pointer; }
.wb-chip:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-primary); }
.wb-chip[aria-pressed='true'] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); color: var(--dsw-alias-label-primary); }
.wb-sync { min-height: 20px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 20px; }
.wb-banner { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 14px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); font-size: 13px; line-height: 20px; }
.wb-banner--warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-layer-1)); }
.wb-banner--error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, var(--dsw-alias-bg-layer-1)); }
.wb-bannerBody { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.wb-bannerBody > strong { display: block; font-weight: 500; }
.wb-bannerBody > .wb-btn { margin-top: 8px; }
.wb-banner details { margin-top: 4px; }
.wb-banner summary { cursor: pointer; color: var(--dsw-alias-label-secondary); }
.wb-warningList { margin: 6px 0 0; padding-left: 18px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.wb-state { display: flex; align-items: flex-start; gap: 12px; margin: 6px 0 16px; padding: 28px 22px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
.wb-stateIcon { flex: none; display: inline-flex; width: 18px; height: 18px; margin-top: 2px; color: var(--dsw-alias-label-secondary); }
.wb-stateTitle { font-size: 14px; font-weight: 500; line-height: 22px; }
.wb-stateText { margin-top: 3px !important; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; overflow-wrap: anywhere; }
.wb-state .wb-btn { margin-top: 10px; }
.wb-spinner { width: 18px; height: 18px; flex: none; border: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); border-top-color: var(--dsw-alias-brand-primary); border-radius: 50%; animation: wb-rotate 0.8s linear infinite; }
.wb-errorDetails { margin-top: 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.wb-errorDetails summary { cursor: pointer; }
.wb-errorDetails code { display: block; margin-top: 4px; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 11px; line-height: 17px; }
.wb-hero { display: grid; grid-template-columns: minmax(230px, 0.85fr) minmax(0, 1.55fr); gap: 14px; }
.wb-costCard { display: flex; flex-direction: column; min-width: 0; padding: 20px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)) 0%, var(--dsw-alias-bg-layer-1) 72%); }
.wb-costLabel { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-weight: 500; }
.wb-pill { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 18px; letter-spacing: 0.02em; }
.wb-pill--warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, var(--dsw-alias-border-l1)); color: var(--dsw-alias-state-warn-primary); }
.wb-costValue { margin-top: 8px; font-size: clamp(30px, 4vw, 38px); line-height: 1.2; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.wb .wb-costMeta { margin-top: 12px; font-size: 13px; line-height: 19px; }
.wb-hiddenNote { color: var(--dsw-alias-label-secondary); }
.wb .wb-costNote { margin-top: auto; padding-top: 14px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.wb-tokenCard { display: flex; flex-direction: column; justify-content: space-between; gap: 14px; min-width: 0; padding: 18px 20px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
.wb-tokenTop { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 3px 12px; }
.wb-tokenTopLabel { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-weight: 500; }
.wb-tokenTotal { display: inline-flex; align-items: baseline; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; white-space: nowrap; }
.wb-tokenTotal strong { color: var(--dsw-alias-label-primary); font-size: 16px; line-height: 22px; font-weight: 600; font-variant-numeric: tabular-nums; }
.wb-stack { display: flex; gap: 2px; height: 8px; border-radius: 999px; overflow: hidden; background: var(--dsw-alias-bg-layer-2); }
.wb-stackSeg { display: block; flex-basis: 0; min-width: 3px; border-radius: 999px; }
.wb-tokenGrid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.wb-tokenItem { min-width: 0; padding-left: 10px; border-left: 2px solid var(--wb-token-color, var(--dsw-alias-border-l2)); }
.wb-tokenInput { --wb-token-color: var(--dsw-alias-brand-primary); background-color: var(--dsw-alias-brand-primary); }
.wb-tokenCacheRead { --wb-token-color: var(--dsw-alias-state-success-primary); background-color: var(--dsw-alias-state-success-primary); }
.wb-tokenCacheWrite { --wb-token-color: var(--dsw-alias-state-warn-primary); background-color: var(--dsw-alias-state-warn-primary); }
.wb-tokenOutput { --wb-token-color: var(--dsw-alias-label-secondary); background-color: var(--dsw-alias-label-secondary); }
.wb-tokenItem.wb-tokenInput, .wb-tokenItem.wb-tokenCacheRead, .wb-tokenItem.wb-tokenCacheWrite, .wb-tokenItem.wb-tokenOutput { background-color: transparent; }
.wb-tokenLabel { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.wb-tokenValue { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 20px; line-height: 26px; font-weight: 600; font-variant-numeric: tabular-nums; }
.wb-tokenShare { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.wb-section { margin-top: 26px; }
.wb-sectionHead { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-bottom: 10px; }
.wb-sectionHead--actions { align-items: flex-start; justify-content: space-between; }
.wb-sectionTitleBlock { display: flex; flex: 1 1 280px; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; min-width: 0; }
.wb-sectionActions { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; }
.wb-selectedCount { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 20px; white-space: nowrap; }
.wb .wb-sectionSub { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.wb-tableCard { overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.wb-tableScroll { overflow-x: auto; }
.wb-table { width: 100%; min-width: 840px; border-collapse: collapse; font-size: 13px; line-height: 20px; }
.wb-table th { padding: 9px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-weight: 500; text-align: right; white-space: nowrap; }
.wb-table th:first-child { padding-left: 16px; text-align: left; }
.wb-table th:last-child { padding-right: 16px; }
.wb-table td { padding: 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); text-align: right; vertical-align: middle; white-space: nowrap; font-variant-numeric: tabular-nums; }
.wb-table td:first-child { text-align: left; }
.wb-table td:last-child { padding-right: 16px; }
.wb-table tbody tr:last-child > td { border-bottom: 0; }
.wb-row:hover > td { background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent); }
.wb-wsCell { width: 38%; min-width: 270px; padding-left: 12px; white-space: normal; }
.wb-table td.wb-wsCell:first-child { padding-left: 12px; }
.wb-wsCellInner { display: flex; align-items: flex-start; gap: 5px; }
.wb-wsToggle { display: flex; flex: 1; align-items: flex-start; gap: 6px; width: 100%; min-width: 0; padding: 0; border: 0; border-radius: 6px; background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer; }
.wb-check { display: inline-flex; flex: none; align-items: center; justify-content: center; }
.wb-rowCheck { margin: -3px 0 0 -4px; padding: 4px; border-radius: 6px; }
.wb-rowCheck:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.wb-checkbox { width: 15px; height: 15px; margin: 0; accent-color: var(--dsw-alias-brand-primary); cursor: pointer; }
.wb-checkbox:disabled { cursor: default; opacity: 0.5; }
.wb-headCheck { display: inline-flex; align-items: center; gap: 7px; cursor: pointer; }
.wb-rowAction { display: inline-flex; align-items: center; justify-content: center; height: 26px; padding: 0 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 18px; white-space: nowrap; cursor: pointer; }
.wb-rowAction:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); color: var(--dsw-alias-label-primary); }
.wb-rowAction:disabled { opacity: 0.5; cursor: default; }
.wb-tableHidden { min-width: 560px; }
.wb-table td.wb-hiddenNameCell { min-width: 260px; width: 55%; white-space: normal; }
.wb-hiddenGroup { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.wb-hiddenEntry { margin-top: 22px; }
.wb-hiddenEntryHead { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.wb-hiddenToggle { display: inline-flex; align-items: center; gap: 5px; padding: 2px 0; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 14px; line-height: 22px; font-weight: 500; text-align: left; cursor: pointer; }
.wb-hiddenToggle:hover { color: var(--dsw-alias-label-primary); }
.wb-hiddenToggle .wb-chevron { margin-top: 0; }
.wb-hiddenSelectedBadge { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 18px; font-weight: 500; white-space: nowrap; }
.wb .wb-hiddenHint { margin-bottom: 10px; }
.wb-chevron { display: inline-flex; flex: none; width: 16px; height: 16px; margin-top: 2px; color: var(--dsw-alias-label-secondary); transition: transform 0.15s ease; }
.wb-chevron[data-open='true'] { transform: rotate(90deg); }
.wb-wsText { display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; }
.wb-wsTitle { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 20px; font-weight: 500; overflow-wrap: anywhere; }
.wb-wsSub { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; }
.wb-wsPath { display: block; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-wsCount { flex: none; white-space: nowrap; }
.wb-tag { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 18px; font-weight: 500; white-space: nowrap; }
.wb-tag--warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 50%, var(--dsw-alias-border-l1)); color: var(--dsw-alias-state-warn-primary); }
.wb-costCell { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; min-width: 74px; }
.wb-bar { width: 68px; height: 3px; overflow: hidden; border-radius: 99px; background: var(--dsw-alias-border-l1); }
.wb-barFill { display: block; height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); opacity: 0.8; }
.wb-detailRow > td { padding: 0 14px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-label-primary) 2%, transparent); text-align: left; white-space: normal; }
.wb-table tbody .wb-detailRow:last-child > td { border-bottom: 0; }
.wb-detailPanel { padding: 14px 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); }
.wb-detailHead { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 10px; margin-bottom: 8px; }
.wb-detailTitle { font-size: 13px; line-height: 20px; font-weight: 500; }
.wb-detailHint { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; }
.wb-sessionList { margin: 0; padding: 0; list-style: none; }
.wb-sessionItem { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 9px 0; border-top: 1px solid var(--dsw-alias-border-l1); }
.wb-sessionItem:first-child { padding-top: 2px; border-top: 0; }
.wb-sessionItem:last-child { padding-bottom: 0; }
.wb-sessionMain { flex: 1; min-width: 0; }
.wb-sessionTitleLine { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wb-sessionTitle { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; line-height: 20px; font-weight: 500; }
.wb-sessionMeta { margin-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; }
.wb-sessionFigures { display: flex; flex: none; flex-direction: column; align-items: flex-end; gap: 1px; font-variant-numeric: tabular-nums; }
.wb-sessionCost { font-size: 13px; line-height: 20px; font-weight: 500; }
.wb-sessionTokens { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; }
.wb-modelList { display: flex; flex-direction: column; gap: 8px; }
.wb-modelCard { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px 18px; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
.wb-modelMain { display: flex; flex: 1; flex-direction: column; gap: 4px; min-width: 0; }
.wb-modelHead { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.wb-modelName { font-size: 13px; line-height: 20px; font-weight: 500; overflow-wrap: anywhere; }
.wb-modelProvider { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 18px; }
.wb-modelRates { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; overflow-wrap: anywhere; }
.wb-modelFigures { display: flex; flex: none; flex-direction: column; align-items: flex-end; gap: 2px; font-variant-numeric: tabular-nums; }
.wb-modelCost { font-size: 14px; line-height: 20px; font-weight: 500; }
.wb-modelMeta { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; }
.wb-note { margin-top: 10px !important; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; overflow-wrap: anywhere; }
.wb-note + .wb-note { margin-top: 4px !important; }
.wb-link { color: var(--dsw-alias-brand-primary); text-decoration: none; }
.wb-link:hover { text-decoration: underline; }
.wb-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; margin-top: 30px; padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; }
.wb-srOnly { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@media (max-width: 780px) {
  .wb-hero { grid-template-columns: 1fr; }
  .wb-tokenGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .wb-sessionItem { align-items: flex-start; }
  .wb-modelCard { flex-wrap: wrap; }
  .wb-modelFigures { align-items: flex-start; }
}
@media (prefers-reduced-motion: reduce) {
  .wb-spin, .wb-spinner { animation: none; }
  .wb-chevron { transition: none; }
}
`

    function numberLocale() {
      const lang = typeof document !== 'undefined' && document.documentElement.lang
      return lang || 'en'
    }

    function compactNumber(value) {
      const n = Number(value) || 0
      try {
        return new Intl.NumberFormat(numberLocale(), {
          notation: 'compact',
          maximumFractionDigits: 1,
        }).format(n)
      } catch {
        return String(n)
      }
    }

    function exactNumber(value) {
      const n = Number(value) || 0
      try {
        return new Intl.NumberFormat(numberLocale()).format(n)
      } catch {
        return String(n)
      }
    }

    function formatMoney(value, symbol) {
      const n = Number(value) || 0
      const abs = Math.abs(n)
      const maximumFractionDigits = abs === 0 ? 2 : abs < 0.01 ? 6 : abs < 100 ? 4 : 2
      let formatted
      try {
        formatted = new Intl.NumberFormat(numberLocale(), {
          minimumFractionDigits: 2,
          maximumFractionDigits,
        }).format(n)
      } catch {
        formatted = n.toFixed(2)
      }
      return (symbol || '¥') + formatted
    }

    function formatPercent(value) {
      try {
        return new Intl.NumberFormat(numberLocale(), {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(value)
      } catch {
        return (value * 100).toFixed(1) + '%'
      }
    }

    function formatTime(value) {
      const time = Number(value)
      if (!Number.isFinite(time)) return '—'
      try {
        const date = new Date(time)
        const options = {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }
        if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric'
        return new Intl.DateTimeFormat(numberLocale(), options).format(date)
      } catch {
        return new Date(time).toLocaleString()
      }
    }

    function formatFactor(value) {
      const n = Number(value)
      if (!Number.isFinite(n)) return ''
      return String(Math.round(n * 1000) / 1000)
    }

    function visibleSessions(origin) {
      return origin === 'subagent' || origin === 'side' || origin === 'rewind'
    }

    function originLabel(origin, t) {
      if (origin === 'subagent') return t('origin.subagent')
      if (origin === 'side') return t('origin.side')
      if (origin === 'rewind') return t('origin.rewind')
      return null
    }

    function describeLoadError(error, t) {
      if (!error) return ''
      if (error.kind === 'http') return t('loadErrorWithStatus', { status: error.status })
      if (error.kind === 'invalid') return t('invalidResponse')
      return t('networkError')
    }

    function Chevron({ open }) {
      return h(
        'span',
        { className: 'wb-chevron', 'data-open': open ? 'true' : 'false', 'aria-hidden': true },
        h(
          'svg',
          { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none' },
          h('path', {
            d: 'M6 3.5 10.5 8 6 12.5',
            stroke: 'currentColor',
            strokeWidth: 1.6,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }),
        ),
      )
    }

    function RefreshIcon({ spinning }) {
      return h(
        'svg',
        {
          className: spinning ? 'wb-spin' : '',
          width: 14,
          height: 14,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': true,
        },
        h('path', {
          d: 'M13 8a5 5 0 1 1-1.46-3.54M13 2.5v3.2h-3.2',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function Spinner() {
      return h('span', { className: 'wb-spinner', 'aria-hidden': true })
    }

    function ErrorState({ error, t, onRetry }) {
      return h(
        'div',
        { className: 'wb-state', role: 'alert' },
        h(
          'span',
          { className: 'wb-stateIcon', 'aria-hidden': true },
          h(
            'svg',
            { width: 18, height: 18, viewBox: '0 0 18 18', fill: 'none' },
            h('circle', { cx: 9, cy: 9, r: 7, stroke: 'currentColor', strokeWidth: 1.5 }),
            h('path', { d: 'M9 5.2v4.3M9 12.2v.2', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }),
          ),
        ),
        h(
          'div',
          { style: { minWidth: 0 } },
          h('div', { className: 'wb-stateTitle' }, t('loadError')),
          h('p', { className: 'wb-stateText' }, describeLoadError(error, t)),
          error && error.message
            ? h(
                'details',
                { className: 'wb-errorDetails' },
                h('summary', null, t('details')),
                h('code', null, String(error.message)),
              )
            : null,
          h(
            'button',
            { type: 'button', className: 'wb-btn', onClick: onRetry },
            t('retry'),
          ),
        ),
      )
    }

    function WarningBanner({ warnings, t }) {
      if (!warnings || warnings.length === 0) return null
      return h(
        'div',
        { className: 'wb-banner wb-banner--warn', role: 'status' },
        h(
          'div',
          { className: 'wb-bannerBody' },
          h('strong', null, t('warningsTitle', { count: warnings.length })),
          h(
            'details',
            null,
            h('summary', null, t('details')),
            h(
              'ul',
              { className: 'wb-warningList' },
              warnings.map((warning, index) =>
                h(
                  'li',
                  { key: `${warning.sessionId}:${index}` },
                  `${warning.sessionId} — ${warning.message}${warning.stale ? t('staleNote') : ''}`,
                ),
              ),
            ),
          ),
        ),
      )
    }

    function UnpricedBanner({ data, t }) {
      if (!data.unpriced || data.unpriced.length === 0) return null
      return h(
        'div',
        { className: 'wb-banner wb-banner--warn', role: 'status' },
        h('div', { className: 'wb-bannerBody' }, t('unpricedBanner', { models: data.unpriced.join(', ') })),
      )
    }

    function Overview({ data, t }) {
      const totals = data.totals
      const total = totals.totalTokens
      const hiddenIdSet = new Set(
        Array.isArray(data.hiddenWorkspaceIds) ? data.hiddenWorkspaceIds : [],
      )
      const hiddenCount = data.workspaces.filter(group => hiddenIdSet.has(group.id)).length
      const kinds = [
        { key: 'input', field: 'inputTokens', label: t('tokenInput'), className: 'wb-tokenInput' },
        { key: 'cacheRead', field: 'cacheReadTokens', label: t('tokenCacheRead'), className: 'wb-tokenCacheRead' },
        { key: 'cacheWrite', field: 'cacheWriteTokens', label: t('tokenCacheWrite'), className: 'wb-tokenCacheWrite' },
        { key: 'output', field: 'outputTokens', label: t('tokenOutput'), className: 'wb-tokenOutput' },
      ]

      return h(
        'section',
        { 'aria-labelledby': 'wb-overview-title' },
        h('h2', { id: 'wb-overview-title', className: 'wb-srOnly' }, t('overview')),
        h(
          'div',
          { className: 'wb-hero' },
          h(
            'div',
            { className: 'wb-costCard' },
            h(
              'div',
              { className: 'wb-costLabel' },
              h('span', null, t('estimatedCost')),
              h('span', { className: 'wb-pill' }, t('currencyCode')),
              data.unpriced.length > 0
                ? h('span', { className: 'wb-pill wb-pill--warn' }, t('unpricedShort'))
                : null,
            ),
            h(
              'div',
              { className: 'wb-costValue', title: `${exactNumber(totals.cost)} CNY` },
              formatMoney(totals.cost, data.currencySymbol),
            ),
            h(
              'p',
              { className: 'wb-costMeta' },
              t('heroMeta', {
                workspaces: totals.workspaces,
                sessions: totals.sessions,
                calls: totals.calls,
              }),
              hiddenCount > 0
                ? h('span', { className: 'wb-hiddenNote' }, ` · ${t('hiddenInHero', { count: hiddenCount })}`)
                : null,
            ),
            h('p', { className: 'wb-costNote' }, t('estimateNote')),
          ),
          h(
            'div',
            { className: 'wb-tokenCard' },
            h(
              'div',
              { className: 'wb-tokenTop' },
              h('span', { className: 'wb-tokenTopLabel' }, t('tokenUsage')),
              h(
                'span',
                { className: 'wb-tokenTotal' },
                h('span', null, t('totalTokens')),
                h(
                  'strong',
                  { title: exactNumber(total) },
                  h('span', { 'aria-hidden': true }, compactNumber(total)),
                  h('span', { className: 'wb-srOnly' }, ` ${exactNumber(total)} tokens`),
                ),
              ),
            ),
            total > 0
              ? h(
                  'div',
                  { className: 'wb-stack', 'aria-hidden': true },
                  kinds.map(kind => {
                    const value = Number(totals[kind.field]) || 0
                    if (value <= 0) return null
                    return h('span', {
                      key: kind.key,
                      className: `wb-stackSeg ${kind.className}`,
                      style: { flexGrow: value },
                    })
                  }),
                )
              : null,
            h(
              'div',
              { className: 'wb-tokenGrid' },
              kinds.map(kind => {
                const value = Number(totals[kind.field]) || 0
                return h(
                  'div',
                  { key: kind.key, className: `wb-tokenItem ${kind.className}` },
                  h('span', { className: 'wb-tokenLabel' }, kind.label),
                  h(
                    'div',
                    { className: 'wb-tokenValue', title: exactNumber(value) },
                    h('span', { 'aria-hidden': true }, compactNumber(value)),
                    h('span', { className: 'wb-srOnly' }, ` ${exactNumber(value)} ${kind.label}`),
                  ),
                  h(
                    'div',
                    { className: 'wb-tokenShare' },
                    t('shareOfTotal', { percent: formatPercent(total > 0 ? value / total : 0) }),
                  ),
                )
              }),
            ),
          ),
        ),
      )
    }

    function SessionDetails({ group, detailId, t, data }) {
      return h(
        'div',
        { className: 'wb-detailPanel', id: detailId },
        h(
          'div',
          { className: 'wb-detailHead' },
          h('span', { className: 'wb-detailTitle' }, t('sessionDetails')),
          h('span', { className: 'wb-detailHint' }, t('sessionDetailsHint')),
        ),
        h(
          'ul',
          { className: 'wb-sessionList' },
          group.sessionItems.map(session => {
            const label = visibleSessions(session.origin) ? originLabel(session.origin, t) : null
            return h(
              'li',
              { key: session.id, className: 'wb-sessionItem' },
              h(
                'div',
                { className: 'wb-sessionMain' },
                h(
                  'div',
                  { className: 'wb-sessionTitleLine' },
                  h(
                    'span',
                    {
                      className: 'wb-sessionTitle',
                      title: `${session.title || t('untitledSession')} · ${session.id}`,
                    },
                    session.title || t('untitledSession'),
                  ),
                  label ? h('span', { className: 'wb-tag' }, label) : null,
                ),
                h(
                  'div',
                  { className: 'wb-sessionMeta' },
                  t('sessionMeta', { calls: session.calls, time: formatTime(session.lastUsedAt) }),
                ),
              ),
              h(
                'div',
                { className: 'wb-sessionFigures' },
                h(
                  'span',
                  { className: 'wb-sessionCost' },
                  h('span', { 'aria-hidden': true }, formatMoney(session.cost, data.currencySymbol)),
                  h('span', { className: 'wb-srOnly' }, ` ${exactNumber(session.cost)} CNY`),
                ),
                h(
                  'span',
                  { className: 'wb-sessionTokens', title: `${exactNumber(session.totalTokens)} tokens` },
                  h('span', { 'aria-hidden': true }, `${compactNumber(session.totalTokens)} tokens`),
                  h('span', { className: 'wb-srOnly' }, ` ${exactNumber(session.totalTokens)} tokens`),
                ),
              ),
            )
          }),
        ),
      )
    }

    function WorkspaceTable({
      data,
      t,
      workspaces,
      expanded,
      onToggle,
      selected,
      onSelectMany,
      onHideOne,
      onHideSelected,
      prefsBusy,
    }) {
      let maxCost = 0
      for (const group of workspaces) maxCost = Math.max(maxCost, group.cost)
      const selectedCount = workspaces.filter(group => selected.has(group.id)).length
      const allSelected = workspaces.length > 0 && selectedCount === workspaces.length
      const ids = workspaces.map(group => group.id)

      return h(
        'section',
        { className: 'wb-section', 'aria-labelledby': 'wb-workspaces-title' },
        h(
          'div',
          { className: 'wb-sectionHead wb-sectionHead--actions' },
          h(
            'div',
            { className: 'wb-sectionTitleBlock' },
            h('h2', { id: 'wb-workspaces-title', tabIndex: -1 }, t('byWorkspace')),
            h('p', { className: 'wb-sectionSub' }, t('byWorkspaceHint')),
          ),
          h(
            'div',
            { className: 'wb-sectionActions', role: 'group', 'aria-label': t('batchActionsVisible') },
            selectedCount > 0
              ? h('span', { className: 'wb-selectedCount', 'aria-live': 'polite' }, t('selectedCount', { count: selectedCount }))
              : null,
            selectedCount > 0
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'wb-btn wb-btnSmall',
                    disabled: prefsBusy,
                    onClick: () => onSelectMany(ids, false),
                  },
                  t('clearSelection'),
                )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'wb-btn wb-btnSmall',
                disabled: selectedCount === 0 || prefsBusy,
                onClick: onHideSelected,
              },
              prefsBusy && selectedCount > 0 ? t('savingPreferences') : t('hideSelected'),
            ),
          ),
        ),
        h(
          'div',
          { className: 'wb-tableCard' },
          h(
            'div',
            { className: 'wb-tableScroll' },
            h(
              'table',
              { className: 'wb-table' },
              h('caption', { className: 'wb-srOnly' }, t('byWorkspace')),
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h(
                    'th',
                    { scope: 'col', title: t('colWorkspace') },
                    h(
                      'label',
                      { className: 'wb-headCheck' },
                      h('input', {
                        type: 'checkbox',
                        className: 'wb-checkbox',
                        checked: allSelected,
                        disabled: prefsBusy,
                        'aria-label': t('selectAllVisible'),
                        ref: element => {
                          if (element) element.indeterminate = selectedCount > 0 && selectedCount < workspaces.length
                        },
                        onChange: event => onSelectMany(ids, event.target.checked),
                      }),
                      h('span', null, t('colWorkspace')),
                    ),
                  ),
                  h('th', { scope: 'col', title: t('tokenInput') }, t('colInput')),
                  h('th', { scope: 'col', title: t('tokenCacheRead') }, t('colCacheRead')),
                  h('th', { scope: 'col', title: t('tokenCacheWrite') }, t('colCacheWrite')),
                  h('th', { scope: 'col', title: t('tokenOutput') }, t('colOutput')),
                  h('th', { scope: 'col' }, t('colTotal')),
                  h('th', { scope: 'col' }, t('colCost')),
                  h('th', { scope: 'col' }, t('colActions')),
                ),
              ),
              h(
                'tbody',
                null,
                workspaces.map((group, index) => {
                  const open = expanded.has(group.id)
                  const detailId = `wb-ws-details-${index}`
                  const title =
                    group.id === 'unassigned'
                      ? t('unassignedWorkspace')
                      : group.title || t('unassignedWorkspace')
                  const accessibleName = group.path ? `${title} — ${group.path}` : title
                  const width = maxCost > 0 && group.cost > 0 ? Math.max(2, (group.cost / maxCost) * 100) : 0
                  const costCells = [
                    ['input', group.inputTokens, t('colInput')],
                    ['cacheRead', group.cacheReadTokens, t('colCacheRead')],
                    ['cacheWrite', group.cacheWriteTokens, t('colCacheWrite')],
                    ['output', group.outputTokens, t('colOutput')],
                    ['total', group.totalTokens, t('colTotal')],
                  ]
                  return h(
                    React.Fragment,
                    { key: group.id },
                    h(
                      'tr',
                      { className: 'wb-row' },
                      h(
                        'td',
                        { className: 'wb-wsCell' },
                        h(
                          'div',
                          { className: 'wb-wsCellInner' },
                          h(
                            'label',
                            { className: 'wb-check wb-rowCheck' },
                            h('input', {
                              type: 'checkbox',
                              className: 'wb-checkbox',
                              checked: selected.has(group.id),
                              disabled: prefsBusy,
                              'aria-label': t('selectNamed', { name: accessibleName }),
                              onChange: event => onSelectMany([group.id], event.target.checked),
                            }),
                          ),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'wb-wsToggle',
                              'aria-expanded': open,
                              ...(open ? { 'aria-controls': detailId } : {}),
                              onClick: () => onToggle(group.id),
                            },
                            h(Chevron, { open }),
                            h('span', { className: 'wb-srOnly' }, open ? t('collapse') : t('expand')),
                            h(
                              'span',
                              { className: 'wb-wsText' },
                              h(
                                'span',
                                { className: 'wb-wsTitle' },
                                h('span', null, title),
                                group.registered || group.id === 'unassigned'
                                  ? null
                                  : h('span', { className: 'wb-tag' }, t('unregistered')),
                              ),
                              h(
                                'span',
                                { className: 'wb-wsSub' },
                                h(
                                  'span',
                                  {
                                    className: 'wb-wsPath',
                                    title: group.path || t('unassignedHint'),
                                  },
                                  group.path || t('unassignedHint'),
                                ),
                                h(
                                  'span',
                                  { className: 'wb-wsCount' },
                                  t('workspaceMeta', { sessions: group.sessions, calls: group.calls }),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      ...costCells.slice(0, 4).map(([field, value, label]) =>
                        h(
                          'td',
                          { key: field },
                          h(
                            'span',
                            { title: `${exactNumber(value)} ${label}` },
                            h('span', { 'aria-hidden': true }, compactNumber(value)),
                            h('span', { className: 'wb-srOnly' }, ` ${exactNumber(value)} ${label}`),
                          ),
                        ),
                      ),
                      h(
                        'td',
                        null,
                        h(
                          'span',
                          { title: `${exactNumber(group.totalTokens)} tokens` },
                          h('span', { 'aria-hidden': true }, compactNumber(group.totalTokens)),
                          h('span', { className: 'wb-srOnly' }, ` ${exactNumber(group.totalTokens)} tokens`),
                        ),
                      ),
                      h(
                        'td',
                        null,
                        h(
                          'div',
                          { className: 'wb-costCell' },
                          h(
                            'span',
                            { title: `${exactNumber(group.cost)} CNY` },
                            h('span', { 'aria-hidden': true }, formatMoney(group.cost, data.currencySymbol)),
                            h('span', { className: 'wb-srOnly' }, ` ${exactNumber(group.cost)} CNY`),
                          ),
                          h(
                            'span',
                            { className: 'wb-bar', 'aria-hidden': true },
                            h('span', { className: 'wb-barFill', style: { width: `${width}%` } }),
                          ),
                        ),
                      ),
                      h(
                        'td',
                        null,
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'wb-rowAction',
                            disabled: prefsBusy,
                            'aria-label': t('hideNamed', { name: accessibleName }),
                            onClick: () => onHideOne(group.id),
                          },
                          t('hide'),
                        ),
                      ),
                    ),
                    open
                      ? h(
                          'tr',
                          { className: 'wb-detailRow' },
                          h(
                            'td',
                            { colSpan: 8 },
                            h(SessionDetails, { group, detailId, t, data }),
                          ),
                        )
                      : null,
                  )
                }),
              ),
            ),
          ),
        ),
      )
    }

    function HiddenWorkspaceList({
      data,
      t,
      workspaces,
      selected,
      onSelectMany,
      onShowOne,
      onShowSelected,
      prefsBusy,
      open,
      onToggle,
    }) {
      if (!workspaces || workspaces.length === 0) return null
      const selectedCount = workspaces.filter(group => selected.has(group.id)).length
      const allSelected = selectedCount === workspaces.length
      const ids = workspaces.map(group => group.id)

      return h(
        'section',
        { className: 'wb-section wb-hiddenEntry', 'aria-labelledby': 'wb-hidden-title' },
        h(
          'div',
          { className: 'wb-hiddenEntryHead' },
          h(
            'h2',
            { id: 'wb-hidden-title', tabIndex: -1 },
            h(
              'button',
              {
                id: 'wb-hidden-toggle',
                type: 'button',
                className: 'wb-hiddenToggle',
                'aria-expanded': open,
                ...(open ? { 'aria-controls': 'wb-hidden-panel' } : {}),
                onClick: onToggle,
              },
              h(Chevron, { open }),
              h('span', null, t('hiddenTitle', { count: workspaces.length })),
              !open && selectedCount > 0
                ? h('span', { className: 'wb-hiddenSelectedBadge' }, t('selectedCount', { count: selectedCount }))
                : null,
              h('span', { className: 'wb-srOnly' }, open ? t('hideHiddenList') : t('showHiddenList')),
            ),
          ),
          open
            ? h(
                'div',
                { className: 'wb-sectionActions', role: 'group', 'aria-label': t('batchActionsHidden') },
                selectedCount > 0
                  ? h('span', { className: 'wb-selectedCount', 'aria-live': 'polite' }, t('selectedCount', { count: selectedCount }))
                  : null,
                selectedCount > 0
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'wb-btn wb-btnSmall',
                        disabled: prefsBusy,
                        onClick: () => onSelectMany(ids, false),
                      },
                      t('clearSelection'),
                    )
                  : null,
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'wb-btn wb-btnSmall',
                    disabled: selectedCount === 0 || prefsBusy,
                    onClick: onShowSelected,
                  },
                  prefsBusy && selectedCount > 0 ? t('savingPreferences') : t('showSelected'),
                ),
              )
            : null,
        ),
        open
          ? h(
              'div',
              { id: 'wb-hidden-panel' },
              h('p', { className: 'wb-sectionSub wb-hiddenHint' }, t('hiddenHint')),
              h(
                'div',
                { className: 'wb-tableCard' },
                h(
                  'div',
                  { className: 'wb-tableScroll' },
                  h(
                    'table',
                    { className: 'wb-table wb-tableHidden' },
                    h('caption', { className: 'wb-srOnly' }, t('hiddenTitle', { count: workspaces.length })),
                    h(
                      'thead',
                      null,
                      h(
                        'tr',
                        null,
                        h(
                          'th',
                          { scope: 'col' },
                          h(
                            'label',
                            { className: 'wb-headCheck' },
                            h('input', {
                              type: 'checkbox',
                              className: 'wb-checkbox',
                              checked: allSelected,
                              disabled: prefsBusy,
                              'aria-label': t('selectAllHidden'),
                              ref: element => {
                                if (element) element.indeterminate = selectedCount > 0 && selectedCount < workspaces.length
                              },
                              onChange: event => onSelectMany(ids, event.target.checked),
                            }),
                            h('span', null, t('colWorkspace')),
                          ),
                        ),
                        h('th', { scope: 'col' }, t('colTotal')),
                        h('th', { scope: 'col' }, t('colCost')),
                        h('th', { scope: 'col' }, t('colActions')),
                      ),
                    ),
                    h(
                      'tbody',
                      null,
                      workspaces.map(group => {
                        const title =
                          group.id === 'unassigned'
                            ? t('unassignedWorkspace')
                            : group.title || t('unassignedWorkspace')
                        const accessibleName = group.path ? `${title} — ${group.path}` : title
                        return h(
                          'tr',
                          { className: 'wb-row', key: group.id },
                          h(
                            'td',
                            { className: 'wb-hiddenNameCell' },
                            h(
                              'div',
                              { className: 'wb-wsCellInner' },
                              h(
                                'label',
                                { className: 'wb-check wb-rowCheck' },
                                h('input', {
                                  type: 'checkbox',
                                  className: 'wb-checkbox',
                                  checked: selected.has(group.id),
                                  disabled: prefsBusy,
                                  'aria-label': t('selectNamed', { name: accessibleName }),
                                  onChange: event => onSelectMany([group.id], event.target.checked),
                                }),
                              ),
                              h(
                                'div',
                                { className: 'wb-hiddenGroup' },
                                h(
                                  'span',
                                  { className: 'wb-wsTitle' },
                                  h('span', null, title),
                                  group.registered || group.id === 'unassigned'
                                    ? null
                                    : h('span', { className: 'wb-tag' }, t('unregistered')),
                                ),
                                h(
                                  'span',
                                  { className: 'wb-wsSub' },
                                  h(
                                    'span',
                                    { className: 'wb-wsPath', title: group.path || t('unassignedHint') },
                                    group.path || t('unassignedHint'),
                                  ),
                                  h(
                                    'span',
                                    { className: 'wb-wsCount' },
                                    t('workspaceMeta', { sessions: group.sessions, calls: group.calls }),
                                  ),
                                ),
                              ),
                            ),
                          ),
                          h(
                            'td',
                            null,
                            h(
                              'span',
                              { title: `${exactNumber(group.totalTokens)} tokens` },
                              h('span', { 'aria-hidden': true }, compactNumber(group.totalTokens)),
                              h('span', { className: 'wb-srOnly' }, ` ${exactNumber(group.totalTokens)} tokens`),
                            ),
                          ),
                          h(
                            'td',
                            null,
                            h(
                              'span',
                              { title: `${exactNumber(group.cost)} CNY` },
                              h('span', { 'aria-hidden': true }, formatMoney(group.cost, data.currencySymbol)),
                              h('span', { className: 'wb-srOnly' }, ` ${exactNumber(group.cost)} CNY`),
                            ),
                          ),
                          h(
                            'td',
                            null,
                            h(
                              'button',
                              {
                                type: 'button',
                                className: 'wb-rowAction',
                                disabled: prefsBusy,
                                'aria-label': t('showNamed', { name: accessibleName }),
                                onClick: () => onShowOne(group.id),
                              },
                              t('show'),
                            ),
                          ),
                        )
                      }),
                    ),
                  ),
                ),
              ),
            )
          : null,
      )
    }

    function AllHiddenNotice({ t }) {
      return h(
        'div',
        { className: 'wb-state', role: 'status' },
        h(
          'span',
          { className: 'wb-stateIcon', 'aria-hidden': true },
          h(
            'svg',
            { width: 18, height: 18, viewBox: '0 0 18 18', fill: 'none' },
            h('path', { d: 'M3.5 14.5h11M5.5 14V9m4 5V5m4 9V7.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
          ),
        ),
        h(
          'div',
          { style: { minWidth: 0 } },
          h('div', { className: 'wb-stateTitle' }, t('allHidden')),
          h('p', { className: 'wb-stateText' }, t('allHiddenHint')),
        ),
      )
    }

    function ModelsSection({ data, t }) {
      const symbol = data.currencySymbol
      const factorOf = model =>
        model.rates && typeof model.rates.offPeakMultiplier === 'number' ? model.rates.offPeakMultiplier : 1
      return h(
        'section',
        { className: 'wb-section', 'aria-labelledby': 'wb-models-title' },
        h(
          'div',
          { className: 'wb-sectionHead' },
          h('h2', { id: 'wb-models-title' }, t('modelSection')),
          h('p', { className: 'wb-sectionSub' }, t('modelSectionHint')),
        ),
        h(
          'div',
          { className: 'wb-modelList' },
          data.models.map(model => {
            const rates = model.rates
            const discount =
              data.pricing.timeAware && rates && factorOf(model) < 1
                ? h('span', { className: 'wb-tag' }, t('offPeakTag', { factor: formatFactor(factorOf(model)) }))
                : null
            return h(
              'div',
              { className: 'wb-modelCard', key: model.key },
              h(
                'div',
                { className: 'wb-modelMain' },
                h(
                  'div',
                  { className: 'wb-modelHead' },
                  h('span', { className: 'wb-modelName' }, model.model),
                  h('span', { className: 'wb-modelProvider' }, `${t('modelProvider')} · ${model.provider}`),
                  h(
                    'span',
                    { className: `wb-tag${model.priced ? '' : ' wb-tag--warn'}` },
                    model.priced ? null : t('unpriced'),
                  ),
                  discount,
                ),
                rates
                  ? h(
                      'div',
                      { className: 'wb-modelRates' },
                      t('rates', {
                        input: formatMoney(rates.input, symbol),
                        cacheRead: formatMoney(rates.cacheRead, symbol),
                        cacheWrite: formatMoney(rates.cacheWrite, symbol),
                        output: formatMoney(rates.output, symbol),
                      }),
                    )
                  : null,
              ),
              h(
                'div',
                { className: 'wb-modelFigures' },
                h(
                  'span',
                  { className: 'wb-modelCost', title: `${exactNumber(model.cost)} CNY` },
                  formatMoney(model.cost, symbol),
                ),
                h(
                  'span',
                  { className: 'wb-modelMeta', title: `${exactNumber(model.totalTokens)} tokens` },
                  t('modelMeta', { calls: model.calls, tokens: compactNumber(model.totalTokens) }),
                ),
              ),
            )
          }),
        ),
        h(
          'p',
          { className: 'wb-note' },
          t('priceReference', { date: data.pricing.sourceDate }),
          ' ',
          data.pricing.timeAware ? t('priceTimeNote') : t('priceFlatNote'),
        ),
        data.pricing.customized ? h('p', { className: 'wb-note' }, t('customizedNote')) : null,
        h(
          'p',
          { className: 'wb-note' },
          `${t('priceCaveat')} `,
          h(
            'a',
            {
              className: 'wb-link',
              href: data.pricing.sourceUrl,
              target: '_blank',
              rel: 'noreferrer noopener',
            },
            `${t('officialLink')} ↗`,
          ),
        ),
      )
    }

    function EmptyState({ t, range, onShowAll, hasWarnings }) {
      const title = hasWarnings ? t('noDataWithWarnings') : t('noCalls')
      const hint = hasWarnings
        ? t('noDataWithWarningsHint')
        : range === 'all'
          ? t('noCallsHint')
          : t('noCallsFilteredHint')
      return h(
        'div',
        { className: 'wb-state', role: 'status' },
        h(
          'span',
          { className: 'wb-stateIcon', 'aria-hidden': true },
          h(
            'svg',
            { width: 18, height: 18, viewBox: '0 0 18 18', fill: 'none' },
            h('path', { d: 'M3.5 14.5h11M5.5 14V9m4 5V5m4 9V7.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
          ),
        ),
        h(
          'div',
          { style: { minWidth: 0 } },
          h('div', { className: 'wb-stateTitle' }, title),
          h('p', { className: 'wb-stateText' }, hint),
          range !== 'all'
            ? h('button', { type: 'button', className: 'wb-btn wb-btnSmall', onClick: onShowAll }, t('viewAll'))
            : null,
        ),
      )
    }

    function useBillingSummary(range, nonce) {
      const [state, setState] = useState({ data: null, busy: true, error: null })

      useEffect(() => {
        const controller = new AbortController()
        let alive = true
        setState(prev => ({
          data: prev.data && prev.data.range === range ? prev.data : null,
          busy: true,
          error: null,
        }))

        const requestUrl = `/api/workspace-billing/summary?range=${encodeURIComponent(range)}`
        fetch(requestUrl, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { accept: 'application/json' },
          signal: controller.signal,
        })
          .then(async response => {
            let payload = null
            let payloadFailure = null
            try {
              payload = await response.json()
            } catch (error) {
              payloadFailure = error
            }
            if (!response.ok) {
              const error = new Error(
                (payload && (payload.message || payload.error)) || `HTTP ${response.status}`,
              )
              error.wbInfo = {
                kind: 'http',
                status: response.status,
                code: payload && payload.error ? String(payload.error) : undefined,
              }
              throw error
            }
            if (!payload || payload.ok !== true) {
              const error = new Error(
                (payloadFailure && payloadFailure.message) ||
                  (payload && (payload.message || payload.error)) ||
                  'Invalid response',
              )
              error.wbInfo = { kind: 'invalid' }
              throw error
            }
            return payload
          })
          .then(payload => {
            if (!alive) return
            setState({ data: payload, busy: false, error: null })
          })
          .catch(error => {
            if (!alive) return
            const info = (error && error.wbInfo) || { kind: 'network' }
            setState(prev => ({
              ...prev,
              busy: false,
              error: {
                ...info,
                message: error && error.message ? String(error.message) : String(error),
                range,
              },
            }))
          })

        return () => {
          alive = false
          controller.abort()
        }
      }, [range, nonce])

      return state
    }

    function WorkspaceBillingPage(props) {
      const t = typeof props.t === 'function' ? props.t : key => key
      const [range, setRange] = useState('all')
      const [nonce, setNonce] = useState(0)
      const [expanded, setExpanded] = useState(() => new Set())
      const [selected, setSelected] = useState(() => new Set())
      const [prefsBusy, setPrefsBusy] = useState(false)
      const [preferenceError, setPreferenceError] = useState(null)
      const [visibilityStatus, setVisibilityStatus] = useState(null)
      const [focusAfterUpdate, setFocusAfterUpdate] = useState(null)
      const [hiddenOpen, setHiddenOpen] = useState(false)
      const [selectionLoaded, setSelectionLoaded] = useState(false)
      const selectionWrites = useRef({ busy: false, pending: null })
      const state = useBillingSummary(range, nonce)

      const data = state.data && state.data.range === range ? state.data : null
      const error = state.error && state.error.range === range ? state.error : null
      const busy = state.busy || (!data && !error)
      const hiddenIds = new Set(
        data && Array.isArray(data.hiddenWorkspaceIds) ? data.hiddenWorkspaceIds : [],
      )
      const visibleWorkspaces = data ? data.workspaces.filter(group => !hiddenIds.has(group.id)) : []
      const hiddenWorkspaces = data ? data.workspaces.filter(group => hiddenIds.has(group.id)) : []

      useEffect(() => {
        if (!data || selectionLoaded) return
        const saved = Array.isArray(data.selectedWorkspaceIds) ? data.selectedWorkspaceIds : []
        setSelected(new Set(saved))
        setSelectionLoaded(true)
      }, [data, selectionLoaded])

      useEffect(() => {
        if (data && hiddenWorkspaces.length === 0 && hiddenOpen) setHiddenOpen(false)
      }, [data, hiddenOpen, hiddenWorkspaces.length])

      useEffect(() => {
        if (!focusAfterUpdate || !data) return
        const actual = Array.isArray(data.hiddenWorkspaceIds)
          ? [...data.hiddenWorkspaceIds].sort()
          : []
        const expected = [...focusAfterUpdate.hidden].sort()
        if (
          actual.length !== expected.length ||
          actual.some((id, index) => id !== expected[index])
        ) {
          return
        }
        const getById =
          typeof document !== 'undefined' && typeof document.getElementById === 'function'
            ? id => document.getElementById(id)
            : () => null
        const heading =
          focusAfterUpdate.action === 'hide'
            ? getById('wb-hidden-toggle') || getById('wb-hidden-title') || getById('wb-workspaces-title')
            : getById('wb-workspaces-title')
        if (heading && typeof heading.focus === 'function') heading.focus()
        setFocusAfterUpdate(null)
      }, [data, focusAfterUpdate])

      function chooseRange(next) {
        if (next === range) return
        setExpanded(new Set())
        setPreferenceError(null)
        setVisibilityStatus(null)
        setFocusAfterUpdate(null)
        setRange(next)
      }

      function refresh() {
        setPreferenceError(null)
        setVisibilityStatus(null)
        setFocusAfterUpdate(null)
        setNonce(value => value + 1)
      }

      function toggleWorkspace(id) {
        setExpanded(previous => {
          const next = new Set(previous)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      function pumpSelectionWrites() {
        const queue = selectionWrites.current
        if (queue.busy) return
        queue.busy = true
        void (async () => {
          try {
            while (queue.pending !== null) {
              const ids = queue.pending
              queue.pending = null
              try {
                const response = await fetch('/api/workspace-billing/preferences', {
                  method: 'POST',
                  credentials: 'same-origin',
                  cache: 'no-store',
                  headers: { accept: 'application/json', 'content-type': 'application/json' },
                  body: JSON.stringify({ selectedWorkspaceIds: ids }),
                })
                let payload = null
                try {
                  payload = await response.json()
                } catch {
                  // The status code below is still an actionable failure.
                }
                if (!response.ok || !payload || payload.ok !== true) {
                  throw new Error(
                    (payload && (payload.message || payload.error)) || `HTTP ${response.status}`,
                  )
                }
                setPreferenceError(null)
              } catch (failure) {
                setPreferenceError(failure && failure.message ? String(failure.message) : String(failure))
              }
            }
          } finally {
            queue.busy = false
          }
        })()
      }

      function selectMany(ids, checked) {
        const next = new Set(selected)
        for (const id of ids) {
          if (checked) next.add(id)
          else next.delete(id)
        }
        setSelected(next)
        selectionWrites.current.pending = [...next].sort()
        pumpSelectionWrites()
      }

      async function changeVisibility({ hide = [], show = [] }) {
        if (prefsBusy) return
        const hideIds = [...new Set(hide)]
        const showIds = [...new Set(show)]
        if (hideIds.length === 0 && showIds.length === 0) return

        setPrefsBusy(true)
        setPreferenceError(null)
        setVisibilityStatus(null)
        setFocusAfterUpdate(null)
        try {
          const response = await fetch('/api/workspace-billing/preferences', {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ hide: hideIds, show: showIds }),
          })
          let payload = null
          try {
            payload = await response.json()
          } catch {
            // The status code below is still an actionable failure.
          }
          if (!response.ok || !payload || payload.ok !== true) {
            throw new Error(
              (payload && (payload.message || payload.error)) || `HTTP ${response.status}`,
            )
          }
          if (!Array.isArray(payload.hiddenWorkspaceIds)) {
            throw new Error('Invalid preference response')
          }
          const nextHidden = payload.hiddenWorkspaceIds.map(String)
          const action = hideIds.length > 0 ? 'hide' : 'show'
          const count = action === 'hide' ? hideIds.length : showIds.length
          const changed = new Set([...hideIds, ...showIds])
          setExpanded(previous => {
            const next = new Set(previous)
            for (const id of changed) next.delete(id)
            return next
          })
          setVisibilityStatus({ action, count })
          setFocusAfterUpdate({ action, hidden: nextHidden })
          setNonce(value => value + 1)
        } catch (failure) {
          setPreferenceError(failure && failure.message ? String(failure.message) : String(failure))
        } finally {
          setPrefsBusy(false)
        }
      }

      function hideSelected() {
        changeVisibility({
          hide: visibleWorkspaces.filter(group => selected.has(group.id)).map(group => group.id),
        })
      }

      function showSelected() {
        changeVisibility({
          show: hiddenWorkspaces.filter(group => selected.has(group.id)).map(group => group.id),
        })
      }

      return h(
        'div',
        { className: 'wb wb-page', 'aria-busy': busy || prefsBusy },
        h('style', null, CSS),
        h(
          'div',
          { className: 'wb-srOnly', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
          visibilityStatus
            ? t(visibilityStatus.action === 'hide' ? 'hiddenDone' : 'shownDone', {
                count: visibilityStatus.count,
              })
            : '',
        ),
        h(
          'div',
          { className: 'wb-content' },
          h(
            'header',
            { className: 'wb-head' },
            h(
              'div',
              null,
              h('h1', null, t('title')),
              h('p', { className: 'wb-sub' }, t('subtitle')),
            ),
            h(
              'div',
              { className: 'wb-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'wb-btn',
                  onClick: refresh,
                  disabled: busy,
                },
                h(RefreshIcon, { spinning: busy }),
                busy ? t('refreshing') : t('refresh'),
              ),
            ),
          ),
          h(
            'div',
            { className: 'wb-toolbar' },
            h(
              'div',
              { className: 'wb-chipGroup', role: 'group', 'aria-label': t('rangeGroup') },
              RANGES.map(id =>
                h(
                  'button',
                  {
                    key: id,
                    type: 'button',
                    className: 'wb-chip',
                    'aria-pressed': range === id,
                    onClick: () => chooseRange(id),
                  },
                  t(`range.${id}`),
                ),
              ),
            ),
            h(
              'div',
              { className: 'wb-sync', 'aria-live': 'polite' },
              data
                ? `${t('updatedAt', { time: formatTime(data.generatedAt) })}${state.busy ? ` · ${t('refreshShort')}` : ''}`
                : busy
                  ? t('loading')
                  : '',
            ),
          ),
          !data && error ? h(ErrorState, { error, t, onRetry: refresh }) : null,
          data && error
            ? h(
                'div',
                { className: 'wb-banner wb-banner--error', role: 'status' },
                h(
                  'div',
                  { className: 'wb-bannerBody' },
                  h('strong', null, t('refreshFailed')),
                  h('div', null, describeLoadError(error, t)),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'wb-btn wb-btnSmall',
                      onClick: refresh,
                    },
                    t('retry'),
                  ),
                ),
              )
            : null,
          !data && !error
            ? h(
                'div',
                { className: 'wb-state', role: 'status' },
                h(Spinner, null),
                h(
                  'div',
                  { style: { minWidth: 0 } },
                  h('div', { className: 'wb-stateTitle' }, t('loading')),
                  h('p', { className: 'wb-stateText' }, t('loadingHint')),
                ),
              )
            : null,
          data
            ? h(
                React.Fragment,
                null,
                h(WarningBanner, { t, warnings: data.warnings }),
                h(UnpricedBanner, { data, t }),
                preferenceError
                  ? h(
                      'div',
                      { className: 'wb-banner wb-banner--error', role: 'alert' },
                      h(
                        'div',
                        { className: 'wb-bannerBody' },
                        t('preferencesFailed', { message: preferenceError }),
                      ),
                    )
                  : null,
                data.totals.calls === 0
                  ? h(EmptyState, {
                      t,
                      range,
                      hasWarnings: Array.isArray(data.warnings) && data.warnings.length > 0,
                      onShowAll: () => chooseRange('all'),
                    })
                  : h(
                      React.Fragment,
                      null,
                      h(Overview, { data, t }),
                      visibleWorkspaces.length === 0
                        ? h(AllHiddenNotice, { t })
                        : h(WorkspaceTable, {
                            data,
                            t,
                            workspaces: visibleWorkspaces,
                            expanded,
                            onToggle: toggleWorkspace,
                            selected,
                            onSelectMany: selectMany,
                            onHideOne: id => changeVisibility({ hide: [id] }),
                            onHideSelected: hideSelected,
                            prefsBusy,
                          }),
                      h(HiddenWorkspaceList, {
                        data,
                        t,
                        workspaces: hiddenWorkspaces,
                        selected,
                        onSelectMany: selectMany,
                        onShowOne: id => changeVisibility({ show: [id] }),
                        onShowSelected: showSelected,
                        prefsBusy,
                        open: hiddenOpen,
                        onToggle: () => setHiddenOpen(value => !value),
                      }),
                      h(ModelsSection, { data, t }),
                    ),
                h(
                  'footer',
                  { className: 'wb-footer' },
                  h('span', null, t('footerPrivacy')),
                  h('span', null, t('footerTimezone', { timezone: data.timezone })),
                ),
              )
            : null,
        ),
      )
    }

    function WorkspaceBillingIcon({ size }) {
      const edge = Number.isFinite(size) ? size : 20
      return h(
        'svg',
        {
          width: edge,
          height: edge,
          viewBox: '0 0 36 36',
          fill: 'none',
          'aria-hidden': true,
          style: { display: 'block' },
        },
        h(
          'defs',
          null,
          h(
            'linearGradient',
            { id: 'wb-sidebar-bar', x1: 22, y1: 12, x2: 30, y2: 31, gradientUnits: 'userSpaceOnUse' },
            h('stop', { stopColor: '#5B82EF' }),
            h('stop', { offset: 1, stopColor: '#335ECF' }),
          ),
        ),
        h('rect', { x: 5.5, y: 23.2, width: 5.2, height: 7.3, rx: 1.7, fill: '#A9BDFF' }),
        h('rect', { x: 14.2, y: 17.4, width: 5.2, height: 13.1, rx: 1.7, fill: '#6B8EF2' }),
        h('rect', { x: 22.9, y: 12.8, width: 5.2, height: 17.7, rx: 1.7, fill: 'url(#wb-sidebar-bar)' }),
        h('circle', { cx: 26.7, cy: 9.6, r: 5.1, fill: '#F3B54A', stroke: '#ffffff', strokeWidth: 1.4 }),
        h('path', {
          d: 'M24.6 7.7 26.7 10.1l2.1-2.4M26.7 10.1v3.2M24.9 10.5h3.6',
          stroke: '#ffffff',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'workspace-billing: dictionaries')
        const t = ctx.locale.bind(NS)

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: 'workspace-billing',
              locale: NS,
            },
            WorkspaceBillingPage,
          ),
        )
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: 'workspace-billing',
              order: 30,
              locale: NS,
              label: () => t('panel'),
            },
            WorkspaceBillingIcon,
          ),
        )
      },
    }
  },
})
