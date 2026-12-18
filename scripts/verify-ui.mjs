/**
 * Headless smoke test of the Client panel in a tiny hook harness.
 *
 * The DSH Web page could not be controlled directly in this session, so this
 * script renders the actual Client component functions and exercises their
 * state transitions with a fetch mock. It is not a visual check and does not
 * replace a browser; it catches runtime reference errors and broken branches.
 */

import assert from 'node:assert/strict'

let loaded
globalThis.window = {
  __ModuleLoader__: {
    load(entry) {
      loaded = entry
    },
  },
}
globalThis.document = { documentElement: { lang: 'zh-CN' } }
await import('../client.js')

function createElement(type, props, ...children) {
  return { type, props: props || {}, children }
}

function collectPlugin(React) {
  const plugin = loaded.factory(id => {
    if (id === 'react') return React
    throw new Error(`Unexpected client import: ${id}`)
  })
  const registrations = []
  let dictionaries
  plugin.apply({
    effect(fn) {
      return fn()
    },
    locale: {
      register(_ns, value) {
        dictionaries = value
        return () => {}
      },
      bind() {
        return key => key
      },
    },
    slots: {
      inject(_slot, callback) {
        callback()
        return () => {}
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  })
  return {
    plugin,
    dictionaries,
    main: registrations.find(item => item.options.name === 'main').component,
    sidebar: registrations.find(item => item.options.name === 'sidebar.panellist').component,
  }
}

function makeT(dictionary) {
  return (key, params) => {
    const template = Object.hasOwn(dictionary, key) ? dictionary[key] : key
    return template.replace(/\{(\w+)\}/g, (_match, name) =>
      params && Object.hasOwn(params, name) ? String(params[name]) : `{${name}}`,
    )
  }
}

const FIXED_NOW = Date.parse('2026-12-18T12:00:00Z')
const TOKENS = {
  inputTokens: 1_000_000,
  cacheReadTokens: 2_000_000,
  cacheWriteTokens: 50_000,
  outputTokens: 300_000,
  totalTokens: 3_350_000,
}
const RATES = { input: 2, cacheRead: 0.04, cacheWrite: 0, output: 8, offPeakMultiplier: 0.5 }

function makeReport(range = 'all', hiddenWorkspaceIds = [], selectedWorkspaceIds = []) {
  const firstSession = {
    ...TOKENS,
    id: 'session-demo-1',
    title: '帮我开发一个工作区计费插件',
    createdAt: FIXED_NOW - 80_000,
    origin: 'subagent',
    lastUsedAt: FIXED_NOW - 10_000,
    models: ['deepseek-account/deepseek-flash'],
    calls: 4,
    cost: 1.2345,
  }
  const secondSession = {
    ...TOKENS,
    id: 'session-demo-2',
    title: '检查本地会话日志',
    createdAt: FIXED_NOW - 120_000,
    origin: null,
    lastUsedAt: FIXED_NOW - 50_000,
    models: ['deepseek-account/deepseek-flash'],
    calls: 1,
    cost: 0.42,
  }
  const workspaces = [
    {
      ...TOKENS,
      id: 'ws-1',
      title: '工作区计费',
      path: '/Users/fairy/Documents/deepseek-harness/工作区计费',
      registered: true,
      sessions: 2,
      calls: 5,
      cost: 1.6545,
      sessionItems: [firstSession, secondSession],
    },
    {
      ...TOKENS,
      id: 'path:/Users/fairy/Downloads/未登记',
      title: '未登记',
      path: '/Users/fairy/Downloads/未登记',
      registered: false,
      sessions: 1,
      calls: 1,
      cost: 0.5,
      sessionItems: [{ ...secondSession, id: 'session-demo-3', title: null, cost: 0.5, origin: null }],
    },
  ]
  const models = [
    {
      ...TOKENS,
      key: 'deepseek-account/deepseek-flash',
      provider: 'deepseek-account',
      model: 'deepseek-flash',
      calls: 6,
      cost: 2.1545,
      priced: true,
      rates: RATES,
    },
    {
      ...TOKENS,
      key: 'my-provider/my-model',
      provider: 'my-provider',
      model: 'my-model',
      calls: 1,
      cost: 0,
      priced: false,
      rates: null,
    },
  ]
  return {
    ok: true,
    generatedAt: FIXED_NOW,
    range,
    from: null,
    to: FIXED_NOW,
    timezone: 'Asia/Shanghai',
    currency: 'CNY',
    currencySymbol: '¥',
    pricing: {
      sourceDate: '2026-12-18',
      sourceUrl: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/',
      timeAware: true,
      customized: true,
    },
    totals: {
      ...TOKENS,
      cost: 2.1545,
      calls: 6,
      sessions: 3,
      workspaces: 2,
    },
    workspaces,
    models,
    unpriced: ['my-provider/my-model'],
    hiddenWorkspaceIds,
    selectedWorkspaceIds,
    warnings: [],
  }
}

function createHarness(React, Page, t) {
  const stateSlots = []
  const refSlots = []
  const depsSlots = []
  const cleanups = new Map()
  let cursor = 0
  let queuedEffects = []

  const hooks = {
    useState(initial) {
      const index = cursor++
      if (!(index in stateSlots)) {
        stateSlots[index] = typeof initial === 'function' ? initial() : initial
      }
      const setState = value => {
        const next = typeof value === 'function' ? value(stateSlots[index]) : value
        if (Object.is(next, stateSlots[index])) return
        stateSlots[index] = next
        harness.dirty = true
      }
      return [stateSlots[index], setState]
    },
    useRef(initial) {
      const index = cursor++
      if (!(index in refSlots)) refSlots[index] = { current: initial }
      return refSlots[index]
    },
    useEffect(effect, deps) {
      const index = cursor++
      const previous = depsSlots[index]
      const changed =
        previous === undefined ||
        !deps ||
        !previous ||
        deps.length !== previous.length ||
        deps.some((value, i) => !Object.is(value, previous[i]))
      if (changed) {
        depsSlots[index] = deps
        queuedEffects.push([index, effect])
      }
    },
  }

  const harness = {
    React: {
      Fragment: 'wb-fragment',
      createElement,
      useState: hooks.useState,
      useRef: hooks.useRef,
      useEffect: hooks.useEffect,
    },
    dirty: false,
    stateSlots,
    tree: null,
    unhandled: false,
    async render() {
      for (let iteration = 0; iteration < 20; iteration++) {
        cursor = 0
        queuedEffects = []
        harness.dirty = false
        harness.tree = Page({ t })
        const effects = queuedEffects.slice()
        queuedEffects = []
        for (const [index, effect] of effects) {
          const previous = cleanups.get(index)
          if (typeof previous === 'function') previous()
          cleanups.delete(index)
          const cleanup = effect()
          if (typeof cleanup === 'function') cleanups.set(index, cleanup)
        }
        await new Promise(resolve => setTimeout(resolve, 0))
        if (!harness.dirty) return harness.tree
      }
      throw new Error('component did not settle')
    },
    dispose() {
      for (const cleanup of cleanups.values()) cleanup()
      cleanups.clear()
    },
  }
  return harness
}

function expand(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return null
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(expand).filter(part => part !== null)
  if (typeof node.type === 'function') {
    return expand(node.type({ ...node.props, children: node.children }))
  }
  return {
    type: node.type,
    props: node.props,
    children: node.children.map(expand).filter(part => part !== null),
  }
}

function textOf(tree) {
  if (tree === null || tree === undefined) return ''
  if (typeof tree === 'string') return tree
  if (Array.isArray(tree)) return tree.map(textOf).join(' ')
  if (tree.type === 'style') return ''
  return tree.children.map(textOf).join(' ')
}

function findButtons(tree, result = []) {
  if (!tree || typeof tree !== 'object') return result
  if (Array.isArray(tree)) {
    for (const item of tree) findButtons(item, result)
    return result
  }
  if (tree.type === 'button') result.push(tree)
  for (const child of tree.children || []) findButtons(child, result)
  return result
}

function findCheckboxes(tree, result = []) {
  if (!tree || typeof tree !== 'object') return result
  if (Array.isArray(tree)) {
    for (const item of tree) findCheckboxes(item, result)
    return result
  }
  if (tree.type === 'input' && tree.props.type === 'checkbox') result.push(tree)
  for (const child of tree.children || []) findCheckboxes(child, result)
  return result
}

function findByText(buttons, text) {
  return buttons.find(button => textOf(button).includes(text))
}

async function scenarioSuccess() {
  const calls = []
  const hidden = new Set()
  const savedSelection = new Set()
  const focusedIds = []
  globalThis.document.getElementById = id => ({
    id,
    focus() {
      focusedIds.push(id)
    },
  })
  const fetchMock = async (url, options = {}) => {
    calls.push({ url, options })
    const parsed = new URL(url, 'http://local')
    if (parsed.pathname === '/api/workspace-billing/preferences') {
      assert.equal(options.method, 'POST')
      assert.equal(options.credentials, 'same-origin')
      const body = JSON.parse(options.body)
      for (const id of body.hide || []) hidden.add(id)
      for (const id of body.show || []) hidden.delete(id)
      if (Array.isArray(body.selectedWorkspaceIds)) {
        savedSelection.clear()
        for (const id of body.selectedWorkspaceIds) savedSelection.add(id)
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          hiddenWorkspaceIds: [...hidden].sort(),
          selectedWorkspaceIds: [...savedSelection].sort(),
        }),
      }
    }
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'same-origin')
    const range = parsed.searchParams.get('range') || 'all'
    return {
      ok: true,
      status: 200,
      json: async () => makeReport(range, [...hidden].sort(), [...savedSelection].sort()),
    }
  }
  globalThis.fetch = fetchMock

  // Build the plugin once with our harness React so its component closes over this React.
  let harness
  const ReactProxy = {
    Fragment: 'wb-fragment',
    createElement,
    useState: (...args) => harness.React.useState(...args),
    useRef: (...args) => harness.React.useRef(...args),
    useEffect: (...args) => harness.React.useEffect(...args),
  }
  const captured = collectPlugin(ReactProxy)
  const t = makeT(captured.dictionaries.zh)
  harness = createHarness(ReactProxy, captured.main, t)
  await harness.render()

  let tree = expand(harness.tree)
  let text = textOf(tree)
  assert.ok(text.includes('工作区计费'), 'panel title should render')
  assert.ok(text.includes('估算费用'), 'cost summary should render')
  assert.ok(text.includes('按工作区'), 'workspace section should render')
  assert.ok(text.includes('模型与单价'), 'model section should render')
  assert.ok(text.includes('deepseek-flash'), 'model name should render')
  assert.ok(text.includes('未配置单价'), 'unpriced warning should render')
  assert.ok(text.includes('¥2.15'), 'fixture total cost should render')
  assert.ok(text.indexOf('有模型未配置单价') < text.indexOf('用量概览'), 'unpriced warning should sit before the overview')
  assert.ok(text.includes('含未定价模型'), 'cost headline should carry a warning pill for unpriced models')
  assert.ok(text.includes('3,350,000 tokens'), 'accessible exact token count should render')
  assert.equal(calls.length, 1)
  assert.ok(calls[0].url.includes('range=all'))

  // Click the workspace disclosure button, re-render with the expanded state,
  // then verify that the session list appears.
  const closedButtons = findButtons(tree)
  const expandButton = closedButtons.find(button => button.props['aria-expanded'] === false)
  assert.ok(expandButton, 'workspace disclosure button should exist')
  const expandButtonText = textOf(expandButton)
  assert.ok(expandButtonText.includes('展开会话明细'), 'disclosure accessible name should include the action')
  assert.ok(expandButtonText.includes('/Users/fairy/Documents/deepseek-harness/工作区计费'), 'disclosure accessible name should include the path')
  assert.ok(expandButtonText.includes('2 个会话 · 5 次调用'), 'disclosure accessible name should include its counts')
  assert.equal(expandButton.props['aria-label'], undefined, 'visible content should not be overridden by an aria-label')
  assert.equal(expandButton.props['aria-controls'], undefined, 'closed row should not point at missing detail markup')
  expandButton.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.ok(text.includes('所选时间范围内有模型调用的会话'), 'expanded session hint should appear')
  assert.ok(text.includes('帮我开发一个工作区计费插件'), 'session title should appear')
  assert.ok(text.includes('子会话'), 'subagent badge should appear')

  // Collapse it again.
  const openButton = findButtons(tree).find(button => button.props['aria-expanded'] === true)
  assert.ok(openButton)
  assert.equal(openButton.props['aria-controls'], 'wb-ws-details-0')
  openButton.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  assert.ok(!textOf(tree).includes('所选时间范围内有模型调用的会话'), 'details should close again')
  assert.ok(!textOf(tree).includes('帮我开发一个工作区计费插件'), 'session title should disappear when collapsed')
  assert.equal(
    findButtons(tree).find(button => button.props['aria-expanded'] === false).props['aria-controls'],
    undefined,
    'aria-controls should be removed again when closed',
  )

  // Switch time range and verify the fetch URL and rendered state move together.
  const weekButton = findByText(findButtons(tree), '近 7 天')
  assert.ok(weekButton, '7-day range button should exist')
  weekButton.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  assert.equal(calls.length, 2)
  assert.ok(calls[1].url.includes('range=7d'))
  assert.ok(textOf(tree).includes('近 7 天'))

  // Refresh button triggers a new read of the current range.
  const refreshButton = findButtons(tree).find(button =>
    button.props.className && button.props.className.includes('wb-btn') && !button.props.disabled,
  )
  assert.ok(refreshButton, 'refresh button should exist and be enabled')
  refreshButton.props.onClick()
  await harness.render()
  assert.equal(calls.length, 3)
  assert.ok(calls[2].url.includes('range=7d'))
  tree = expand(harness.tree)

  // Select all visible workspaces. Selection is persisted immediately, so
  // the same ids stay selected after they move between visible/hidden lists.
  let selectAll = findCheckboxes(tree).find(
    box => box.props['aria-label'] === '选择全部显示中的工作区',
  )
  assert.ok(selectAll, 'visible select-all checkbox should exist')
  selectAll.props.onChange({ target: { checked: true } })
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.equal(calls.length, 4)
  assert.equal(calls[3].options.method, 'POST')
  assert.deepEqual(JSON.parse(calls[3].options.body).selectedWorkspaceIds.sort(), [
    'path:/Users/fairy/Downloads/未登记',
    'ws-1',
  ].sort())
  assert.deepEqual([...savedSelection].sort(), [
    'path:/Users/fairy/Downloads/未登记',
    'ws-1',
  ].sort())
  assert.ok(text.includes('已选 2 项'))

  // Batch-hide all visible workspaces. The hidden list is a collapsed entry
  // until requested; its badge remembers that two hidden items are selected.
  let hideButton = findButtons(tree).find(button => textOf(button).trim() === '隐藏所选')
  assert.ok(hideButton && hideButton.props.disabled !== true, 'batch hide should be enabled')
  await hideButton.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.equal(calls.length, 6)
  assert.equal(calls[4].options.method, 'POST')
  assert.ok(text.includes('所有工作区都已隐藏'))
  assert.ok(text.includes('已隐藏的工作区（2）'))
  assert.ok(text.includes('已隐藏 2 个工作区'), 'success should be announced in the live region')
  assert.ok(text.includes('2 个已隐藏，仍计入合计'), 'overview should say hidden items still count')
  assert.equal(focusedIds.at(-1), 'wb-hidden-toggle', 'focus should move to the collapsed hidden-list entry after hiding')
  assert.equal(
    findCheckboxes(tree).some(box => box.props['aria-label'] === '选择全部已隐藏的工作区'),
    false,
    'hidden list content should only appear after clicking its entry',
  )
  assert.equal(
    findButtons(tree).some(button => textOf(button).trim() === '显示所选'),
    false,
    'hidden bulk actions should only appear after opening the entry',
  )
  let hiddenToggle = findButtons(tree).find(button => button.props.id === 'wb-hidden-toggle')
  assert.ok(hiddenToggle, 'collapsed hidden-list entry should exist')
  assert.equal(hiddenToggle.props['aria-expanded'], false)
  assert.equal(hiddenToggle.props['aria-controls'], undefined)
  assert.ok(textOf(hiddenToggle).includes('已选 2 项'), 'collapsed entry should remember the selected count')
  assert.equal(
    findButtons(tree).some(
      button =>
        typeof button.props.className === 'string' &&
        button.props.className.includes('wb-wsToggle'),
    ),
    false,
    'hidden rows should leave the visible table',
  )

  // Open the hidden list only after clicking the entry.
  hiddenToggle.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.equal(calls.length, 6, 'opening the hidden list should not refetch')
  hiddenToggle = findButtons(tree).find(button => button.props.id === 'wb-hidden-toggle')
  assert.equal(hiddenToggle.props['aria-expanded'], true)
  assert.equal(hiddenToggle.props['aria-controls'], 'wb-hidden-panel')
  let hiddenSelectAll = findCheckboxes(tree).find(
    box => box.props['aria-label'] === '选择全部已隐藏的工作区',
  )
  assert.ok(hiddenSelectAll, 'hidden select-all checkbox should exist after opening')
  assert.equal(hiddenSelectAll.props.checked, true, 'hidden rows should already be selected')
  assert.ok(text.includes('/Users/fairy/Downloads/未登记'))
  const showButton = findButtons(tree).find(
    button => textOf(button).trim() === '显示所选' && button.props.disabled !== true,
  )
  assert.ok(showButton, 'batch show should be enabled by the remembered selection')

  // Batch-show all hidden workspaces; the remembered selection stays checked.
  await showButton.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.equal(calls.length, 8)
  assert.ok(text.includes('按工作区'))
  assert.ok(!text.includes('已隐藏的工作区（'))
  assert.ok(text.includes('已显示 2 个工作区'), 'show success should be announced in the live region')
  assert.equal(focusedIds.at(-1), 'wb-workspaces-title', 'focus should return to the workspace heading after showing')
  selectAll = findCheckboxes(tree).find(
    box => box.props['aria-label'] === '选择全部显示中的工作区',
  )
  assert.equal(selectAll.props.checked, true, 'selection should survive moving back to visible')
  assert.equal(
    findButtons(tree).filter(
      button =>
        typeof button.props.className === 'string' &&
        button.props.className.includes('wb-wsToggle'),
    ).length,
    2,
    'visible table should be restored',
  )

  // Single-row hide; selection is remembered even while the hidden drawer is closed.
  const rowHide = findButtons(tree).find(
    button =>
      typeof button.props.className === 'string' &&
      button.props.className.includes('wb-rowAction') &&
      textOf(button).trim() === '隐藏',
  )
  assert.ok(rowHide, 'per-row hide action should exist')
  await rowHide.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.equal(calls.length, 10)
  assert.ok(text.includes('已隐藏的工作区（1）'))
  assert.ok(text.includes('已隐藏 1 个工作区'))
  assert.equal(focusedIds.at(-1), 'wb-hidden-toggle')
  selectAll = findCheckboxes(tree).find(
    box => box.props['aria-label'] === '选择全部显示中的工作区',
  )
  assert.equal(selectAll.props.checked, true, 'the remaining visible selected row should stay checked')
  hiddenToggle = findButtons(tree).find(button => button.props.id === 'wb-hidden-toggle')
  assert.equal(hiddenToggle.props['aria-expanded'], false, 'drawer should close again after the hidden list emptied')
  assert.ok(textOf(hiddenToggle).includes('已选 1 项'))
  assert.equal(
    findCheckboxes(tree).some(box => box.props['aria-label'] === '选择全部已隐藏的工作区'),
    false,
  )

  // Re-open the entry and show the single hidden row.
  hiddenToggle.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  hiddenSelectAll = findCheckboxes(tree).find(
    box => box.props['aria-label'] === '选择全部已隐藏的工作区',
  )
  assert.equal(hiddenSelectAll.props.checked, true, 'hidden row should remember its selection')
  const rowShow = findButtons(tree).find(
    button =>
      typeof button.props.className === 'string' &&
      button.props.className.includes('wb-rowAction') &&
      textOf(button).trim() === '显示',
  )
  assert.ok(rowShow, 'per-row show action should exist')
  await rowShow.props.onClick()
  await harness.render()
  tree = expand(harness.tree)
  assert.equal(calls.length, 12)
  assert.ok(!textOf(tree).includes('已隐藏的工作区（'))
  assert.ok(textOf(tree).includes('已显示 1 个工作区'))
  assert.equal(focusedIds.at(-1), 'wb-workspaces-title')
  selectAll = findCheckboxes(tree).find(
    box => box.props['aria-label'] === '选择全部显示中的工作区',
  )
  assert.equal(selectAll.props.checked, true)

  // Reload simulation: a fresh component instance reads the remembered
  // selection back from the Host summary.
  harness.dispose()
  harness = createHarness(ReactProxy, captured.main, t)
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.equal(calls.length, 13)
  const reloadedSelectAll = findCheckboxes(tree).find(
    box => box.props['aria-label'] === '选择全部显示中的工作区',
  )
  assert.ok(reloadedSelectAll)
  assert.equal(reloadedSelectAll.props.checked, true, 'saved selection should be restored after reload')
  assert.ok(text.includes('已选 2 项'))
  assert.ok(text.includes('工作区计费'))

  harness.dispose()
  return 'success state, expansion, range switching, refresh, collapsed hidden list, remembered selection, batch/row hide and show'
}

