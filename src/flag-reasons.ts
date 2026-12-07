// Confluence AMLCH, 2.3 Flagged Reasons and Red Flags.
export interface FlagReason { name: string; description: string; group: string; }
function group(group: string, entries: [string, string][]): FlagReason[] {
  return entries.map(([name, description]) => ({group, name, description}));
}
export const flagReasons = [
  ...group('Authenticity concern', [
    ['Edited document', 'The document looks changed after it was created.'],
    ['Low-quality or incomplete scan', 'The file is hard to read or does not show the full document.'],
    ['Signs of tampering', 'There are visible signs that the document may have been changed.'],
    ['Invalid or missing identifiers', 'Important numbers, codes, or identifiers are missing or do not look valid.'],
    ['Unverifiable issuing authority', 'The stated issuer cannot be checked or trusted.'],
    ['Unverifiable registration data', 'The registration details cannot be confirmed.'],
    ['Fake-looking or non-credible content', 'The content does not look real or trustworthy.'],
    ['Reused template with no specifics', 'The document looks like a generic template with no real case details.'],
    ['Recycled or stock-like images', 'The images look copied, reused, or not linked to the real business.'],
  ]),
  ...group('Consistency concern', [
    ['Mismatch with transaction details', 'The document does not match the payment or transaction details.'],
    ['Mismatch with counterparty details', 'The document does not match the stated counterparty.'],
    ['Mismatch with company details', 'The company details do not match other records.'],
    ['Mismatch with identity details', 'The identity details do not match other records.'],
    ['Mismatch across documents', 'The documents do not fit together and do not support one clear, consistent case story.'],
    ['Timeline mismatch', 'The dates do not fit the transaction story.'],
    ['Amounts or numbers do not match supporting records', 'The figures do not match the related records or calculations.'],
    ['Tax profile does not match actual activity', 'The tax profile does not fit the real business activity.'],
    ['UBO or ownership details do not match other corporate evidence', 'The ownership details do not match other company documents.'],
  ]),
  ...group('Weak evidence', [
    ['Missing pages', 'Some pages of the document are missing.'],
    ['Missing signatures', 'Required signatures are missing.'],
    ['Generic or vague description', 'The description is too general and does not explain the case well.'],
    ['No clear goods, services, or deliverable', 'It is not clear what was sold, delivered, or done.'],
    ['No clear link to payment, transaction, or counterparty', 'The document does not clearly connect to the payment or counterparty.'],
    ['Limited or artificial communication', 'The communication is too weak, too short, or does not look natural.'],
    ['Calculation is not supported by source documents.', 'A summary or calculation is shown, but there are no source documents behind it.'],
    ['No proof of real operations or delivery', 'There is no good proof that the business really delivered goods or performed work.'],
  ]),
  ...group('Business logic concern', [
    ['Unexplained large inflows or outflows', 'Large money movements are shown, but there is no good explanation.'],
    ['No business context', 'The document does not explain the business reason for the activity.'],
    ['Document or communication created only after the alert', 'The document or message appeared only after the case was raised.'],
    ['Cancelled or inconsistent invoice or tax document', 'The invoice or tax document is cancelled or does not match the case.'],
    ['Backdated document', 'The document may have been created later than the date shown on it.'],
    ['New activity appears only after the alert', 'The client mentions a new activity only after the alert started.'],
    ['Activity is outside the scope of the license', 'The claimed activity is not covered by the license.'],
    ['Business model does not match the evidence', 'The documents do not fit the way the business says it works.'],
    ['Ownership or control chain is unclear', 'It is not clear who owns or controls the company.'],
    ['Nominees or intermediaries without explanation', 'Extra persons or entities appear in the structure without a clear reason.'],
    ['Sudden unexplained growth', 'The business shows fast growth with no clear explanation.'],
    ['No credible public or physical business presence', 'There is no convincing public or physical sign that the business really exists.'],
  ]),
  ...group('Validity concern', [
    ['Expired document', 'The document is past its validity date.'],
    ['Outdated document', 'The document may be real, but it is too old to rely on.'],
    ['Incomplete supporting package', 'The client gave only part of the needed support documents.'],
    ['Missing periods for the relevant time', 'The document does not cover the needed time period.'],
    ['Insufficient authority or scope', 'The document does not support the claimed activity or authority anymore.'],
  ]),
];
