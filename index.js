/**
 * Workspace billing — Host half.
 *
 * Reads committed token-usage reports from local DSH session logs and serves
 * one owner-only, same-origin read endpoint for the Workspace billing panel.
 * The plugin never makes a model request and never rewrites session data.
 */

import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  RANGE_IDS,
  aggregateBilling,
  buildPriceTable,
  extractSessionUsage,
} from './lib/core.js'

const ROUTE_PREFIX = '/api/workspace-billing'
const CACHE_CONCURRENCY = 4
const ALLOWED_RANGES = new Set(RANGE_IDS)

const PRICE_OVERRIDE_HELP =
  '可选：覆盖内置模型单价，单位为人民币元 / 百万 tokens。键必须写成 provider/model，例如 deepseek-account/deepseek-flash。可包含 input、cacheRead、cacheWrite、output、offPeakMultiplier；未写的费率沿用内置值（新模型为 0）。'

const TIME_AWARE_HELP =
  '默认 true：按 DeepSeek 官方北京时间高峰/闲时规则计价（工作日 09:00–12:00、14:00–18:00 为高峰，其余时间按 offPeakMultiplier）。设为 false 时始终按配置单价的平价计算。'

/**
 * A plugin installed from a local directory is resolved from that directory,
 * not from the DSH install. Load packages shipped with this running DSH
 * instead of adding duplicate dependencies to the bundle. The bare import is
 * kept first so an ordinary package install still works.
 *
 * @param {string} specifier
 * @returns {Promise<any>}
 */
async function importShippedModule(specifier) {
  try {
    return await import(specifier)
  } catch (bareError) {
    const anchors = []
    if (process.env.DSH_INSTALL_DIR) {
      anchors.push(path.join(process.env.DSH_INSTALL_DIR, 'package.json'))
    }
    if (process.resourcesPath) {
      anchors.push(path.join(
        process.resourcesPath,
        'app.asar',
        'dsh',
        'node_modules',
        '@deepseek-ai',
        'dsh',
        'package.json',
      ))
    }
    for (const anchor of anchors) {
      try {
        const resolver = createRequire(anchor)
        return await import(pathToFileURL(resolver.resolve(specifier)).href)
      } catch {
        // Try the next known install anchor.
      }
    }
    throw bareError
  }
}

let Schema
try {
  Schema = (await importShippedModule('@deepseek-ai/schemastery')).default
} catch (error) {
  console.warn('[workspace-billing] config schema unavailable:', errorMessage(error))
}

const { z } = await importShippedModule('zod')
const { defineDomain } = await importShippedModule('@deepseek-ai/dsh-storage-domain')

const preferencesSchema = z.object({
  hiddenWorkspaceIds: z.array(z.string()),
  selectedWorkspaceIds: z.array(z.string()).default([]),
}).strict()

/**
 * Durable, per-profile UI preference for which workspaces are hidden from the
 * billing list. It has no model-visible effect and is separate from the
 * pricing configuration.
 */
export const workspaceBillingPreferencesDomain = defineDomain({
  name: 'workspace_billing_preferences',
  version: 1,
  global: {
    schema: preferencesSchema,
    initial: { hiddenWorkspaceIds: [], selectedWorkspaceIds: [] },
  },
  tables: {},
})

/** Runtime schema for the plugin's configuration page. */
export const Config = Schema
  ? Schema.object({
      priceOverrides: Schema.dict(
        Schema.object({
          input: Schema.number().min(0).description('未命中缓存的输入，CNY / 百万 tokens。'),
          cacheRead: Schema.number().min(0).description('缓存读取（命中），CNY / 百万 tokens。'),
          cacheWrite: Schema.number().min(0).description('缓存写入，CNY / 百万 tokens。'),
          output: Schema.number().min(0).description('输出，CNY / 百万 tokens。'),
          offPeakMultiplier: Schema.number().min(0).max(1).description('闲时倍率，0 到 1；1 表示不区分时段。'),
        }),
      )
        .default({})
        .description(PRICE_OVERRIDE_HELP)
        .collapse(true),
      timeAwarePricing: Schema.boolean().default(true).description(TIME_AWARE_HELP),
    })
  : undefined

