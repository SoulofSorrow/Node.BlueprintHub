// Fills public/nodes/ with the engine's own nodes: builds and runs tools/ue-export, then trims its output.
// Usage: npm run export:nodes -- "D:\UE5 Engines\UE_5.9"
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

type Exported = { name: string; category: string; text: string };

const engine = process.argv[2];
if (!engine || !existsSync(join(engine, 'Engine'))) {
  console.error('Give the engine folder: npm run export:nodes -- "D:\\UE5 Engines\\UE_5.9"');
  process.exit(1);
}
const root = resolve(import.meta.dirname, '..');
const project = join(root, 'tools', 'ue-export', 'NodeExport.uproject');
const raw = join(root, 'tools', 'ue-export', 'Saved', 'nodes.json');
const out = join(root, 'public', 'nodes');

// A batch file needs a shell; the quotes keep paths with spaces whole.
execSync(`"${join(engine, 'Engine', 'Build', 'BatchFiles', 'Build.bat')}" NodeExportEditor Win64 Development "-Project=${project}" -WaitMutex`,
  { stdio: 'inherit' });
// The editor exits with 1 over engine warnings of its own, so what counts is whether the file was written.
rmSync(raw, { force: true });
try {
  execFileSync(join(engine, 'Engine', 'Binaries', 'Win64', 'UnrealEditor-Cmd.exe'),
    [project, '-run=NodeExport', `-Out=${raw}`, '-unattended', '-nullrhi', '-nosplash', '-stdout', '-FullStdOutLogOutput', '-forcelogflush', '-LogCmds=LogNodeExport Verbose'], { stdio: 'inherit', timeout: 900_000 });
} catch (error) {
  if (!existsSync(raw)) throw error;
}

/** Drops what only the exporting project or the editor's tooltips need. */
const trim = (text: string) => text.replace(/\r\n/g, '\n')
  .replace(/ ExportPath="[^"\n]*"/g, '')
  .replace(/PinToolTip="(?:[^"\\\n]|\\.)*",/g, '')
  // Settings at their defaults; Unreal assumes them when they are not written.
  .replace(/(?:PinType\.(?:PinSubCategoryMemberReference=\(\)|PinValueType=\(\)|ContainerType=None|bIs\w+=False|bSerializeAsSinglePrecisionFloat=False)|PersistentGuid=0{32}|b(?:Hidden|NotConnectable|DefaultValueIsReadOnly|DefaultValueIsIgnored|AdvancedView|OrphanedPin)=False),/g, '');

const data = JSON.parse(readFileSync(raw, 'utf8')) as { engine: string; blueprint: Exported[]; material: Exported[] };
mkdirSync(out, { recursive: true });
for (const kind of ['blueprint', 'material'] as const) {
  const seen = new Set<string>();
  const nodes = data[kind]
    .filter((n) => !seen.has(`${n.category}|${n.name}`) && seen.add(`${n.category}|${n.name}`))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((n) => [n.name, n.category, trim(n.text)]);
  // Compressed here and unpacked by the browser, so any server can hand it out as a plain file.
  writeFileSync(join(out, `${kind}.json.gz`), gzipSync(JSON.stringify({ engine: data.engine, nodes }), { level: 9 }));
  console.log(`${kind}: ${nodes.length} nodes`);
}
