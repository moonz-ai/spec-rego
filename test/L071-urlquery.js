import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rego } from '../src/index.js';

function q(query) { return rego({ modules: [], query }); }

test('urlquery.encode escapes like Go QueryEscape', () => {
  assert.match(q('x := urlquery.encode("a b+c/d")'), /a\+b%2Bc%2Fd/);
});

test('urlquery.decode reverses encode and plus', () => {
  assert.match(q('x := urlquery.decode("a+b%2Bc")'), /a b\+c/);
});

test('urlquery.encode_object sorts keys and repeats arrays', () => {
  assert.match(q('x := urlquery.encode_object({"b": ["2", "3"], "a": "1"})'), /a=1&b=2&b=3/);
});

test('urlquery.decode_object groups repeated keys', () => {
  const out = q('x := urlquery.decode_object("a=1&b=2&b=3")');
  assert.match(out, /"a":\["1"\]/);
  assert.match(out, /"b":\["2","3"\]/);
});
