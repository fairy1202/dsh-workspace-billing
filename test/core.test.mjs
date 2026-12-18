import assert from 'node:assert/strict'
import test from 'node:test'
import {
  aggregateBilling,
  buildPriceTable,
  costForUsage,
  extractSessionUsage,
  isPeakBeijing,
  normalizeUsage,
  rangeStart,
} from '../lib/core.js'

const FLASH_KEY = 'deepseek-account/deepseek-flash'
const PRO_KEY = 'deepseek-official/deepseek-v4-pro'
const NOW = Date.parse('2026-12-18T12:00:00Z') // Friday 20:00 in Beijing

function close(actual, expected, epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} is not within ${epsilon} of ${expected}`)
}

function usage(overrides = {}) {
  return {
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    ...overrides,
  }
}

test('DeepSeek peak windows use Beijing weekdays and exclusive end times', () => {
  const expected = new Map([
    ['2026-12-18T00:59:59Z', false], // 08:59 Friday
    ['2026-12-18T01:00:00Z', true], // 09:00
    ['2026-12-18T02:00:00Z', true], // 10:00
    ['2026-12-18T03:59:59Z', true], // 11:59
    ['2026-12-18T04:00:00Z', false], // 12:00 lunch
    ['2026-12-18T05:59:59Z', false], // 13:59
    ['2026-12-18T06:00:00Z', true], // 14:00
    ['2026-12-18T09:59:59Z', true], // 17:59
    ['2026-12-18T10:00:00Z', false], // 18:00
    ['2026-12-19T02:00:00Z', false], // Saturday
    ['2026-12-21T02:00:00Z', true], // Monday 10:00
  ])
  for (const [iso, isPeak] of expected) assert.equal(isPeakBeijing(Date.parse(iso)), isPeak, iso)
})

test('bundled rules price disjoint buckets and the off-peak multiplier', () => {
  const pricing = buildPriceTable({}, true)
  const rule = pricing.rules.get(FLASH_KEY)
  assert.ok(rule)
  assert.deepEqual(
    { input: rule.input, cacheRead: rule.cacheRead, cacheWrite: rule.cacheWrite, output: rule.output },
    { input: 2, cacheRead: 0.04, cacheWrite: 0, output: 8 },
  )

  const oneEach = normalizeUsage({
    inputTokens: 1_000_000,
    cacheReadTokens: 1_000_000,
    cacheWriteTokens: 1_000_000,
    outputTokens: 1_000_000,
    totalTokens: 999,
    reasoningTokens: 123,
  })
  close(costForUsage(oneEach, rule, Date.parse('2026-12-18T02:00:00Z'), true), 10.04)
  close(costForUsage(oneEach, rule, Date.parse('2026-12-18T12:00:00Z'), true), 5.02)
  close(costForUsage(oneEach, rule, Date.parse('2026-12-18T12:00:00Z'), false), 10.04)
})

test('price overrides merge by provider/model and reject malformed values', () => {
  const pricing = buildPriceTable({ [FLASH_KEY]: { output: 10 } }, true)
  const merged = pricing.rules.get(FLASH_KEY)
  assert.equal(merged.input, 2)
  assert.equal(merged.output, 10)
  assert.equal(merged.cacheRead, 0.04)
  assert.equal(merged.offPeakMultiplier, 0.5)
  assert.equal(pricing.customized, true)

  const custom = buildPriceTable({ 'my-provider/my-model': { input: 1.5, output: 6 } }, true)
  assert.deepEqual(
    { input: custom.rules.get('my-provider/my-model').input, offPeakMultiplier: custom.rules.get('my-provider/my-model').offPeakMultiplier },
    { input: 1.5, offPeakMultiplier: 1 },
  )

  assert.throws(() => buildPriceTable({ 'deepseek-flash': { input: 1 } }), /provider\/model/)
  assert.throws(() => buildPriceTable({ [FLASH_KEY]: { inpu: 1 } }), /unknown field/)
  assert.throws(() => buildPriceTable({ [FLASH_KEY]: { input: -1 } }), /non-negative/)
  assert.throws(() => buildPriceTable({ [FLASH_KEY]: { input: 1, offPeakMultiplier: 1.2 } }), /between 0 and 1/)
  assert.throws(() => buildPriceTable({ 'x/y': {} }, true), /at least one/)
})

test('session extraction skips inherited usage but keeps the latest title', () => {
  const peak = Date.parse('2026-12-18T02:00:00Z')
  const event = (seq, type, data) => ({ seq, type, time: peak + seq, data })
  const message = (provider, model) => ({ message: { source: { provider, model } } })
  const snapshot = {
    inheritedEventCount: 3,
    events: [
      event(0, 'session/title', { title: 'Parent title' }),
      event(1, 'assistant/message', {
        ...message('deepseek-account', 'deepseek-flash'),
        usage: usage({ inputTokens: 1_000_000 }),
      }),
      event(2, 'session/title', { title: 'Inherited title' }),
      event(3, 'assistant/message', {
        ...message('deepseek-account', 'deepseek-flash'),
        usage: usage({ inputTokens: 10, cacheReadTokens: 20, outputTokens: 5 }),
      }),
      event(4, 'session/title', { title: 'Own title' }),
      event(5, 'assistant/message', { ...message('deepseek-account', 'deepseek-flash') }),
      event(6, 'assistant/message', {
        ...message('deepseek-account', 'deepseek-flash'),
        usage: usage({ inputTokens: 7 }),
      }),
    ],
  }

  const extracted = extractSessionUsage(snapshot)
  assert.equal(extracted.title, 'Own title')
  assert.equal(extracted.usageEvents.length, 2)
  assert.deepEqual(extracted.usageEvents[0].usage, {
    inputTokens: 10,
    cacheReadTokens: 20,
    cacheWriteTokens: 0,
    outputTokens: 5,
  })
  assert.equal(extracted.usageEvents[1].usage.inputTokens, 7)
})

test('range starts use local calendar days', () => {
  const today = new Date(NOW)
  today.setHours(0, 0, 0, 0)
  assert.equal(rangeStart('today', NOW), today.getTime())
  assert.equal(rangeStart('all', NOW), null)
  const seven = new Date(today)
  seven.setDate(seven.getDate() - 6)
  assert.equal(rangeStart('7d', NOW), seven.getTime())
  const thirty = new Date(today)
  thirty.setDate(thirty.getDate() - 29)
  assert.equal(rangeStart('30d', NOW), thirty.getTime())
  assert.throws(() => rangeStart('year', NOW), /Unknown range/)
})

test('time ranges filter events before grouping without losing workspace totals', () => {
  const session = {
    id: 'session-range',
    cwd: '/tmp/range',
    title: 'Range test',
    createdAt: NOW,
    usageEvents: [
      { time: Date.parse('2026-12-08T02:00:00Z'), provider: 'deepseek-account', model: 'deepseek-flash', usage: usage({ inputTokens: 1_000_000 }) },
      { time: Date.parse('2026-12-17T12:00:00Z'), provider: 'deepseek-account', model: 'deepseek-flash', usage: usage({ inputTokens: 1_000_000 }) },
      { time: Date.parse('2026-12-18T01:00:00Z'), provider: 'deepseek-account', model: 'deepseek-flash', usage: usage({ inputTokens: 1_000_000 }) },
    ],
  }
  const build = range =>
    aggregateBilling({
      sessions: [session],
      workspaces: [],
      range,
      now: NOW,
      pricing: buildPriceTable({}, true),
    })

  assert.equal(build('all').totals.calls, 3)
  assert.equal(build('30d').totals.calls, 3)
  assert.equal(build('7d').totals.calls, 2)
  assert.equal(build('today').totals.calls, 1)
  close(build('all').totals.cost, 2 + 1 + 2)
  close(build('7d').totals.cost, 1 + 2)
  close(build('today').totals.cost, 2)
})

test('aggregation groups by workspace, attributes subagents, and surfaces unpriced models', () => {
  const peak = Date.parse('2026-12-18T02:00:00Z') // 10:00 Beijing
  const evening = Date.parse('2026-12-18T12:00:00Z') // 20:00 Beijing
  const at = (time, provider, model, value) => ({ time, provider, model, usage: value })

  const sessions = [
    {
      id: 's1',
      cwd: '/work/alpha',
      title: 'Alpha main',
      createdAt: peak,
      usageEvents: [
        at(peak, 'deepseek-account', 'deepseek-flash', usage({ inputTokens: 1_000_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 100_000, outputTokens: 500_000 })),
        at(evening, 'deepseek-account', 'deepseek-flash', usage({ outputTokens: 1_000_000 })),
      ],
    },
    {
      id: 's2',
      cwd: '/work/beta',
      title: 'Beta main',
      createdAt: peak,
      usageEvents: [
        at(Date.parse('2026-12-18T10:00:00Z'), 'deepseek-official', 'deepseek-v4-pro', usage({ inputTokens: 1_000_000, outputTokens: 200_000 })),
      ],
    },
    {
      id: 's3',
      cwd: '/work/alpha',
      title: 'Alpha subagent',
      origin: 'subagent',
      createdAt: peak,
      usageEvents: [at(peak, 'openai', 'gpt-x', usage({ inputTokens: 1_000_000 }))],
    },
    {
      id: 's4',
      cwd: '/unregistered/x',
      title: 'Unregistered cwd',
      createdAt: peak,
      usageEvents: [at(evening, 'deepseek-account', 'deepseek-flash', usage({ inputTokens: 1_000_000 }))],
    },
    {
      id: 's5',
      cwd: null,
      title: 'No cwd',
      createdAt: peak,
      usageEvents: [at(peak, 'deepseek-account', 'deepseek-flash', usage({ inputTokens: 1_000_000 }))],
    },
  ]
  const workspaces = [
    { id: 'w-alpha', title: 'Alpha workspace', path: '/work/alpha', sessionIds: ['s1', 's3'] },
    { id: 'w-beta', title: 'Beta workspace', path: '/work/beta', sessionIds: ['s2'] },
    { id: 'w-empty', title: 'Empty workspace', path: '/work/empty', sessionIds: [] },
  ]
  const report = aggregateBilling({
    sessions,
    workspaces,
    range: 'all',
    now: NOW,
    pricing: buildPriceTable({}, true),
  })

  assert.equal(report.totals.calls, 6)
  assert.equal(report.totals.sessions, 5)
  assert.equal(report.totals.workspaces, 4)
  assert.equal(report.totals.totalTokens, 7_800_000)
  assert.equal(report.totals.inputTokens, 5_000_000)
  assert.equal(report.totals.cacheReadTokens, 1_000_000)
  assert.equal(report.totals.cacheWriteTokens, 100_000)
  assert.equal(report.totals.outputTokens, 1_700_000)
  close(report.totals.cost, 20.24)

  assert.deepEqual(report.workspaces.map(group => group.id), ['w-alpha', 'w-beta', 'unassigned', 'path:/unregistered/x'])
  const alpha = report.workspaces[0]
  assert.equal(alpha.registered, true)
  assert.equal(alpha.sessions, 2)
  assert.equal(alpha.calls, 3)
  assert.equal(alpha.totalTokens, 4_600_000)
  close(alpha.cost, 10.04)
  assert.deepEqual(alpha.sessionItems.map(item => item.id), ['s1', 's3'])
  assert.equal(alpha.sessionItems[1].origin, 'subagent')

  const beta = report.workspaces[1]
  close(beta.cost, 7.2)
  assert.equal(beta.sessions, 1)

  const unassigned = report.workspaces[2]
  assert.equal(unassigned.title, null)
  assert.equal(unassigned.path, null)
  assert.equal(unassigned.registered, false)

  const unregistered = report.workspaces[3]
  assert.equal(unregistered.registered, false)
  assert.equal(unregistered.path, '/unregistered/x')

  assert.deepEqual(report.models.map(model => model.key), [FLASH_KEY, PRO_KEY, 'openai/gpt-x'])
  close(report.models[0].cost, 13.04)
  close(report.models[1].cost, 7.2)
  assert.equal(report.models[2].priced, false)
  assert.equal(report.models[2].rates, null)
  assert.deepEqual(report.unpriced, ['openai/gpt-x'])
  assert.equal(report.pricing.timeAware, true)
  assert.equal(report.pricing.sourceDate, '2026-12-18')
})

test('empty usage keeps a zero-cost report shape', () => {
  const report = aggregateBilling({
    sessions: [{ id: 'blank', cwd: '/tmp/empty', usageEvents: [] }],
    workspaces: [],
    range: 'all',
    now: NOW,
    pricing: buildPriceTable({}, true),
  })
  assert.equal(report.totals.calls, 0)
  assert.equal(report.totals.cost, 0)
  assert.equal(report.workspaces.length, 0)
  assert.equal(report.models.length, 0)
  assert.deepEqual(report.warnings, [])
})
