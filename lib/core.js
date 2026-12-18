/**
 * Pure billing math for Workspace billing.
 *
 * The Host reads provider usage from committed `assistant/message` events.
 * This module only turns those detached records into per-workspace totals;
 * it never reads files or calls a service, so it can be tested directly.
 */

import path from 'node:path'

export const RANGE_IDS = ['all', 'today', '7d', '30d']

export const TOKEN_FIELDS = ['inputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens']

/** Date on which the bundled DeepSeek price list below was checked. */
export const OFFICIAL_PRICE_DATE = '2026-12-18'

/** Public Chinese pricing page used as the reference for the bundled prices. */
export const OFFICIAL_PRICE_URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/'

const DUMMY_USAGE = Object.freeze({
  inputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
})

function deepSeekRule(key, model, input, cacheRead, output) {
  return Object.freeze({
    key,
    model,
    input,
    cacheRead,
    cacheWrite: 0,
    output,
    offPeakMultiplier: 0.5,
  })
}

/**
 * Bundled reference prices in CNY per million tokens. These are peak prices;
 * DeepSeek's documented off-peak rates are half the peak rates.
 *
 * The official models live under two provider ids (`deepseek-account` and
 * `deepseek-official`). The legacy model ids appear because the official
 * pricing page says requests using them are served and billed as Flash.
 */
export const DEFAULT_PRICE_RULES = Object.freeze([
  deepSeekRule('deepseek-account/deepseek-flash', 'deepseek-flash', 2, 0.04, 8),
  deepSeekRule('deepseek-official/deepseek-flash', 'deepseek-flash', 2, 0.04, 8),
  deepSeekRule('deepseek-account/deepseek-v4-pro', 'deepseek-v4-pro', 9, 0.3, 27),
  deepSeekRule('deepseek-official/deepseek-v4-pro', 'deepseek-v4-pro', 9, 0.3, 27),
  deepSeekRule('deepseek-account/deepseek-v4-flash', 'deepseek-v4-flash', 2, 0.04, 8),
  deepSeekRule('deepseek-official/deepseek-v4-flash', 'deepseek-v4-flash', 2, 0.04, 8),
  deepSeekRule('deepseek-account/deepseek-v4-flash-vision-exp', 'deepseek-v4-flash-vision-exp', 2, 0.04, 8),
  deepSeekRule('deepseek-official/deepseek-v4-flash-vision-exp', 'deepseek-v4-flash-vision-exp', 2, 0.04, 8),
])

/**
 * A small, cached Intl formatter for DeepSeek's official Beijing peak windows:
 * Monday-Friday, 09:00-12:00 and 14:00-18:00 (end exclusive).
 */
const BeijingClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai',
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
})

/**
 * Whether a timestamp falls in DeepSeek's published peak window.
 * Chinese public holidays are intentionally not modelled; callers state that
 * limitation in the UI.
 *
 * @param {number} time - epoch milliseconds
 * @returns {boolean}
 */
export function isPeakBeijing(time) {
  if (!Number.isFinite(time)) return false
  const parts = BeijingClock.formatToParts(new Date(time))
  let weekday = ''
  let hour = -1
  for (const part of parts) {
    if (part.type === 'weekday') weekday = part.value
    if (part.type === 'hour') hour = Number(part.value)
  }
  if (weekday === 'Sat' || weekday === 'Sun') return false
  if (!Number.isFinite(hour)) return false
  return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18)
}

/**
 * Validate and merge user price overrides into the bundled price list.
 *
 * Keys are exact `provider/model` strings. Omitted rate fields inherit the
 * bundled rule when one exists, otherwise they are zero. Omitted off-peak
 * multipliers inherit the bundled multiplier or default to 1 (flat pricing).
 *
 * @param {Record<string, unknown> | undefined | null} overrides
 * @param {boolean} [timeAwarePricing]
 * @returns {{rules: Map<string, Record<string, any>>, timeAwarePricing: boolean, customized: boolean}}
 */
