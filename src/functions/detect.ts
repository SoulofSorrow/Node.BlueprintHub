// Reads Unreal clipboard text. The type markers mirror the vendored viewer's own detection.
const MARKERS: [string, string][] = [
  ['BehaviorTreeGraphNode_', 'behavior-tree'],
  ['MaterialGraphNode', 'material'],
  ['AnimGraphNode_', 'animation'],
  ['/Script/MetasoundEditor', 'metasound'],
  ['/Script/NiagaraEditor', 'niagara'],
  ['PCGEditorGraphNode', 'pcg'],
  // A function graph has an entry node of its own; libraries cannot be told from a paste.
  ['K2Node_FunctionEntry', 'function'],
];

export const detectType = (text: string) => MARKERS.find(([marker]) => text.includes(marker))?.[1] ?? 'blueprint';

export const isGraphText = (text: string) => /^\s*Begin Object\b/m.test(text) && /^\s*End Object\b/m.test(text);

const SECRET_PATTERNS: [string, RegExp][] = [
  ['AWS access key', /AKIA[0-9A-Z]{16}/],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{36}/],
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['API secret key', /\bsk-[A-Za-z0-9_-]{24,}/],
  ['Slack token', /xox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Discord webhook', /discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+/],
  ['JSON web token', /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
  ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['URL with a password', /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s/:"']{1,100}:[^\s/@"']{1,100}@/i],
  ['Password or key pin value', /PinName="[^"\r\n]*(?:password|secret|api_?key|token)[^"\r\n]*"[^\r\n]*?DefaultValue="[^"\r\n]{4,}"/i],
];

export const findSecrets = (text: string) => SECRET_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
