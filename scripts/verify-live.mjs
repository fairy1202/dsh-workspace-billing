/**
 * Live local verification for the Host half.
 *
 * This is intentionally a script, not a portable unit test: it reads the
 * current user's real DSH session logs and drives the registered route
 * handler with an in-memory webServer mock. It never asks the running Web
 * server for credentials and never makes a model call.
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'

const moduleUrl = new URL('../index.js', import.meta.url).href
const { apply } = await import(moduleUrl)

function allFiles(root, suffix) {
  const found = []
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const target = path.join(root, entry.name)
    if (entry.isDirectory()) found.push(...allFiles(target, suffix))
    else if (entry.name.endsWith(suffix)) found.push(target)
  }
  return found
}

function headerFromFile(file) {
  const data = zlib.zstdDecompressSync(fs.readFileSync(file))
  const lines = data.toString('utf8').split('\n').filter(Boolean)
  const first = JSON.parse(lines[0])
  if (first.type !== 'session') throw new Error(`Not a session log: ${file}`)
  const { type: _type, ...header } = first
  const events = lines.slice(1).map(line => JSON.parse(line))
  return { file, header, events }
}

const sessionsRoot = path.join(os.homedir(), '.dsh', 'sessions')
const loaded = allFiles(sessionsRoot, 'session.v4.jsonl.zstd').map(headerFromFile)
const headerById = new Map(loaded.map(item => [item.header.id, item.header]))
const snapshots = new Map(
  loaded.map(item => [
    item.header.id,
    { session: item.header, inheritedEventCount: 0, events: item.events },
  ]),
)
const records = loaded
  .map(item => ({
    header: item.header,
    live: false,
    persisted: true,
    formatStatus: 'current',
  }))
  .sort((a, b) => b.header.createdAt - a.header.createdAt)
const persistence = loaded.map(item => ({
  header: item.header,
  revision: `${fs.statSync(item.file).size}:${Math.trunc(fs.statSync(item.file).mtimeMs)}`,
  formatStatus: 'current',
}))

const workspaceStore = path.join(os.homedir(), '.dsh', 'storages', 'workspace.json')
let workspaceRecords = []
const mainDirectoryById = new Map()
if (fs.existsSync(workspaceStore)) {
  const state = JSON.parse(fs.readFileSync(workspaceStore, 'utf8'))
  for (const [id, record] of Object.entries(state.tables.environments ?? {})) {
    mainDirectoryById.set(id, record?.resources?.[0]?.path)
  }
  workspaceRecords = Object.entries(state.tables.workspaces).map(([id, record]) => ({
    id,
    title: record.title,
    defaultEnvironmentId: record.defaultEnvironmentId,
    sessionIds: record.sessionIds,
  }))
}

let route
let readSessionCalls = 0
let storedPreferences = { hiddenWorkspaceIds: [], selectedWorkspaceIds: [] }
let preferencesDomainClosed = false
const preferencesDomain = {
  global: {
    get() {
      return storedPreferences
    },
    async set(value) {
      storedPreferences = structuredClone(value)
    },
  },
  async close() {
    preferencesDomainClosed = true
  },
}
const disposers = []
const ctx = {
  effect(callback) {
    const disposer = callback()
    if (typeof disposer === 'function') disposers.push(disposer)
    return disposer
  },
  webServer: {
    register(candidate) {
      route = candidate
      return () => {}
    },
  },
  sessionQuery: {
    async listSessions() {
      return records
    },
    async readSession(id) {
      readSessionCalls += 1
      const value = snapshots.get(id)
      if (!value) throw new Error(`Missing session ${id}`)
      return value
    },
  },
  sessionPersistence: {
    async list() {
      return persistence
    },
  },
  sessions: {
    get() {
      return undefined
    },
  },
  workspaceRegistry: {
    list() {
      return workspaceRecords
    },
    environments: {
      mainDirectory(id) {
        const directory = mainDirectoryById.get(id)
        if (typeof directory !== 'string') throw new Error(`Missing workspace environment ${id}`)
        return directory
      },
    },
  },
  storageDomain: {
    async open(spec) {
      assert.equal(spec.name, 'workspace_billing_preferences')
      return preferencesDomain
    },
  },
}

await apply(ctx, { timeAwarePricing: true, priceOverrides: {} })
assert.ok(route, 'webServer route must be registered')
assert.equal(route.kind, 'prefix')
assert.equal(route.path, '/api/workspace-billing')
assert.equal(route.auth, 'required')

function responseRecorder() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) {
      this.status = status
      Object.assign(this.headers, headers)
    },
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(body) {
      this.body = body || ''
    },
  }
}

async function call(url, { method = 'GET', principal = 'owner', body } = {}) {
  const res = responseRecorder()
  const req = {
    method,
    url,
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body))
    },
  }
  await route.handler(
    req,
    res,
    { principal: { kind: principal } },
  )
  let json
  try {
    json = JSON.parse(res.body)
  } catch {
    json = null
  }
  return { status: res.status, headers: res.headers, json }
}

const forbidden = await call('/api/workspace-billing/summary?range=all', { principal: 'remote' })
assert.equal(forbidden.status, 403)
assert.equal(forbidden.json.error, 'OWNER_ONLY')

const badRange = await call('/api/workspace-billing/summary?range=forever')
assert.equal(badRange.status, 400)

const badMethod = await call('/api/workspace-billing/summary?range=all', { method: 'POST' })
assert.equal(badMethod.status, 405)

const allResult = await call('/api/workspace-billing/summary?range=all')
assert.equal(allResult.status, 200, allResult.body)
const report = allResult.json
assert.equal(report.ok, true)
assert.equal(report.range, 'all')
assert.deepEqual(report.hiddenWorkspaceIds, [])
assert.deepEqual(report.selectedWorkspaceIds, [])
assert.ok(report.workspaces.length > 0, 'expected at least one workspace with usage')
assert.equal(report.totals.workspaces, report.workspaces.length)
assert.equal(report.totals.sessions, report.workspaces.reduce((sum, group) => sum + group.sessions, 0))
assert.equal(report.totals.calls, report.workspaces.reduce((sum, group) => sum + group.calls, 0))
assert.equal(report.totals.totalTokens, report.workspaces.reduce((sum, group) => sum + group.totalTokens, 0))
assert.equal(report.totals.totalTokens, report.totals.inputTokens + report.totals.cacheReadTokens + report.totals.cacheWriteTokens + report.totals.outputTokens)

// Independently count the provider usage reports in the raw logs: every
// assistant/message with usage contributes exactly one call.
let rawCalls = 0
for (const item of loaded) {
  for (const event of item.events) {
    if (event.type === 'assistant/message' && event.data && event.data.usage) rawCalls += 1
  }
}
assert.equal(report.totals.calls, rawCalls, 'live Host handler must see every local usage report')

assert.ok(report.workspaces.every(group => group.sessions === group.sessionItems.length))
assert.ok(report.workspaces.some(group => group.sessionItems.some(item => item.origin === 'subagent')), 'subagent usage must be included')
assert.ok(report.models.some(model => model.key === 'deepseek-account/deepseek-flash'))
assert.ok(report.models.every(model => model.priced), 'current local logs should all have bundled prices')
assert.deepEqual(report.unpriced, [])

// Hide/show preferences round-trip through the owner-only POST route and the
// same in-memory domain surface used by the running Host.
const firstWorkspaceId = report.workspaces[0].id
const secondWorkspaceId = report.workspaces[1].id
const selected = await call('/api/workspace-billing/preferences', {
  method: 'POST',
  body: { selectedWorkspaceIds: [secondWorkspaceId, firstWorkspaceId] },
})
assert.equal(selected.status, 200, selected.body)
assert.deepEqual(selected.json.selectedWorkspaceIds, [firstWorkspaceId, secondWorkspaceId].sort())
assert.deepEqual(storedPreferences.selectedWorkspaceIds, selected.json.selectedWorkspaceIds)
assert.deepEqual(selected.json.hiddenWorkspaceIds, [])

const afterSelect = await call('/api/workspace-billing/summary?range=all')
assert.deepEqual(afterSelect.json.selectedWorkspaceIds, selected.json.selectedWorkspaceIds)

const hidden = await call('/api/workspace-billing/preferences', {
  method: 'POST',
  body: { hide: [firstWorkspaceId, secondWorkspaceId] },
})
assert.equal(hidden.status, 200, hidden.body)
assert.deepEqual(hidden.json.hiddenWorkspaceIds, [firstWorkspaceId, secondWorkspaceId].sort())
assert.deepEqual(hidden.json.selectedWorkspaceIds, selected.json.selectedWorkspaceIds)
assert.deepEqual(storedPreferences.hiddenWorkspaceIds, hidden.json.hiddenWorkspaceIds)

const afterHide = await call('/api/workspace-billing/summary?range=all')
assert.equal(afterHide.status, 200)
assert.deepEqual(afterHide.json.hiddenWorkspaceIds, hidden.json.hiddenWorkspaceIds)
assert.deepEqual(afterHide.json.selectedWorkspaceIds, selected.json.selectedWorkspaceIds)
assert.deepEqual(afterHide.json.workspaces.map(group => group.id), report.workspaces.map(group => group.id))

const badPreferences = await call('/api/workspace-billing/preferences', {
  method: 'POST',
  body: { hide: 'not-an-array' },
})
assert.equal(badPreferences.status, 400)
assert.equal(badPreferences.json.error, 'BAD_PREFERENCES')

const nonOwner = await call('/api/workspace-billing/preferences', {
  method: 'POST',
  principal: 'remote',
  body: { hide: [firstWorkspaceId] },
})
assert.equal(nonOwner.status, 403)

const shown = await call('/api/workspace-billing/preferences', {
  method: 'POST',
  body: { show: [firstWorkspaceId, secondWorkspaceId] },
})
assert.equal(shown.status, 200, shown.body)
assert.deepEqual(shown.json.hiddenWorkspaceIds, [])
assert.deepEqual(shown.json.selectedWorkspaceIds, selected.json.selectedWorkspaceIds)
assert.deepEqual(storedPreferences.hiddenWorkspaceIds, [])

const cleared = await call('/api/workspace-billing/preferences', {
  method: 'POST',
  body: { selectedWorkspaceIds: [] },
})
assert.equal(cleared.status, 200, cleared.body)
assert.deepEqual(cleared.json.selectedWorkspaceIds, [])
assert.deepEqual(storedPreferences.selectedWorkspaceIds, [])

const firstReads = readSessionCalls
assert.equal(firstReads, records.length, 'first all-time request should read every local session once')

const allAgain = await call('/api/workspace-billing/summary?range=all')
assert.equal(allAgain.status, 200)
assert.equal(readSessionCalls, firstReads, 'unchanged signatures must reuse the parsed usage cache')
assert.deepEqual(allAgain.json.totals, report.totals)
const cacheWasReused = readSessionCalls === firstReads

const today = await call('/api/workspace-billing/summary?range=today')
assert.equal(today.status, 200)
assert.equal(today.json.range, 'today')
assert.ok(today.json.totals.calls <= report.totals.calls)
assert.ok(today.json.totals.totalTokens <= report.totals.totalTokens)

const week = await call('/api/workspace-billing/summary?range=7d')
assert.equal(week.status, 200)
assert.ok(week.json.totals.calls <= report.totals.calls)
assert.ok(today.json.totals.calls <= week.json.totals.calls)

// A changed persistence revision must invalidate exactly that session's
// parsed usage entry. This is the signal a live Host uses when a stored log
// gained events between two panel refreshes.
const changedSnapshot = persistence[0]
changedSnapshot.revision = `${changedSnapshot.revision}:changed`
const afterChange = await call('/api/workspace-billing/summary?range=all')
assert.equal(afterChange.status, 200)
assert.equal(readSessionCalls, firstReads + 1, 'changed revision should reload exactly one session')
assert.deepEqual(afterChange.json.totals, report.totals)

for (const dispose of disposers.reverse()) await dispose()
assert.equal(preferencesDomainClosed, true, 'plugin teardown should close the preference domain')

console.log(JSON.stringify({
  sessionsRead: records.length,
  workspaces: report.totals.workspaces,
  sessionsWithUsage: report.totals.sessions,
  calls: report.totals.calls,
  totalTokens: report.totals.totalTokens,
  estimatedCNY: Number(report.totals.cost.toFixed(6)),
  todayCalls: today.json.totals.calls,
  weekCalls: week.json.totals.calls,
  models: report.models.map(model => ({
    key: model.key,
    calls: model.calls,
    estimatedCNY: Number(model.cost.toFixed(6)),
  })),
  workspacesDetailed: report.workspaces.map(group => ({
    title: group.title,
    path: group.path,
    sessions: group.sessions,
    calls: group.calls,
    totalTokens: group.totalTokens,
    estimatedCNY: Number(group.cost.toFixed(6)),
  })),
  cacheReused: cacheWasReused,
  changedRevisionReloadedOneSession: readSessionCalls === firstReads + 1,
  preferencesRoundTrip: true,
  preferencesDomainClosed,
}, null, 2))
