/**
 * Парсър на езика за формули (recursive descent).
 *
 * Граматика:
 *   expr    := term ('+' term | '-' NUMBER)*
 *   term    := factor ('*' factor)*
 *   factor  := NUMBER | '(' expr ')' | call | 'DIP_AVG'
 *   call    := ('DZI' | 'DZI2' | 'DIP' | 'EXAM') '(' CODE ')'
 *            | ('max' | 'coalesce') '(' expr (',' expr)* ')'
 *
 * Няма деление, а изваждане има само на число (напр. НБУ: 7×А + 75×(Д−2) = 175×ТОП + 75×Д − 500):
 * формулите за бал са суми от положителни коефициенти по оценки плюс константа. Това прави всяка
 * формула монотонна (по-висока оценка никога не намалява бала), на което разчита обръщането (invert.ts).
 */
import type { Node, VarKind } from './ast.js';

export class ParseError extends Error {
  constructor(
    message: string,
    public readonly position: number,
  ) {
    super(`${message} (позиция ${position})`);
    this.name = 'ParseError';
  }
}

type Token =
  | { t: 'num'; v: number; pos: number }
  | { t: 'ident'; v: string; pos: number }
  | { t: 'sym'; v: '+' | '-' | '*' | '(' | ')' | ','; pos: number }
  | { t: 'eof'; pos: number };

const VAR_FUNCS = new Set<VarKind>(['DZI', 'DZI2', 'DIP', 'EXAM']);
const LIST_FUNCS = new Set(['max', 'coalesce']);

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    if (/\s/.test(ch)) {
      i++;
    } else if (/[0-9]/.test(ch)) {
      const m = /^[0-9]+(\.[0-9]+)?/.exec(src.slice(i))!;
      tokens.push({ t: 'num', v: Number(m[0]), pos: i });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(src.slice(i))!;
      tokens.push({ t: 'ident', v: m[0], pos: i });
      i += m[0].length;
    } else if ('+-*(),'.includes(ch)) {
      tokens.push({ t: 'sym', v: ch as '+' | '-' | '*' | '(' | ')' | ',', pos: i });
      i++;
    } else {
      throw new ParseError(`Непознат символ „${ch}“`, i);
    }
  }
  tokens.push({ t: 'eof', pos: src.length });
  return tokens;
}

export function parse(src: string): Node {
  const tokens = tokenize(src);
  let p = 0;
  const peek = () => tokens[p]!;
  const next = () => tokens[p++]!;
  const expectSym = (v: string) => {
    const tok = next();
    if (tok.t !== 'sym' || tok.v !== v) throw new ParseError(`Очаква се „${v}“`, tok.pos);
  };

  function expr(): Node {
    const items = [term()];
    for (let tok = peek(); tok.t === 'sym' && (tok.v === '+' || tok.v === '-'); tok = peek()) {
      next();
      if (tok.v === '+') items.push(term());
      else {
        // Само „− число“: изваждането на оценка би направило формулата немонотонна.
        const n = next();
        if (n.t !== 'num') throw new ParseError('След „-“ може да има само число', n.pos);
        items.push({ k: 'num', v: -n.v });
      }
    }
    return items.length === 1 ? items[0]! : { k: 'add', items };
  }

  function term(): Node {
    const items = [factor()];
    while (peek().t === 'sym' && (peek() as { v: string }).v === '*') {
      next();
      items.push(factor());
    }
    return items.length === 1 ? items[0]! : { k: 'mul', items };
  }

  function factor(): Node {
    const tok = next();
    if (tok.t === 'num') return { k: 'num', v: tok.v };
    if (tok.t === 'sym' && tok.v === '(') {
      const inner = expr();
      expectSym(')');
      return inner;
    }
    if (tok.t === 'ident') {
      if (tok.v === 'DIP_AVG') return { k: 'var', kind: 'DIP_AVG', code: 'AVG' };
      if (VAR_FUNCS.has(tok.v as VarKind)) {
        expectSym('(');
        const code = next();
        if (code.t !== 'ident') throw new ParseError('Очаква се код на предмет/изпит', code.pos);
        expectSym(')');
        return { k: 'var', kind: tok.v as VarKind, code: code.v };
      }
      if (LIST_FUNCS.has(tok.v)) {
        expectSym('(');
        const items = [expr()];
        while (peek().t === 'sym' && (peek() as { v: string }).v === ',') {
          next();
          items.push(expr());
        }
        expectSym(')');
        return { k: tok.v as 'max' | 'coalesce', items };
      }
      throw new ParseError(`Непозната функция „${tok.v}“`, tok.pos);
    }
    throw new ParseError('Неочакван край или символ', tok.pos);
  }

  const root = expr();
  if (peek().t !== 'eof') throw new ParseError('Излишен текст след формулата', peek().pos);
  return root;
}
