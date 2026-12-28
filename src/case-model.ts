import type { Activity, CheckStatus, ClientStatus } from './profile-data';
import type { CaseTypology } from './case-typologies';
import { pymeDocumentTypes } from './document-types';

import { publishAssessments, requestedAssessment, type DocumentRequest } from './document-review';

export const reviewRoles = ['Analyst', 'Manager', 'Compliance officer', 'CCC'] as const;
export type ReviewRole = typeof reviewRoles[number];
export type CaseStatus = 'Task review' | 'Info review' | 'Transferred' | 'CCC review' | 'Compliance officer review' | 'Manager review' | 'De-escalated' | 'Initial review' | 'Documents request' | 'Waiting for documents' | 'Waiting for clarification' | 'Closed' | 'Escalated';
export type Decision = '' | 'true-positive' | 'false-positive' | 'not-suspicious' | 'clarification' | 'edd2' | 'escalate' | 'de-escalate' | 'escalate-compliance' | 'edd3' | 'suspicious-report' | 'escalate-ccc';
export type TransferTarget = '' | 'Customer Care' | 'Anti-fraud';
export interface ReviewForm { chatMessageSent: boolean; requestMode: 'documents' | 'text'; typology: CaseTypology | ''; decision: Decision; next: '' | 'edd1' | 'edd2' | 'escalate'; documents: '' | 'relevant' | 'irrelevant' | 'no-info'; requestedDocuments: string[]; escalateTo: string; followUp: string; operationDescription: string; suspiciousReason: string; transferTo: TransferTarget; problemDescription: string; }
export interface Person { name: string; description: string; match: boolean; shares?: string; }
export interface Account { id: string; name: string; status: 'Active' | 'Pending closure' | 'Closed'; overdraft?: string; reason?: string; amount: string; opened: string; }
export interface ClientProfile {
  company: string;
  companyId: string;
  risk: 'Medium' | 'High' | 'Low';
  supportingDocuments: string[];
  accounts: Account[];
  apartado: Account[];
  details?: {
    legalName: string;
    legalForm?: string;
    status: ClientStatus;
    check?: CheckStatus;
    activities?: Activity[];
    rfc?: string;
    registration?: string;
    city?: string;
    address?: string;
    verified?: boolean;
    representativeAddress?: string;
    incorporated?: string;
    employees?: string;
    registered?: string;
    website?: string;
    phone?: string;
    email?: string;
    shareholders?: Person[];
    ubo?: Person[];
    representatives?: Person[];
  };
}
// A Customer Care task can arrive before it is associated with a specific case.
export interface OpenCase { id: string; request: DocumentRequest & {edd: 1 | 2 | 3}; }
type ReviewStep = Pick<ReviewCase, 'status' | 'edd' | 'form' | 'lastFollowUp' | 'reminderDay' | 'source' | 'openCases'>;
export type ReminderDay = 7 | 14 | 21;
export interface ReviewCase {
  id: string;
  caseId?: string;
  openCases?: OpenCase[];
  role: ReviewRole;
  status: CaseStatus;
  edd: 0 | 1 | 2 | 3;
  profile: ClientProfile;
  form: ReviewForm;
  reminderDay?: ReminderDay;
  backSteps?: ReviewStep[];
  source?: Exclude<TransferTarget, ''>;
  transfer?: { to: Exclude<TransferTarget, ''>; problem: string };
  documentRequest?: DocumentRequest;
  previousDocumentRequests?: DocumentRequest[];
  lastFollowUp?: string;
  resolution?: string;
  report?: { operationDescription: string; suspiciousReason: string };
}
export function selectedOpenCase(item: ReviewCase) {
  return item.openCases?.find(entry => entry.id === item.caseId);
}
export function emptyForm(): ReviewForm { return { chatMessageSent: false, requestMode: 'documents', typology: '', decision: '', next: '', documents: '', requestedDocuments: [''], escalateTo: '', followUp: '', operationDescription: '', suspiciousReason: '', transferTo: '', problemDescription: '' }; }
export function isEscalation(form: ReviewForm): boolean { return form.decision === 'escalate' || (form.decision === 'true-positive' && form.next === 'escalate'); }
export function isTaskTransfer(item: ReviewCase): boolean { return item.status === 'Task review' && item.form.documents === 'irrelevant'; }
export function isReminder(item: ReviewCase): boolean {
  return item.status === 'Task review' && !!item.reminderDay;
}
export function reminderEscalation(item: ReviewCase): boolean {
  return isReminder(item) && item.reminderDay === 21 && item.form.documents === 'no-info'
    && (item.edd === 2 || item.form.next === 'escalate');
}
const dayInMs = 86_400_000;
export function requestAgeDays(request: DocumentRequest, now: number): number {
  return Math.floor((now - Date.parse(request.requestedAt)) / dayInMs);
}
export function refreshReminder(item: ReviewCase, now: number): ReviewCase {
  if (item.role !== 'Analyst' || (item.edd !== 1 && item.edd !== 2) || !item.documentRequest
      || (item.status !== 'Waiting for documents' && !isReminder(item))) return item;
  const age = requestAgeDays(item.documentRequest, now);
  const due = ([21, 14, 7] as const).find(day => age >= day);
  if (!due || due <= (item.reminderDay ?? 0)) return item;
  return {...item, status:'Task review', reminderDay:due, form:{...item.form, next:'', escalateTo:''}};
}
export function isComplianceInfoReview(item: ReviewCase): boolean {
  return item.role === 'Compliance officer' && item.status === 'Info review' && item.edd === 3;
}
export function currentRequestMode(item: ReviewCase) {
  if (isComplianceInfoReview(item)) return 'final';
  if (item.status === 'Task review') return 'summary';
  if (item.status === 'Info review') return 'upload';
  return 'history';
}
export function requestHistory(item: ReviewCase): DocumentRequest[] {
  if (item.edd < 2) return [];
  const history = [...(item.previousDocumentRequests ?? [])];
  // A draft shares the last submitted request until the next one is sent.
  if (item.status === 'Documents request' && item.documentRequest) history.push(item.documentRequest);
  return history;
}
export function previousStep(item: ReviewCase): ReviewStep | undefined {
  return item.status === 'Documents request' || item.status === 'Info review' ? item.backSteps?.at(-1) : undefined;
}
export function moveCaseBack(item: ReviewCase): ReviewCase {
  const step = previousStep(item);
  if (!step) return item;
  const restored = {...item, ...step, backSteps:item.backSteps?.slice(0, -1)};
  if (step.openCases && item.documentRequest) {
    // Keep an unfinished assessment with its own request when switching cases.
    const request = item.documentRequest;
    restored.openCases = step.openCases.map(entry => entry.id === item.caseId
      ? {...entry, request:{...request, edd:entry.request.edd}} : entry);
    restored.documentRequest = undefined;
  }
  return restored;
}
const reviewOptions = [
  {value:'not-suspicious', label:'Client is no longer suspicious'},
  {value:'clarification', label:'Request client’s clarification'},
  {value:'edd2', label:'Request additional info (EDD-2)'},
  {value:'escalate', label:'Escalate case'},
] as const;
export function infoReviewOptions(item: ReviewCase) {
  return reviewOptions.filter(option => option.value !== 'edd2' || item.edd === 1);
}

