// Keeps the text of a published pull request in step with what TESTY now knows, such as SonarQube's result.
import { createHash } from 'node:crypto'
import { findings } from './findings.mjs'
import { createGh } from './github.mjs'
import { readPublication, readSentBodyHash, saveSentBodyHash } from './publication.mjs'
import { pullRequestText } from './pull-request-text.mjs'
import { savedPatch } from './roles/common.mjs'

const hashOf = text => createHash('sha256').update(text).digest('hex').slice(0, 16)

// The text for one patch's pull request as of now, with a fingerprint to tell whether GitHub already shows it.
export function pullRequestBody(ctx, suspect, patch) {
  const items = findings(ctx.store, ctx.state, suspect.id, { includePatrol: ctx.patrol })
  if (items.length === 0) throw new Error('No finding was saved for this test, so the pull request text cannot be written')
  const text = pullRequestText({ suspect, items, patch, diff: ctx.store.readText(`patches/${patch.id}.diff`) ?? '', sonar: readPublication(ctx, suspect).sonar })
  return { text, hash: hashOf(text) }
}

// Edits the text of the open pull request when it differs from what was sent last. The fingerprint is saved only after
// GitHub accepted the edit, so a restart or a failed edit leads to one more try and never to a lost update.
export async function refreshPullRequestText(ctx, suspect) {
  const { id, published } = readPublication(ctx, suspect)
  if (published?.pullRequest?.state !== 'OPEN' || !published.pushedAt) return 'not-open'
  const patch = savedPatch(ctx, published.patchId)
  if (!patch?.status) return 'no-patch'
  const body = pullRequestBody(ctx, suspect, patch)
  if (body.hash === (readSentBodyHash(ctx, id) ?? published.bodyHash)) return 'unchanged'
  ctx.store.writeText(`publish/${id}.body.md`, body.text)
  const gh = createGh({ repoRoot: ctx.repoRoot, settings: ctx.deps.github, signal: ctx.signal })
  await gh.editBody(published.pullRequest.number, ctx.store.resolve(`publish/${id}.body.md`))
  saveSentBodyHash(ctx, id, body.hash)
  return 'updated'
}
