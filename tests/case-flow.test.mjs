import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const output = mkdtempSync(join(tmpdir(), 'aml-case-flow-'));
execFileSync(resolve('node_modules/.bin/tsc'), ['src/case-model.ts','--outDir',output,'--target','ES2022','--module','commonjs','--skipLibCheck']);
const { createReminderCases, refreshReminder, createCases, createCustomerCareCases, isTaskTransfer, createManagerCase, createComplianceCase, createComplianceDocumentsCase, createCccCase, casesForRole, advanceCase, validationError, reviewErrors } = createRequire(import.meta.url)(join(output, 'case-model.js'));
const { documentTypes, filterDocumentTypes, groupDocumentOptions } = createRequire(import.meta.url)(join(output, 'document-types.js'));
const { caseTypologies, suggestedDocuments } = createRequire(import.meta.url)(join(output, 'case-typologies.js'));
const { profileDate, profileSections } = createRequire(import.meta.url)(join(output, 'profile-data.js'));
process.on('exit', () => rmSync(output, { recursive:true, force:true }));
const ready = (item, patch) => ({ ...item, form: { ...item.form, ...patch } });

const afterChat = (item, patch) => ready(item, {...patch, chatMessageSent:true});

const { recordAssessment } = createRequire(import.meta.url)(join(output, 'document-review.js'));
const assess = (item, documentId, assessment) => ({
  ...item, documentRequest:recordAssessment(item.documentRequest, {documentId, assessment}),
});
const notRequired = {status:'Not required', updated:'2026-12-09'};
const reviewed = item => item.documentRequest.documentTypes.reduce(
  (draft, id) => assess(draft, id, notRequired), item,
);
const confirmRelevance = item => advanceCase(ready(item,{documents:'relevant'}));

test('Starting EDD-1 keeps case identity and profile, without changing other cases', () => {
  const cases = createCases();
  const item = ready(cases[0], { decision:'true-positive', next:'edd1', followUp:'Verify source of funds' });
  const result = advanceCase(item);
  assert.equal(result.id, item.id);
  assert.equal(result.profile, item.profile);
  assert.equal(result.status, 'Documents request');
  assert.equal(result.edd, 1);
  assert.equal(result.lastFollowUp, 'Verify source of funds');
  assert.equal(cases[1].status,'Task review');
  assert.equal(cases.length,3);
});
test('Incomplete review and missing escalation recipient cannot advance a case', () => {
  const item = createCases()[0];
  assert.ok(validationError(item)); assert.equal(advanceCase(item), item);
  const missingRecipient = ready(item,{decision:'true-positive', next:'escalate'});
  assert.match(validationError(missingRecipient), /^Required field$/);
  assert.equal(advanceCase(missingRecipient),missingRecipient);
});
test('False positive closes the initial case; escalation retains the intended recipient', () => {
  const item = createCases()[0];
  assert.equal(advanceCase(ready(item,{decision:'false-positive'})).status,'Closed');
  const result = advanceCase(ready(item,{decision:'true-positive',next:'escalate',escalateTo:'Compliance officer'}));
  assert.equal(result.status,'Escalated'); assert.equal(result.resolution,'Escalated to Compliance officer');
});
test('Documents review supports closure, clarification, EDD-2, and escalation', () => {
  const item = reviewed(confirmRelevance(createCases()[1]));
  assert.equal(advanceCase(ready(item,{decision:'not-suspicious'})).status,'Closed');
  assert.equal(advanceCase(ready(item,{decision:'clarification'})).status,'Waiting for clarification');
  const edd2 = advanceCase(ready(item,{decision:'edd2'}));
  assert.equal(edd2.status,'Documents request'); assert.equal(edd2.edd,2);
  assert.equal(advanceCase(ready(item,{decision:'escalate',escalateTo:'Manager'})).status,'Escalated');
});
test('Standard EDD uses task relevance before info review or transfer', () => {
  for (const item of createCases().filter(item => item.edd > 0)) {
    assert.equal(item.status, 'Task review');
    assert.ok(validationError(item));
    const review = confirmRelevance(item);
    assert.equal(review.status, 'Info review');
    assert.equal(review.id, item.id);
    assert.equal(review.documentRequest, item.documentRequest);
    for (const documents of ['provided','missing']) assert.ok(validationError(ready(item,{documents})));
    for (const transferTo of ['Customer Care','Anti-fraud']) {
      const draft = ready(item, {documents:'irrelevant', transferTo});
      assert.equal(advanceCase(draft), draft);
      const transferred = advanceCase(ready(draft,{problemDescription:'Wrong queue'}));
      assert.equal(transferred.status, 'Transferred');
      assert.deepEqual(transferred.transfer, {to:transferTo, problem:'Wrong queue'});
    }
  }
});
test('The three cases have separate clients and drafts', () => {
  const cases = createCases();
  assert.equal(new Set(cases.map(item=>item.profile.companyId)).size,3);
  cases[0].form.followUp='Review the invoice';
  assert.equal(cases[1].form.followUp,'');
  assert.equal(cases[1].profile.supportingDocuments.length,3);
});

test('EDD-3 keeps the case for upload before sending it to compliance', () => {
  const item = createCases()[2];
  assert.equal(item.edd,3);
  assert.ok(validationError(ready(item,{})));
  const provided = ready(item,{documents:'relevant',followUp:'Documents attached to the case'});
  assert.equal(validationError(provided),'');
  const review = advanceCase(provided);
  assert.equal(review.status,'Info review');
  assert.equal(review.lastFollowUp,'Documents attached to the case');
  const result = advanceCase(ready(reviewed(review),{followUp:'Reviewed for compliance'}));
  assert.equal(result.id,item.id);
  assert.equal(result.profile,item.profile);
  assert.equal(result.edd,3);
  assert.equal(result.status,'Info review');
  assert.deepEqual(casesForRole([result],'Compliance officer'),[result]);
  assert.equal(result.resolution,'Sent to the compliance officer');
  assert.equal(result.lastFollowUp,'Reviewed for compliance');
  assert.ok(validationError(ready(item,{documents:'relevant',decision:'edd2'})));
  assert.equal(createCases()[1].edd,1);
});

for (const [decision, status, resolution] of [
  ['de-escalate', 'De-escalated', 'De-escalated to the analyst'],
  ['escalate-compliance', 'Escalated', 'Escalated to the compliance officer'],
]) {
  test(`Manager ${decision} clears only the manager queue and retains the comment`, () => {
    const analysts = createCases();
    const manager = ready(createManagerCase(), {decision, followUp:'Please verify the findings'});
    const items = [...analysts, manager];
    const completed = advanceCase(manager);
    assert.equal(completed.status,status);
    assert.equal(completed.resolution,resolution);
    assert.equal(completed.lastFollowUp,'Please verify the findings');
    assert.equal(completed.id,manager.id);
    const updated = items.map(item => item.id === completed.id ? completed : item);
    assert.deepEqual(casesForRole(updated,'Manager'),[]);
    assert.deepEqual(casesForRole(updated,'Analyst'),analysts);
    // Switching away and back cannot resurrect a completed manager case.
    assert.deepEqual(casesForRole(updated,'Compliance officer'),[]);
    assert.deepEqual(casesForRole(updated,'Manager'),[]);
    assert.equal(advanceCase(completed),completed);
  });
}
test('Manager queue requires one valid decision', () => {
  const manager = createManagerCase();
  const items = [...createCases(),manager];
  assert.deepEqual(casesForRole(items,'Manager'),[manager]);
  assert.equal(casesForRole(items,'Analyst').length,3);
  assert.ok(validationError(manager));
  assert.equal(advanceCase(manager),manager);
  assert.ok(validationError(ready(manager,{})));
  assert.ok(validationError(ready(manager,{decision:'edd2'})));
  assert.equal(validationError(ready(manager,{decision:'escalate-compliance'})),'');
});

