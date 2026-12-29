/**
 * GBS Hospital Management System — Role Presentational Walkthrough & AI Voice Assistant Unit Tests
 * Runnable via `npm test` (Node built-in test runner)
 * LOCATION: Frontend/tests/role.walkthrough.test.js
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROLE_WALKTHROUGHS,
  getVisibleRoleWalkthroughs,
  getRoleWalkthrough,
  answerRoleAssistantQuery
} from '../src/data/roleWalkthroughs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

test('1. All 16 Master Blueprint roles have structured walkthrough presentations with valid real-life images', () => {
  const expectedRoles = [
    'ADMINISTRATOR', 'HOSPITAL_DIRECTOR', 'DEVELOPER', 'DOCTOR', 'SURGEON',
    'DENTIST', 'EYE_DOCTOR', 'RADIOLOGIST', 'NURSE', 'PHARMACIST',
    'LAB_TECHNICIAN', 'RECEPTIONIST', 'FOLDER_RETRIEVER', 'ACCOUNTANT',
    'HR_MANAGER', 'PATIENT'
  ];

  assert.equal(ROLE_WALKTHROUGHS.length, 16, 'Expected exact 16 Master Blueprint role walkthroughs');
  for (const roleId of expectedRoles) {
    const entry = ROLE_WALKTHROUGHS.find((r) => r.roleId === roleId);
    assert.ok(entry, `Missing walkthrough script for role: ${roleId}`);
    assert.ok(entry.steps.length >= 2, `Role ${roleId} must have at least 2 structured chapters`);
    assert.ok(entry.overviewSpeech.length > 30, `Role ${roleId} must include spoken overview`);

    const heroFile = path.join(PUBLIC_DIR, entry.heroImage.replace(/^\//, ''));
    const portraitFile = path.join(PUBLIC_DIR, entry.portraitImage.replace(/^\//, ''));
    assert.ok(fs.existsSync(heroFile), `Missing real-life hero image for ${roleId}: ${entry.heroImage}`);
    assert.ok(fs.existsSync(portraitFile), `Missing real-life portrait image for ${roleId}: ${entry.portraitImage}`);
  }
});

test('2. Developer walkthrough is strictly hidden from public/standard users and visible only to authenticated Developer', () => {
  const standardList = getVisibleRoleWalkthroughs(false);
  assert.equal(standardList.length, 15, 'Public/standard sessions must only see 15 hospital roles');
  assert.ok(!standardList.some((r) => r.roleId === 'DEVELOPER'), 'DEVELOPER must never appear when unauthenticated');

  const fallback = getRoleWalkthrough('DEVELOPER', false);
  assert.notEqual(fallback.roleId, 'DEVELOPER', 'Unauthenticated request for DEVELOPER walkthrough must fall back safely');

  const devList = getVisibleRoleWalkthroughs(true);
  assert.equal(devList.length, 16, 'Authenticated Developer sees all 16 role walkthroughs');
  assert.equal(getRoleWalkthrough('DEVELOPER', true).roleId, 'DEVELOPER');
});

test('3. AI Voice Assistant answers clinical, billing, pharmacy, ID card, migration & approval questions accurately', () => {
  const idCardAns = answerRoleAssistantQuery('How do I print my hospital ID card?', 'PATIENT', false);
  assert.equal(idCardAns.targetModule, 'PATIENT_PORTAL');
  assert.match(idCardAns.answer, /Official Hospital Registration|ID Card/i);

  const billingAns = answerRoleAssistantQuery('How do I collect Mobile Money payment?', 'ACCOUNTANT', false);
  assert.equal(billingAns.targetModule, 'BILLING');
  assert.match(billingAns.answer, /Mobile Money/i);

  const pharmAns = answerRoleAssistantQuery('How do I dispense a pending prescription?', 'PHARMACIST', false);
  assert.equal(pharmAns.targetModule, 'PHARMACY');
  assert.match(pharmAns.answer, /FEFO|dispense/i);

  const approvalAns = answerRoleAssistantQuery('Who approves staff vs admin accounts?', 'ADMINISTRATOR', false);
  assert.match(approvalAns.answer, /Hospital Administrator/i);
  assert.match(approvalAns.answer, /Developer/i);
});

test('4. AI Voice Assistant enforces Developer isolation on developer queries for standard users', () => {
  const nonDevReply = answerRoleAssistantQuery('Show me developer tenant analytics', 'DOCTOR', false);
  assert.notEqual(nonDevReply.targetModule, 'DEVELOPER_NOC', 'Non-developer must never be routed to DEVELOPER_NOC');

  const devReply = answerRoleAssistantQuery('Show me developer tenant analytics', 'DEVELOPER', true);
  assert.equal(devReply.targetModule, 'DEVELOPER_NOC');
});
