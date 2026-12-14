import test from 'node:test';
import assert from 'node:assert/strict';
import { localSubmissionIssues, submissionFocusTarget } from '../src/utils/documentSubmission.ts';
const valid = { type: 'LETTER', personId: 'person', departmentId: 'department', subject: 'Тема', comment: 'Содержание', amount: '', startDate: '', endDate: '', kind: '', route: ['first', 'second'], authorId: 'author', lines: [], attachments: [], payment: false, missingFields: [] };

test('collects content, route and payment errors before any document request', () => {
  const issues = localSubmissionIssues({ ...valid, subject: '', comment: '', route: ['', ''], payment: true });
  assert.deepEqual(issues.map(issue => issue.field), ['subject', 'comment', 'attachments']);
});
test('accepts a filled letter without making every attachment mandatory', () => {
  assert.deepEqual(localSubmissionIssues(valid), []);
});
test('flags invalid amounts and reversed periods together', () => {
  const issues = localSubmissionIssues({ ...valid, type: 'ADVANCE', amount: '1.001', startDate: '2026-11-10', endDate: '2026-11-09' });
  assert.deepEqual(issues.map(issue => issue.field), ['amount', 'endDate']);
});
test('supports general statements without periods with automatic server-side routing', () => {
  assert.deepEqual(localSubmissionIssues({ ...valid, type: 'LEAVE', kind: 'другое' }), []);
  assert.deepEqual(localSubmissionIssues({ ...valid, route: [] }), []); // Server resolves and validates the route.
});
test('points template and expense errors to fields instead of silently submitting', () => {
  const issues = localSubmissionIssues({ ...valid, missingFields: [{ key: 'поставщик', label: 'Поставщик' }], lines: [{ name: '', lineType: 'ITEM' }] });
  assert.equal(issues[0].field, 'template.поставщик');
  assert.equal(submissionFocusTarget('lines.0'), 'request-lines');
});
