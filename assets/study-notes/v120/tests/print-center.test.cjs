'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const v120 = path.resolve(__dirname, '..');
const sourceHtml = fs.readFileSync(path.join(v120, '..', 'index.html'), 'utf8');
const builtHtml = require(path.join(v120, 'build-exam-solutions.cjs')).build(sourceHtml);
const script = [...builtHtml.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].find((s) =>
  s[1].includes('window.STUDY_DATA ='),
);
const box = { window: {} };
vm.runInNewContext(script[1], box);
const D = box.window.STUDY_DATA;
vm.runInNewContext(fs.readFileSync(path.join(v120, 'modules', 'print-center-ui.js'), 'utf8'), box);
const PrintCenterUI = box.window.PrintCenterUI;

test('all 11 junior-high subjects x 3 grades (7, 8, 9) have printable units and quiz questions', () => {
  assert.equal(D.subjects.length, 11);
  for (const subj of D.subjects) {
    for (const grade of [7, 8, 9]) {
      const units = D.units.filter((u) => u.subject === subj.id && u.grade === grade);
      assert.ok(units.length >= 2, `Expected >=2 units for ${subj.id} grade ${grade}, got ${units.length}`);
      const qCount = units.reduce((sum, u) => sum + (Array.isArray(u.quiz) ? u.quiz.length : 0), 0);
      assert.ok(qCount >= 12, `Expected >=12 questions for ${subj.id} grade ${grade}, got ${qCount}`);
    }
  }
});

test('PrintCenterUI renders all 11 subjects, linked courses/exam banks, and all 4 print modes with school answer grid', () => {
  const html = PrintCenterUI.render(D, new URLSearchParams('g=8&s=science'));
  assert.ok(html.includes('data-print-center'));
  assert.ok(html.includes('data-pc-linked'));
  assert.ok(html.includes('https://www.tcool.cc/'));
  assert.ok(html.includes('https://cap.rcpet.edu.tw/examination.html'));
  assert.ok(html.includes('https://www.jhjhs.ntpc.edu.tw/'));
  assert.ok(html.includes('#/papers?g=8'));
  for (const subj of D.subjects) {
    assert.ok(html.includes(subj.name), `Missing subject button: ${subj.name}`);
  }
  const picked = [
    D.units.find((u) => u.subject === 'math' && u.grade === 8),
    D.units.find((u) => u.subject === 'science' && u.grade === 7),
    D.units.find((u) => u.subject === 'hakka' && u.grade === 9),
  ];
  for (const mode of ['exam', 'answer', 'both', 'notes_exam']) {
    const out = PrintCenterUI.buildPrintableHtml(D, picked, {
      mode,
      layout: 'two-col',
      perUnit: '2',
      title: '自訂跨科考卷',
    });
    assert.ok(out.includes('自訂跨科考卷'));
    assert.ok(out.includes('班級：'));
    assert.ok(out.includes('pc-answer-grid'));
    if (mode === 'exam') {
      assert.ok(!out.includes('pc-ans-box'));
      assert.ok(out.includes('pc-two-col'));
    }
    if (mode === 'answer' || mode === 'both') assert.ok(out.includes('pc-ans-box'));
    if (mode === 'notes_exam') assert.ok(out.includes('pc-concept-box'));
  }
});

test('built HTML wires #/print route, nav item, and PrintCenterUI script cleanly', () => {
  assert.ok(builtHtml.includes("route.view==='print'"));
  assert.ok(builtHtml.includes('href="#/print"'));
  assert.ok(builtHtml.includes('window.PrintCenterUI.homeLink(D)'));
});