/**
 * The services this plugin reads. All are shipped with the profiles this
 * bundle targets; registering the route requires webServer, while the three
 * local readers supply session metadata, revisions, and live state.
 */
export const inject = [
  'webServer',
  'sessionQuery',
  'workspaceRegistry',
  'sessionPersistence',
  'sessions',
  'storageDomain',
]

function errorMessage(error) {
  if (error instanceof Error && error.message) return error.message
  try {
    return String(error)
  } catch {
    return 'Unknown error'
  }
}

function sendJson(res, status, payload) {
  let body
  try {
    body = JSON.stringify(payload)
  } catch (error) {
    body = JSON.stringify({ ok: false, error: 'SERIALIZATION_FAILED', message: errorMessage(error) })
    status = 500
  }
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/** Run at most `limit` asynchronous workers over items while preserving order. */
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const workerCount = Math.min(limit, items.length)
  const workers = Array.from({ length: workerCount }, async () => {
    for (;;) {
      const index = next
      next += 1
      if (index >= items.length) return
      results[index] = await fn(items[index], index)
    }
  })
  await Promise.all(workers)
  return results
}

/** Read and parse a bounded JSON request body. */
async function readJsonBody(req, maxBytes = 64 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) {
      const error = new Error('Request body is too large')
      error.code = 'BODY_TOO_LARGE'
      throw error
    }
    chunks.push(chunk)
  }
  if (total === 0) {
    const error = new Error('Request body is empty')
    error.code = 'BAD_JSON'
    throw error
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    const error = new Error('Request body is not valid JSON')
    error.code = 'BAD_JSON'
    throw error
  }
}

/** Validate one hide/show id list from a preference update request. */
function readWorkspaceIdList(value, field) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 1000) {
    const error = new Error(`${field} must be an array of at most 1000 workspace ids`)
    error.code = 'BAD_PREFERENCES'
    throw error
  }
  const ids = new Set()
  for (const id of value) {
    if (typeof id !== 'string' || id.length === 0 || id.length > 4096) {
      const error = new Error(`${field} must contain non-empty workspace id strings`)
      error.code = 'BAD_PREFERENCES'
      throw error
    }
    ids.add(id)
  }
  return [...ids]
}

/**
 * Turn the live/persisted corpus into the report the Client renders.
 * Per-session parsed usage is cached under a revision/seq signature, so a
 * refresh normally reads only sessions that changed since the last view.
 */
