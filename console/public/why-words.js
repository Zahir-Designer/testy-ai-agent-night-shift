// The words of "Why TESTY" below the story: how TESTY solves it, how it saves time, and what is good to know.

export const WHY_TITLE = 'Why TESTY'
export const WHY_SUBTITLE = 'Some tests pass, then fail, when nothing has changed. TESTY repairs them while you sleep, and proves it.'

export const SOLVE = {
  title: 'How TESTY solves it',
  sub: 'Five agents work one after another, all night.',
  steps: [
    { icon: 'magnifying-glass', name: 'Find the cause', text: 'Runs each test many times, alone and together, to learn why it fails.' },
    { icon: 'wrench', name: 'Repair the test', text: 'Tirion changes only the test, in a separate copy.' },
    { icon: 'shield-check', name: 'Prove the repair', text: 'It must pass 20 runs, and still fail when the app is broken on purpose.' },
    { icon: 'seal-check', name: 'Check the code', text: 'SonarQube must pass it before it is ready for you.' },
    { icon: 'file-text', name: 'Report in the morning', text: 'Plain words, real numbers, and only what needs you.' }
  ]
}

export const SAVES = {
  title: 'How it saves your time',
  sub: 'The slow, repeated part happens while you do something else.',
  headings: ['The job', 'By hand', 'With TESTY'],
  rows: [
    ['Seeing if a test is flaky', 'Run it again and again, and keep count', 'It repeats every test and counts for you'],
    ['Finding the cause', 'Read logs and guess', 'One plain sentence, with the evidence'],
    ['Trusting the repair', 'See it pass, and hope', '20 passes, and a broken app it must catch'],
    ['When the app is wrong', 'Easy to blame the test', 'It says so, and leaves the test alone']
  ],
  study: { before: 'Why it matters: in ', link: 'a nine-month study of about 25,000 tests', href: 'https://carolin-brandt.de/publications/vegelien-icseseip26.pdf', after: ', the chance of a full test run passing rose from 27% to about 95% once flaky tests were dealt with.' }
}

export const GOOD_TO_KNOW = {
  title: 'Good to know',
  text: 'The sample app has faults placed there on purpose. In your own project, TESTY finds flaky tests but does not repair them yet.',
  button: 'Open the testing guide'
}