export function buildPriceTable(overrides, timeAwarePricing = true) {
  const rules = new Map(DEFAULT_PRICE_RULES.map(rule => [rule.key, { ...rule }]))
  const safeOverrides = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {}
  const allowed = new Set(['input', 'cacheRead', 'cacheWrite', 'output', 'offPeakMultiplier'])
  const rateFields = ['input', 'cacheRead', 'cacheWrite', 'output']

  for (const [key, rawOverride] of Object.entries(safeOverrides)) {
    if (typeof key !== 'string' || !key.includes('/')) {
      throw new Error(`priceOverrides key "${String(key)}" must be "provider/model"`)
    }
    if (!rawOverride || typeof rawOverride !== 'object' || Array.isArray(rawOverride)) {
      throw new Error(`priceOverrides["${key}"] must be an object`)
    }
    for (const field of Object.keys(rawOverride)) {
      if (!allowed.has(field)) {
        throw new Error(`priceOverrides["${key}"] has unknown field "${field}"`)
      }
    }

    const base = rules.get(key)
    const next = base
      ? { ...base }
      : {
          key,
          model: key.slice(key.indexOf('/') + 1),
          input: 0,
          cacheRead: 0,
          cacheWrite: 0,
          output: 0,
          offPeakMultiplier: 1,
        }

    let hasRate = base !== undefined
    for (const field of rateFields) {
      if (!Object.hasOwn(rawOverride, field)) continue
      const value = rawOverride[field]
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new Error(`priceOverrides["${key}"].${field} must be a finite non-negative number`)
      }
      next[field] = value
      hasRate = true
    }
    if (Object.hasOwn(rawOverride, 'offPeakMultiplier')) {
      const value = rawOverride.offPeakMultiplier
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
        throw new Error(`priceOverrides["${key}"].offPeakMultiplier must be between 0 and 1`)
      }
      next.offPeakMultiplier = value
    }
    if (!hasRate) {
      throw new Error(`priceOverrides["${key}"] must set at least one of input, cacheRead, cacheWrite, output`)
    }
    rules.set(key, next)
  }

  return {
    rules,
    timeAwarePricing: timeAwarePricing !== false,
    customized: Object.keys(safeOverrides).length > 0,
  }
}

/**
 * Sanitize a provider TokenUsage into the four disjoint billable buckets.
 * `reasoningTokens` is not added again because providers report it inside
 * `outputTokens`. The total is always derived from these four fields rather
 * than trusting a potentially inconsistent provider total.
 *
 * @param {unknown} usage
 * @returns {{inputTokens:number, cacheReadTokens:number, cacheWriteTokens:number, outputTokens:number}}
 */
export function normalizeUsage(usage) {
  const source = usage && typeof usage === 'object' ? usage : {}
  const number = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)
  return {
    inputTokens: number(source.inputTokens),
    cacheReadTokens: number(source.cacheReadTokens),
    cacheWriteTokens: number(source.cacheWriteTokens),
    outputTokens: number(source.outputTokens),
  }
}

/** Additive token total for one sanitized usage record. */
export function usageTotal(usage) {
  return (
    (usage.inputTokens || 0) +
    (usage.cacheReadTokens || 0) +
    (usage.cacheWriteTokens || 0) +
    (usage.outputTokens || 0)
  )
}

/**
 * Calculate one call's estimated CNY cost from disjoint token buckets.
 *
 * @param {{inputTokens:number,cacheReadTokens:number,cacheWriteTokens:number,outputTokens:number}} usage
 * @param {Record<string, any>} rule
 * @param {number} time - event timestamp used for the peak/off-peak decision
 * @param {boolean} timeAware
 * @returns {number}
 */
export function costForUsage(usage, rule, time, timeAware) {
  let factor = 1
  if (timeAware && !isPeakBeijing(time)) {
    factor = typeof rule.offPeakMultiplier === 'number' ? rule.offPeakMultiplier : 1
  }
  return (
    ((usage.inputTokens || 0) * (rule.input || 0) +
      (usage.cacheReadTokens || 0) * (rule.cacheRead || 0) +
      (usage.cacheWriteTokens || 0) * (rule.cacheWrite || 0) +
      (usage.outputTokens || 0) * (rule.output || 0)) /
    1_000_000
  ) * factor
}

/**
 * Get the inclusive start of a filter range. All boundaries use the Host's
 * local calendar day, matching the "today" the user sees on this computer.
 *
 * @param {string} range
 * @param {number} now - epoch milliseconds
 * @returns {number | null} inclusive start, or null for all time
 */
export function rangeStart(range, now) {
  if (range === 'all') return null
  const daysBack = range === 'today' ? 0 : range === '7d' ? 6 : range === '30d' ? 29 : null
  if (daysBack === null) throw new Error(`Unknown range "${range}"`)
  const day = new Date(now)
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - daysBack)
  return day.getTime()
}