type ReviewField = keyof ReviewForm | `document-${number}` | `assessment-${string}` | 'case';
export type ReviewErrors = Partial<Record<ReviewField, string>>;
const required = 'Required field';

export function reviewErrors(item: ReviewCase): ReviewErrors {
  const {status, form} = item;
  if (['Closed', 'Escalated', 'De-escalated', 'Transferred', 'Waiting for documents', 'Waiting for clarification'].includes(status)) {
    return {case:'This case is not awaiting an analyst action.'};
  }
  const errors: ReviewErrors = {};
  if (status === 'Documents request') {
    if (!form.chatMessageSent) errors.chatMessageSent = 'Send a message in CRM chat before closing the task.';
    if (form.requestMode === 'text') {
      if (!form.followUp.trim()) errors.followUp = required;
      return errors;
    }
    const seen = new Set<string>();
    if (!form.requestedDocuments.length) errors['document-0'] = required;
    form.requestedDocuments.forEach((id, index) => {
      if (!pymeDocumentTypes.some(doc => doc.id === id)) errors[`document-${index}`] = required;
      else if (seen.has(id)) errors[`document-${index}`] = 'Select each document type only once.';
      seen.add(id);
    });
    return errors;
  }
  if (isReminder(item)) {
    if (form.documents !== 'no-info' && form.documents !== 'relevant') errors.documents = required;
    if (item.reminderDay === 21 && form.documents === 'no-info') {
      if (item.edd === 1 && form.next !== 'edd2' && form.next !== 'escalate') errors.next = required;
      if (reminderEscalation(item) && !['Manager', 'Compliance officer'].includes(form.escalateTo)) errors.escalateTo = required;
    }
    return errors;
  }
  if (status === 'Task review') {
    if (!['relevant', 'irrelevant'].includes(form.documents)) errors.documents = required;
    if (form.documents === 'relevant' && item.openCases?.length && !selectedOpenCase(item)) errors.case = 'Select a case.';
    if (form.decision) errors.case = 'Complete task review before choosing a case decision.';
    if (form.documents === 'irrelevant') {
      if (!['Customer Care', 'Anti-fraud'].includes(form.transferTo)) errors.transferTo = required;
      if (!form.problemDescription?.trim()) errors.problemDescription = required;
    }
    return errors;
  }
  if (currentRequestMode(item) === 'upload') {
    const request = item.documentRequest;
    if (request && request.mode !== 'text' && !request.requestText) {
      for (const id of request.documentTypes) {
        if (!requestedAssessment(request, id)?.status) errors[`assessment-${id}`] = required;
      }
    }
    if (item.edd === 3 && item.role === 'Analyst') {
      if (form.decision) errors.case = 'Send the case to the compliance officer.';
      return errors;
    }
  }

  let allowed: readonly Decision[];
  switch (status) {
    case 'CCC review': allowed = ['not-suspicious','suspicious-report']; break;
    case 'Compliance officer review': allowed = ['not-suspicious','edd3','suspicious-report','escalate-ccc']; break;
    case 'Info review':
      allowed = isComplianceInfoReview(item) ? ['not-suspicious','suspicious-report','escalate-ccc'] : infoReviewOptions(item).map(option => option.value);
      break;
    case 'Manager review': allowed = ['de-escalate','escalate-compliance']; break;
    case 'Initial review': allowed = ['true-positive','false-positive']; break;
    default: allowed = infoReviewOptions(item).map(option => option.value);
  }
  if (!allowed.includes(form.decision)) errors.decision = required;
  if (form.decision === 'true-positive' && !form.next) errors.next = required;
  if (isEscalation(form) && !form.escalateTo) errors.escalateTo = required;
  if ((status === 'CCC review' || status === 'Compliance officer review') && form.decision === 'suspicious-report') {
    if (!form.operationDescription.trim()) errors.operationDescription = required;
    if (!form.suspiciousReason.trim()) errors.suspiciousReason = required;
    if (status === 'Compliance officer review' && !form.followUp.trim()) errors.followUp = required;
  }
  return errors;
}

