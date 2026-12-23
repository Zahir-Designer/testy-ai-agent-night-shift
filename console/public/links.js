// The one place that knows the address of the project on GitHub.
import { h } from './dom.js'
import { icon } from './icons.js'

export const STAR_URL = 'https://github.com/Zahir-Designer/testy-ai-agent-night-shift'

// A plain link in a new tab. It makes no request of its own and shows no count.
export function starLink() {
  return h('a', { class: 'star', href: STAR_URL, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Star TESTY on GitHub, opens in a new tab' },
    icon('star'), h('span', null, 'Star on GitHub'))
}
