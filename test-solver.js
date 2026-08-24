/* Sanity checks for the solver:  node test-solver.js  */
const { parseEntry, analyze } = require('./solver.js');

let pass = 0;
let fail = 0;

function check(name, ok, extra) {
  if (ok) {
    pass++;
  } else {
    fail++;
    console.log(`FAIL  ${name}${extra === undefined ? '' : '  -> ' + extra}`);
  }
}

/* plain numbers/strings -> matrix of fractions */
function m(rows) {
  return rows.map((row) => row.map((v) => parseEntry(String(v))));
}

function values(res) {
  return (res.values || []).map((f) => f.toString()).join(', ');
}

/* does the parametric answer really solve the system? */
function satisfies(plain, res, tValues) {
  const M = m(plain);
  const n = M[0].length - 1;
  const x = res.vars.map((v) =>
    v.coefs.reduce((acc, c, k) => acc.add(c.mul(parseEntry(String(tValues[k])))), v.constant));
  return M.every((row) => {
    let lhs = parseEntry('0');
    for (let c = 0; c < n; c++) lhs = lhs.add(row[c].mul(x[c]));
    return lhs.toString() === row[n].toString();
  });
}

/* ---- one solution ---- */
let r = analyze(m([[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]]));
check('3x3 unique type', r.type === 'unique', r.type);
check('3x3 unique values', values(r) === '2, 3, -1', values(r));
check('3x3 unique rank', r.rank === 3, r.rank);

r = analyze(m([[2, 6]]));
check('1x1 unique', r.type === 'unique' && values(r) === '3', r.type);

r = analyze(m([[3, 0, 1], [0, 3, 1]]));
check('fraction answer', values(r) === '1/3, 1/3', values(r));

r = analyze(m([['0.5', 1, 2], [1, -1, 0]]));
check('decimals stay exact', values(r) === '4/3, 4/3', values(r));

r = analyze(m([['1/2', '1/3', 1], ['1/4', '1/5', '1/2']]));
check('fraction input solves', r.type === 'unique', r.type);

r = analyze(m([[1, 0, 3], [0, 1, 4], [1, 1, 7]]));
check('redundant extra equation', r.type === 'unique' && values(r) === '3, 4', values(r));

/* ---- no solution ---- */
r = analyze(m([[1, 1, 2], [1, 1, 3]]));
check('parallel lines', r.type === 'none', r.type);
check('contradiction row', r.badRow === 1 && r.rhs === '1', `${r.badRow} ${r.rhs}`);

r = analyze(m([[1, 1, 1, 2], [2, 2, 2, 5], [1, -1, 0, 1]]));
check('page example: none', r.type === 'none', r.type);

r = analyze(m([[0, 5]]));
check('0x = 5', r.type === 'none', r.type);

r = analyze(m([[1, 1, 1, 1], [0, 0, 0, 5]]));
check('wide but contradictory', r.type === 'none', r.type);

/* ---- infinitely many ---- */
r = analyze(m([[1, 1, 1, 6], [2, 2, 2, 12]]));
check('rank 1 of 3', r.type === 'infinite' && r.rank === 1, `${r.type} ${r.rank}`);
check('two free unknowns', String(r.freeCols) === '1,2', String(r.freeCols));
check('pivot expression', r.vars[0].constant.toString() === '6'
  && r.vars[0].coefs.map((f) => f.toString()).join(',') === '-1,-1');
check('free unknown is its own parameter', r.vars[1].free && r.vars[1].param === 0);

r = analyze(m([[0, 0], [0, 0]]));
check('all-zero system', r.type === 'infinite' && r.rank === 0, `${r.type} ${r.rank}`);

r = analyze(m([[1, 1, 0, 0], [0, 0, 1, 5]]));
check('mixed pivot and free', String(r.freeCols) === '1', String(r.freeCols));

const sys = [[1, 2, -1, 3], [2, 4, -2, 6], [3, 6, -3, 9]];
r = analyze(m(sys));
check('page example: many', r.type === 'infinite' && r.freeCols.length === 2, r.type);
check('answer holds for t = 0, 0', satisfies(sys, r, [0, 0]));
check('answer holds for t = 2, -3', satisfies(sys, r, [2, -3]));
check('answer holds for t = 1/2, 7', satisfies(sys, r, ['1/2', 7]));

/* ---- reading numbers ---- */
check('empty means zero', parseEntry('').toString() === '0');
check('spaces ignored', parseEntry(' 3 / 4 ').toString() === '3/4');
check('negative decimal', parseEntry('-0.25').toString() === '-1/4');
check('leading dot', parseEntry('-.5').toString() === '-1/2');
check('trailing dot', parseEntry('5.').toString() === '5');
check('plus sign', parseEntry('+7').toString() === '7');
check('junk rejected', parseEntry('abc') === null);
check('double slash rejected', parseEntry('1/2/3') === null);
check('divide by zero rejected', parseEntry('1/0') === null);
check('fraction reduced', parseEntry('6/8').toString() === '3/4');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
