// L071-urlquery: urlquery.encode, .decode, .encode_object, .decode_object,
// following Go net/url QueryEscape/QueryUnescape and Values.Encode/ParseQuery.
import { builtinError, operandTypeError } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { RegoObject, objectOf, typeName } from '../core/value.js';

function needString(name, x) {
  if (typeof x !== 'string') throw operandTypeError(name, 1, 'string', x);
  return x;
}

function utf8Bytes(s) {
  const bytes = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return bytes;
}

function utf8String(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i];
    let cp, n;
    if (b < 0x80) { cp = b; n = 1; }
    else if ((b & 0xe0) === 0xc0) { cp = b & 0x1f; n = 2; }
    else if ((b & 0xf0) === 0xe0) { cp = b & 0x0f; n = 3; }
    else if ((b & 0xf8) === 0xf0) { cp = b & 0x07; n = 4; }
    else { out += '\uFFFD'; i++; continue; }
    let ok = i + n <= bytes.length;
    for (let j = 1; ok && j < n; j++) {
      if ((bytes[i + j] & 0xc0) !== 0x80) ok = false;
      else cp = (cp << 6) | (bytes[i + j] & 0x3f);
    }
    if (!ok) { out += '\uFFFD'; i++; continue; }
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

function queryEscape(s) {
  let out = '';
  for (const b of utf8Bytes(s)) {
    const c = String.fromCharCode(b);
    if (/[A-Za-z0-9\-_.~]/.test(c)) out += c;
    else if (b === 0x20) out += '+';
    else out += '%' + b.toString(16).toUpperCase().padStart(2, '0');
  }
  return out;
}

function queryUnescape(name, s) {
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '+') bytes.push(0x20);
    else if (c === '%') {
      const hex = s.slice(i + 1, i + 3);
      if (!/^[0-9A-Fa-f]{2}$/.test(hex)) throw builtinError(name, 'invalid URL escape');
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      for (const b of utf8Bytes(c)) bytes.push(b);
    }
  }
  return utf8String(bytes);
}

defineBuiltin('urlquery.encode', { fn: ([x]) => queryEscape(needString('urlquery.encode', x)) });
defineBuiltin('urlquery.decode', { fn: ([x]) => queryUnescape('urlquery.decode', needString('urlquery.decode', x)) });

defineBuiltin('urlquery.encode_object', {
  fn: ([x]) => {
    const name = 'urlquery.encode_object';
    if (!(x instanceof RegoObject)) throw operandTypeError(name, 1, 'object', x);
    const pairs = [];
    for (const [k, v] of x.entries()) {
      if (typeof k !== 'string') throw builtinError(name, 'operand 1 must be object with string keys but got ' + typeName(k) + ' key');
      const values = typeof v === 'string' ? [v] : Array.isArray(v) ? v : null;
      if (values === null || values.some((e) => typeof e !== 'string')) throw builtinError(name, 'operand 1 must be object with string or array[string] values');
      for (const e of values) pairs.push([k, e]);
    }
    pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return pairs.map(([k, v]) => queryEscape(k) + '=' + queryEscape(v)).join('&');
  },
});

defineBuiltin('urlquery.decode_object', {
  fn: ([x]) => {
    const name = 'urlquery.decode_object';
    const s = needString(name, x);
    const byKey = new Map();
    if (s !== '') {
      for (const part of s.split('&')) {
        if (part === '') continue;
        if (part.includes(';')) throw builtinError(name, 'invalid semicolon separator in query');
        const eq = part.indexOf('=');
        const key = queryUnescape(name, eq === -1 ? part : part.slice(0, eq));
        const val = queryUnescape(name, eq === -1 ? '' : part.slice(eq + 1));
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(val);
      }
    }
    return objectOf([...byKey.entries()]);
  },
});
