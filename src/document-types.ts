// Reference: Confluence [2.2] Document Types, read 7 December 2026.
// https://platacard.atlassian.net/wiki/spaces/AMLCH/pages/3663463244/2.2+Document+Types
export interface DocumentType { id: string; name: string; spanish: string; description: string; group: string; }
const general = 'General';
const transactions = 'PYME · Transactions and counterparties';
const corporate = 'PYME · Corporate and ownership';
const activity = 'PYME · Business activity';
const location = 'PYME · Location';
const identity = 'PF · Identity and relationship';
const income = 'PF · Income and employment';
const tax = 'PF · Tax (SAT)';
const contracts = 'PF · Contracts and legal acts';
const payments = 'PF · Payments, accounts and assets';
export const pymeDocumentTypes: readonly DocumentType[] = [
  {id:'cfdi', name:'CFDI', spanish:'CFDI (factura, nómina, honorarios, indemnización, ventas)', description:'Mexican electronic tax invoice (SAT) for a sale, salary, fees or compensation', group:general},
  {id:'invoice', name:'Invoice', spanish:'Factura / cotización / recibo de compra (no CFDI)', description:'A non-CFDI billing or purchase document showing what was sold, by whom, to whom and for how much', group:general},
  {id:'contract-agreement', name:'Contract / Agreement', spanish:'Contrato / convenio de prestación de servicios, de obra o con proveedor', description:'A legal document showing the relationship, parties, scope, amount, dates and main obligations', group:general},
  {id:'bank-statement', name:'Bank statement', spanish:'Estado de cuenta (banco, exchange, bróker, plataforma)', description:'A record of incoming and outgoing operations and balances at a bank, exchange, broker or platform', group:general},
  {id:'tax-documents', name:'Tax documents', spanish:'Constancia de Situación Fiscal / alta en el RFC / declaración anual o mensual', description:'Official SAT records: tax status, regime, declared activity, declared income', group:general},
  {id:'revenue-evidence', name:'Revenue evidence', spanish:'Evidencia de ingresos / comprobante de ingresos', description:'Documents showing how the client or the person funding them earns money: sales records, revenue summaries, income certificates', group:general},
  {id:'identity-documents', name:'Identity documents', spanish:'Identificación oficial (INE, pasaporte)', description:'An official document proving the identity of a person: UBO, legal representative or third party', group:general},
  {id:'business-correspondence', name:'Business correspondence', spanish:'Correspondencia comercial', description:'Emails, chats or formal messages with the counterparty about the deal', group:transactions},
  {id:'completion-act', name:'Completion Act', spanish:'Acta de entrega / finiquito de obra', description:'Confirms that goods were delivered or services were completed and accepted', group:transactions},
  {id:'proof-of-service', name:'Proof of service', spanish:'Evidencia de prestación del servicio', description:'Evidence that a service was performed or goods were delivered', group:transactions},
  {id:'purchase-order', name:'Purchase Order', spanish:'Orden de compra', description:'Shows that the client ordered goods or services from the supplier', group:transactions},
  {id:'corporate-documents', name:'Corporate documents', spanish:'Acta constitutiva / asambleas / inscripción RPC', description:'Official company formation and registration documents', group:corporate},
  {id:'ownership-structure', name:'Ownership structure', spanish:'Estructura accionaria', description:'Shows who owns the company and in what percentages', group:corporate},
  {id:'ubo-documents', name:'UBO documents', spanish:'Documentos del beneficiario controlador', description:'Identify the ultimate beneficial owners and the basis of their ownership or control', group:corporate},
  {id:'legal-representative-documents', name:'Legal Representative documents', spanish:'Documentos del representante legal', description:'Prove who the legal representative is and what authority they have', group:corporate},
  {id:'power-of-attorney', name:'Power of Attorney', spanish:'Poder notarial', description:'Proves that a person has the right to act on behalf of the company', group:corporate},
  {id:'new-market-activity', name:'Documents of new market or activity', spanish:'Documentos de nueva actividad o mercado', description:'Support expansion into a new country, product, service or business line', group:activity},
  {id:'licenses', name:'Licenses', spanish:'Licencias y permisos', description:'Show that the client is allowed to perform a regulated activity', group:activity},
  {id:'proof-of-operations', name:'Proof of operations', spanish:'Evidencia de operación', description:'Evidence that the business actually runs: stock, staff, equipment, clients', group:activity},
  {id:'public-presence-proof', name:'Public presence proof', spanish:'Presencia pública', description:'Public online evidence that the company exists and operates', group:activity},
  {id:'office-warehouse-proof', name:'Office / Warehouse proof', spanish:'Comprobante de domicilio / contrato del local', description:'Evidence that the company has a physical business location', group:location},
  {id:'photos', name:'Photos', spanish:'Fotografías del establecimiento', description:'Photos of the office, warehouse, goods or operations', group:location},
];

