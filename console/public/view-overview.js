// Overview: view only. Facts of the newest shift, the connected tools and the five agents. Nothing here starts anything.
// Setup (#/setup) is the same screen, opened at the tools.
import { h, setScreen } from './dom.js'
import { watchOverview } from './feed.js'
import { band, hero, stats } from './hero.js'
import { factsOf } from './overview-facts.js'
import { agentsCard } from './overview-agents.js'
import { whenOverviewLoads } from './overview-screen.js'
import { toolsCard } from './overview-tools.js'

const SUBTITLE = 'See what each agent is doing and which tools it uses. This page is view only.'

function showOverview(root, atTools) {
  return whenOverviewLoads(root, (_first, scope) => {
    const facts = h('div')
    const tools = toolsCard(scope)
    const agents = agentsCard(scope)
    setScreen(root, hero('Overview', SUBTITLE), facts, band('pad', tools, agents.element))
    scope.add(watchOverview(data => {
      if (!data) return
      facts.replaceChildren(stats(factsOf(data.latest)))
      agents.show(data.latest)
    }))
    // After the router has put the page at the top, so the jump to the tools is not undone.
    if (atTools) queueMicrotask(() => {
      tools.scrollIntoView({ block: 'start' })
      tools.focus({ preventScroll: true })
    })
  })
}

export const overviewView = root => showOverview(root, false)
export const toolsView = root => showOverview(root, true)