async function collectReport(ctx, { range, now, pricing, cache }) {
  const records = await ctx.sessionQuery.listSessions()

  let persistedSnapshots = []
  try {
    persistedSnapshots = await ctx.sessionPersistence.list()
  } catch (error) {
    // A cache-less fallback is still useful; the read path below reports
    // per-session failures individually.
    console.warn('[workspace-billing] could not list persistence snapshots', errorMessage(error))
  }
  const persistedById = new Map(persistedSnapshots.map(snapshot => [snapshot.header.id, snapshot]))

  const currentIds = new Set(records.map(record => record.header.id))
  for (const id of cache.keys()) {
    if (!currentIds.has(id)) cache.delete(id)
  }

  const warnings = []
  const rows = await mapLimit(records, CACHE_CONCURRENCY, async record => {
    const id = record.header.id
    const live = ctx.sessions.get(id)
    const persisted = persistedById.get(id)
    const revision = persisted ? String(persisted.revision) : ''
    const signature = live
      ? `live:${String(live.seq)}:${revision}:${String(record.header.createdAt)}`
      : revision
        ? `rev:${revision}`
        : `norev:${String(record.header.createdAt)}`

    const cached = cache.get(id)
    if (cached && cached.signature === signature) {
      return { record, entry: cached }
    }

    try {
      const snapshot = await ctx.sessionQuery.readSession(id)
      const extracted = extractSessionUsage(snapshot)
      const entry = {
        signature,
        title: extracted.title,
        usageEvents: extracted.usageEvents,
      }
      cache.set(id, entry)
      return { record, entry }
    } catch (error) {
      warnings.push({
        sessionId: id,
        message: errorMessage(error).slice(0, 500),
        ...(cached ? { stale: true } : {}),
      })
      // Keep the last successful reading for this session if there is one;
      // the warning tells the UI that the value may be stale.
      if (cached) return { record, entry: cached }
      return { record, entry: null }
    }
  })

  const sessions = rows.map(({ record, entry }) => ({
    id: record.header.id,
    cwd: record.header.cwd ?? null,
    title: entry ? entry.title : null,
    createdAt: record.header.createdAt,
    origin: record.header.origin ?? null,
    usageEvents: entry ? entry.usageEvents : [],
  }))

  let workspaceRecords = []
  try {
    const registry = ctx.workspaceRegistry
    workspaceRecords = registry.list().map(workspace => {
      let path = null
      try {
        // DSH 0.4 workspaces own environments; the main directory of the
        // default environment replaces the removed Workspace.path field.
        path = registry.environments.mainDirectory(workspace.defaultEnvironmentId)
      } catch (error) {
        warnings.push({
          sessionId: `(workspace ${workspace.id})`,
          message: errorMessage(error).slice(0, 500),
        })
      }
      return {
        id: workspace.id,
        title: workspace.title,
        path,
        sessionIds: [...workspace.sessionIds],
      }
    })
  } catch (error) {
    warnings.push({
      sessionId: '(workspace registry)',
      message: errorMessage(error).slice(0, 500),
    })
  }

  return aggregateBilling({
    sessions,
    workspaces: workspaceRecords,
    range,
    now,
    pricing,
    warnings,
  })
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ priceOverrides?: Record<string, any>, timeAwarePricing?: boolean }} [config]
 */
