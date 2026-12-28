import assert from 'node:assert/strict';
import test from 'node:test';
import { createGeminiClient } from '../src/server/ai';

test('Gemini client is disabled when the Worker secret is missing or a placeholder', () => {
  assert.equal(createGeminiClient(undefined), null);
  assert.equal(createGeminiClient('   '), null);
  assert.equal(createGeminiClient('MY_GEMINI_API_KEY'), null);
});
