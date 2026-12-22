// The three flaky-test suspects in sample/. Titles let the Investigator run one test alone;
// they are checked against the real files by the sample suite test.
export const SUSPECTS = [
  {
    id: 'shared-claim',
    file: 'shared-claim.spec.mjs',
    tests: ['approve moves a pending claim to Approved', 'reject moves a pending claim to Rejected']
  },
  {
    id: 'early-check',
    file: 'early-check.spec.mjs',
    tests: ['reject is saved and shown as Rejected']
  },
  {
    id: 'app-bug',
    file: 'app-bug.spec.mjs',
    tests: ['approve works on a fresh claim', 'reject works on a fresh claim']
  }
]

export const REPAIRABLE_CAUSES = ['shared-data', 'early-check']
