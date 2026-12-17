// C++ files kept beside a blueprint's graphs: colouring, and finding what a node refers to. No DOM here.

const KEYWORDS = new Set(('alignas auto bool break case catch char class const constexpr continue default delete do double else enum explicit '
  + 'extern false final float for friend if inline int int32 int64 mutable namespace new noexcept nullptr operator override private protected '
  + 'public return short signed sizeof static static_assert struct switch template this throw true try typedef typename uint8 uint32 union '
  + 'unsigned using virtual void volatile while').split(' '));
const UNREAL = /^(UCLASS|USTRUCT|UENUM|UINTERFACE|UFUNCTION|UPROPERTY|UPARAM|UMETA|GENERATED(_[A-Z]+)*_BODY|DECLARE_[A-Z_]+|DOREPLIFETIME[A-Z_]*|UE_LOG)$/;

// An unterminated comment or string runs to where it ends, so the pattern never rescans.
const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|(?![\s\S]))|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|#[a-z]+|\b\d[\w.]*|\b[A-Za-z_]\w*/g;

const styleOf = (/** @type {string} */ token) => {
  if (token.startsWith('//') || token.startsWith('/*')) return 'comment';
  if (token.startsWith('"') || token.startsWith("'")) return 'string';
  if (token.startsWith('#') || UNREAL.test(token)) return 'macro';
  if (KEYWORDS.has(token)) return 'keyword';
  if (/^\d/.test(token)) return 'number';
  return /^[AUFETI][A-Z]\w*$/.test(token) ? 'type' : '';
};

/** The code as lines of [text, style] runs. */
export function colourLines(/** @type {string} */ code) {
  /** @type {[string, string][][]} */
  const lines = [[]];
  const add = (/** @type {string} */ text, /** @type {string} */ style) => {
    text.split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1].push([part, style]);
    });
  };
  let end = 0;
  for (const found of code.matchAll(TOKEN)) {
    const style = styleOf(found[0]);
    if (!style) continue;
    add(code.slice(end, found.index), '');
    add(found[0], style);
    end = found.index + found[0].length;
  }
  add(code.slice(end), '');
  return lines;
}

/**
 * The line that declares or defines a function or variable, or -1. Comments, strings and calls on an object do not count.
 * @param {'function' | 'variable'} kind
 */
export function declarationLine(/** @type {string} */ code, /** @type {string} */ name, kind) {
  if (!/^\w{1,100}$/.test(name)) return -1;
  // A function is followed by "(", a variable by what can follow a member declaration.
  const after = kind === 'function' ? '\\s*\\(' : '\\s*(?:;|=(?!=)|\\{|\\[|:(?!:))';
  const pattern = new RegExp(`(?<![\\w.>"])(?:[\\w>&*]+\\s+[*&]*|[\\w>]+::|[*&]\\s*)${name}${after}`);
  return colourLines(code).findIndex((runs) => {
    const text = runs.filter(([, style]) => style !== 'comment' && style !== 'string').map(([part]) => part).join('').slice(0, 1000);
    return pattern.test(text) && !/^\s*(return|delete|throw)\b/.test(text);
  });
}