test('Compliance EDD-3 retains case, client and role while moving to document request', () => {
  const item = createComplianceCase();
  const request = advanceCase(ready(item,{decision:'edd3',followUp:'Request additional source of funds documents'}));
  assert.equal(request.id,item.id);
  assert.equal(request.profile,item.profile);
  assert.equal(request.role,'Compliance officer');
  assert.equal(request.status,'Documents request');
  assert.equal(request.edd,3);
  assert.equal(request.lastFollowUp,'Request additional source of funds documents');
  assert.equal(request.form.decision,'');
  assert.deepEqual(casesForRole([request],'Compliance officer'),[request]);
  assert.equal(advanceCase(request),request);
  const waiting = advanceCase(afterChat(request,{requestedDocuments:['bank-statement']}));
  assert.equal(waiting.status,'Waiting for documents');
  assert.deepEqual(casesForRole([waiting],'Compliance officer'),[]);
});
for (const [decision,status] of [
  ['not-suspicious','Closed'], ['suspicious-report','Closed'], ['escalate-ccc','Escalated'],
]) {
  test(`Compliance ${decision} removes the case and preserves other role queues`, () => {
    const others = [...createCases(),createManagerCase()];
    const item = createComplianceCase();
    const completed = advanceCase(ready(item,{decision,followUp:'Review completed',operationDescription:'Repeated incoming transfers',suspiciousReason:'Inconsistent with declared activity'}));
    assert.equal(completed.id,item.id);
    assert.equal(completed.status,status);
    assert.equal(completed.lastFollowUp,'Review completed');
    const updated = [...others,completed];
    assert.deepEqual(casesForRole(updated,'Compliance officer'),[]);
    assert.deepEqual(casesForRole(updated,'Analyst'),others.slice(0,3));
    assert.deepEqual(casesForRole(updated,'Manager'),[others[3]]);
    assert.equal(advanceCase(completed),completed);
    if (decision === 'suspicious-report') {
      assert.deepEqual(completed.report,{operationDescription:'Repeated incoming transfers',suspiciousReason:'Inconsistent with declared activity'});
    } else assert.equal(completed.report,undefined);
  });
}
test('Compliance review requires its own decision', () => {
  const item = createComplianceCase();
  assert.ok(validationError(item));
  assert.ok(validationError(ready(item,{})));
  for (const decision of ['de-escalate','edd2','clarification','escalate']) {
    const invalid = ready(item,{decision});
    assert.ok(validationError(invalid));
    assert.equal(advanceCase(invalid),invalid);
  }
  assert.deepEqual(casesForRole([item],'Compliance officer'),[item]);
  assert.equal(validationError(ready(item,{decision:'escalate-ccc'})),'');
});

test('Compliance has two independent cases and keeps drafts while switching between them', () => {
  const review = createComplianceCase();
  const documents = createComplianceDocumentsCase();
  assert.notEqual(review.id,documents.id);
  assert.notEqual(review.profile.companyId,documents.profile.companyId);
  assert.equal(documents.status,'Info review');
  assert.equal(documents.edd,3);
  documents.form.followUp = 'Checked source of funds';
  documents.form.operationDescription = 'Documented transfer';
  assert.equal(review.form.followUp,'');
  assert.equal(review.form.operationDescription,'');
  assert.equal(documents.profile.supportingDocuments.length,3);
  assert.deepEqual(casesForRole([review,documents],'Compliance officer'),[review,documents]);
});
for (const [decision,status] of [
  ['not-suspicious','Closed'], ['suspicious-report','Closed'], ['escalate-ccc','Escalated'],
]) {
  test(`EDD-3 document review ${decision} removes only that case`, () => {
    const review = createComplianceCase();
    review.form.followUp = 'Keep this draft';
    const documents = createComplianceDocumentsCase();
    const completed = advanceCase(ready(documents,{decision,followUp:'Document review completed',operationDescription:'Cross-border transfers',suspiciousReason:'Source of funds not confirmed'}));
    assert.equal(completed.id,documents.id);
    assert.equal(completed.status,status);
    assert.equal(completed.edd,3);
    assert.equal(completed.lastFollowUp,'Document review completed');
    const remaining = casesForRole([review,completed],'Compliance officer');
    assert.deepEqual(remaining,[review]);
    assert.equal(remaining[0].form.followUp,'Keep this draft');
    if (decision === 'suspicious-report') assert.deepEqual(completed.report,{operationDescription:'Cross-border transfers',suspiciousReason:'Source of funds not confirmed'});
    const closedReview = advanceCase(ready(review,{decision:'not-suspicious'}));
    assert.deepEqual(casesForRole([closedReview,completed],'Compliance officer'),[]);
  });
}
test('EDD-3 document review rejects requesting EDD-3 again', () => {
  const item = createComplianceDocumentsCase();
  assert.ok(validationError(item));
  assert.ok(validationError(ready(item,{})));
  const invalid = ready(item,{decision:'edd3'});
  assert.ok(validationError(invalid));
  assert.equal(advanceCase(invalid),invalid);
  assert.equal(validationError(ready(item,{decision:'escalate-ccc'})),'');
});

for (const decision of ['not-suspicious','suspicious-report']) {
  test(`CCC ${decision} clears its queue and retains the other role cases`, () => {
    const others = [...createCases(), createManagerCase(), createComplianceCase(), createComplianceDocumentsCase()];
    const item = createCccCase();
    assert.deepEqual(casesForRole([...others,item],'CCC'),[item]);
    const completed = advanceCase(ready(item,{decision,followUp:'Committee decision recorded',operationDescription:'Suspicious transfer',suspiciousReason:'Unconfirmed source of funds'}));
    assert.equal(completed.status,'Closed');
    assert.equal(completed.id,item.id);
    assert.equal(completed.lastFollowUp,'Committee decision recorded');
    assert.deepEqual(casesForRole([...others,completed],'CCC'),[]);
    for (const role of ['Analyst','Manager','Compliance officer']) {
      assert.deepEqual(casesForRole([...others,completed],role),casesForRole(others,role));
    }
    assert.equal(advanceCase(completed),completed);
    if (decision === 'suspicious-report') assert.deepEqual(completed.report,{operationDescription:'Suspicious transfer',suspiciousReason:'Unconfirmed source of funds'});
    else assert.equal(completed.report,undefined);
  });
}
test('CCC accepts only its two closure decisions', () => {
  const item = createCccCase();
  assert.ok(validationError(item));
  assert.ok(validationError(ready(item,{})));
  for (const decision of ['edd3','escalate-ccc','de-escalate']) {
    const invalid = ready(item,{decision});
    assert.ok(validationError(invalid));
    assert.equal(advanceCase(invalid),invalid);
  }
  assert.equal(validationError(ready(item,{decision:'not-suspicious'})),'');
});

