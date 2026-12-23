import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { findTestFiles } from './project-scan.mjs'

const TEST_BODY = "test('works', async () => {})\n"

async function makeFolder(files) {
  const parent = await realpath(await mkdtemp(join(tmpdir(), 'testy-scan-')))
  const folder = join(parent, 'project')
  for (const [name, text] of Object.entries(files)) {
    await mkdir(dirname(join(folder, name)), { recursive: true })
    await writeFile(join(folder, name), text)
  }
  return { parent, folder }
}

const names = found => found.map(item => item.file)

test('a test that gets its test function from a helper that imports Playwright is listed', async () => {
  const { folder } = await makeFolder({
    'sample/a.spec.mjs': `import { test, expect } from './support/app.mjs'\n${TEST_BODY}`,
    'sample/support/app.mjs': "import { test as base } from '@playwright/test'\nexport const test = base\n",
  })
  assert.deepEqual(await findTestFiles(folder), [{ file: 'sample/a.spec.mjs', tests: ['works'] }])
})

test('a direct import, a side-effect import and a re-export all lead to Playwright', async () => {
  const { folder } = await makeFolder({
    'direct.spec.mjs': `import { test } from "@playwright/test"\n${TEST_BODY}`,
    'subpath.spec.mjs': `import { test } from '@playwright/test/reporter'\n${TEST_BODY}`,
    'reexport.spec.mjs': `import { test } from './re.mjs'\n${TEST_BODY}`,
    're.mjs': "export * from './deep.mjs'\n",
    'deep.mjs': "export { test } from '@playwright/test'\n",
    'bare.spec.mjs': `import './setup.mjs'\n${TEST_BODY}`,
    'setup.mjs': "import '@playwright/test'\n",
    'typed.spec.ts': `import { test } from './fixtures'\n${TEST_BODY}`,
    'fixtures.ts': "import { test as base } from '@playwright/test'\nexport const test = base\n",
    'indexed.spec.mjs': `import { test } from './kit'\n${TEST_BODY}`,
    'kit/index.mjs': "import { test } from '@playwright/test'\nexport { test }\n",
  })
  assert.deepEqual(names(await findTestFiles(folder)), ['bare.spec.mjs', 'direct.spec.mjs', 'indexed.spec.mjs', 'reexport.spec.mjs', 'subpath.spec.mjs', 'typed.spec.ts'])
})

test('a mention in a string, a comment or a template is not an import', async () => {
  const { folder } = await makeFolder({
    'string.test.mjs': `import test from 'node:test'\nconst text = "import { test } from '@playwright/test'"\n${TEST_BODY}`,
    'comment.spec.mjs': `// import { test } from '@playwright/test'\n/* import { test } from '@playwright/test' */\n${TEST_BODY}`,
    'template.spec.mjs': `const text = \`\nimport { test } from '@playwright/test'\n\`\n${TEST_BODY}`,
    'property.spec.mjs': `const options = { from: '@playwright/test' }\n${TEST_BODY}`,
    'call.spec.mjs': `from('@playwright/test')\n${TEST_BODY}`,
  })
  assert.deepEqual(await findTestFiles(folder), [])
})

test('files that import node:test are not listed, even beside a Playwright helper', async () => {
  const { folder } = await makeFolder({
    'node.test.mjs': `import test from 'node:test'\nimport { helper } from './helper.mjs'\n${TEST_BODY}`,
    'helper.mjs': "import '@playwright/test'\nexport const helper = 1\n",
  })
  assert.deepEqual(await findTestFiles(folder), [])
})

test('import loops end, and a chain longer than the limit is not followed', async () => {
  const chain = {}
  for (let step = 0; step < 12; step += 1) chain[`chain/step${step}.mjs`] = step === 11 ? "import '@playwright/test'\n" : `import './step${step + 1}.mjs'\n`
  const { folder } = await makeFolder({
    ...chain,
    'loop.spec.mjs': `import './loop-a.mjs'\n${TEST_BODY}`,
    'loop-a.mjs': "import './loop-b.mjs'\n",
    'loop-b.mjs': "import './loop-a.mjs'\n",
    'long.spec.mjs': `import './chain/step0.mjs'\n${TEST_BODY}`,
  })
  assert.deepEqual(await findTestFiles(folder), [])
})

test('imports that leave the folder, by path or by link, are never followed', async () => {
  const { parent, folder } = await makeFolder({
    'outside.spec.mjs': `import './../shared.mjs'\n${TEST_BODY}`,
    'linked.spec.mjs': `import './link.mjs'\n${TEST_BODY}`,
    'missing.spec.mjs': `import './nothing-here.mjs'\n${TEST_BODY}`,
  })
  await writeFile(join(parent, 'shared.mjs'), "import '@playwright/test'\n")
  await symlink(join(parent, 'shared.mjs'), join(folder, 'link.mjs'))
  assert.deepEqual(await findTestFiles(folder), [])
})

test('a listed file still needs at least one test title', async () => {
  const { folder } = await makeFolder({ 'empty.spec.mjs': "import { test } from '@playwright/test'\n" })
  assert.deepEqual(await findTestFiles(folder), [])
})