async function scenarioEmptyAndError() {
  let harness
  const ReactProxy = {
    Fragment: 'wb-fragment',
    createElement,
    useState: (...args) => harness.React.useState(...args),
    useRef: (...args) => harness.React.useRef(...args),
    useEffect: (...args) => harness.React.useEffect(...args),
  }
  const captured2 = collectPlugin(ReactProxy)
  const t = makeT(captured2.dictionaries.zh)
  harness = createHarness(ReactProxy, captured2.main, t)

  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ...makeReport('all'), totals: { ...makeReport('all').totals, calls: 0 }, workspaces: [], models: [] }) })
  await harness.render()
  let tree = expand(harness.tree)
  let text = textOf(tree)
  assert.ok(text.includes('这个时间范围内还没有模型调用'))
  assert.ok(text.includes('开始使用 DSH 对话后'))
  harness.dispose()

  harness = createHarness(ReactProxy, captured2.main, t)
  globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({ ok: false, error: 'SUMMARY_FAILED', message: 'boom' }) })
  await harness.render()
  tree = expand(harness.tree)
  text = textOf(tree)
  assert.ok(text.includes('无法读取用量统计'))
  assert.ok(text.includes('HTTP 500'))
  assert.ok(text.includes('重试'))
  harness.dispose()

  return 'empty and error states'
}

console.log(await scenarioSuccess())
console.log(await scenarioEmptyAndError())
console.log('Client panel smoke checks passed')