test('CCC requires both report fields and accepts a complete report without a comment', () => {
  const draft = ready(createCccCase(), {decision:'suspicious-report'});
  for (const patch of [{}, {operationDescription:'Transfer'}, {suspiciousReason:'Mismatch'},
    {operationDescription:'  ', suspiciousReason:'Mismatch'}, {operationDescription:'Transfer', suspiciousReason:'  '}]) {
    const incomplete = ready(draft, patch);
    assert.ok(validationError(incomplete));
    assert.equal(advanceCase(incomplete), incomplete);
  }
  const complete = advanceCase(ready(draft, {operationDescription:' Transfer ', suspiciousReason:' Mismatch '}));
  assert.equal(complete.status, 'Closed');
  assert.deepEqual(complete.report, {operationDescription:'Transfer', suspiciousReason:'Mismatch'});
});

test('Completing analyst cases removes them in turn and leaves an empty queue', () => {
  const analyst = createCases();
  const otherRoles = [createManagerCase(),createComplianceCase(),createComplianceDocumentsCase(),createCccCase()];
  let items = [...analyst,...otherRoles];
  const complete = (id,patch) => {
    items = items.map(item => item.id === id ? advanceCase(ready(item,patch)) : item);
  };
  complete(analyst[0].id,{decision:'false-positive'});
  assert.deepEqual(casesForRole(items,'Analyst').map(item=>item.id),[analyst[1].id,analyst[2].id]);
  complete(analyst[1].id,{documents:'relevant'});
  items = items.map(item => item.id === analyst[1].id ? reviewed(item) : item);
  complete(analyst[1].id,{decision:'clarification'});
  assert.deepEqual(casesForRole(items,'Analyst').map(item=>item.id),[analyst[2].id]);
  complete(analyst[2].id,{documents:'relevant'});
  items = items.map(item => item.id === analyst[2].id ? reviewed(item) : item);
  complete(analyst[2].id,{});
  assert.deepEqual(casesForRole(items,'Analyst'),[]);
  for (const role of ['Manager','CCC']) assert.deepEqual(casesForRole(items,role),casesForRole(otherRoles,role));
  const officerCases = casesForRole(items,'Compliance officer');
  assert.deepEqual(officerCases.filter(item => item.id !== analyst[2].id), casesForRole(otherRoles,'Compliance officer'));
  assert.equal(officerCases.find(item => item.id === analyst[2].id)?.status,'Info review');
  // Switching roles does not restore completed analyst cases.
  assert.deepEqual(casesForRole(items,'Analyst'),[]);
});
test('Analyst document requests remain actionable until they are sent', () => {
  const item = createCases()[0];
  const request = advanceCase(ready(item,{decision:'true-positive',next:'edd1'}));
  assert.equal(request.status,'Documents request');
  assert.deepEqual(casesForRole([request],'Analyst'),[request]);
  const waiting = advanceCase(afterChat(request,{requestedDocuments:['bank-statement']}));
  assert.equal(waiting.status,'Waiting for documents');
  assert.deepEqual(casesForRole([waiting],'Analyst'),[]);
});
test('Analyst escalation and no-longer-suspicious closure remove the selected case', () => {
  const cases = createCases();
  const escalated = advanceCase(ready(cases[0],{decision:'true-positive',next:'escalate',escalateTo:'Manager'}));
  assert.equal(escalated.status,'Escalated');
  assert.deepEqual(casesForRole([escalated,...cases.slice(1)],'Analyst'),cases.slice(1));
  const closed = advanceCase(ready(reviewed(confirmRelevance(cases[1])),{decision:'not-suspicious'}));
  assert.equal(closed.status,'Closed');
  assert.deepEqual(casesForRole([closed],'Analyst'),[]);
});

test('Analyst queue includes six independent cases with three received from Customer Care', () => {
  const original = createCases();
  const added = createCustomerCareCases();
  assert.equal(added.length,3);
  assert.deepEqual(added.map(item=>item.edd),[1,3,2]);
  assert.ok(added.every(item=>item.source === 'Customer Care' && item.role === 'Analyst' && item.status === 'Task review'));
  const all = [...original,...added];
  assert.equal(new Set(all.map(item=>item.id)).size,6);
  assert.equal(new Set(all.map(item=>item.profile.companyId)).size,6);
  assert.equal(casesForRole(all,'Analyst').length,6);
  added[0].form.followUp = 'Check the uploaded file';
  assert.equal(added[1].form.followUp,'');
  assert.equal(original[0].form.followUp,'');
});
test('Transfer source follows the incoming task through review and back, but not a new request or handoff', () => {
  const { moveCaseBack } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  for (const task of createCustomerCareCases()) {
    const review = confirmRelevance(task);
    assert.equal(review.source, 'Customer Care');
    assert.equal(moveCaseBack(review).source, 'Customer Care');
    const decision = task.edd === 1 ? 'edd2' : task.edd === 2 ? 'not-suspicious' : '';
    const next = advanceCase(ready(reviewed(review), {decision}));
    assert.equal(next.source, undefined);
    if (task.edd === 1) assert.equal(moveCaseBack(next).source, 'Customer Care');
  }
  for (const task of [...createCases(), ...createReminderCases()].filter(item => item.status === 'Task review')) {
    assert.equal(task.source, undefined);
    assert.equal(confirmRelevance(task).source, undefined);
  }
});

