// Saved jobs (a website test or a project test) and the one slot that keeps TESTY to one piece of work at a time.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createRedactor } from '../crew/redact.mjs'
import { createStore } from '../crew/store.mjs'
import { HttpError } from './guard.mjs'
import { isSafeId } from './ids.mjs'

const WORKING = new Set(['writing', 'running'])
export const JOB_RUNNING = 'TESTY is busy with another job. Wait for it to finish, or stop it first.'

// Only one thing runs at a time: tests are run on this computer, and the sites tested must not be hit in parallel.
export function createWork() {
  let current = null
  return {
    get current() {
      return current
    },
    begin(kind, id) {
      if (current) throw new HttpError(409, JOB_RUNNING)
      current = { kind, id, startedAt: new Date().toISOString(), controller: new AbortController() }
      return current
    },
    end(work) {
      if (current === work) current = null
    }
  }
}

export const jobTitle = job => (job.kind === 'website' ? job.target.url : `${job.file} in ${job.folder}`)

export function createJobs({ runsDir, repoRoot }) {
  const storeOf = id => createStore(join(runsDir, id), createRedactor({ repoRoot }))
  const save = job => storeOf(job.id).writeJson('job.json', job)
  const read = id => (isSafeId(id) ? storeOf(id).readJson('job.json') : null)
  const list = () => {
    let names = []
    try {
      names = readdirSync(runsDir)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    return names.filter(isSafeId).map(read).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  return { dir: id => join(runsDir, id), storeOf, save, read, list }
}

// A job saved as "working" that nothing is running was cut off, for example by a restart. Say so instead of pretending.
export function viewJob(job, work) {
  if (!WORKING.has(job.status) || work.current?.id === job.id) return job
  return { ...job, status: 'interrupted', error: 'TESTY was stopped while this job was running. Nothing from it is hidden below; start it again to measure it fully.' }
}

// Runs `task(signal)` in the background inside `slot`, which the caller took from `work.begin`. A thrown error
// becomes a plain message on the job, and the slot is always given back.
export function runInBackground({ work, slot, jobs, job, task }) {
  Promise.resolve().then(() => task(slot.controller.signal)).catch(error => {
    const stopped = slot.controller.signal.aborted
    Object.assign(job, { status: stopped ? 'stopped' : 'error', error: stopped ? 'You stopped this job.' : error.message })
    jobs.save(job)
  }).catch(error => console.error('Could not save the job:', error.message)).finally(() => work.end(slot))
  return slot
}
