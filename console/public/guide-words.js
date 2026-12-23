// All the words of the testing guide. view-guide.js only draws them. A `backtick` pair inside a sentence is shown as code.

export const GUIDE_TITLE = 'Testing guide'
export const GUIDE_SUBTITLE = 'What you can test, and how to do it step by step. You do not need to write code.'

export const CHOOSE = { title: 'What do you have?', sub: 'Pick one and follow its steps.' }

// Each step: title, text, label and example (the grey box), and `copy` when the example can be copied as it is.
export const GUIDES = {
  website: {
    icon: 'globe',
    have: 'I have a website link',
    gives: 'Check that a page shows what it should.',
    title: 'Test a website',
    need: 'The link, and permission to test the site.',
    skip: 'The code, or a developer.',
    open: 'Test a website',
    href: '#/website',
    steps: [
      { title: 'Copy the link of the page', text: 'Use the exact page you want to check. It must open without signing in.', label: 'Example', example: 'https://yourshop.com/pricing' },
      { title: 'Say what to do on the page', text: 'Write it as you would tell a new colleague.', label: 'Example', example: 'Open the pricing page, then choose the yearly plan.' },
      { title: 'Say what should appear', text: 'This is how TESTY knows what is correct.', label: 'Example', example: 'The page shows a yearly price and a Buy button.' },
      { title: 'Tick the box and press Write my test', text: 'Tirion writes the test for you.', label: 'You will see', example: 'Your own words beside a list of what the test checks.' },
      { title: 'Read the list and press Run', text: 'If something is missing, go back and add it to your words.', label: 'You will see', example: 'Chrome opens the page 5 times, and TESTY counts what passed.' },
      { title: 'Read the result', text: 'Share the report if something needs fixing.', label: 'You will see', example: 'Steady pass, flaky, steady failure or not sure.' }
    ]
  },
  project: {
    icon: 'folder',
    have: 'I have the code folder',
    gives: 'Find out which existing tests are flaky.',
    title: 'Test my project',
    need: 'The project folder on this computer, with Playwright tests in it.',
    skip: 'To read or change any code.',
    open: 'Test my project',
    href: '#/project',
    steps: [
      { title: 'Ask your developer one question', text: 'The project must have tests and be ready to run.', label: 'Send this', example: 'Does our project have Playwright tests, and is it installed on my computer?', copy: 'Copy question' },
      { title: 'Copy the folder address', text: 'On a Mac, right-click the folder in Finder, hold the Option key, and choose Copy as Pathname.', label: 'Example', example: '/Users/you/my-project' },
      { title: 'Paste it and press Find tests', text: 'TESTY lists the tests it finds. It never changes your folder.', label: 'You will see', example: 'A list of test files to choose from.' },
      { title: 'Pick one test and how many runs', text: 'Five runs is a good start. You can choose from 3 to 20.', label: 'Good to know', example: 'More runs make a flaky test easier to catch.' },
      { title: 'Tick the box and press Run', text: 'The box says that this runs your project\u2019s own code on this computer.', label: 'You will see', example: 'Each run as it passes or fails.' },
      { title: 'Share the result', text: 'TESTY finds flaky project tests, but does not repair them yet. A developer does that.', label: 'You will see', example: 'For example: passed 5 of 8 runs, so it is flaky.' }
    ]
  },
  sample: {
    icon: 'flask',
    have: 'I just want to try it',
    gives: 'Watch TESTY work on a small example app.',
    title: 'Run the sample app',
    need: 'Nothing. The example app is included.',
    skip: 'A website, a project or any code.',
    open: 'Run the sample app',
    href: '#/sample',
    steps: [
      { title: 'Open Run the sample app', text: 'It is in the menu on the left.', label: 'Good to know', example: 'The faults in it were put there on purpose.' },
      { title: 'Choose Quick try and press Start', text: 'It takes about 15 minutes at most.', label: 'You will see', example: 'Five agents working one after another.' },
      { title: 'Watch, or leave it alone', text: 'TESTY does not need any answers from you.', label: 'You will see', example: 'What each agent found, in plain words.' },
      { title: 'Read the morning report', text: 'It shows what was repaired, the proof, and what needs you.', label: 'Try this', example: 'Mark each result as Correct, False alarm or Look later.' }
    ]
  }
}

export const STEPS_FOOT = 'Ready? Your steps stay here if you need them again.'

export const CONNECT = {
  title: 'Connect your tools once',
  sub: 'Some steps use the Terminal app. If that is new to you, ask a developer to set it up with you. After that, you only need the browser.',
  foot: 'TESTY checks each tool and names the next step if one is missing.',
  button: 'See my connections',
  copyCommand: 'Copy command'
}

export const TOOLS = [
  {
    name: 'Chrome',
    logo: 'chrome.png',
    why: 'Needed for every test',
    steps: ['Download Chrome and open the file.', 'Follow the installer. There is nothing to sign in to.'],
    links: [['Download Chrome', 'https://www.google.com/chrome/']]
  },
  {
    name: 'Tirion',
    logo: 'tirion.png',
    why: 'Needed for website tests and repairs',
    steps: [
      'Copy the install command, paste it into Terminal, and press Return.',
      'Open a new Terminal window, type `tirion`, and press Return.',
      'Sign in to an AI model. We use Claude. Tirion also works with other providers, or a model on your own computer.'
    ],
    links: [['Install guide', 'https://github.com/tirioncode/tirion#install'], ['Sign-in help', 'https://tirioncode.com/docs/providers/']],
    copy: 'curl -fsSL https://raw.githubusercontent.com/tirioncode/tirion/main/install.sh | sh'
  },
  {
    name: 'SonarQube',
    logo: 'sonarqube.png',
    why: 'Needed to check repairs',
    steps: [
      'Sign in to SonarQube Cloud. You can use your GitHub account.',
      'Create a project and choose your GitHub repository.',
      'Copy the project key into the TESTY settings file, called `.env`.'
    ],
    links: [
      ['Sign in', 'https://sonarcloud.io/login'],
      ['Create a project', 'https://sonarcloud.io/projects/create'],
      ['Quick start guide', 'https://docs.sonarsource.com/sonarqube-cloud/quickstart-guides/quickstart-guide']
    ]
  },
  {
    name: 'GitHub',
    logo: 'github.png',
    why: 'Only needed for pull requests',
    steps: ['Create an account, or sign in.', 'Install GitHub\u2019s command line tool.', 'In Terminal, type `gh auth login` and follow the questions.'],
    links: [['Create an account', 'https://github.com/signup'], ['Sign in', 'https://github.com/login'], ['Install the tool', 'https://cli.github.com/']]
  }
]

// What each result means, and what to do about it. `kind` is the state kind state.js draws.
export const MEANING = {
  title: 'What your result means',
  sub: 'Every result shows how many runs passed.',
  rows: [
    { state: 'Steady pass', kind: 'good', what: 'It passed every time.', next: 'Nothing to do now' },
    { state: 'Flaky', kind: 'flaky', what: 'It passed sometimes and failed sometimes, though nothing changed.', next: 'Share the report with a developer' },
    { state: 'Steady failure', kind: 'bad', what: 'It failed every time. The page or the test is wrong.', next: 'Open the page and look, then share it' },
    { state: 'Not sure', kind: 'unsure', what: 'TESTY could not finish enough runs.', next: 'Run it again' }
  ]
}