for (const edd of [1,3]) {
  for (const destination of ['Customer Care','Anti-fraud']) {
    test(`Customer Care EDD-${edd} transfer to ${destination} records details and removes only that task`, () => {
      const all = [...createCases(),...createCustomerCareCases(),createManagerCase(),createComplianceCase(),createComplianceDocumentsCase(),createCccCase()];
      const item = all.find(item=>item.source === 'Customer Care' && item.edd === edd);
      const draft = ready(item,{documents:'irrelevant',transferTo:destination,problemDescription:'  Please request the correct bank statement  ',followUp:'Transferred for document clarification'});
      for (const problemDescription of ['', '   ']) {
        const incomplete = ready(draft,{problemDescription});
        assert.match(validationError(incomplete), /^Required field$/);
        assert.equal(advanceCase(incomplete), incomplete);
      }
      assert.equal(isTaskTransfer(draft),true);
      assert.equal(validationError(draft),'');
      const result = advanceCase(draft);
      assert.equal(result.id,item.id);
      assert.equal(result.profile,item.profile);
      assert.equal(result.status,'Transferred');
      assert.equal(result.lastFollowUp,'Transferred for document clarification');
      assert.deepEqual(result.transfer,{to:destination,problem:'Please request the correct bank statement'});
      assert.equal(result.form.transferTo,'');
      const updated = all.map(candidate=>candidate.id === result.id ? result : candidate);
      assert.deepEqual(casesForRole(updated,'Analyst'),casesForRole(all,'Analyst').filter(candidate=>candidate.id !== item.id));
      assert.equal(casesForRole(all,'Analyst').includes(item),true);
      for (const role of ['Manager','Compliance officer','CCC']) assert.deepEqual(casesForRole(updated,role),casesForRole(all,role));
      assert.equal(advanceCase(result),result);
    });
  }
}
test('Irrelevant documents require a transfer destination and cannot use another review decision', () => {
  for (const item of createCustomerCareCases()) {
    assert.ok(validationError(item));
    const draft = ready(item,{documents:'irrelevant'});
    assert.match(validationError(draft),/^Required field$/);
    assert.equal(advanceCase(draft),draft);
    assert.ok(validationError(ready(item,{documents:'missing'})));
    assert.ok(validationError(ready(item,{documents:'irrelevant',decision:'not-suspicious',transferTo:'Customer Care'})));
  }
});
test('Relevant Customer Care EDD-1 documents support the existing four analyst decisions', () => {
  const task = createCustomerCareCases()[0];
  const item = advanceCase(ready(task,{documents:'relevant',followUp:'The invoice concerns this case'}));
  assert.equal(item.id, task.id);
  assert.equal(item.status,'Info review');
  assert.equal(item.lastFollowUp,'The invoice concerns this case');
  assert.equal(item.documentRequest,task.documentRequest);
  assert.ok(validationError(item));
  assert.equal(advanceCase(ready(item,{decision:'not-suspicious'})).status,'Closed');
  assert.equal(advanceCase(ready(item,{decision:'clarification'})).status,'Waiting for clarification');
  const request = advanceCase(ready(item,{decision:'edd2'}));
  assert.equal(request.id,item.id);
  assert.equal(request.status,'Documents request');
  assert.equal(request.edd,2);
  assert.deepEqual(casesForRole([request],'Analyst'),[request]);
  assert.match(validationError(ready(item,{decision:'escalate'})),/^Required field$/);
  assert.equal(advanceCase(ready(item,{decision:'escalate',escalateTo:'Manager'})).status,'Escalated');
});
test('Relevant Customer Care EDD-3 tasks go through info review before handoff', () => {
  const task = createCustomerCareCases()[1];
  const item = advanceCase(ready(task,{documents:'relevant'}));
  assert.equal(item.status,'Info review');
  assert.deepEqual(casesForRole([item],'Analyst'),[item]);
  assert.ok(validationError(ready(task,{documents:'relevant',decision:'edd2'})));
  const result = advanceCase(ready(reviewed(item),{followUp:'Reviewed'}));
  assert.equal(result.status,'Info review');
  assert.deepEqual(casesForRole([result],'Compliance officer'),[result]);
  assert.equal(result.resolution,'Sent to the compliance officer');
  assert.equal(result.lastFollowUp,'Reviewed');
  assert.deepEqual(casesForRole([result],'Analyst'),[]);
});
test('Info review can mark a requested document as not required without uploading pages', () => {
  const { recordAssessment, requestedAssessment } = createRequire(import.meta.url)(join(output, 'document-review.js'));
  const request = createCases()[1].documentRequest;
  const [first, second] = request.documentTypes;
  const assessment = {status:'Not required',updated:'2026-12-08'};
  const updated = recordAssessment(request,{documentId:first,assessment});
  assert.deepEqual(updated.assessments[first],assessment);
  assert.equal(updated.assessments[second],undefined);
  assert.equal(requestedAssessment(updated,first).status,'Not required');
});

test('Document search finds English names, descriptions and Spanish terms without accents', () => {
  assert.equal(documentTypes.length,36);
  assert.equal(new Set(documentTypes.map(doc => doc.id)).size,36);
  assert.deepEqual(filterDocumentTypes('bank statement').map(doc => doc.id),['bank-statement']);
  assert.deepEqual(filterDocumentTypes('nomina').map(doc => doc.id), ['cfdi']);
  assert.deepEqual(filterDocumentTypes('payslips'), []);
  assert.deepEqual(filterDocumentTypes(''), documentTypes.filter(doc => !doc.group.startsWith('PF ·')));
  assert.deepEqual(filterDocumentTypes('ultimate beneficial').map(doc => doc.id),['ubo-documents']);
  assert.ok(!filterDocumentTypes('', ['bank-statement']).some(doc => doc.id === 'bank-statement'));
  assert.deepEqual(filterDocumentTypes('no-matching-document-type'),[]);
});

test('EDD-1, EDD-2 and EDD-3 requests require valid, distinct document types', () => {
  const requests = [
    advanceCase(ready(createCases()[0],{decision:'true-positive',next:'edd1'})),
    advanceCase(ready(reviewed(confirmRelevance(createCases()[1])),{decision:'edd2'})),
    advanceCase(ready(createComplianceCase(),{decision:'edd3'})),
  ];
  for (const request of requests) {
    for (const requestedDocuments of [[], [''], ['bank-statement',''], ['unknown'], ['invoice','invoice'], ['payslips']]) {
      const invalid = afterChat(request,{requestedDocuments});
      assert.ok(validationError(invalid));
      assert.equal(advanceCase(invalid),invalid);
    }
    const draft = afterChat(request,{requestedDocuments:['bank-statement','invoice'],followUp:'  Requested via CRM chat  '});
    assert.equal(validationError(draft),'');
    const result = advanceCase(draft);
    assert.equal(result.id,request.id);
    assert.equal(result.profile,request.profile);
    assert.equal(result.edd,request.edd);
    assert.equal(result.status,'Waiting for documents');
    assert.deepEqual(result.documentRequest.documentTypes,['bank-statement','invoice']);
    assert.ok(Date.parse(result.documentRequest.requestedAt));
    assert.equal(result.lastFollowUp,'Requested via CRM chat');
    assert.deepEqual(casesForRole([result],result.role),[]);
    draft.form.requestedDocuments.push('cfdi');
    assert.deepEqual(result.documentRequest.documentTypes,['bank-statement','invoice']);
    assert.deepEqual(result.form.requestedDocuments,['']);
  }
});

test('Each EDD request needs its own sent CRM message, for both Documents and Free text', () => {
  const origins = [
    ready(createCases()[0], {decision:'true-positive', next:'edd1'}),
    ready(reviewed(confirmRelevance(createCases()[1])), {decision:'edd2'}),
    ready(createComplianceCase(), {decision:'edd3'}),
  ];
  for (const origin of origins) {
    const request = advanceCase(origin);
    for (const requestMode of ['documents','text']) {
      const draft = ready(request, {requestMode, requestedDocuments:['invoice'], followUp:'Comment only'});
      assert.deepEqual(Object.keys(reviewErrors(draft)), ['chatMessageSent']);
      assert.equal(advanceCase(draft), draft);
      const sent = afterChat(draft);
      assert.deepEqual(reviewErrors(sent), {});
      const waiting = advanceCase(sent);
      assert.equal(waiting.status, 'Waiting for documents');
      assert.equal(waiting.form.chatMessageSent, false);
      assert.equal(request.form.chatMessageSent, false);
    }
  }
});

test('A request reopened from the previous step needs a new message', () => {
  const { moveCaseBack } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  const initial = ready(createCases()[0], {decision:'true-positive', next:'edd1'});
  const sent = afterChat(advanceCase(initial), {requestedDocuments:['invoice']});
  const reopened = advanceCase(moveCaseBack(sent));
  assert.deepEqual(reopened.form.requestedDocuments, ['']);
  assert.ok(reviewErrors(reopened).chatMessageSent);
});

