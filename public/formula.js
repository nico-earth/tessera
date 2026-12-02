// A tiny, safe formula language for the calculator shape. The model writes formulas; the app does the maths,
// so numbers are exact and update instantly when you move a slider (no model call, no eval()).
//   numbers, ids of inputs/earlier outputs, + - * / ^ ( ), comparisons < <= > >= == !=, and functions:
//   min max round(x[,digits]) floor ceil abs sqrt pow ln log10 exp clamp(x,lo,hi) if(cond,a,b)
//   pmt(ratePerPeriod, periods, principal)  -> repayment per period for an amortised loan
//   fv(ratePerPeriod, periods, paymentPerPeriod[, startValue]) -> future value of regular saving
export class FormulaError extends Error {}

const FN = {
  min: [1, 99, Math.min], max: [1, 99, Math.max],
  round: [1, 2, (x, d = 0) => { const f = 10 ** d; return Math.round(x * f) / f; }],
  floor: [1, 1, Math.floor], ceil: [1, 1, Math.ceil], abs: [1, 1, Math.abs], sqrt: [1, 1, Math.sqrt],
  pow: [2, 2, Math.pow], ln: [1, 1, Math.log], log10: [1, 1, Math.log10], exp: [1, 1, Math.exp],
  clamp: [3, 3, (x, lo, hi) => Math.min(hi, Math.max(lo, x))],
  if: [3, 3, (c, a, b) => (c ? a : b)],
  pmt: [3, 3, (r, n, pv) => (n <= 0 ? NaN : r === 0 ? pv / n : (pv * r) / (1 - (1 + r) ** -n))],
  fv: [3, 4, (r, n, p, pv = 0) => (r === 0 ? pv + p * n : pv * (1 + r) ** n + (p * ((1 + r) ** n - 1)) / r)],
};
export const FUNCTIONS = Object.keys(FN);

function tokenize(src) {
  const out = [];
  const re = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|==|!=|[-+*/^(),<>]))/y;
  let i = 0;
  src = String(src ?? "");
  while (i < src.length) {
    if (/^\s+$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new FormulaError(`can't read "${src.slice(i).trim().slice(0, 12)}"`);
    i = re.lastIndex;
    if (m[1] != null) out.push({ t: "num", v: parseFloat(m[1]) });
    else if (m[2] != null) out.push({ t: "id", v: m[2] });
    else out.push({ t: "op", v: m[3] });
  }
  return out;
}

/** Parse a formula into an AST. Throws FormulaError on bad syntax. */
export function parse(src) {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v) => peek()?.t === "op" && peek().v === v;
  const expect = (v) => { if (!isOp(v)) throw new FormulaError(`expected "${v}"`); p++; };
  const cmp = () => {
    let left = add();
    while (["<", "<=", ">", ">=", "==", "!="].some(isOp)) { const op = toks[p++].v; left = { k: "bin", op, a: left, b: add() }; }
    return left;
  };
  const add = () => {
    let left = mul();
    while (isOp("+") || isOp("-")) { const op = toks[p++].v; left = { k: "bin", op, a: left, b: mul() }; }
    return left;
  };
  const mul = () => {
    let left = unary();
    while (isOp("*") || isOp("/")) { const op = toks[p++].v; left = { k: "bin", op, a: left, b: unary() }; }
    return left;
  };
  const unary = () => {
    if (isOp("-")) { p++; return { k: "neg", a: unary() }; }
    if (isOp("+")) { p++; return unary(); }
    return power();
  };
  const power = () => {
    const base = primary();
    if (isOp("^")) { p++; return { k: "bin", op: "^", a: base, b: unary() }; }
    return base;
  };
  const primary = () => {
    const t = peek();
    if (!t) throw new FormulaError("ends too early");
    if (t.t === "num") { p++; return { k: "num", v: t.v }; }
    if (t.t === "id") {
      p++;
      if (isOp("(")) {
        p++;
        const name = t.v.toLowerCase();
        if (!FN[name]) throw new FormulaError(`unknown function ${t.v}()`);
        const args = [];
        if (!isOp(")")) { args.push(cmp()); while (isOp(",")) { p++; args.push(cmp()); } }
        expect(")");
        const [lo, hi] = FN[name];
        if (args.length < lo || args.length > hi) throw new FormulaError(`${name}() takes ${lo === hi ? lo : `${lo}-${hi}`} arguments`);
        return { k: "call", name, args };
      }
      return { k: "ref", id: t.v };
    }
    if (isOp("(")) { p++; const e = cmp(); expect(")"); return e; }
    throw new FormulaError(`unexpected "${t.v}"`);
  };
  const ast = cmp();
  if (p < toks.length) throw new FormulaError(`unexpected "${toks[p].v}"`);
  return ast;
}

export function refs(ast, out = new Set()) {
  if (!ast) return out;
  if (ast.k === "ref") out.add(ast.id);
  if (ast.a) refs(ast.a, out);
  if (ast.b) refs(ast.b, out);
  if (ast.args) ast.args.forEach((x) => refs(x, out));
  return out;
}

export function evaluate(ast, scope) {
  switch (ast.k) {
    case "num": return ast.v;
    case "ref": if (!(ast.id in scope)) throw new FormulaError(`unknown name ${ast.id}`); return scope[ast.id];
    case "neg": return -evaluate(ast.a, scope);
    case "call": return FN[ast.name][2](...ast.args.map((x) => evaluate(x, scope)));
    case "bin": {
      const a = evaluate(ast.a, scope), b = evaluate(ast.b, scope);
      switch (ast.op) {
        case "+": return a + b; case "-": return a - b; case "*": return a * b; case "/": return a / b; case "^": return a ** b;
        case "<": return +(a < b); case "<=": return +(a <= b); case ">": return +(a > b); case ">=": return +(a >= b);
        case "==": return +(a === b); case "!=": return +(a !== b);
      }
    }
  }
  throw new FormulaError("bad formula");
}

/** Compute every output of a calculator, in order. Returns { values: {id: number}, errors: {id: message} }. */
export function computeAll(calc) {
  const scope = {};
  const values = {};
  const errors = {};
  for (const i of calc.inputs || []) scope[i.id] = Number(i.value);
  for (const o of calc.outputs || []) {
    try {
      const v = evaluate(parse(o.formula), scope);
      if (!isFinite(v)) throw new FormulaError("result isn't a finite number (check for division by zero)");
      scope[o.id] = v;
      values[o.id] = v;
    } catch (e) {
      errors[o.id] = e.message;
      scope[o.id] = NaN;
    }
  }
  return { values, errors };
}

/** Static check used by the server-side validator: syntax, and every name is an input or an EARLIER output. */
export function checkCalculator(calc, path = "$.calculator") {
  const errs = [];
  const known = new Set((calc?.inputs || []).map((i) => i.id));
  (calc?.outputs || []).forEach((o, idx) => {
    try {
      for (const r of refs(parse(o.formula))) if (!known.has(r)) errs.push(`${path}.outputs[${idx}].formula: "${r}" is not an input id or an earlier output id (known: ${[...known].join(", ")})`);
    } catch (e) {
      errs.push(`${path}.outputs[${idx}].formula "${o.formula}": ${e.message}`);
    }
    known.add(o.id);
  });
  return errs;
}
