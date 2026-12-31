/** Findings on the Research page. Every figure carries the page it came from. */
export interface Source {
  label: string;
  href: string;
}

export const COA_VOUCHERS: Source = {
  label: 'Philstar on the 2024 audit of DepEd vouchers',
  href: 'https://www.philstar.com/headlines/2025/12/27/2497032/coa-depeds-senior-high-school-voucher-program-included-ghost-students',
};
export const COA_AICS: Source = {
  label: 'GMA News on DSWD crisis assistance',
  href: 'https://www.gmanetwork.com/news/topstories/nation/1006609/coa-flags-aics-double-beneficiaries-dswd-says-no-funds-wasted/story/',
};
export const EDUPAY: Source = {
  label: 'Innovations for Poverty Action',
  href: 'https://poverty-action.org/impact/facilitating-payments-education-philippines',
};
const SDP: Source = {
  label: 'Stellar Disbursement Platform',
  href: 'https://stellar.org/products-and-tools/disbursement-platform',
};
const AIRTM: Source = {
  label: 'Airtm and Bridge case study',
  href: 'https://stellar.org/case-studies/airtm-x-bridge-case-study',
};
const MONEYGRAM: Source = {
  label: 'MoneyGram case study',
  href: 'https://stellar.org/case-studies/moneygram-international',
};
const TRUSTLESS: Source = { label: 'Trustless Work', href: 'https://www.trustlesswork.com/' };

/** Projects whose contract code we read, at these commits. */
export const READ_CODE: { name: string; repo: string; commit: string; purpose: string; release: string }[] = [
  {
    name: 'Trustless Work',
    repo: 'Trustless-Work/trustlesswork-smart-contract-stellar',
    commit: 'ec41825',
    purpose: 'Escrow other apps can build on',
    release: 'An approver and a release signer, each with a wallet',
  },
  {
    name: 'GigPay',
    repo: 'MarkAngelGuevarra/gigpay',
    commit: 'd2b4c61',
    purpose: 'Milestone escrow for Filipino freelancers',
    release: 'The client’s wallet, or a time limit',
  },
  {
    name: 'SaloMed',
    repo: 'wolfsenberg/SaloMed',
    commit: '729901f',
    purpose: 'Health savings that OFWs fund for family',
    release: 'The patient’s wallet, to listed hospitals only',
  },
  {
    name: 'Kolektibo',
    repo: 'DavidBatoDev/kolektibo',
    commit: '0de0b12',
    purpose: 'Group savings and paluwagan',
    release: 'Officers’ wallets approve each spend',
  },
  {
    name: 'Kredito',
    repo: 'nazakun021/kredito',
    commit: '4c85c14',
    purpose: 'Small loans in the Philippines',
    release: 'The borrower’s wallet, within a credit limit',
  },
  {
    name: 'Stellopay',
    repo: 'Stellopay/stellopay-core',
    commit: '390244a',
    purpose: 'Payroll',
    release: 'Employer, approver and employee wallets',
  },
  {
    name: 'IskoChain',
    repo: 'lncekent/iskochain',
    commit: '7458385',
    purpose: 'Scholarships in Quezon City',
    release: 'The admin’s wallet, after the student submits a proof',
  },
  {
    name: 'InterIskolar',
    repo: 'goingmeri/InterIskolar-End-to-End-Digital-Disbursement-for-Government-Scholarships',
    commit: 'c574bc8',
    purpose: 'Government scholarships',
    release: 'A registered university’s wallet',
  },
  {
    name: 'ScholarEscrow',
    repo: 'dev-Paradox-ai/scholar-escrow',
    commit: '3e3ec07',
    purpose: 'Scholarships from NGOs to Filipino students',
    release: 'The NGO’s wallet approves each milestone',
  },
  {
    name: 'ScholarPass',
    repo: 'sam28mago/scholarpass',
    commit: 'fe1d50c',
    purpose: 'Scholarships from universities and NGOs',
    release: 'The admin’s wallet verifies, then the student claims',
  },
  {
    name: 'Diaspora Scholar Rail',
    repo: 'iwanqnalangtalagabatakonagcode/diaspora-scholar-rail',
    commit: '4271dbf',
    purpose: 'Scholarships paid in stages',
    release: 'The admin’s wallet',
  },
  {
    name: 'DeenBridge',
    repo: 'Deen-Bridge/dnb-contracts',
    commit: 'b2d21ae',
    purpose: 'Scholarships and community events',
    release: 'The platform’s wallet',
  },
];

/** Projects we know only from their public pages. */
export const READ_PAGES: { name: string; href: string; purpose: string }[] = [
  {
    name: 'Stellar Disbursement Platform',
    href: SDP.href,
    purpose: 'Bulk payments from an uploaded list, up to 10,000 at a time',
  },
  { name: 'Rahat', href: 'https://rahat.io/', purpose: 'Aid, including payments triggered by weather' },
  { name: 'Coala Pay', href: 'https://www.coalapay.org/', purpose: 'Aid delivery in hard-to-reach places' },
  { name: 'Offer Hub', href: 'https://www.offer-hub.org/', purpose: 'Payments for freelance marketplaces' },
  { name: 'Bingtellar', href: 'https://bingtellar.com/', purpose: 'Cross-border payments' },
  { name: 'Kotani Pay', href: 'https://kotanipay.com/', purpose: 'Payments and treasury in Africa' },
  { name: 'Coins.ph', href: 'https://www.coins.ph/en-ph', purpose: 'Wallet and remittances in the Philippines' },
  { name: 'idOS', href: 'https://www.idos.network/', purpose: 'Reusable identity' },
  {
    name: 'ScholarAID-Pay',
    href: 'https://github.com/Mikael1206/ScholarAID-Pay',
    purpose: 'Scholarships in the Philippines. We found no contract code in the repository',
  },
];

export const EVIDENCE: { figure: string; text: string; caveat: string; source: Source }[] = [
  {
    figure: '722',
    text: 'students were listed and billed more than once under the senior high school voucher program, the Commission on Audit found.',
    caveat:
      'It put the overpayment at ₱868,500. The auditors also found 39 identical names under different student numbers. The article carries no reply from DepEd.',
    source: COA_VOUCHERS,
  },
  {
    figure: '₱397.45M',
    text: 'in crisis assistance was flagged by the Commission on Audit as duplicate, multiple or overlapping.',
    caveat: 'DSWD disputes this. It says no funds were wasted and that most cases have a sound explanation.',
    source: COA_AICS,
  },
  {
    figure: '15% more',
    text: 'is what Filipino migrants were ready to send home when they could label the money for education.',
    caveat:
      'This was a lab experiment in Rome in 2012 and 2013. It measured what people said they would send, not real transfers.',
    source: EDUPAY,
  },
];

export const LESSONS: { seen: string; built: string; source: Source }[] = [
  {
    seen: 'A team uploads a list it already has and follows the status of each payment.',
    built: 'Paste a list, catch repeats before any money is set aside, and follow each person from waiting to paid.',
    source: SDP,
  },
  {
    seen: 'Over 250,000 people were paid without having to handle crypto themselves.',
    built: 'The school ticks names and presses one button. It never needs a wallet.',
    source: AIRTM,
  },
  {
    seen: 'Anyone can open a public page that shows the state of an escrow.',
    built: 'Every payment in the report opens a signed proof that you can check on this site.',
    source: TRUSTLESS,
  },
  {
    seen: 'Cash-out works through counters people already use, in more than 170 countries.',
    built: 'Not built. We would work with a cash-out partner instead of becoming one.',
    source: MONEYGRAM,
  },
];