test('Uploaded documents require a file and can be flagged without a reason', () => {
  const { recordAssessment, assessmentFiles } = createRequire(import.meta.url)(join(output, 'document-review.js'));
  const request = createCases()[1].documentRequest;
  const documentId = request.documentTypes[0];
  const blob = new Blob(['sample']);
  const files = [{id:'invoice', name:'invoice.pdf', blob}];
  for (const status of ['Accepted', 'Flagged']) {
    const assessment = {status, files, updated:'2026-12-08'};
    assert.equal(recordAssessment(request,{documentId,assessment:{...assessment,files:[]}}),request);
    const saved = recordAssessment(request,{documentId,assessment}).assessments[documentId];
    assert.equal(saved.status,status);
    assert.deepEqual(assessmentFiles(saved),files);
  }
  for (const status of ['', 'Provided']) {
    assert.equal(recordAssessment(request,{documentId, assessment:{status,files,updated:'2026-12-08'}}),request);
  }
  const previous = {status:'Flagged',pages:[{id:'1',name:'scan.png',image:blob}],reason:'Missing pages'};
  assert.deepEqual(assessmentFiles(previous),[{id:'1',name:'scan.png',blob}]);
  assert.equal(request.assessments,undefined);
});

test('Legacy replacement is shown as Not required and does not restrict other documents', () => {
  const { recordAssessment, requestedAssessment } = createRequire(import.meta.url)(join(output, 'document-review.js'));
  const request = createCases()[1].documentRequest;
  const [contract, invoice] = request.documentTypes;
  const updated = '2026-12-07';
  const legacy = {...request, assessments:{[invoice]:{status:'Replaced', replacement:contract, updated}}};
  assert.deepEqual(requestedAssessment(legacy,invoice), {status:'Not required', updated});
  const change = {documentId:contract,assessment:{status:'Not required',updated}};
  const result = recordAssessment(legacy,change);
  assert.deepEqual(requestedAssessment(result,contract), change.assessment);
  assert.deepEqual(requestedAssessment(result,invoice), change.assessment);
  assert.equal(recordAssessment(legacy,{...change,documentId:'unknown'}), legacy);
});

test('A subsequent document request retains the previous request and its reviewed pages in the case', () => {
  const item = createCases()[1];
  const page = {id:'p1', name:'invoice.png', image:new Blob(['scan'])};
  const previous = {...item.documentRequest, assessments:{'contract-agreement':{status:'Not received',updated:'2026-12-07'},invoice:{status:'Accepted', pages:[page], reason:'', updated:'2026-12-07'}}};
  const request = advanceCase(ready(confirmRelevance({...item, documentRequest:previous}), {decision:'edd2'}));
  const next = advanceCase(afterChat(request, {requestedDocuments:['invoice']}));
  assert.equal(next.previousDocumentRequests[0], request.documentRequest);
  assert.equal(next.previousDocumentRequests[0].assessments['contract-agreement'].status, 'Not received');
  assert.equal(next.previousDocumentRequests[0].assessments.invoice.pages[0], page);
  assert.deepEqual(next.documentRequest.documentTypes, ['invoice']);
  assert.equal(next.documentRequest.assessments, undefined);
});

test('document picker puts matching options first without duplicating or restoring filtered documents', () => {
  for (const typology of caseTypologies) {
    const ids = new Set(suggestedDocuments(typology));
    for (const docs of [filterDocumentTypes(''), filterDocumentTypes('invoice'), filterDocumentTypes('', ['cfdi']), []]) {
      const groups = groupDocumentOptions(docs, ids);
      const matches = docs.filter(doc => ids.has(doc.id));
      if (matches.length) assert.deepEqual(groups.shift(), {name: 'Recommended', documents: matches});
      assert.ok(groups.every(group => group.documents.length && group.documents.every(doc => doc.group === group.name)));
      assert.deepEqual(groups.flatMap(group => group.documents), docs.filter(doc => !ids.has(doc.id)));
    }
  }
  const docs = filterDocumentTypes('');
  assert.deepEqual(groupDocumentOptions(docs, new Set()).flatMap(group => group.documents), docs);
});

test('PYME typologies resolve to editable unique catalog documents', () => {
  const ids = new Set(filterDocumentTypes('').map(doc => doc.id));
  assert.equal(caseTypologies.length, 18);
  for (const typology of caseTypologies) {
    const docs = suggestedDocuments(typology);
    assert.ok(docs.length && docs.every(id => ids.has(id)));
    assert.equal(new Set(docs).size, docs.length);
  }
  assert.deepEqual(suggestedDocuments('Structuring'), ['cfdi','contract-agreement','bank-statement','tax-documents','revenue-evidence','business-correspondence','purchase-order']);
  const preset = suggestedDocuments('Rapid movement');
  assert.deepEqual(new Set(suggestedDocuments('Dormancy → spike')), new Set([
    'cfdi', 'bank-statement', 'tax-documents', 'revenue-evidence', 'corporate-documents',
  ]));
  assert.deepEqual(new Set(preset), new Set([
    'cfdi', 'invoice', 'contract-agreement', 'bank-statement', 'tax-documents', 'revenue-evidence',
    'business-correspondence', 'completion-act', 'proof-of-service', 'corporate-documents',
  ]));
  const edited = preset.slice(1);
  const request = advanceCase(ready(createCases()[0], {decision:'true-positive',next:'edd1'}));
  const saved = advanceCase(afterChat(request, {typology:'Rapid movement',requestedDocuments:edited})).documentRequest;
  assert.equal(saved.typology, 'Rapid movement');
  assert.deepEqual(saved.documentTypes, edited);
  assert.deepEqual(suggestedDocuments('Rapid movement'), preset);
  const text = afterChat(request, {requestMode:'text',followUp:'Requested details in CRM chat',typology:'Rapid movement',requestedDocuments:preset});
  assert.equal(validationError(text), '');
  const sent = advanceCase(text).documentRequest;
  assert.equal(sent.mode, 'text');
  assert.deepEqual(sent.documentTypes,[]);
  assert.equal(sent.typology, undefined);
});

test('Free text requires a nonblank comment on EDD-1, EDD-2 and EDD-3, while Documents does not', () => {
  const drafts = [
    advanceCase(ready(createCases()[0], {decision:'true-positive', next:'edd1'})),
    advanceCase(ready(reviewed(confirmRelevance(createCases()[1])), {decision:'edd2'})),
    advanceCase(ready(createComplianceCase(), {decision:'edd3'})),
  ];
  assert.deepEqual(drafts.map(item => item.edd), [1, 2, 3]);
  for (const draft of drafts) {
    for (const followUp of ['', '  \n ']) {
      const text = afterChat(draft, {requestMode:'text', followUp});
      assert.deepEqual(reviewErrors(text), {followUp:'Required field'});
      assert.equal(advanceCase(text), text);
      assert.deepEqual(reviewErrors(ready(text, {requestMode:'documents', requestedDocuments:['invoice']})), {});
    }
    const sent = advanceCase(afterChat(draft, {requestMode:'text', followUp:'  Asked about the transaction  '}));
    assert.equal(sent.status, 'Waiting for documents');
    assert.equal(sent.lastFollowUp, 'Asked about the transaction');
  }
});

