import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'website-frontend', 'package.json'));
const ts = require('typescript');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const flatten = (value, prefix = '', result = {}) => {
  for (const [key, child] of Object.entries(value)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'string') result[name] = child;
    else if (child && typeof child === 'object' && !Array.isArray(child)) flatten(child, name, result);
  }
  return result;
};
const androidStrings = (relative) => {
  const source = ts.createSourceFile(relative, read(relative), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const values = {};
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.name) && ts.isStringLiteralLike(node.initializer)) {
      values[node.name.text] = node.initializer.text;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
};
const placeholders = (value) => new Set([...value.matchAll(/\{(p\d+)\}/g)].map((match) => match[1]));
const errors = [];
const compare = (label, vi, en) => {
  for (const key of new Set([...Object.keys(vi), ...Object.keys(en)])) {
    if (!(key in vi) || !(key in en)) {
      errors.push(`${label}.${key}: missing ${key in vi ? 'en' : 'vi'} translation`);
      continue;
    }
    const left = [...placeholders(vi[key])].sort().join(',');
    const right = [...placeholders(en[key])].sort().join(',');
    if (left !== right) errors.push(`${label}.${key}: placeholders vi=[${left}] en=[${right}]`);
    for (const [locale, value] of [['vi', vi[key]], ['en', en[key]]]) {
      if (/\$\{|[\r\n]|<\/?[A-Z][\w]*|\b(?:setState|useEffect|return \()\b|\{(?:pageInfo|vStatus|saving)\b/.test(value)) {
        errors.push(`${label}.${key}.${locale}: source code inside translation`);
      }
      if (/�|Â·|Ã[\u0080-\u00bf]/.test(value)) errors.push(`${label}.${key}.${locale}: mojibake`);
    }
  }
};
compare('web', flatten(JSON.parse(read('website-frontend/src/dictionaries/vi.json'))),
  flatten(JSON.parse(read('website-frontend/src/dictionaries/en.json'))));
compare('android', androidStrings('android-frontend/src/i18n/vi.ts'), androidStrings('android-frontend/src/i18n/en.ts'));
compare('web-client', JSON.parse(read('website-frontend/src/marketplace/i18n/client-vi.json')), JSON.parse(read('website-frontend/src/marketplace/i18n/client-en.json')));
if (errors.length) {
  for (const error of errors) console.error(error);
  console.error(`${errors.length} i18n integrity errors`);
  process.exitCode = 1;
} else console.log('0 i18n integrity errors');
