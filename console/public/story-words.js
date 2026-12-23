// The words of the stories: three parts, each with a label, a title, a sentence, a few points and the name of its picture
// in pictures.json. The website story sits under the website form; the other one opens "Why TESTY".

export const WEBSITE_STORY = [
  {
    label: 'The problem',
    title: 'Pages break quietly',
    text: 'A button disappears or a price goes missing, but the page still opens. Nobody on the team sees an error, so a customer often finds it first.',
    points: ['The page looks fine at a quick glance', 'Every update can break something that worked yesterday'],
    picture: 'quiet'
  },
  {
    label: 'The gap',
    title: 'Checking takes time, or it takes code',
    text: 'By hand, someone repeats the same clicks after every change. An automatic test saves that time, but it usually needs a person who can code.',
    points: ['Product managers and testers know what should appear', 'They often have to wait for a developer to check it'],
    picture: 'hands'
  },
  {
    label: 'Our answer',
    title: 'Say it in your own words',
    text: 'Write what a visitor should see. Tirion turns your words into a test, and you read it before anything runs. Then Chrome repeats it and TESTY counts the results.',
    points: ['No code to write', 'You approve the test before it runs', 'A clear answer: steady, flaky, failing or not sure'],
    picture: 'words'
  }
]

export const WHY_STORY = [
  {
    label: 'The problem',
    title: 'Tests that change their mind',
    text: 'A flaky test passes, then fails, though nobody changed anything. Teams learn to press "run again", and slowly stop trusting their tests.',
    points: ['A real bug can hide behind "it is probably just flaky"', 'People wait while the same test runs again'],
    picture: 'flaky'
  },
  {
    label: 'The gap',
    title: 'A pass does not mean it works',
    text: 'Many tools can repair a flaky test, and check the repair by running it again. That shows the test passes. It does not show that it can still catch a real bug.',
    points: ['A repair can loosen a test until it always passes', 'The report looks green while the bug walks past'],
    picture: 'gap'
  },
  {
    label: 'Our answer',
    title: 'Repair it, then prove it',
    text: 'TESTY repairs the test and runs it 20 times. Then it breaks the app on purpose. The repair counts only if the test catches the broken app.',
    points: ['Two proofs, not one', 'If the app is at fault, TESTY says so', 'You decide what gets merged'],
    picture: 'answer',
    solid: true
  }
]