test('EDD-2 keeps the EDD-1 assessments separate from the new request throughout review', () => {
  const { requestHistory } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  const task = createCustomerCareCases().find(item => item.edd === 2);
  const [first] = requestHistory(task);
  assert.equal(first.assessments.cfdi.status, 'Flagged');
  assert.deepEqual(task.documentRequest.documentTypes, ['tax-documents']);
  assert.equal(task.documentRequest.assessments, undefined);
  const review = advanceCase(ready(task,{documents:'relevant'}));
  assert.equal(review.status, 'Info review');
  assert.deepEqual(requestHistory(review), [first]);
  const draft = advanceCase(ready(reviewed(confirmRelevance(createCases()[1])), {decision:'edd2'}));
  assert.deepEqual(requestHistory(draft), [draft.documentRequest]);
  const sent = advanceCase(afterChat(draft, {requestedDocuments:['cfdi']}));
  assert.equal(sent.documentRequest.edd, 2);
  assert.deepEqual(requestHistory(sent), [draft.documentRequest]);
  const { infoReviewOptions } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  assert.deepEqual(infoReviewOptions(review).map(option => option.value), ['not-suspicious','clarification','escalate']);
  const repeat = ready(review,{decision:'edd2'});
  assert.ok(validationError(repeat));
  assert.equal(advanceCase(repeat), repeat);
});

test('EDD-3 retains both earlier requests across document and free-text submissions', () => {
  const { requestHistory } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  const draft = advanceCase(ready(createComplianceCase(),{decision:'edd3'}));
  const history = requestHistory(draft);
  assert.deepEqual(history.map(request => request.edd), [1,2]);
  assert.equal(history[0].assessments.invoice.status, 'Accepted');
  assert.equal(history[1].mode, 'text');
  for (const requestMode of ['documents','text']) {
    const sent = advanceCase(afterChat(draft,{requestMode,followUp:'Requested details in CRM chat',requestedDocuments:['invoice']}));
    assert.equal(sent.documentRequest.edd, 3);
    assert.deepEqual(sent.documentRequest.documentTypes, requestMode === 'text' ? [] : ['invoice']);
    assert.deepEqual(requestHistory(sent), history);
  }
});

test('Changing availability clears the files and verdict, and saving an upload replaces availability', () => {
  const { recordAssessment, requestedAssessment, assessmentFiles } = createRequire(import.meta.url)(join(output, 'document-review.js'));
  const initial = createCases()[1].documentRequest;
  const [documentId] = initial.documentTypes;
  const file = {id:'scan', name:'invoice.pdf', blob:new Blob(['scan'])};
  const updated = '2026-12-09';
  for (const status of ['Not received', 'Not required']) {
    for (const verdict of ['Accepted', 'Flagged']) {
      const uploaded = {status:verdict, files:[file], updated};
      const submitted = recordAssessment(initial,{documentId, assessment:uploaded});
      const unavailable = recordAssessment(submitted,{documentId, assessment:{status,updated}});
      assert.deepEqual(requestedAssessment(unavailable,documentId), {status,updated});
      assert.deepEqual(assessmentFiles(requestedAssessment(unavailable,documentId)), []);
      assert.equal(recordAssessment(unavailable,{documentId, assessment:{...uploaded,files:[]}}), unavailable);
      const again = recordAssessment(unavailable,{documentId, assessment:uploaded});
      assert.deepEqual(requestedAssessment(again,documentId), uploaded);
    }
  }
});

test('Edit returns a request to the decision that opened it and restores its form', () => {
  const { moveCaseBack } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  for (const origin of [
    ready(createCases()[0], {decision:'true-positive', next:'edd1', followUp:'Verify invoices'}),
    ready(createComplianceCase(), {decision:'edd3'}),
  ]) {
    const draft = advanceCase(origin);
    const back = moveCaseBack(ready(draft, {requestMode:'text'}));
    assert.equal(back.status, origin.status);
    assert.equal(back.edd, origin.edd);
    assert.deepEqual(back.form, origin.form);
    assert.equal(moveCaseBack(back), back);
    const sent = advanceCase(afterChat(draft, {requestMode:'text', followUp:'Requested details in CRM chat'}));
    assert.equal(moveCaseBack(sent), sent);
  }
});

test('Moving back through nested EDD steps keeps the actual origin and document updates', () => {
  const { moveCaseBack } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  for (const origin of [createCases()[1], ...createCustomerCareCases()]) {
    const review = advanceCase(ready(origin, {documents:'relevant'}));
    assert.equal(review.status, 'Info review');
    if (origin.edd === 1) {
      const draft = advanceCase(ready(reviewed(review), {decision:'edd2'}));
      const back = moveCaseBack(draft);
      assert.equal(back.status, 'Info review');
      assert.equal(back.edd, origin.edd);
      assert.equal(moveCaseBack(back).status, origin.status);
    }
    const changedRequest = {...review.documentRequest, assessments:{invoice:{status:'Not received', updated:'2026-12-09'}}};
    const back = moveCaseBack({...review, documentRequest:changedRequest});
    assert.equal(back.status, origin.status);
    assert.equal(back.documentRequest, changedRequest);
    assert.equal(back.previousDocumentRequests, origin.previousDocumentRequests);
  }
});

test('Supporting documents shows recorded document statuses, omitting pending rows and free text', () => {
  const { supportingDocumentGroups, recordAssessment } = createRequire(import.meta.url)(join(output, 'document-review.js'));
  const item = createCases()[2];
  const history = item.previousDocumentRequests;
  const groups = supportingDocumentGroups(item.documentRequest, history);
  assert.deepEqual(groups.map(g => [g.previousIndex, g.request.documentTypes]), [[0, ['invoice','cfdi','contract-agreement','business-correspondence']]]);
  const current = recordAssessment(item.documentRequest, {documentId:'bank-statement',assessment:{status:'Not received',updated:'2026-12-09'}});
  assert.deepEqual(supportingDocumentGroups(current, [history[1],history[0]]).map(g => [g.previousIndex,g.request.documentTypes]), [[1,history[0].documentTypes]]);
  assert.deepEqual(supportingDocumentGroups(item.documentRequest, [history[1]]), []);
});

test('Incomplete submissions identify every missing field independently', () => {
  const ccc = ready(createCccCase(), {decision:'suspicious-report'});
  assert.deepEqual(reviewErrors(ccc), {operationDescription:'Required field', suspiciousReason:'Required field'});
  assert.deepEqual(reviewErrors(ready(ccc, {operationDescription:'Transfer'})), {suspiciousReason:'Required field'});
  const transfer = ready(createCustomerCareCases()[0], {documents:'irrelevant'});
  assert.deepEqual(reviewErrors(transfer), {transferTo:'Required field', problemDescription:'Required field'});
  const request = advanceCase(ready(createCases()[0], {decision:'true-positive', next:'edd1'}));
  assert.deepEqual(reviewErrors(afterChat(request,{requestedDocuments:['','invoice','']})), {'document-0':'Required field','document-2':'Required field'});
});

test('Compliance officer reporting requires all three text fields before closing', () => {
  const report = ready(createComplianceCase(), {decision:'suspicious-report'});
  const fields = {operationDescription:'Incoming transfers', suspiciousReason:'Source unclear', followUp:'Committee notified'};
  assert.deepEqual(Object.keys(reviewErrors(report)).sort(), Object.keys(fields).sort());
  for (const key of Object.keys(fields)) {
    const incomplete = ready(report,{...fields,[key]:'  '});
    assert.deepEqual(reviewErrors(incomplete), {[key]:'Required field'});
    assert.equal(advanceCase(incomplete), incomplete);
  }
  const closed = advanceCase(ready(report,fields));
  assert.equal(closed.status,'Closed');
  assert.equal(closed.lastFollowUp, fields.followUp);
});

