const $ = id => document.getElementById(id)
// A run ID is only ever letters, digits, underscore and dash; anything else is ignored.
const RUN_ID = /^[\w-]{1,100}$/
const validRunId = value => (RUN_ID.test(value) ? value : '')
let selected = validRunId(new URL(location.href).searchParams.get('run') || '')
let busy = false
let submissionError = ''
let requestVersion = 0
const runTime = stamp => new Date(stamp).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
const labels = { 'fresh-reject': 'Fresh Reject', shared: 'Shared receipt', isolated: 'Separate receipts', 'broken-reject': 'Broken Reject control' }
function choose(id) {
  selected = validRunId(id)
  const url = new URL(location.href)
  url.searchParams.set('run', selected)
  history.replaceState(null, '', url)
}
async function refresh() {
  const version = ++requestVersion
  try {
    const query = new URLSearchParams(selected ? { id: validRunId(selected) } : {})
    const response = await fetch(`/api/state${query.size ? `?${query}` : ''}`)
    if (!response.ok) throw new Error(`Console unavailable (${response.status})`)
    const data = await response.json()
    if (version !== requestVersion) return
    const state = data.state
    $('history').replaceChildren(...(data.history.length ? data.history.map(run => {
      const option = document.createElement('option')
      option.value = run.id; option.textContent = `${runTime(run.startedAt)} · ${run.status}`
      option.selected = run.id === state?.id
      return option
    }) : [new Option('No saved runs', '')]))
    $('status').textContent = state ? `${state.status.toUpperCase()} · ${runTime(state.startedAt)}` : 'Ready for your first run'
    $('start').disabled = Boolean(data.active) || busy
    $('resume').hidden = !state || state.status === 'complete' || Boolean(data.active)
    $('error').hidden = !state?.error && !submissionError
    $('error').textContent = state?.error ? `Browser run interrupted. ${state.error}. Fix the local setup, then resume this run.` : submissionError
    $('finding-title').textContent = state?.result?.verified ? 'The shared receipt explains the interference.' : state?.status === 'running' ? 'The browser is gathering evidence.' : state?.status === 'complete' ? (state.result?.freshFailure ? 'Reject also failed on a fresh receipt.' : 'The evidence is inconclusive.') : 'Waiting for a completed run'
    $('finding-text').textContent = state?.result?.verified ? 'When both tabs used the same receipt, the first decision stuck. Each button worked on a fresh receipt. The test also caught a deliberately broken Reject button.' : 'The app accepts the first decision only. Compare fresh, shared, and isolated claims before deciding what to change. Shared action orders are deliberately controlled.'
    $('next').textContent = state?.result?.nextAction || (state?.status === 'error' ? 'Fix the infrastructure error, then resume this same run.' : state?.status === 'running' ? 'Let the investigator and verifier finish. Completed trial evidence is saved on disk.' : 'Start an investigation above.')
    $('code-advice').hidden = !state?.result?.verified
    $('advice-status').textContent = state?.result?.verified ? 'Give each test its own receipt. This example shows a setup change for review.' : 'Finish a run with evidence of shared receipts before changing the test.'
    $('metrics').replaceChildren(...Object.entries(state?.result?.counts || {}).map(([key, count]) => {
      const div = document.createElement('div'); div.className = 'metric'
      const title = document.createElement('p'); title.textContent = labels[key]
      const strong = document.createElement('strong'); strong.textContent = `${key === 'broken-reject' ? count.failed : count.passed} / ${count.total}`
      const detail = document.createElement('span'); detail.textContent = key === 'broken-reject' ? 'broken responses detected' : `${count.failed} failed · ${count.passed} passed`
      div.append(title, strong, detail); return div
    }))
    $('row-count').textContent = `${data.evidence.length} recorded assertions`
    if (data.evidence.length) {
      $('evidence').replaceChildren(...data.evidence.map(row => {
        const tr = document.createElement('tr')
        for (const value of [`${row.fixture}\n${row.at}`, labels[row.setup], `#${row.claimId}`, row.setup === 'isolated' ? `${row.action} · own receipt` : `${row.order.join(' → ')} · step ${row.position}`, row.expected, row.observed, `${row.result}${row.result !== 'pass' && row.expectedFailure ? ' (expected experiment outcome)' : ''}`]) {
          const td = document.createElement('td'); td.textContent = value; tr.append(td)
        }
        tr.lastChild.className = row.result === 'pass' ? 'pass' : 'fail'
        return tr
      }))
    } else {
      const tr = document.createElement('tr'), td = document.createElement('td')
      td.colSpan = 7; td.textContent = 'No completed job evidence yet. Trial checkpoints are saved as work progresses.'
      tr.append(td); $('evidence').replaceChildren(tr)
    }
    $('report').textContent = data.report || 'The report will appear after both jobs finish. No conclusion is claimed yet.'
    $('log').textContent = data.log.trim().split('\n').filter(Boolean).map(line => {
      const entry = JSON.parse(line)
      return `${entry.at}  ${entry.message}`
    }).join('\n') || 'No activity recorded.'
  } catch (error) {
    if (version !== requestVersion) return
    $('status').textContent = 'UNAVAILABLE / Cannot reach the local console'
    $('error').hidden = false; $('error').textContent = error.message
    $('start').disabled = true
  }
}
async function submit(body) {
  submissionError = ''
  busy = true; $('start').disabled = true
  try {
    const response = await fetch('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error)
    choose(data.id)
  } catch (error) { submissionError = error.message }
  finally { busy = false }
  await refresh()
}
// Every promise started from an event is handled, so a failure is shown instead of lost.
function showFailure(error) {
  $('error').hidden = false
  $('error').textContent = error.message
}
const handled = work => work.catch(showFailure)
$('run-form').addEventListener('submit', event => { event.preventDefault(); handled(submit({ attempts: Number($('attempts').value) })) })
$('resume').addEventListener('click', () => handled(submit({ resumeId: $('history').value })))
$('history').addEventListener('change', event => { submissionError = ''; choose(event.target.value); handled(refresh()) })
// Scrolling regions stay keyboard accessible through real buttons.
for (const button of document.querySelectorAll('[data-scroll]')) {
  button.addEventListener('click', () => {
    const region = $(button.dataset.scroll)
    region.scrollBy({ top: Number(button.dataset.step) * Math.max(region.clientHeight * 0.8, 40) })
  })
}
await refresh()
setInterval(refresh, 2000)
