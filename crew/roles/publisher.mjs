import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { findings } from '../findings.mjs'
import { branchFor, createGh, createGit } from '../github.mjs'
import { changedFiles } from '../patch-review.mjs'
import { publishingState, readPublication, savePublication } from '../publication.mjs'
import { pullRequestText, pullRequestTitle } from '../pull-request-text.mjs'
import { SUSPECTS } from '../suspects.mjs'
import { applyPatch } from '../workspace.mjs'
import { guarded, latestPatch, patrolKey } from './common.mjs'

const ROLE = 'Publisher'
const OPEN = 'OPEN'
const hashOf = text => createHash('sha256').update(text).digest('hex').slice(0, 16)

// ---- the patched file, built from the base branch so the commit holds exactly the verified change ----

async function patchedContent(ctx, suspect, patch, original) {
  const diff = ctx.store.readText(`patches/${patch.id}.diff`)
  const path = `sample/${suspect.file}`
  const files = changedFiles(diff)
  if (files.length !== 1 || files[0] !== path) throw new Error(`The verified patch changes ${files.join(', ') || 'nothing'}, not only ${path}, so it is not published`)
  const dir = join(ctx.workDir, `publish-${patch.id}`)
  await rm(dir, { recursive: true, force: true })
  await mkdir(join(dir, 'patched', 'sample'), { recursive: true })
  await writeFile(join(dir, 'patched', path), original)
  await applyPatch(dir, diff)
  return readFile(join(dir, 'patched', path), 'utf8')
}

// ---- the three steps: commit, push, pull request. Each looks at what already exists before it acts, ----
// ---- and each is saved when done, so a restart between any two of them repeats nothing. ----

async function commitStep(ctx, { git }, record, suspect, patch) {
  const path = `sample/${suspect.file}`
  const tip = await git.branchTip(record.branch)
  const baseCommit = await git.baseCommit()
  if (!baseCommit) throw new Error(`The base branch ${ctx.deps.github.base} was not found in this repository`)
  const content = await patchedContent(ctx, suspect, patch, await git.fileAt(baseCommit, path))
  const message = `Repair the flaky test ${suspect.file}\n\nProposed by TESTY with Tirion and checked by repeated runs and a broken-app run (patch ${patch.id}).\nThis is a draft for a developer to review.`
  const { commit, created } = await git.commitFile({ branch: record.branch, parent: tip ?? baseCommit, tip, path, content, message, name: record.findingId })
  ctx.log(ROLE, created ? `Committed ${path} to ${record.branch} (${commit.slice(0, 8)})` : `${record.branch} already holds this change (${commit.slice(0, 8)}); no second commit made`)
  return { ...record, commit, parent: tip ?? baseCommit, committedAt: new Date().toISOString() }
}

async function pushStep(ctx, { git }, record) {
  const { pushed } = await git.push(record.branch, record.commit)
  ctx.log(ROLE, pushed ? `Pushed ${record.branch} (never main, never forced)` : `${record.branch} is already on the remote with this commit; nothing pushed`)
  return { ...record, pushedAt: new Date().toISOString() }
}

function bodyFor(ctx, suspect, patch) {
  const items = findings(ctx.store, ctx.state, suspect.id, { includePatrol: ctx.patrol })
  if (items.length === 0) throw new Error('No finding was saved for this test, so the pull request text cannot be written')
  const text = pullRequestText({ suspect, items, patch, diff: ctx.store.readText(`patches/${patch.id}.diff`) ?? '', sonar: readPublication(ctx, suspect).sonar })
  return { text, hash: hashOf(text) }
}

async function pullRequestStep(ctx, { gh }, record, suspect, patch) {
  const body = bodyFor(ctx, suspect, patch)
  const bodyFile = ctx.store.resolve(`publish/${record.findingId}.body.md`)
  ctx.store.writeText(`publish/${record.findingId}.body.md`, body.text)
  if (record.pullRequest) {
    if (record.bodyHash !== body.hash) {
      await gh.editBody(record.pullRequest.number, bodyFile)
      ctx.log(ROLE, `Updated the text of pull request #${record.pullRequest.number}`)
    }
    return { ...record, bodyHash: body.hash }
  }
  const [existing] = await gh.findPullRequests(record.branch)
  if (existing) {
    ctx.log(ROLE, `Pull request #${existing.number} already exists for ${record.branch}; no duplicate opened`)
    return { ...record, pullRequest: { number: existing.number, url: existing.url, state: existing.state }, bodyHash: record.bodyHash ?? null }
  }
  const created = await gh.createDraft({ branch: record.branch, title: pullRequestTitle(suspect), bodyFile })
  ctx.log(ROLE, `Opened draft pull request #${created.number}: ${created.url}`)
  return { ...record, pullRequest: { ...created, state: OPEN, createdAt: new Date().toISOString() }, bodyHash: body.hash }
}

