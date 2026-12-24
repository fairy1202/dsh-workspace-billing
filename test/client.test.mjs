import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = relative => fs.readFileSync(new URL(relative, root), 'utf8')

let loaded
globalThis.window = {
  __ModuleLoader__: {
    load(entry) {
      loaded = entry
    },
  },
}

await import('../client.js')

function makePlugin() {
  const ReactStub = {
    createElement(type, props, ...children) {
      return { type, props, children }
    },
    useState() {},
    useEffect() {},
  }
  return loaded.factory(id => {
    if (id === 'react') return ReactStub
    throw new Error(`Unexpected client import: ${id}`)
  })
}

test('client module id matches the package and registers its dicts and slots', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(loaded.id, pkg.name)
  const plugin = makePlugin()
  assert.deepEqual(plugin.inject, ['slots', 'locale'])

  const registrations = []
  let localeRegistration
  const ctx = {
    effect(fn) {
      return fn()
    },
    locale: {
      register(ns, dictionaries) {
        localeRegistration = { ns, dictionaries }
        return () => {}
      },
      bind(ns) {
        assert.equal(ns, 'workspaceBilling')
        return key => key
      },
    },
    slots: {
      inject(slot, callback) {
        callback()
        return () => {}
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  plugin.apply(ctx)

  assert.equal(localeRegistration.ns, 'workspaceBilling')
  assert.equal(typeof localeRegistration.dictionaries.zh, 'object')
  assert.equal(typeof localeRegistration.dictionaries.en, 'object')

  const main = registrations.find(item => item.options.name === 'main')
  const sidebar = registrations.find(item => item.options.name === 'sidebar.panellist')
  assert.ok(main)
  assert.ok(sidebar)
  assert.equal(main.options.key, 'workspace-billing')
  assert.equal(main.options.locale, 'workspaceBilling')
  assert.equal(typeof main.component, 'function')
  assert.equal(sidebar.options.id, 'workspace-billing')
  assert.equal(sidebar.options.locale, 'workspaceBilling')
  assert.equal(typeof sidebar.component, 'function')
  assert.equal(sidebar.options.label(), 'panel')

  const icon = sidebar.component({ size: 20 })
  assert.equal(icon.type, 'svg')
  assert.equal(icon.props.width, 20)
  assert.equal(icon.props.height, 20)
  assert.equal(icon.props.viewBox, '0 0 36 36')
  assert.equal(icon.props['aria-hidden'], true)
})

test('Chinese and English dictionaries have identical non-empty keys', () => {
  const plugin = makePlugin()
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
      register() {
        return () => {}
      },
    },
  })

  const zhKeys = Object.keys(dictionaries.zh).sort()
  const enKeys = Object.keys(dictionaries.en).sort()
  assert.deepEqual(zhKeys, enKeys)
  for (const key of zhKeys) {
    assert.ok(dictionaries.zh[key].trim().length > 0, `empty zh key: ${key}`)
    assert.ok(dictionaries.en[key].trim().length > 0, `empty en key: ${key}`)
  }

  const source = read('client.js')
  const literalKeys = [...source.matchAll(/\bt\('([^']+)'/g)].map(match => match[1])
  const rangeKeys = ['range.all', 'range.today', 'range.7d', 'range.30d']
  const missing = [...new Set([...literalKeys, ...rangeKeys])].filter(
    key => !(key in dictionaries.zh) || !(key in dictionaries.en),
  )
  assert.deepEqual(missing, [])
})

test('client styles use the inspected theme tokens only', () => {
  const source = read('client.js')
  const tokens = new Set([
    '--dsw-alias-bg-base',
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-bg-layer-2',
    '--dsw-alias-bg-overlay',
    '--dsw-alias-border-l1',
    '--dsw-alias-border-l2',
    '--dsw-alias-brand-primary',
    '--dsw-alias-label-primary',
    '--dsw-alias-label-secondary',
    '--dsw-alias-state-error-primary',
    '--dsw-alias-state-idle-primary',
    '--dsw-alias-state-success-primary',
    '--dsw-alias-state-warn-primary',
    '--dsw-specific-sidebar-fill',
  ])
  const used = [...new Set([...source.matchAll(/--dsw-[a-z0-9-]+/g)].map(match => match[0]))]
  assert.deepEqual(used.filter(token => !tokens.has(token)), [])
  assert.ok(!source.includes('@deepseek-ai/dsh-client-ui-primitives'))
  assert.ok(!source.includes('dangerouslySetInnerHTML'))
})

test('manifest, locale metadata, README, and original icon are present and valid', () => {
  const pkg = JSON.parse(read('package.json'))
  const patch = read('cordis.patch.yml')
  assert.equal(pkg.name, '@local/dsh-workspace-billing')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.engines.dsh, '^0.4.0-alpha.1')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.client.immediately, true)
  assert.ok(patch.includes(`name: '${pkg.name}'`))
  assert.ok(patch.includes('id: workspace-billing'))

  for (const target of ['index.js', 'client.js', 'lib/core.js', 'cordis.patch.yml', 'README.md', 'icon.svg', 'locale/zh.json', 'locale/en.json']) {
    assert.ok(fs.existsSync(new URL(target, root)), target)
  }
  assert.ok(pkg.exports['.'], '. export')
  assert.ok(pkg.exports['./client'], './client export')
  assert.ok(pkg.exports['./locale/*.json'], 'locale export')
  assert.ok(pkg.exports['./icon'], 'icon export')

  const zh = JSON.parse(read('locale/zh.json'))
  const en = JSON.parse(read('locale/en.json'))
  assert.equal(zh.meta.title, '工作区计费')
  assert.equal(en.meta.title, 'Workspace billing')
  assert.ok(zh.meta.description.length > 20)
  assert.ok(en.meta.description.length > 20)
  assert.ok(!('detail' in zh.meta))
  assert.ok(!('detail' in en.meta))

  const icon = read('icon.svg')
  assert.ok(icon.includes('width="36"'))
  assert.ok(icon.includes('height="36"'))
  assert.ok(icon.includes('viewBox="0 0 36 36"'))
  for (const banned of ['<script', '<text', '<style', '<foreignObject', '<image', 'onload=', 'onclick=']) {
    assert.ok(!icon.includes(banned), banned)
  }
  assert.ok(fs.statSync(new URL('icon.svg', root)).size < 256 * 1024)
  assert.ok(read('README.md').includes('统计口径'))
})
