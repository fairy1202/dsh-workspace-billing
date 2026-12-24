import assert from 'node:assert/strict'
import test from 'node:test'

const host = await import('../index.js')

test('Host module exports the bundle contract and a working Config schema', () => {
  assert.equal(typeof host.apply, 'function')
  assert.deepEqual(host.inject, [
    'webServer',
    'sessionQuery',
    'workspaceRegistry',
    'sessionPersistence',
    'sessions',
    'storageDomain',
  ])
  assert.equal(typeof host.Config, 'function')

  assert.deepEqual(host.Config({}), {
    priceOverrides: {},
    timeAwarePricing: true,
  })

  const resolved = host.Config({
    priceOverrides: {
      'deepseek-account/deepseek-flash': { input: 1, output: 5, offPeakMultiplier: 1 },
    },
    timeAwarePricing: false,
  })
  assert.equal(resolved.timeAwarePricing, false)
  assert.deepEqual(resolved.priceOverrides['deepseek-account/deepseek-flash'], {
    input: 1,
    output: 5,
    offPeakMultiplier: 1,
  })
})

test('preference schema accepts an older hidden-only record and defaults selection', () => {
  const schema = host.workspaceBillingPreferencesDomain.global.schema
  assert.deepEqual(schema.parse({ hiddenWorkspaceIds: ['ws-1'] }), {
    hiddenWorkspaceIds: ['ws-1'],
    selectedWorkspaceIds: [],
  })
  assert.deepEqual(
    schema.parse({ hiddenWorkspaceIds: [], selectedWorkspaceIds: ['ws-2'] }),
    { hiddenWorkspaceIds: [], selectedWorkspaceIds: ['ws-2'] },
  )
})

test('Host reads the workspace directory from its default environment in DSH 0.4', async () => {
  let route
  const disposers = []
  const preferences = { hiddenWorkspaceIds: [], selectedWorkspaceIds: [] }
  const ctx = {
    effect(callback) {
      const dispose = callback()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    webServer: {
      register(registration) {
        route = registration
        return () => {}
      },
    },
    sessionQuery: {
      async listSessions() {
        return [{
          header: { id: 'session-1', cwd: null, createdAt: Date.now() - 2000, origin: null },
        }]
      },
      async readSession(id) {
        assert.equal(id, 'session-1')
        return {
          inheritedEventCount: 0,
          events: [{
            seq: 1,
            type: 'assistant/message',
            time: Date.now() - 1000,
            data: {
              usage: { inputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 1 },
              message: { source: { provider: 'deepseek-account', model: 'deepseek-flash' } },
            },
          }],
        }
      },
    },
    sessionPersistence: { async list() { return [] } },
    sessions: { get() { return undefined } },
    workspaceRegistry: {
      list() {
        return [{ id: 'ws-1', title: 'Billing', defaultEnvironmentId: 'env-1', sessionIds: ['session-1'] }]
      },
      environments: {
        mainDirectory(id) {
          assert.equal(id, 'env-1')
          return '/tmp/billing-workspace'
        },
      },
    },
    storageDomain: {
      async open() {
        return {
          global: {
            get: () => preferences,
            async set(value) { Object.assign(preferences, value) },
          },
          async close() {},
        }
      },
    },
  }

  await host.apply(ctx, { timeAwarePricing: false, priceOverrides: {} })
  const res = {
    status: 0,
    body: '',
    writeHead(status) { this.status = status },
    setHeader() {},
    end(body) { this.body = body },
  }
  await route.handler(
    { method: 'GET', url: '/api/workspace-billing/summary?range=all' },
    res,
    { principal: { kind: 'owner' } },
  )
  assert.equal(res.status, 200)
  const report = JSON.parse(res.body)
  assert.equal(report.workspaces[0].path, '/tmp/billing-workspace')
  assert.equal(report.workspaces[0].title, 'Billing')
  assert.deepEqual(report.warnings, [])
  for (const dispose of disposers.reverse()) await dispose()
})