export async function apply(ctx, config = {}) {
  const pricing = buildPriceTable(config?.priceOverrides, config?.timeAwarePricing !== false)
  const cache = new Map()
  const preferencesDomain = await ctx.storageDomain.open(workspaceBillingPreferencesDomain)

  const initialPreferences = preferencesDomain.global.get()
  let hiddenWorkspaceIds = new Set(initialPreferences.hiddenWorkspaceIds)
  let selectedWorkspaceIds = new Set(
    Array.isArray(initialPreferences.selectedWorkspaceIds)
      ? initialPreferences.selectedWorkspaceIds
      : [],
  )
  let preferenceWrites = Promise.resolve()

  function preferenceSnapshot() {
    return {
      hiddenWorkspaceIds: [...hiddenWorkspaceIds].sort(),
      selectedWorkspaceIds: [...selectedWorkspaceIds].sort(),
    }
  }

  /**
   * Apply one hide/show change through the domain's serialized write chain.
   * Memory changes only after the durable write resolves, so a failed write
   * never becomes the source of truth for the next summary.
   */
  function updatePreferences({ hide, show, selectedWorkspaceIds: nextSelection }) {
    const run = async () => {
      const nextHidden = new Set(hiddenWorkspaceIds)
      for (const id of hide) nextHidden.add(id)
      for (const id of show) nextHidden.delete(id)
      const nextHiddenIds = [...nextHidden].sort()
      const nextSelectedIds = nextSelection === undefined
        ? [...selectedWorkspaceIds].sort()
        : [...new Set(nextSelection)].sort()
      const current = preferenceSnapshot()
      const sameHidden =
        nextHiddenIds.length === current.hiddenWorkspaceIds.length &&
        nextHiddenIds.every((id, index) => id === current.hiddenWorkspaceIds[index])
      const sameSelected =
        nextSelectedIds.length === current.selectedWorkspaceIds.length &&
        nextSelectedIds.every((id, index) => id === current.selectedWorkspaceIds[index])
      if (sameHidden && sameSelected) {
        return current
      }
      await preferencesDomain.global.set({
        hiddenWorkspaceIds: nextHiddenIds,
        selectedWorkspaceIds: nextSelectedIds,
      })
      hiddenWorkspaceIds = nextHidden
      selectedWorkspaceIds = new Set(nextSelectedIds)
      return preferenceSnapshot()
    }
    const pending = preferenceWrites.then(run, run)
    preferenceWrites = pending.catch(() => {})
    return pending
  }

  ctx.effect(
    () => async () => {
      cache.clear()
      try {
        await preferenceWrites
      } catch {
        // A failed update already reported its own error to its caller.
      }
      await preferencesDomain.close()
    },
    'workspace-billing: close usage cache and preferences',
  )

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        auth: 'required',
        handler: async (req, res, peer) => {
          // Paths, titles, and token amounts are local-owner data. Do not
          // expose them to a remotely paired, non-owner Peer.
          if (peer?.principal?.kind !== 'owner') {
            sendJson(res, 403, { ok: false, error: 'OWNER_ONLY' })
            return
          }

          let url
          try {
            url = new URL(String(req.url || '/'), 'http://workspace-billing.invalid')
          } catch {
            sendJson(res, 400, { ok: false, error: 'BAD_URL' })
            return
          }

          const suffix = url.pathname.startsWith(ROUTE_PREFIX)
            ? url.pathname.slice(ROUTE_PREFIX.length) || '/'
            : '/'

          if (suffix === '/summary') {
            if (req.method !== 'GET') {
              res.setHeader('allow', 'GET')
              sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' })
              return
            }

            const range = url.searchParams.get('range') || 'all'
            if (!ALLOWED_RANGES.has(range)) {
              sendJson(res, 400, { ok: false, error: 'BAD_RANGE' })
              return
            }

            try {
              const report = await collectReport(ctx, {
                range,
                now: Date.now(),
                pricing,
                cache,
              })
              sendJson(res, 200, {
                ...report,
                ...preferenceSnapshot(),
              })
            } catch (error) {
              console.error('[workspace-billing] summary failed', error)
              sendJson(res, 500, {
                ok: false,
                error: 'SUMMARY_FAILED',
                message: errorMessage(error).slice(0, 500),
              })
            }
            return
          }

          if (suffix === '/preferences') {
            if (req.method !== 'POST') {
              res.setHeader('allow', 'POST')
              sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' })
              return
            }

            let body
            try {
              body = await readJsonBody(req)
            } catch (error) {
              const status = error?.code === 'BODY_TOO_LARGE' ? 413 : 400
              sendJson(res, status, {
                ok: false,
                error: error.code || 'BAD_REQUEST',
                message: errorMessage(error),
              })
              return
            }
            if (!body || typeof body !== 'object' || Array.isArray(body)) {
              sendJson(res, 400, { ok: false, error: 'BAD_PREFERENCES', message: 'Body must be a JSON object' })
              return
            }

            let hide
            let show
            let selection
            try {
              hide = readWorkspaceIdList(body.hide, 'hide')
              show = readWorkspaceIdList(body.show, 'show')
              if (Object.hasOwn(body, 'selectedWorkspaceIds')) {
                selection = readWorkspaceIdList(body.selectedWorkspaceIds, 'selectedWorkspaceIds')
              }
            } catch (error) {
              sendJson(res, 400, { ok: false, error: 'BAD_PREFERENCES', message: errorMessage(error) })
              return
            }

            try {
              const snapshot = await updatePreferences({
                hide,
                show,
                selectedWorkspaceIds: selection,
              })
              sendJson(res, 200, { ok: true, ...snapshot })
            } catch (error) {
              console.error('[workspace-billing] preference update failed', error)
              sendJson(res, 500, {
                ok: false,
                error: 'PREFERENCES_FAILED',
                message: errorMessage(error).slice(0, 500),
              })
            }
            return
          }

          sendJson(res, 404, { ok: false, error: 'NOT_FOUND' })
        },
      }),
    'workspace-billing: summary and preferences routes',
  )
}
