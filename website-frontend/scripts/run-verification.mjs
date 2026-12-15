import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const directory=new URL('../verification/',import.meta.url);
const files=readdirSync(directory).filter(name=>name.endsWith('.mjs') && !name.includes('e2e'))
  .map(name=>fileURLToPath(new URL(name,directory)));
if(!files.length) throw new Error('No verification files found');
const result=spawnSync(process.execPath,['--test',...files],{stdio:'inherit'});
if(result.error) throw result.error;
process.exitCode=result.status ?? 1;