export function validationError(item: ReviewCase): string {
  return Object.values(reviewErrors(item))[0] ?? '';
}
export function advanceCase(item: ReviewCase): ReviewCase {
  if (validationError(item)) return item;
  const form = item.form;
  let status: CaseStatus = item.status;
  let edd = item.edd;
  let role = item.role;
  let resolution = '';
  let report = item.report;
  let transfer = item.transfer;
  let documentRequest = item.documentRequest && publishAssessments(item.documentRequest);
  let previousDocumentRequests = item.previousDocumentRequests?.some(request => request.publishedAssessments)
    ? item.previousDocumentRequests.map(publishAssessments) : item.previousDocumentRequests;
  let reminderDay: ReminderDay | undefined;
  if (isReminder(item) && form.documents === 'no-info') {
    if (item.reminderDay !== 21) {
      status = 'Waiting for documents';
      reminderDay = item.reminderDay;
    } else if (reminderEscalation(item)) {
      status = 'Escalated';
      resolution = 'Escalated to ' + form.escalateTo;
    } else {
      status = 'Documents request';
      edd = 2;
    }
  }
  else if (isTaskTransfer(item)) {
    status = 'Transferred';
    transfer = { to: form.transferTo as Exclude<TransferTarget, ''>, problem: form.problemDescription.trim() };
    resolution = 'Transferred to ' + transfer.to;
  }
  else if (item.status === 'Task review') {
    const selected = selectedOpenCase(item);
    if (item.openCases?.length === 0) {
      status = 'Closed';
      resolution = 'Task completed';
    } else {
      status = 'Info review';
      if (selected) {
        edd = selected.request.edd;
        documentRequest = selected.request;
      }
    }
  }
  else if (item.status === 'CCC review') {
    status = 'Closed';
    resolution = form.decision === 'suspicious-report' ? 'Closed as suspicious and report recorded' : 'Client is no longer suspicious';
    if (form.decision === 'suspicious-report') report = { operationDescription: form.operationDescription.trim(), suspiciousReason: form.suspiciousReason.trim() };
  }
  else if (item.status === 'Compliance officer review' || isComplianceInfoReview(item)) {
    if (form.decision === 'edd3') { status = 'Documents request'; edd = 3; }
    else if (form.decision === 'escalate-ccc') { status = 'Escalated'; resolution = 'Escalated to the CCC'; }
    else {
      status = 'Closed';
      resolution = form.decision === 'suspicious-report' ? 'Closed as suspicious and report recorded' : 'Client is no longer suspicious';
      if (form.decision === 'suspicious-report') report = { operationDescription: form.operationDescription.trim(), suspiciousReason: form.suspiciousReason.trim() };
    }
  }
  else if (item.status === 'Manager review') {
    status = form.decision === 'de-escalate' ? 'De-escalated' : 'Escalated';
    resolution = form.decision === 'de-escalate' ? 'De-escalated to the analyst' : 'Escalated to the compliance officer';
  }
  else if (item.status === 'Documents request') {
    status = 'Waiting for documents';
    if (documentRequest) previousDocumentRequests = [...previousDocumentRequests ?? [], documentRequest];
    const requestedAt = new Date().toISOString();
    documentRequest = form.requestMode === 'text'
      ? {edd, mode: 'text', documentTypes: [], requestedAt}
      : {edd, documentTypes: [...form.requestedDocuments], typology: form.typology || undefined, requestedAt};
  }
  else if (item.edd === 3 && item.status === 'Info review') {
    role = 'Compliance officer';
    status = 'Info review';
    resolution = 'Sent to the compliance officer';
  }
  else if (isEscalation(form)) { status = 'Escalated'; resolution = 'Escalated to ' + form.escalateTo; }
  else if (form.decision === 'false-positive' || form.decision === 'not-suspicious') { status = 'Closed'; resolution = form.decision === 'false-positive' ? 'False positive' : 'Client is no longer suspicious'; }
  else if (form.decision === 'true-positive' || form.decision === 'edd2') { status = 'Documents request'; edd = form.decision === 'edd2' ? 2 : 1; }
  else if (form.decision === 'clarification') status = 'Waiting for clarification';
  // The transfer belongs to the incoming task, including its info review.
  const source = item.status === 'Task review' && status === 'Info review' ? item.source : undefined;
  const backSteps = status === 'Documents request' || (status === 'Info review' && role === 'Analyst')
    ? [...item.backSteps ?? [], {status:item.status, edd:item.edd, form, lastFollowUp:item.lastFollowUp, reminderDay:item.reminderDay, source:item.source, openCases:item.openCases}]
    : undefined;
  return { ...item, role, status, edd, backSteps, source, reminderDay, openCases:undefined, lastFollowUp: form.followUp.trim(), resolution, report, transfer, documentRequest, previousDocumentRequests, form: emptyForm() };
}
function sampleRequest(final: boolean): DocumentRequest {
  return {edd: final ? 3 : 1, documentTypes: final ? ['tax-documents', 'bank-statement'] : ['contract-agreement', 'invoice'], requestedAt:'2026-12-04T12:00:00Z'};
}
function reviewedFile(name: string) {
  return {
    id:name, name:name + '.svg',
    blob:new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160"><text x="24" y="64">Demo document: ' + name + '</text></svg>'], {type:'image/svg+xml'}),
  };
}
function sampleFirstRequest(requestedAt = '2026-11-25T12:00:00Z'): DocumentRequest {
  const updated = new Date(Date.parse(requestedAt) + dayInMs).toISOString();
  return {
    edd:1, documentTypes:['invoice','cfdi','contract-agreement','business-correspondence'], requestedAt,
    assessments:{
      invoice:{status:'Accepted', files:[reviewedFile('Invoice')], updated},
      cfdi:{status:'Flagged', files:[reviewedFile('CFDI')], updated},
      'contract-agreement':{status:'Not required', updated},
      'business-correspondence':{status:'Not received', updated},
    },
  };
}
function sampleEdd3History(): DocumentRequest[] {
  return [sampleFirstRequest(), {edd:2, mode:'text', documentTypes:[], requestedAt:'2026-12-02T12:00:00Z'}];
}
const person = (name: string, description: string, shares?: string, match = false): Person => ({ name, description, shares, match });
const account = (prefix: string, name: string, status: Account['status'], amount: string, reason?: string, overdraft?: string): Account => ({ id: prefix, name, status, amount, opened: '20 Oct 2025', reason, overdraft });
const corporation = 'Sociedad Anónima de Capital Variable';
const mexicoCityAddress = 'Av. Insurgentes Sur 1647, San José Insurgentes, CDMX, C.P. 03900';

