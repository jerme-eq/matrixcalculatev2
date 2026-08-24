/* app.js — connects the page to solver.js */

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
const MIN_SIZE = 1;
const MAX_SIZE = 8;

function sub(n) {
  return String(n).split('').map((d) => SUBSCRIPTS[Number(d)]).join('');
}

function varName(i) {
  return `x${sub(i + 1)}`; // 0-based index -> x₁
}

function paramName(k) {
  return `t${sub(k + 1)}`;
}

const el = (id) => document.getElementById(id);
const rowsInput = el('rows');
const colsInput = el('cols');
const grid = el('grid');
const errorBox = el('error');
const resultCard = el('result-card');
const resultBox = el('result');

let rowCount = 3;
let colCount = 3;

const EXAMPLES = {
  unique: {
    rows: 3,
    cols: 3,
    values: [[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]],
  },
  infinite: {
    rows: 3,
    cols: 3,
    values: [[1, 2, -1, 3], [2, 4, -2, 6], [3, 6, -3, 9]],
  },
  none: {
    rows: 3,
    cols: 3,
    values: [[1, 1, 1, 2], [2, 2, 2, 5], [1, -1, 0, 1]],
  },
};

function cellId(r, c) {
  return `cell-${r}-${c}`;
}

function headCell(text) {
  const span = document.createElement('span');
  span.className = 'head';
  span.textContent = text;
  span.setAttribute('aria-hidden', 'true');
  return span;
}

/* what is currently typed, indexed [row][col], so resizing keeps the numbers */
function readRaw() {
  const out = [];
  grid.querySelectorAll('input.cell').forEach((input) => {
    const r = Number(input.dataset.row);
    if (!out[r]) out[r] = [];
    out[r][Number(input.dataset.col)] = input.value;
  });
  return out;
}

function makeCell(r, c) {
  const input = document.createElement('input');
  const isRhs = c === colCount;
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.id = cellId(r, c);
  input.dataset.row = String(r);
  input.dataset.col = String(c);
  input.className = isRhs ? 'cell rhs' : 'cell';
  input.setAttribute('aria-label', isRhs
    ? `Equation ${r + 1}, number on the right of the equals sign`
    : `Equation ${r + 1}, coefficient of ${varName(c)}`);
  return input;
}

function buildGrid() {
  const old = readRaw();
  grid.innerHTML = '';
  grid.style.setProperty('--n', String(colCount));

  for (let c = 0; c < colCount; c++) grid.appendChild(headCell(varName(c)));
  grid.appendChild(headCell(''));
  grid.appendChild(headCell('value'));

  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c <= colCount; c++) {
      if (c === colCount) {
        const eq = headCell('=');
        eq.className = 'eq';
        grid.appendChild(eq);
      }
      const input = makeCell(r, c);
      if (old[r] && old[r][c] !== undefined) input.value = old[r][c];
      grid.appendChild(input);
    }
  }
}

function setMatrix(values) {
  values.forEach((row, r) => row.forEach((v, c) => {
    const input = el(cellId(r, c));
    if (input) input.value = String(v);
  }));
}

function markClean() {
  grid.querySelectorAll('input.cell').forEach((input) => {
    input.classList.remove('bad');
    input.removeAttribute('aria-invalid');
  });
}

function hideError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function showError(message) {
  errorBox.hidden = false;
  errorBox.textContent = message;
}

/* a matrix of fractions, or null when some box holds something else */
function readMatrix() {
  const matrix = [];
  const broken = [];
  grid.querySelectorAll('input.cell').forEach((input) => {
    const r = Number(input.dataset.row);
    const c = Number(input.dataset.col);
    const value = parseEntry(input.value);
    if (!matrix[r]) matrix[r] = [];
    matrix[r][c] = value === null ? Frac.zero() : value;
    if (value === null) {
      broken.push(input);
      input.classList.add('bad');
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.classList.remove('bad');
      input.removeAttribute('aria-invalid');
    }
  });
  if (broken.length) {
    showError(`${broken.length} box${broken.length > 1 ? 'es' : ''} could not be read. `
      + 'Use forms like 4, -0.5 or 3/4.');
    broken[0].focus();
    return null;
  }
  hideError();
  return matrix;
}

function solve() {
  const matrix = readMatrix();
  if (!matrix) {
    resultCard.hidden = true;
    return;
  }
  render(analyze(matrix));
  resultCard.hidden = false;
}

function clearAll() {
  grid.querySelectorAll('input.cell').forEach((input) => { input.value = ''; });
  markClean();
  hideError();
  resultCard.hidden = true;
}

function randomize() {
  grid.querySelectorAll('input.cell').forEach((input) => {
    input.value = String(Math.floor(Math.random() * 11) - 5);
  });
  markClean();
  hideError();
  solve();
}

function clampSize(input, fallback) {
  const n = Math.round(Number(input.value));
  if (!Number.isFinite(n) || input.value.trim() === '') return fallback;
  const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
  input.value = String(size);
  return size;
}

function loadExample(key) {
  const example = EXAMPLES[key];
  if (!example) return;
  rowCount = example.rows;
  colCount = example.cols;
  rowsInput.value = String(rowCount);
  colsInput.value = String(colCount);
  grid.innerHTML = ''; // start empty so nothing is carried over
  buildGrid();
  setMatrix(example.values);
  markClean();
  hideError();
  solve();
}

function onGridKey(event) {
  const input = event.target;
  if (!input.classList || !input.classList.contains('cell')) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    solve();
    return;
  }
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  const step = event.key === 'ArrowDown' ? 1 : -1;
  const next = el(cellId(Number(input.dataset.row) + step, Number(input.dataset.col)));
  if (next) {
    next.focus();
    next.select();
  }
}