test('An uploaded invoice appears in the company profile only after a successful forward transition', () => {
  const { supportingDocumentGroups, recordAssessment } = createRequire(import.meta.url)(join(output, 'document-review.js'));
  const { moveCaseBack } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  const review = confirmRelevance(createCases()[1]);
  const invoice = {status:'Accepted',files:[{id:'invoice',name:'invoice.pdf',blob:new Blob(['invoice'])}],updated:'2026-12-09'};
  const draft = {...review, documentRequest:recordAssessment(review.documentRequest,{documentId:'invoice',assessment:invoice})};
  const profile = item => supportingDocumentGroups(item.documentRequest, item.previousDocumentRequests ?? []);
  assert.equal(draft.documentRequest.assessments.invoice, invoice);
  assert.deepEqual(profile(draft), []);
  assert.deepEqual(profile(advanceCase(draft)), []);
  assert.deepEqual(profile(moveCaseBack(draft)), []);
  const blocked = ready(draft,{decision:'edd2'});
  assert.equal(advanceCase(blocked), blocked);
  assert.deepEqual(profile(blocked), []);
  const next = advanceCase(assess(blocked, 'contract-agreement', notRequired));
  assert.equal(next.status,'Documents request');
  assert.equal(profile(next)[0].request.assessments.invoice, invoice);
  const revised = {...next, documentRequest:recordAssessment(next.documentRequest,{documentId:'invoice',assessment:{status:'Not received',updated:'2026-12-10'}})};
  assert.equal(profile(revised)[0].request.assessments.invoice, invoice);
  const sent = advanceCase(afterChat(revised,{requestedDocuments:['cfdi']}));
  assert.equal(profile(sent).length,1);
  assert.equal(profile(sent)[0].request.assessments.invoice.status,'Not received');
});

test('Document actions follow the case stage and switch to history when starting EDD-2', () => {
  const { currentRequestMode, moveCaseBack } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  const task = createCases()[1];
  assert.equal(currentRequestMode(task), 'summary');
  const review = confirmRelevance(task);
  assert.equal(currentRequestMode(review), 'upload');
  const request = advanceCase(ready(reviewed(review), {decision:'edd2'}));
  assert.equal(currentRequestMode(request), 'history');
  assert.equal(currentRequestMode(moveCaseBack(request)), 'upload');
  const handoff = advanceCase(reviewed(confirmRelevance(createCases()[2])));
  assert.equal(currentRequestMode(handoff),'final');
  assert.equal(moveCaseBack(handoff),handoff);
  assert.ok(validationError(handoff));
  assert.equal(currentRequestMode(createComplianceDocumentsCase()), 'final');
});

test('Deleting an upload resets only the selected row and keeps it available for re-upload', () => {
  const { recordAssessment, requestedAssessment, assessmentFiles, publishAssessments, supportingDocumentGroups } = createRequire(import.meta.url)(join(output, 'document-review.js'));
  const initial = createCases()[1].documentRequest;
  const [id, other] = initial.documentTypes;
  const file = {id:'scan',name:'scan.pdf',blob:new Blob(['scan'])};
  for (const status of ['Accepted','Flagged']) {
    const upload = {status,files:[file],updated:'2026-12-10'};
    const saved = recordAssessment(initial,{documentId:other,assessment:upload});
    const published = publishAssessments(recordAssessment(saved,{documentId:id,assessment:upload}));
    const removed = recordAssessment(published,{documentId:id,assessment:null});
    assert.equal(requestedAssessment(removed,id), undefined);
    assert.deepEqual(assessmentFiles(requestedAssessment(removed,id)), []);
    assert.deepEqual(removed.documentTypes, initial.documentTypes);
    assert.equal(requestedAssessment(removed,other), upload);
    assert.equal(recordAssessment(removed,{documentId:id,assessment:null}), removed);
    assert.deepEqual(supportingDocumentGroups(removed,[])[0].request.documentTypes, initial.documentTypes);
    assert.deepEqual(supportingDocumentGroups(publishAssessments(removed),[])[0].request.documentTypes, [other]);
    assert.equal(requestedAssessment(recordAssessment(removed,{documentId:id,assessment:upload}),id),upload);
  }
});

test('Timeouts use the original request date and return once per milestone for both EDD levels', () => {
  const now = Date.UTC(2026, 11, 10);
  const day = 86400000;
  for (const seed of createReminderCases(now).filter(item => item.reminderDay === 7)) {
    let item = {...seed, status:'Waiting for documents', reminderDay:undefined};
    const start = Date.parse(item.documentRequest.requestedAt);
    for (const due of [7, 14, 21]) {
      assert.equal(refreshReminder(item, start + due * day - 1), item);
      item = refreshReminder(item, start + due * day);
      assert.equal(item.status, 'Task review');
      assert.equal(item.reminderDay, due);
      assert.equal(advanceCase(ready(item, {documents:'irrelevant'})).status, 'Task review');
      assert.equal(confirmRelevance(item).status, 'Info review');
      if (due < 21) {
        item = advanceCase(ready(item, {documents:'no-info'}));
        assert.equal(item.status, 'Waiting for documents');
        assert.equal(refreshReminder(item, start + due * day), item);
      }
    }
  }
});

test('Day 21 requires a recipient or, on EDD-1 only, a new EDD-2 request', () => {
  const finals = createReminderCases().filter(item => item.reminderDay === 21);
  for (const item of finals) {
    const absent = ready(item, {documents:'no-info'});
    assert.equal(advanceCase(absent), absent);
    for (const escalateTo of ['Manager', 'Compliance officer']) {
      const escalated = advanceCase(ready(absent, {next:item.edd === 1 ? 'escalate' : '', escalateTo}));
      assert.equal(escalated.status,'Escalated');
      assert.equal(escalated.documentRequest.assessments, undefined);
      assert.equal(escalated.resolution,'Escalated to ' + escalateTo);
    }
    const restart = ready(absent, {next:'edd2'});
    const result = advanceCase(restart);
    if (item.edd === 1) {
      assert.equal(result.edd,2);
      assert.equal(result.status,'Documents request');
      assert.equal(result.reminderDay,undefined);
      assert.equal(result.backSteps.at(-1).reminderDay,21);
      const sent = advanceCase(afterChat(result, {requestMode:'text', followUp:'Requested details in CRM chat'}));
      assert.deepEqual(sent.previousDocumentRequests,[result.documentRequest]);
      assert.equal(result.documentRequest.assessments, undefined);
      assert.equal(refreshReminder(sent, Date.parse(sent.documentRequest.requestedAt) + 7 * 86400000).reminderDay,7);
    } else assert.equal(result,restart);
  }
});