export function createCases(): ReviewCase[] {
  const alejandro = person('Alejandro García Mendoza', 'Mexico, Male, 14 May 1978');
  const maria = person('María Fernanda López Ruiz', 'Mexico, Female, 22 Sep 1982');
  const profiles: ClientProfile[] = [
    {
      company: 'Monteverde Suministros', companyId: '78767654678927', risk: 'Medium',
      details: {
        legalName: 'Comercializadora Monteverde, S.A. de C.V.', legalForm: corporation,
        status: 'Active', check: 'No match', rfc: 'ABC240315KX7', registration: '123456',
        city: 'Ciudad de México, Mexico', address: mexicoCityAddress, verified: true,
        representativeAddress: mexicoCityAddress,
        activities: [
          {code: '4651', share: 70, name: 'Retail sale of perfume and jewelry', primary: true},
          {code: '4652', share: 30, name: 'Retail sale of recreational goods'},
        ],
        incorporated: '2016-03-18', employees: '48', registered: '2024-07-10',
        website: 'www.monteverde-suministros.example', phone: '+52 55 5550 1847', email: 'contacto@monteverde-suministros.example',
        shareholders: [{ ...alejandro, shares: '45%, 4,500 shares' }, { ...maria, shares: '55%, 5,500 shares' }],
        ubo: [alejandro, { ...maria, match: true }, person('Carlos Alberto Herrera Sánchez','Mexico, Male, 08 Nov 1975'),person('Lucía Isabel Torres Vega','Mexico, Female, 03 Feb 1980')],
        representatives: [alejandro,person('Patricia Elena Ramírez Castro','Mexico, Female, 17 Jul 1986')],
      },
      supportingDocuments: [],
      accounts: [account('mv-01','Cuenta Empresa','Active','$3,000,000',undefined,'$3,000'),account('mv-02','Cuenta Empresa 2','Active','$3,000,000'),account('mv-03','Cuenta Empresa 4','Pending closure','$3,000,000','AML suspected'),account('mv-04','Cuenta Empresa 4','Closed','$3,000,000','Compliance check failed'), ...[5,6,7,8].map(n=>account('mv-0'+n,'Cuenta Empresa '+n,'Closed','$3,000,000'))],
      apartado: [account('mv-09','Apartado','Active','$3,000,000')],
    },
    {
      company: 'Corazón del Sur', companyId: '60839217451620', risk: 'High',
      details: {
        legalName: 'Alimentos Corazón del Sur, S.A. de C.V.', legalForm: corporation,
        status: 'Active (KYC requires update)', check: 'Match', rfc: 'ACS190612QF2', registration: '286519',
        city: 'Oaxaca de Juárez, Mexico', address: 'Av. Universidad 120, Centro, Oaxaca de Juárez, Oax., C.P. 68000', verified: true,
        representativeAddress: 'Av. Universidad 120, Centro, Oaxaca de Juárez, Oax., C.P. 68000',
        activities: [{code: '4311', share: 100, name: 'Food production and wholesale distribution', primary: true}],
        incorporated: '2019-06-12', employees: '126', registered: '2025-02-04',
        website: 'www.corazon-del-sur.example', phone: '+52 951 555 0284', email: 'administracion@corazon-del-sur.example',
        shareholders: [person('Sofía Hernández Cruz','Mexico, Female, 21 Aug 1985','60%, 6,000 shares'),person('Diego Morales Castillo','Mexico, Male, 09 Dec 1981','40%, 4,000 shares')],
        ubo: [person('Sofía Hernández Cruz','Mexico, Female, 21 Aug 1985',undefined,true),person('Diego Morales Castillo','Mexico, Male, 09 Dec 1981')],
        representatives: [person('Valeria Pérez Santos','Mexico, Female, 16 Apr 1988')],
      },
      supportingDocuments: ['Bank statement — September 2026','Invoice — September 2026','Source of funds declaration'],
      accounts: [account('cs-01','Cuenta Operativa','Active','$845,200'),account('cs-02','Cuenta Proveedores','Active','$219,450'),account('cs-03','Cuenta Nómina','Closed','$0','Closed at client request')],
      apartado: [account('cs-04','Reserva fiscal','Active','$120,000')],
    },
    {
      company: 'Horizonte Logística', companyId: '90471826350982', risk: 'High',
      details: {
        legalName: 'Transportes Horizonte Logística, S. de R.L. de C.V.', legalForm: 'Sociedad de Responsabilidad Limitada de Capital Variable',
        status: 'Blocked', check: 'Pending', rfc: 'THL220905NX3', registration: '491872',
        city: 'Monterrey, Mexico', address: 'Av. Miguel Alemán 520, Parque Industrial, Monterrey, N.L., C.P. 64530', verified: true,
        representativeAddress: 'Av. Miguel Alemán 520, Parque Industrial, Monterrey, N.L., C.P. 64530',
        activities: [{code: '4841', share: 100, name: 'Road freight transport and logistics', primary: true}],
        incorporated: '2022-09-05', employees: '32', registered: '2025-05-18',
        website: 'www.horizonte-logistica.example', phone: '+52 81 5555 3160', email: 'finanzas@horizonte-logistica.example',
        shareholders: [person('Ricardo Torres Medina','Mexico, Male, 03 Feb 1979','70%, 7,000 shares'),person('Ana Lucía Ramos Vega','Mexico, Female, 11 Nov 1986','30%, 3,000 shares')],
        ubo: [person('Ricardo Torres Medina','Mexico, Male, 03 Feb 1979',undefined,true),person('Ana Lucía Ramos Vega','Mexico, Female, 11 Nov 1986')],
        representatives: [person('Ricardo Torres Medina','Mexico, Male, 03 Feb 1979')],
      },
      supportingDocuments: ['Source of funds declaration — EDD-3', 'Bank statement — September 2026'],
      accounts: [account('hl-01','Cuenta Transporte','Active','$1,720,850'),account('hl-02','Cuenta Combustible','Pending closure','$35,600','Compliance review')],
      apartado: [account('hl-03','Reserva operativa','Active','$65,000')],
    },
  ];
  const statuses: CaseStatus[] = ['Initial review','Task review','Task review'];
  return profiles.map((profile,index)=>({ id:'AML-2026-00'+(index+1), role:'Analyst', status:statuses[index], edd:index===0?0:index===2?3:1, profile, form:emptyForm(), previousDocumentRequests:index === 2 ? sampleEdd3History() : undefined, documentRequest:index ? sampleRequest(index === 2) : undefined }));
}

