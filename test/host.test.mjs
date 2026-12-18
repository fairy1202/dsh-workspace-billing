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