// Keep the full catalog for displaying documents in existing requests.
export const documentTypes: readonly DocumentType[] = [
  ...pymeDocumentTypes,
  {id:'civil-status-certificate', name:'Civil status certificate', spanish:'Acta de nacimiento / matrimonio / defunción', description:'Proves a family relationship between the client and another person', group:identity},
  {id:'payslips', name:'Payslips', spanish:'Recibos de nómina', description:'Salary slips showing the employer and the amount paid', group:income},
  {id:'employment-termination', name:'Employment or termination document', spanish:'Contrato laboral / carta finiquito / convenio', description:'Proves employment or a termination payment', group:income},
  {id:'isr-withholding', name:'ISR withholding certificate', spanish:'Constancia de retención de ISR', description:'Shows income tax withheld by an employer or payer', group:tax},
  {id:'sat-refund', name:'SAT refund acknowledgement', spanish:'Acuse de devolución del SAT', description:'Confirms a tax refund paid by SAT', group:tax},
  {id:'sale-agreement', name:'Sale agreement or notarial deed', spanish:'Contrato de compraventa / escritura pública', description:'Proves the sale or purchase of an asset', group:contracts},
  {id:'loan-agreement', name:'Loan agreement', spanish:'Contrato de mutuo / contrato de crédito', description:'Proves a loan from a private person or a financial institution', group:contracts},
  {id:'lease-agreement', name:'Lease agreement', spanish:'Contrato de arrendamiento', description:'Proves rent received or paid', group:contracts},
  {id:'court-ruling', name:'Court ruling or ratified agreement', spanish:'Sentencia / convenio (incl. pensión alimenticia)', description:'Proves payments ordered by a court or agreed between parties, such as child support', group:contracts},
  {id:'will-estate', name:'Will or estate adjudication', spanish:'Testamento / adjudicación', description:'Proves funds or assets received as an inheritance', group:contracts},
  {id:'insurance-policy', name:'Insurance policy', spanish:'Póliza de seguro', description:'Proves an insurance relationship behind a payment', group:contracts},
  {id:'transaction-receipt', name:'Transaction receipt', spanish:'Comprobante de operación / remesa / devolución / P2P', description:'Confirms a single payment, remittance, refund or P2P transfer', group:payments},
  {id:'payout-letter', name:'Payout letter', spanish:'Carta finiquito de la aseguradora / comprobante del premio', description:'Confirms an insurance payout or a prize or winnings', group:payments},
  {id:'property-ownership', name:'Proof of property ownership', spanish:'Comprobante de propiedad', description:'Proves that the client owns an asset', group:payments},
];
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export function filterDocumentTypes(query: string, excluded: readonly string[] = []): DocumentType[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return pymeDocumentTypes.filter(doc => !excluded.includes(doc.id) && words.every(word => normalize(doc.name + ' ' + doc.spanish + ' ' + doc.description).includes(word)));
}

export function groupDocumentOptions<T extends {id: string; group: string}>(
  documents: readonly T[], recommendedIds: ReadonlySet<string>,
) {
  const recommended: T[] = [];
  const groups = new Map<string, T[]>();
  for (const doc of documents) {
    if (recommendedIds.has(doc.id)) {
      recommended.push(doc);
      continue;
    }
    const group = groups.get(doc.group);
    if (group) group.push(doc);
    else groups.set(doc.group, [doc]);
  }
  const result = Array.from(groups, ([name, documents]) => ({name, documents}));
  if (recommended.length) result.unshift({name: 'Recommended', documents: recommended});
  return result;
}