export function createCustomerCareCases(): ReviewCase[] {
  const pacifico: ClientProfile = {
    company: 'Pacífico Tecnología', companyId: '78261940583172', risk: 'Medium',
    details: {
      legalName: 'Soluciones Pacífico Tecnología, S.A. de C.V.', legalForm: corporation,
      status: 'Onboarding', check: 'Failed', rfc: 'SPT200817KA4', registration: '382741',
      city: 'Ciudad de México, Mexico', address: 'Av. de los Insurgentes Sur 1647, Torre B, Piso 12, Oficina 1204, Col. San José Insurgentes, Alcaldía Benito Juárez, Ciudad de México, CDMX, C.P. 03900, México', verified: true,
      representativeAddress: mexicoCityAddress,
      activities: [
        {code: '4354', share: 70, name: 'Wholesale of agricultural, forestry and fishing machinery and equipment', primary: true},
        {code: '4351', share: 30, name: 'Wholesale of office furniture and computer equipment, and other general-purpose machinery and equipment'},
      ],
      incorporated: '2020-08-17', employees: '64', registered: '2025-02-14',
      website: 'www.pacifico-tecnologia.example', phone: '+52 55 5550 7291', email: 'finanzas@pacifico-tecnologia.example',
      shareholders: [person('Elena Martínez Soto','Mexico, Female, 12 Jan 1984','60%, 6,000 shares'),person('Miguel Ángel Rojas','Mexico, Male, 24 Mar 1980','40%, 4,000 shares')],
      ubo: [person('Elena Martínez Soto','Mexico, Female, 12 Jan 1984',undefined,true),person('Miguel Ángel Rojas','Mexico, Male, 24 Mar 1980')],
      representatives: [person('Elena Martínez Soto','Mexico, Female, 12 Jan 1984')],
    },
    supportingDocuments: ['Bank statement — October 2026', 'Invoice — equipment purchase'],
    accounts: [account('pt-01','Cuenta Operativa','Active','$620,450'),account('pt-02','Cuenta Proveedores','Active','$185,200')],
    apartado: [account('pt-03','Reserva fiscal','Active','$85,000')],
  };
  const sierra: ClientProfile = {
    company: 'Sierra Norte Manufactura', companyId: '19382047651908', risk: 'High',
    details: {
      legalName: 'Industrias Sierra Norte, S.A. de C.V.', legalForm: corporation,
      status: 'Inactive', check: 'Match', rfc: 'ISN180423PJ6', registration: '729184',
      city: 'Puebla, Mexico', address: 'Av. de las Industrias 840, Parque Industrial 2000, Puebla, Pue., C.P. 72225', verified: true,
      representativeAddress: 'Av. de las Industrias 840, Parque Industrial 2000, Puebla, Pue., C.P. 72225',
      activities: [{code: '3329', share: 100, name: 'Manufacture and wholesale of metal components', primary: true}],
      incorporated: '2018-04-23', employees: '98', registered: '2025-01-09',
      website: 'www.sierra-norte-manufactura.example', phone: '+52 222 555 0148', email: 'tesoreria@sierra-norte-manufactura.example',
      shareholders: [person('Jorge Salinas Ortega','Mexico, Male, 18 Jun 1977','75%, 7,500 shares'),person('Camila Méndez Flores','Mexico, Female, 07 Oct 1985','25%, 2,500 shares')],
      ubo: [person('Jorge Salinas Ortega','Mexico, Male, 18 Jun 1977',undefined,true)],
      representatives: [person('Camila Méndez Flores','Mexico, Female, 07 Oct 1985')],
    },
    supportingDocuments: ['Source of funds declaration — EDD-3', 'Bank statement — October 2026', 'Supplier contract'],
    accounts: [account('sn-01','Cuenta Manufactura','Active','$1,980,500')],
    apartado: [account('sn-02','Reserva operativa','Active','$250,000')],
  };
  const cases: ReviewCase[] = [pacifico, sierra].map((profile,index) => ({ id: 'AML-CARE-00' + (index+1), role: 'Analyst', source: 'Customer Care', status: 'Task review', edd: index === 0 ? 1 : 3, profile, form: emptyForm(), previousDocumentRequests:index === 1 ? sampleEdd3History() : undefined, documentRequest:index === 0
      ? {edd:1, mode:'text', documentTypes:[], requestedAt:'2026-12-02T12:00:00Z'}
      : sampleRequest(true) }));
  cases.push({
    id:'AML-CARE-003', role:'Analyst', source:'Customer Care', status:'Task review', edd:2, form:emptyForm(),
    profile: {
      ...pacifico, company: 'Bajío Comercial', companyId: '78261940583193',
      details: {
        ...pacifico.details, status: 'Archived', check: 'No match', legalName: 'Comercial del Bajío, S.A. de C.V.',
        rfc: 'CBA200817KC3', registration: '382799', website: 'www.bajio-comercial.example', email: 'contacto@bajio-comercial.example',
      },
    },
    previousDocumentRequests:[sampleFirstRequest()],
    documentRequest:{edd:2, documentTypes:['tax-documents'], requestedAt:'2026-12-02T12:00:00Z'},
  });
  return cases;
}