// What the saved record for this patch already holds. A new patch (a follow-up repair) keeps the pull request and starts its own commit.
function recordFor(ctx, suspect, patch) {
  const { id, published } = readPublication(ctx, suspect)
  if (published?.patchId === patch.id) return published
  return { findingId: id, suspect: suspect.id, branch: branchFor(id), base: ctx.deps.github.base, repo: ctx.deps.github.repo, patchId: patch.id, commit: null, pushedAt: null, pullRequest: published?.pullRequest ?? null, bodyHash: published?.bodyHash ?? null }
}

// A pull request somebody closed or merged is theirs to decide; TESTY neither reopens it nor pushes to its branch.
async function refreshedState({ gh }, record) {
  if (!record.pullRequest) return record
  const current = (await gh.findPullRequests(record.branch)).find(item => item.number === record.pullRequest.number)
  return current ? { ...record, pullRequest: { ...record.pullRequest, state: current.state } } : record
}

async function publishPatch(ctx, clients, suspect, patch) {
  let record = await refreshedState(clients, recordFor(ctx, suspect, patch))
  const save = next => {
    record = next
    savePublication(ctx, record.findingId, record)
  }
  if (record.pullRequest && record.pullRequest.state !== OPEN) {
    save(record)
    return { status: 'closed', branch: record.branch, pullRequest: record.pullRequest, reason: `Pull request #${record.pullRequest.number} is ${record.pullRequest.state.toLowerCase()}, so nothing more was pushed to it.` }
  }
  if (!record.commit) save(await commitStep(ctx, clients, record, suspect, patch))
  if (!record.pushedAt) save(await pushStep(ctx, clients, record))
  const created = !record.pullRequest
  save(await pullRequestStep(ctx, clients, record, suspect, patch))
  return { status: 'published', branch: record.branch, commit: record.commit, pullRequest: record.pullRequest, opened: created }
}

function notPublished(patch) {
  if (!patch) return { status: 'not-published', reason: 'There is no patch to publish.' }
  if (patch.status?.status !== 'verified') return { status: 'not-published', reason: 'The patch has not passed the Verifier, so nothing was pushed.' }
  return null
}

// Puts each verified patch on its own testy/<finding-id> branch and opens one draft pull request for it.
export async function publish(ctx) {
  const state = publishingState(ctx)
  ctx.store.writeJson('publish/state.json', { ...state, patrol: ctx.patrol, checkedAt: new Date().toISOString() })
  if (!state.on) {
    ctx.log(ROLE, `${state.reason} Verified patches stay in the patches folder; nothing was pushed or opened.`)
    return { publishing: 'off' }
  }
  mkdirSync(join(ctx.workDir, 'publish'), { recursive: true })
  const clients = {
    git: createGit({ repoRoot: ctx.repoRoot, settings: ctx.deps.github, tempDir: join(ctx.workDir, 'publish'), signal: ctx.signal }),
    gh: createGh({ repoRoot: ctx.repoRoot, settings: ctx.deps.github, signal: ctx.signal })
  }
  const results = {}
  for (const suspect of SUSPECTS) {
    const patch = latestPatch(ctx, suspect.id)
    results[suspect.id] = notPublished(patch) ?? await guarded(ctx, ROLE, `${patrolKey(ctx.patrol)}/publisher/${suspect.id}`, () => publishPatch(ctx, clients, suspect, patch))
  }
  ctx.store.writeJson(`patrols/${patrolKey(ctx.patrol)}/publisher.json`, results)
  return Object.fromEntries(Object.entries(results).map(([id, result]) => [id, result.status]))
}
