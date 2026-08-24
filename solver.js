/*
 * solver.js — exact fraction arithmetic + Gauss-Jordan elimination.
 * Pure logic, no DOM, so it can also be run with Node (see test-solver.js).
 */

function bigAbs(a) {
  return a < 0n ? -a : a;
}

function gcdBig(a, b) {
  a = bigAbs(a);
  b = bigAbs(b);
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

/* A fraction n/d kept exact, in lowest terms, with d > 0. */
class Frac {
  constructor(num, den = 1n) {
    num = BigInt(num);
    den = BigInt(den);
    if (den === 0n) throw new Error('division by zero');
    if (den < 0n) {
      num = -num;
      den = -den;
    }
    const g = gcdBig(num, den) || 1n;
    this.n = num / g;
    this.d = den / g;
  }

  static zero() { return new Frac(0n); }
  static one() { return new Frac(1n); }

  isZero() { return this.n === 0n; }
  isOne() { return this.n === this.d; }
  isUnit() { return bigAbs(this.n) === this.d; }
  isNeg() { return this.n < 0n; }

  add(o) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Frac(this.n * o.n, this.d * o.d); }
  neg() { return new Frac(-this.n, this.d); }
  abs() { return new Frac(bigAbs(this.n), this.d); }
  div(o) {
    if (o.isZero()) throw new Error('division by zero');
    return new Frac(this.n * o.d, this.d * o.n);
  }

  toString() { return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`; }
  toNumber() { return Number(this.n) / Number(this.d); }
}

/* ---------- reading what the user typed ---------- */

const NUMBER_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

function decimalToFrac(text) {
  const negative = text.startsWith('-');
  const body = text.replace(/^[+-]/, '');
  const [intPart, fracPart = ''] = body.split('.');
  const den = 10n ** BigInt(fracPart.length);
  let num = BigInt((intPart || '0') + fracPart);
  if (negative) num = -num;
  return new Frac(num, den);
}

/* "3" | "-0.5" | "3/4" -> Frac,  "" -> 0,  anything else -> null */
function parseEntry(raw) {
  const text = String(raw == null ? '' : raw).replace(/\s+/g, '');
  if (text === '') return Frac.zero();
  try {
    const slash = text.indexOf('/');
    if (slash !== -1) {
      const top = text.slice(0, slash);
      const bottom = text.slice(slash + 1);
      if (!NUMBER_RE.test(top) || !NUMBER_RE.test(bottom)) return null;
      return decimalToFrac(top).div(decimalToFrac(bottom));
    }
    if (!NUMBER_RE.test(text)) return null;
    return decimalToFrac(text);
  } catch (err) {
    return null;
  }
}

/* ---------- elimination ---------- */

function toStrings(m) {
  return m.map((row) => row.map((f) => f.toString()));
}

/* "3·" for 3, "(3/4)·" for 3/4, "" for 1 — used in the step descriptions. */
function coefLabel(f) {
  if (f.isOne()) return '';
  return f.d === 1n ? `${f.n}·` : `(${f.toString()})·`;
}

/*
 * Gauss-Jordan elimination of an augmented matrix (last column = right side).
 * Returns { rref, pivots, steps }; pivots[i] is the pivot column of row i.
 */
function rowReduce(matrix) {
  const A = matrix.map((row) => row.slice());
  const rows = A.length;
  const cols = A[0].length;
  const varCount = cols - 1;
  const pivots = [];
  const steps = [];
  let row = 0;

  const snap = (desc) => steps.push({ desc, matrix: toStrings(A) });

  for (let col = 0; col < varCount && row < rows; col++) {
    /* pick a pivot row; prefer an entry of ±1 so the fractions stay small */
    let sel = -1;
    for (let r = row; r < rows; r++) {
      if (A[r][col].isZero()) continue;
      if (sel === -1) sel = r;
      if (A[r][col].isUnit()) { sel = r; break; }
    }
    if (sel === -1) continue; // whole column is zero -> free variable

    if (sel !== row) {
      const tmp = A[row];
      A[row] = A[sel];
      A[sel] = tmp;
      snap(`R${row + 1} ↔ R${sel + 1}`);
    }

    const p = A[row][col];
    if (!p.isOne()) {
      const inv = Frac.one().div(p);
      for (let c = col; c < cols; c++) A[row][c] = A[row][c].div(p);
      snap(`R${row + 1} → ${coefLabel(inv)}R${row + 1}`);
    }

    for (let r = 0; r < rows; r++) {
      if (r === row || A[r][col].isZero()) continue;
      const f = A[r][col];
      for (let c = col; c < cols; c++) A[r][c] = A[r][c].sub(f.mul(A[row][c]));
      const sign = f.isNeg() ? '+' : '−';
      snap(`R${r + 1} → R${r + 1} ${sign} ${coefLabel(f.abs())}R${row + 1}`);
    }

    pivots.push(col);
    row++;
  }

  return { rref: A, pivots, steps };
}

/*
 * Classify and solve a system. The result always carries rref/pivots/steps
 * for display, plus one of:
 *   type 'none'     + badRow, rhs   (a row reduced to 0 = rhs)
 *   type 'unique'   + values
 *   type 'infinite' + freeCols, vars
 */
function analyze(matrix) {
  const rows = matrix.length;
  const varCount = matrix[0].length - 1;
  const { rref: R, pivots, steps } = rowReduce(matrix);
  const base = {
    rref: toStrings(R),
    pivots,
    steps,
    rank: pivots.length,
    varCount,
    rowCount: rows,
  };

  for (let r = 0; r < rows; r++) {
    const allZero = R[r].slice(0, varCount).every((f) => f.isZero());
    if (allZero && !R[r][varCount].isZero()) {
      return { ...base, type: 'none', badRow: r, rhs: R[r][varCount].toString() };
    }
  }

  if (pivots.length === varCount) {
    return { ...base, type: 'unique', values: pivots.map((_, i) => R[i][varCount]) };
  }

  /* fewer pivots than unknowns -> the non-pivot columns are free */
  const freeCols = [];
  for (let c = 0; c < varCount; c++) {
    if (!pivots.includes(c)) freeCols.push(c);
  }

  /*
   * Every unknown becomes  constant + sum(coefs[k] * parameter k).
   * A free unknown is simply its own parameter.
   */
  const vars = [];
  for (let c = 0; c < varCount; c++) {
    const freeIndex = freeCols.indexOf(c);
    if (freeIndex !== -1) {
      vars.push({
        col: c,
        free: true,
        param: freeIndex,
        constant: Frac.zero(),
        coefs: freeCols.map((_, k) => (k === freeIndex ? Frac.one() : Frac.zero())),
      });
    } else {
      const r = pivots.indexOf(c);
      vars.push({
        col: c,
        free: false,
        param: -1,
        constant: R[r][varCount],
        coefs: freeCols.map((fc) => R[r][fc].neg()),
      });
    }
  }

  return { ...base, type: 'infinite', freeCols, vars };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Frac, parseEntry, rowReduce, analyze };
}