/**
 * Pull own, billable model usage out of a SessionLogSnapshot-shaped object.
 *
 * Events before the inherited prefix belong to a fork/seed and were already
 * billed to the source session, so they are excluded from this session's
 * totals. Title lookup intentionally considers the whole log: a forked log
 * carries its title in the inherited prefix too.
 *
 * @param {{inheritedEventCount?: number, events?: readonly any[]}} snapshot
 * @returns {{title: string | null, usageEvents: Array<{time:number, provider:string, model:string, usage:object}>}}
 */
export function extractSessionUsage(snapshot) {
  const events = Array.isArray(snapshot?.events) ? snapshot.events : []
  const inherited = Number.isFinite(snapshot?.inheritedEventCount) ? Number(snapshot.inheritedEventCount) : 0
  let title = null
  const usageEvents = []

  for (const event of events) {
    if (!event || typeof event !== 'object') continue
    if (event.type === 'session/title') {
      const value = event.data?.title
      if (typeof value === 'string' && value.trim()) title = value.trim()
    }
    if (typeof event.seq === 'number' && event.seq < inherited) continue
    if (event.type !== 'assistant/message') continue
    if (!event.data?.usage || typeof event.data.usage !== 'object') continue

    const source = event.data.message?.source
    const provider =
      typeof source?.provider === 'string' && source.provider ? source.provider : 'unknown'
    const model = typeof source?.model === 'string' && source.model ? source.model : 'unknown'
    const time = Number.isFinite(event.time) ? event.time : 0
    if (!Number.isFinite(time) || time <= 0) continue
    usageEvents.push({ time, provider, model, usage: normalizeUsage(event.data.usage) })
  }

  return { title, usageEvents }
}

function emptyTotals() {
  return {
    cost: 0,
    calls: 0,
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  }
}

function addUsage(target, usage, cost) {
  target.calls += 1
  target.cost += cost
  target.inputTokens += usage.inputTokens
  target.cacheReadTokens += usage.cacheReadTokens
  target.cacheWriteTokens += usage.cacheWriteTokens
  target.outputTokens += usage.outputTokens
  target.totalTokens += usageTotal(usage)
}

function normalizedPath(value) {
  return typeof value === 'string' && value ? path.resolve(value) : null
}

function publicRate(rule) {
  if (!rule) return null
  return {
    input: rule.input,
    cacheRead: rule.cacheRead,
    cacheWrite: rule.cacheWrite,
    output: rule.output,
    offPeakMultiplier: rule.offPeakMultiplier,
  }
}

/**
 * Aggregate already-read session usage by DSH workspace and range.
 *
 * @param {{
 *   sessions: Array<{id:string,cwd?:string|null,title?:string|null,createdAt?:number,origin?:string|null,usageEvents?:readonly any[]}>,
 *   workspaces: Array<{id:string,title?:string,path?:string|null,sessionIds?:readonly string[]}>,
 *   range: string,
 *   now: number,
 *   pricing: ReturnType<typeof buildPriceTable>,
 *   warnings?: Array<{sessionId:string,message:string}>,
 * }} input
 */