test('Info review requires an explicit status per current document for every analyst decision', () => {
  const { infoReviewOptions } = createRequire(import.meta.url)(join(output, 'case-model.js'));
  const tasks = [...createCases(), ...createCustomerCareCases(), ...createReminderCases()]
    .filter(task => task.documentRequest?.documentTypes.length);
  for (const task of tasks) {
    const review = confirmRelevance(task);
    const ids = review.documentRequest.documentTypes;
    const choices = task.edd === 3 ? [''] : infoReviewOptions(review).map(option => option.value);
    for (const decision of choices) {
      const draft = ready(review, {decision, escalateTo:'Manager'});
      const errors = Object.fromEntries(ids.map(id => ['assessment-' + id, 'Required field']));
      assert.deepEqual(reviewErrors(draft), errors);
      assert.equal(advanceCase(draft), draft);
      assert.equal(draft.documentRequest.assessments, undefined);
      let partial = draft;
      for (const id of ids) {
        assert.equal(advanceCase(partial), partial);
        partial = assess(partial, id, {status:'Not received', updated:'2026-12-10'});
        delete errors['assessment-' + id];
        assert.deepEqual(reviewErrors(partial), errors);
      }
      const result = advanceCase(partial);
      assert.notEqual(result, partial);
      assert.deepEqual(result.documentRequest.assessments, partial.documentRequest.assessments);
    }
  }
});

test('Deleting an assessed file makes the status required again until explicitly resolved', () => {
  const draft = ready(confirmRelevance(createCases()[1]), {decision:'not-suspicious'});
  const upload = {status:'Flagged', files:[{id:'scan', name:'scan.pdf', blob:new Blob(['scan'])}], updated:'2026-12-01'};
  const complete = assess(assess(draft, 'invoice', upload), 'contract-agreement', notRequired);
  assert.equal(advanceCase(complete).status,'Closed');
  const removed = assess(complete, 'invoice', null);
  assert.deepEqual(reviewErrors(removed), {'assessment-invoice':'Required field'});
  assert.equal(advanceCase(removed),removed);
  assert.equal(advanceCase(assess(removed, 'invoice', notRequired)).status,'Closed');
});

test('Role queues sort by EDD and keep tasks in their existing order within each stage', () => {
  const cases = [...createCases(), ...createCustomerCareCases(), ...createReminderCases()];
  const ordered = casesForRole(cases, 'Analyst');
  assert.deepEqual(ordered, [0,1,2,3].flatMap(edd => cases.filter(item => item.edd === edd)));
});

test('The sample compliance document review opens with analyst results in its EDD-3 request', () => {
  const request = createComplianceDocumentsCase().documentRequest;
  assert.equal(request.edd, 3);
  assert.equal(request.assessments['tax-documents'].status,'Accepted');
  assert.ok(request.assessments['tax-documents'].files[0].blob.size);
  assert.equal(request.assessments['bank-statement'].status,'Not received');
});

test('Profile dates count completed months and keep the calendar date in any timezone', () => {
  const now = new Date(2026, 9, 10).getTime();
  assert.deepEqual(profileDate('2016-03-18', now), {value:'18 Mar 2016', age:'10 years, 6 months ago'});
  assert.equal(profileDate('2024-07-10', now).age, '2 years, 3 months ago');
  assert.equal(profileDate('2025-09-10', now).age, '1 year, 1 month ago');
  assert.equal(profileDate('2024-02-29', new Date(2025, 1, 28).getTime()).age, '1 year ago');
  assert.deepEqual(profileDate(undefined, now), {});
});

test('Company profile preserves complete, partial and missing data across cases', () => {
  const now = Date.now();
  const fields = item => profileSections(item.profile, now).flatMap(section => section.fields);
  const primary = createCases()[0];
  assert.deepEqual(fields(primary).filter(f => f.copy).map(f => f.value), ['123456', 'ABC240315KX7', primary.profile.companyId]);
  assert.deepEqual(fields(primary).find(f => f.activities).activities.map(a => a.share), [70,30]);
  const tasks = createReminderCases(now);
  const get = (edd, day) => tasks.find(task => task.edd === edd && task.reminderDay === day);
  const partial = fields(get(2, 14));
  assert.equal(partial.find(f => f.label === 'Registration number').value, undefined);
  assert.ok(partial.find(f => f.label === 'RFC').value);
  assert.ok(fields(get(2, 21)).every(f => !f.value && !f.activities));
  assert.ok(fields(get(1, 21)).some(f => f.value));
  assert.equal(new Set([...createCases(), ...createCustomerCareCases()].map(c => c.profile.details.check)).size, 4);
});

const { createTransferredTasks, selectedOpenCase, moveCaseBack: returnToTask } = createRequire(import.meta.url)(join(output, 'case-model.js'));

test('Customer Care queue has independent tasks for zero, one and two open cases', () => {
  const tasks = createTransferredTasks();
  const [none, one, multiple] = tasks;
  assert.equal(new Set(tasks.map(task => task.id)).size, 3);
  assert.deepEqual(casesForRole(tasks, 'Analyst'), [none, multiple, one]);
  assert.equal(none.openCases.length, 0);
  assert.equal(none.documentRequest, undefined);
  assert.equal(multiple.openCases.length, 2);
  assert.equal(one.caseId, multiple.openCases[0].id);
  assert.deepEqual(confirmRelevance(one).documentRequest.documentTypes, ['contract-agreement','invoice']);
  for (const task of tasks) {
    assert.equal(task.source, 'Customer Care');
    assert.equal(reviewErrors(task).documents, 'Required field');
    const irrelevant = ready(task,{documents:'irrelevant'});
    assert.deepEqual(reviewErrors(irrelevant), {transferTo:'Required field', problemDescription:'Required field'});
    const transferred = advanceCase(ready(irrelevant,{transferTo:'Anti-fraud', problemDescription:'Check transaction'}));
    assert.equal(transferred.status, 'Transferred');
    assert.deepEqual(casesForRole([transferred], 'Analyst'), []);
  }
});

test('Completing a relevant task with no case does not open an EDD review', () => {
  const [task] = createTransferredTasks();
  const completed = confirmRelevance(task);
  assert.equal(completed.status, 'Closed');
  assert.equal(completed.edd, 0);
  assert.equal(completed.documentRequest, undefined);
  assert.deepEqual(casesForRole([completed], 'Analyst'), []);
});

test('Task review associates the selected case, keeping draft assessments isolated on back', () => {
  const task = createTransferredTasks()[2];
  const [first, second] = task.openCases;
  assert.equal(selectedOpenCase(task), first);
  const review = confirmRelevance({...task, caseId:second.id});
  assert.equal(review.status, 'Info review');
  assert.equal(review.edd, 1);
  assert.equal(review.openCases, undefined);
  assert.deepEqual(review.documentRequest.documentTypes, ['tax-documents','bank-statement']);
  const back = returnToTask(assess(review, 'tax-documents', notRequired));
  assert.equal(back.edd, 0);
  assert.equal(back.caseId, second.id);
  assert.equal(back.documentRequest, undefined);
  assert.equal(back.source,'Customer Care');
  assert.equal(back.openCases.length, 2);
  const changed = confirmRelevance({...back, caseId:first.id});
  assert.deepEqual(changed.documentRequest.documentTypes, ['contract-agreement','invoice']);
  assert.equal(changed.documentRequest.assessments, undefined);
  const again = confirmRelevance({...returnToTask(changed), caseId:second.id});
  assert.deepEqual(again.documentRequest.assessments['tax-documents'], notRequired);
  assert.deepEqual(again.documentRequest.publishedAssessments, {});
  const next = advanceCase(ready(reviewed(again),{decision:'edd2'}));
  assert.equal(next.edd,2);
  assert.equal(next.caseId, second.id);
  assert.equal(returnToTask(next).openCases, undefined);
  assert.equal(returnToTask(returnToTask(next)).openCases.length, 2);
});