export const firstCaseId = '3aab4c6d88d64dfe396a0ddd';
export const secondCaseId = '64dfe396a0ddd3aab4c6d88d';
export function createTransferredTasks(): ReviewCase[] {
  const profile = createCases()[0].profile;
  const task = {role:'Analyst', source:'Customer Care', status:'Task review', profile} as const;
  return [
    {...task, id:'AML-CARE-NONE', edd:0, form:emptyForm(), openCases:[]},
    {...task, id:'AML-CARE-ONE', edd:1, form:emptyForm(), caseId:firstCaseId, documentRequest:sampleRequest(false)},
    {...task, id:'AML-CARE-MULTIPLE', edd:0, form:emptyForm(), caseId:firstCaseId, openCases:[
      {id:firstCaseId, request:{...sampleRequest(false), edd:1}},
      {id:secondCaseId, request:{edd:1, documentTypes:['tax-documents', 'bank-statement'], requestedAt:'2026-12-13T12:00:00Z'}},
    ]},
  ];
}

export function createReminderCases(now = Date.now()): ReviewCase[] {
  const profiles = createCases().map(item => item.profile);
  return ([1, 2] as const).flatMap(edd => ([7, 14, 21] as const).map((day, index) => {
    const profile = {...profiles[index]};
    // The two later EDD-2 reminders demonstrate partial and unavailable KYB data.
    if (edd === 2 && day === 14 && profile.details) {
      const {legalName, status, rfc, incorporated, employees, registered, address, verified, website, phone, email} = profile.details;
      profile.details = {legalName, status, rfc, incorporated, employees, registered, address, verified, website, phone, email};
    }
    if (edd === 2 && day === 21) profile.details = undefined;
    const requestedAt = new Date(now - day * dayInMs).toISOString();
    const history = edd === 2 ? [sampleFirstRequest(new Date(now - (day + 7) * dayInMs).toISOString())] : undefined;
    return refreshReminder({
      id:`AML-REMINDER-${edd}-${day}`, role:'Analyst', status:'Waiting for documents', edd,
      profile, form:emptyForm(), previousDocumentRequests:history,
      documentRequest:{edd, requestedAt, documentTypes:edd === 1
        ? ['invoice','cfdi','contract-agreement','business-correspondence','tax-documents'] : ['tax-documents']},
    }, now);
  }));
}

