// PyME typology names and recommendations follow Confluence [2.1] and [2.2].
// https://platacard.atlassian.net/wiki/spaces/AMLCH/pages/3663463244/2.2+Document+Types
// The packs in [2.5] still use the previous names Dormancy and Transit.
const documentPacks = {
  businessPurpose: ['contract-agreement', 'invoice', 'purchase-order', 'completion-act', 'business-correspondence', 'proof-of-service', 'cfdi'],
  sourceOfFunds: ['bank-statement', 'cfdi', 'tax-documents', 'revenue-evidence', 'corporate-documents'],
  counterparty: ['contract-agreement', 'invoice', 'purchase-order', 'business-correspondence', 'proof-of-service', 'identity-documents', 'corporate-documents'],
  profileChange: ['licenses', 'new-market-activity', 'tax-documents', 'public-presence-proof', 'proof-of-operations', 'corporate-documents'],
  ownership: ['ownership-structure', 'ubo-documents', 'power-of-attorney', 'legal-representative-documents', 'identity-documents', 'corporate-documents'],
  presence: ['public-presence-proof', 'office-warehouse-proof', 'photos', 'proof-of-operations', 'licenses', 'corporate-documents'],
  route: ['contract-agreement', 'invoice', 'business-correspondence', 'bank-statement', 'corporate-documents', 'new-market-activity'],
  outcome: ['bank-statement', 'business-correspondence', 'proof-of-service', 'contract-agreement', 'invoice', 'completion-act', 'cfdi'],
  access: ['identity-documents', 'power-of-attorney', 'legal-representative-documents', 'corporate-documents'],
  splitPayments: ['cfdi', 'contract-agreement', 'bank-statement', 'tax-documents', 'revenue-evidence', 'business-correspondence', 'purchase-order'],
  sanctions: ['identity-documents', 'corporate-documents', 'ubo-documents', 'legal-representative-documents', 'ownership-structure', 'power-of-attorney'],
};

const typologyPacks = {
  'Structuring': ['splitPayments'],
  'Dormancy → spike': ['sourceOfFunds'],
  'Rapid movement': ['sourceOfFunds', 'outcome'],
  'Counterparty risk': ['businessPurpose', 'counterparty', 'presence'],
  'Deviation from TP': ['businessPurpose', 'sourceOfFunds', 'profileChange', 'splitPayments'],
  'Outcome-based monitoring': ['outcome'],
  'Payment purpose opacity': ['businessPurpose'],
  'Bank / PSP / intermediary risk': ['route'],
  'Device anomaly': ['access'],
  'Template / autopay abuse': ['outcome'],
  'Role context': ['ownership', 'access'],
  'Geographic risk': ['profileChange', 'route'],
  'Layering': ['sourceOfFunds', 'outcome'],
  'High-risk counterparty concentration': ['counterparty'],
  'Many-to-one / one-to-many': ['counterparty', 'splitPayments'],
  'Network view': ['ownership'],
  'Shell business pattern': ['profileChange', 'ownership', 'presence'],
  'Sanctions / LPB / hard-stop matching': ['sanctions'],
} satisfies Record<string, (keyof typeof documentPacks)[]>;

export type CaseTypology = keyof typeof typologyPacks;
export const caseTypologies = Object.keys(typologyPacks) as CaseTypology[];
export function suggestedDocuments(typology: CaseTypology): string[] {
  return [...new Set(typologyPacks[typology].flatMap(pack => documentPacks[pack]))];
}