/* ---------- showing the answer ---------- */

function render(res) {
  const parts = [];
  const plural = res.varCount > 1 ? 's' : '';

  if (res.type === 'unique') {
    parts.push('<p class="badge one">Exactly one solution</p>');
    parts.push(`<p class="why">${res.rank} pivot${plural} for ${res.varCount} unknown${plural}`
      + ' and no contradiction, so every unknown is pinned to a single value.</p>');
    parts.push(uniqueList(res));
  } else if (res.type === 'infinite') {
    const free = res.freeCols.length;
    parts.push('<p class="badge many">Infinitely many solutions</p>');
    parts.push(`<p class="why">Only ${res.rank} pivot${res.rank === 1 ? '' : 's'} for `
      + `${res.varCount} unknown${plural}, so ${free === 1 ? 'one unknown is' : `${free} unknowns are`}`
      + ` free to be anything: ${res.freeCols.map((c) => varName(c)).join(', ')}.</p>`);
    parts.push(infiniteList(res));
  } else {
    parts.push('<p class="badge none">No solution</p>');
    parts.push(`<p class="why">Row ${res.badRow + 1} of the reduced matrix says `
      + `<code>0 = ${res.rhs}</code>, which can never be true — the equations contradict`
      + ' each other.</p>');
  }

  parts.push(matrixBlock(res));
  parts.push(stepsBlock(res));
  resultBox.innerHTML = parts.join('\n');
}

/* "≈ 1.5" for fractions, nothing for whole numbers */
function approx(frac) {
  if (frac.d === 1n) return '';
  const text = frac.toNumber().toFixed(4).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return ` <span class="approx">≈ ${text}</span>`;
}

function uniqueList(res) {
  const items = res.values.map((f, i) => `<li><span class="var">${varName(i)}</span> = `
    + `<span class="val">${f.toString()}</span>${approx(f)}</li>`);
  return `<ul class="solution">${items.join('')}</ul>`;
}

/* a "− 2·t₁" style term, empty when the coefficient is 0 */
function termText(coef, name) {
  if (coef.isZero()) return '';
  const size = coef.abs();
  return `${coef.isNeg() ? '−' : '+'} ${size.isOne() ? '' : `${size.toString()}·`}${name}`;
}

function infiniteList(res) {
  const items = res.vars.map((v) => {
    if (v.free) {
      return `<li><span class="var">${varName(v.col)}</span> = `
        + `<span class="val">${paramName(v.param)}</span>`
        + ' <span class="approx">(free — pick any number)</span></li>';
    }
    const terms = v.coefs.map((c, k) => termText(c, paramName(k))).filter(Boolean);
    let text;
    if (terms.length && v.constant.isZero()) {
      text = terms.join(' ').replace(/^\+ /, '').replace(/^− /, '−');
    } else {
      text = [v.constant.toString()].concat(terms).join(' ');
    }
    return `<li><span class="var">${varName(v.col)}</span> = <span class="val">${text}</span></li>`;
  });
  const names = res.freeCols.map((_, k) => paramName(k));
  const list = names.length === 1 ? names[0]
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const note = `<p class="note">${list} can be any number — every choice gives another`
    + ' solution, so there are infinitely many.</p>';
  return `<ul class="solution">${items.join('')}</ul>${note}`;
}

function matrixTable(rows, varCount, pivots, extraClass) {
  const body = rows.map((row, r) => {
    const cells = row.map((text, c) => {
      const classes = [];
      if (c === varCount) classes.push('aug');
      if (pivots && pivots[r] === c) classes.push('pivot');
      return `<td${classes.length ? ` class="${classes.join(' ')}"` : ''}>${text}</td>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  });
  return `<div class="matrix${extraClass ? ` ${extraClass}` : ''}">`
    + `<table>${body.join('')}</table></div>`;
}

function matrixBlock(res) {
  const counts = `Rank ${res.rank} · ${res.varCount} unknown${res.varCount > 1 ? 's' : ''}`
    + ` · ${res.rowCount} equation${res.rowCount > 1 ? 's' : ''}`;
  return '<h3>Reduced matrix</h3>'
    + matrixTable(res.rref, res.varCount, res.pivots)
    + `<p class="note">${counts}. Pivots are highlighted; the column after the dashed line`
    + ' is the right-hand side.</p>';
}

function stepsBlock(res) {
  if (!res.steps.length) return '';
  const shown = res.steps.slice(0, 60);
  const items = shown.map((step) => `<li><span class="op">${step.desc}</span>`
    + `${matrixTable(step.matrix, res.varCount, null, 'small')}</li>`);
  const hidden = res.steps.length - shown.length;
  const more = hidden > 0 ? `<p class="note">… ${hidden} more steps not shown.</p>` : '';
  return `<details class="steps"><summary>Show the ${res.steps.length} row `
    + `operation${res.steps.length > 1 ? 's' : ''}</summary>`
    + `<ol>${items.join('')}</ol>${more}</details>`;
}

/* ---------- wiring ---------- */

rowsInput.addEventListener('input', () => {
  rowCount = clampSize(rowsInput, rowCount);
  buildGrid();
});

colsInput.addEventListener('input', () => {
  colCount = clampSize(colsInput, colCount);
  buildGrid();
});

el('solve').addEventListener('click', solve);
el('clear').addEventListener('click', clearAll);
el('random').addEventListener('click', randomize);
grid.addEventListener('keydown', onGridKey);

document.querySelectorAll('[data-example]').forEach((button) => {
  button.addEventListener('click', () => loadExample(button.dataset.example));
});

/* start with a filled-in example so the page is usable straight away */
rowCount = clampSize(rowsInput, 3);
colCount = clampSize(colsInput, 3);
buildGrid();
setMatrix(EXAMPLES.unique.values);