export function createManagerCase(): ReviewCase {
  return { id: 'AML-MANAGER-001', role: 'Manager', status: 'Manager review', edd: 0, profile: createCases()[1].profile, form: emptyForm() };
}

export function createComplianceCase(): ReviewCase {
  return { id: 'AML-COMPLIANCE-001', role: 'Compliance officer', status: 'Compliance officer review', edd: 0, previousDocumentRequests:sampleEdd3History(), profile: createCases()[2].profile, form: emptyForm() };
}

export function createComplianceDocumentsCase(): ReviewCase {
  const request = sampleRequest(true);
  const updated = '2026-12-05T12:00:00Z';
  const documentRequest: DocumentRequest = {...request, assessments:{
    'tax-documents':{status:'Accepted', files:[reviewedFile('Tax documents')], updated},
    'bank-statement':{status:'Not received', updated},
  }};
  return { id: 'AML-COMPLIANCE-002', role: 'Compliance officer', status: 'Info review', edd: 3, profile: createCases()[1].profile, form: emptyForm(), previousDocumentRequests:sampleEdd3History(), documentRequest };
}

export function createCccCase(): ReviewCase {
  return { id: 'AML-CCC-001', role: 'CCC', status: 'CCC review', edd: 0, profile: createCases()[0].profile, form: emptyForm() };
}

export function casesForRole(items: ReviewCase[], role: ReviewRole): ReviewCase[] {
  return items.filter(item => {
    if (item.role !== role) return false;
    if (role === 'Analyst') return !['Closed', 'Escalated', 'De-escalated', 'Transferred', 'Waiting for documents', 'Waiting for clarification'].includes(item.status);
    if (role === 'CCC') return item.status === 'CCC review';
    if (role === 'Manager') return item.status === 'Manager review';
    if (role === 'Compliance officer') return item.status === 'Compliance officer review' || (['Documents request', 'Info review'].includes(item.status) && item.edd === 3);
    return true;
  }).sort((left, right) => left.edd - right.edd);
}