export function aggregateBilling(input) {
  const { sessions = [], workspaces = [], range, now, pricing, warnings = [] } = input
  const from = rangeStart(range, now)

  const workspaceByPath = new Map()
  const workspaceById = new Map()
  const ownerBySession = new Map()
  for (const workspace of workspaces) {
    if (!workspace || typeof workspace !== 'object') continue
    workspaceById.set(String(workspace.id), workspace)
    const workspacePath = normalizedPath(workspace.path)
    if (workspacePath) workspaceByPath.set(workspacePath, workspace)
    if (Array.isArray(workspace.sessionIds)) {
      for (const sessionId of workspace.sessionIds) ownerBySession.set(sessionId, workspace)
    }
  }

  const groups = new Map()
  const modelMap = new Map()
  const totals = { ...emptyTotals(), sessions: 0, workspaces: 0 }

  for (const session of sessions) {
    if (!session || typeof session !== 'object') continue
    const allEvents = Array.isArray(session.usageEvents) ? session.usageEvents : []
    const events = allEvents.filter(event => {
      const time = Number(event?.time)
      return Number.isFinite(time) && time > 0 && time <= now && (from === null || time >= from)
    })
    if (events.length === 0) continue

    const owned = ownerBySession.get(session.id)
    const cwdPath = normalizedPath(session.cwd)
    const workspace = owned || (cwdPath ? workspaceByPath.get(cwdPath) : undefined)
    let groupKey
    let group

    if (workspace) {
      groupKey = `workspace:${workspace.id}`
      group = groups.get(groupKey)
      if (!group) {
        group = {
          ...emptyTotals(),
          id: String(workspace.id),
          title:
            typeof workspace.title === 'string' && workspace.title
              ? workspace.title
              : cwdPath
                ? path.basename(cwdPath)
                : String(workspace.id),
          path: typeof workspace.path === 'string' ? workspace.path : session.cwd || null,
          registered: true,
          sessionItems: [],
        }
        groups.set(groupKey, group)
      }
    } else if (cwdPath) {
      groupKey = `path:${cwdPath}`
      group = groups.get(groupKey)
      if (!group) {
        group = {
          ...emptyTotals(),
          id: `path:${cwdPath}`,
          title: path.basename(cwdPath) || cwdPath,
          path: session.cwd,
          registered: false,
          sessionItems: [],
        }
        groups.set(groupKey, group)
      }
    } else {
      groupKey = 'unassigned'
      group = groups.get(groupKey)
      if (!group) {
        group = {
          ...emptyTotals(),
          id: 'unassigned',
          title: null,
          path: null,
          registered: false,
          sessionItems: [],
        }
        groups.set(groupKey, group)
      }
    }

    const sessionItem = {
      ...emptyTotals(),
      id: session.id,
      title: typeof session.title === 'string' && session.title ? session.title : null,
      createdAt: Number.isFinite(session.createdAt) ? session.createdAt : null,
      origin: typeof session.origin === 'string' ? session.origin : null,
      lastUsedAt: 0,
      models: [],
    }
    const usedModels = new Set()

    for (const event of events) {
      const usage = normalizeUsage(event.usage)
      const provider = typeof event.provider === 'string' && event.provider ? event.provider : 'unknown'
      const model = typeof event.model === 'string' && event.model ? event.model : 'unknown'
      const key = `${provider}/${model}`
      const rule = pricing.rules.get(key) || null
      const cost = rule ? costForUsage(usage, rule, Number(event.time), pricing.timeAwarePricing) : 0

      addUsage(totals, usage, cost)
      addUsage(group, usage, cost)
      addUsage(sessionItem, usage, cost)
      usedModels.add(key)
      sessionItem.lastUsedAt = Math.max(sessionItem.lastUsedAt, Number(event.time))

      let modelEntry = modelMap.get(key)
      if (!modelEntry) {
        modelEntry = {
          ...emptyTotals(),
          key,
          provider,
          model,
          priced: rule !== null,
          rates: publicRate(rule),
        }
        modelMap.set(key, modelEntry)
      }
      addUsage(modelEntry, usage, cost)
    }

    sessionItem.models = [...usedModels].sort()
    group.sessionItems.push(sessionItem)
  }

  const workspaceList = [...groups.values()].map(group => {
    group.sessionItems.sort(
      (a, b) => b.cost - a.cost || b.totalTokens - a.totalTokens || b.lastUsedAt - a.lastUsedAt,
    )
    return { ...group, sessions: group.sessionItems.length }
  })
  workspaceList.sort(
    (a, b) =>
      b.cost - a.cost ||
      b.totalTokens - a.totalTokens ||
      String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN'),
  )

  totals.sessions = workspaceList.reduce((sum, group) => sum + group.sessions, 0)
  totals.workspaces = workspaceList.length

  const models = [...modelMap.values()].sort(
    (a, b) => b.cost - a.cost || b.calls - a.calls || a.key.localeCompare(b.key),
  )
  const unpriced = models.filter(model => !model.priced).map(model => model.key)

  let timezone = 'local'
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone
  } catch {
    // Non-Intl runtimes keep the harmless fallback.
  }

  return {
    ok: true,
    generatedAt: now,
    range,
    from,
    to: now,
    timezone,
    currency: 'CNY',
    currencySymbol: '¥',
    pricing: {
      sourceDate: OFFICIAL_PRICE_DATE,
      sourceUrl: OFFICIAL_PRICE_URL,
      timeAware: pricing.timeAwarePricing,
      customized: Boolean(pricing.customized),
    },
    totals,
    workspaces: workspaceList,
    models,
    unpriced,
    warnings,
  }
}

/**
 * Convenience for tests and small callers: build an empty report shape.
 * Not used by the Host path.
 */
export function emptyAggregate(now = Date.now()) {
  return aggregateBilling({
    sessions: [],
    workspaces: [],
    range: 'all',
    now,
    pricing: buildPriceTable({}, true),
  })
}

// Keep the frozen bucket shape reachable for callers that want a zero usage.
export const ZERO_USAGE = DUMMY_USAGE
