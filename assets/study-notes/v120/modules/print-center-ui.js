(function (root) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  const state = {
    grade: 'all',
    semester: 'all',
    subject: 'all',
    query: '',
    mode: 'exam', // 'exam' | 'answer' | 'both' | 'notes_exam'
    layout: 'two-col', // 'two-col' (學校段考雙欄＋答案格) | 'single-col' (大字單欄)
    perUnit: 'all', // 'all' | '4' | '2'
    title: '',
    selected: new Set(),
    showSelectedOnly: false,
  };

  const OFFICIAL_EXAM_BANKS = [
    {
      title: '中小學題庫網 Tcool（全國國中段考免費下載）',
      desc: '收錄全台各縣市國中 7–9 年級全科目、歷屆段考原卷與答案免費下載（原國教院題庫網已停用之替代）',
      url: 'https://www.tcool.cc/',
      external: true,
    },
    {
      title: '國中教育會考歷屆試題（臺師大心測中心官方）',
      desc: '103～115 年完整會考各科原卷、英聽音檔、寫作範本免費列印',
      url: 'https://cap.rcpet.edu.tw/examination.html',
      external: true,
    },
    {
      title: '新北市立永和國中官網（教務處段考專區）',
      desc: '永和國中官方網站與歷屆段考公告專區',
      url: 'https://www.jhjhs.ntpc.edu.tw/',
      external: true,
    },
  ];

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function subjectNameMap(D) {
    const map = {};
    (D.subjects || []).forEach((s) => {
      map[s.id] = s.name || s.id;
    });
    return map;
  }

  function semLabel(sem) {
    return Number(sem) === 2 ? '下學期' : '上學期';
  }

  function unitQuestions(u, perUnit) {
    const qs = Array.isArray(u.quiz) ? u.quiz : [];
    if (perUnit === '4') return qs.slice(0, 4);
    if (perUnit === '2') return qs.slice(0, 2);
    return qs;
  }

  function filterUnits(D) {
    const q = state.query.trim().toLowerCase();
    return (D.units || []).filter((u) => {
      if (state.showSelectedOnly && !state.selected.has(u.id)) return false;
      if (state.grade !== 'all' && String(u.grade) !== String(state.grade)) return false;
      if (state.semester !== 'all' && String(u.semester) !== String(state.semester)) return false;
      if (state.subject !== 'all' && u.subject !== state.subject) return false;
      if (q) {
        const hay = `${u.title || ''} ${u.chapter || ''} ${u.chapterPath || ''} ${u.summary || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function homeLink(D) {
    const totalSubj = (D.subjects || []).length;
    const totalUnits = (D.units || []).length;
    const totalQs = (D.units || []).reduce((s, u) => s + (Array.isArray(u.quiz) ? u.quiz.length : 0), 0);
    return `
      <section class="pc-home-banner" aria-label="全科分章節印考卷中心">
        <div>
          <h2>🖨️ 全科分章節自組印考卷中心（七～九年級 × 全部 ${totalSubj} 科）</h2>
          <p>完整涵蓋國中三年 ${totalUnits} 單元、${totalQs} 題檢測題，可單獨印一章或跨年級跨科混搭印「純考卷／解答卷／雙份合印／重點＋考卷」。</p>
        </div>
        <a class="btn" href="#/print">進入全科印考卷 →</a>
      </section>
    `;
  }

  function buildAnswerGridHtml(answers, fillAnswers) {
    if (!answers.length) return '';
    const cols = 10;
    const rows = [];
    for (let i = 0; i < answers.length; i += cols) {
      const slice = answers.slice(i, i + cols);
      const pad = cols - slice.length;
      const ths = slice.map((_, idx) => `<th>${i + idx + 1}</th>`).join('') + '<th></th>'.repeat(pad);
      const tds =
        slice.map((ans) => `<td>${fillAnswers ? esc(ans) : ''}</td>`).join('') + '<td></td>'.repeat(pad);
      rows.push(`<tr>${ths}</tr><tr>${tds}</tr>`);
    }
    const label = fillAnswers
      ? `📖 參考答案速查總表（共 ${answers.length} 題）`
      : `✏️ 答案填答欄（請將第 1～${answers.length} 題答案代號填入下格）`;
    return `
      <div class="pc-answer-grid">
        <div class="pc-answer-grid-title">${label}</div>
        <table class="pc-answer-table"><tbody>${rows.join('')}</tbody></table>
      </div>
    `;
  }

  function buildPrintableHtml(D, pickedUnits, options) {
    const sMap = subjectNameMap(D);
    const mode = options.mode || 'exam';
    const layout = options.layout || 'two-col';
    const perUnit = options.perUnit || 'all';
    const customTitle = (options.title || '').trim() || '永和國中・知識小站 自選章節評量卷';
    const modeLabels = {
      exam: '學生測驗卷',
      answer: '解答與詳解卷',
      both: '考卷＋解答雙份合印',
      notes_exam: '章節重點＋測驗卷',
    };

    const flatAnswers = [];
    pickedUnits.forEach((u) => {
      unitQuestions(u, perUnit).forEach((q) => {
        const opts = Array.isArray(q.options) ? q.options : [];
        const ansIdx = opts.findIndex((o) => o.id === q.answer);
        flatAnswers.push(ansIdx >= 0 ? LETTERS[ansIdx] : '?');
      });
    });
    const totalQs = flatAnswers.length;
    const scopeSummary = pickedUnits
      .map((u) => `${u.grade}${Number(u.semester) === 2 ? '下' : '上'} ${sMap[u.subject] || u.subject}《${u.title}》`)
      .join('、');

    const examHead = (subTitle) => `
      <div class="pc-exam-head">
        <h1>${esc(customTitle)}（${esc(subTitle)}）</h1>
        <div class="pc-exam-meta">
          <span>班級：__________</span>
          <span>姓名：____________</span>
          <span>座號：______</span>
          <span>日期：____／____／____</span>
          <span>得分：______ ／ 100（共 ${totalQs} 題）</span>
        </div>
        <div class="pc-exam-scope"><strong>命題範圍（${pickedUnits.length} 單元）：</strong>${esc(scopeSummary)}</div>
      </div>
    `;

    function renderQuestionsPart(showAnswers, includeNotes) {
      let qNo = 0;
      const bodyClass = layout === 'two-col' && !includeNotes ? 'pc-exam-body pc-two-col' : 'pc-exam-body';
      const inner = pickedUnits
        .map((u) => {
          const qs = unitQuestions(u, perUnit);
          const sName = sMap[u.subject] || u.subject;
          const header = `<div class="pc-sec-title">${esc(u.grade)}年級${semLabel(u.semester)}・${esc(sName)}｜${esc(u.chapter || '')} ${esc(u.title)}（${qs.length} 題）</div>`;
          const notesHtml = includeNotes
            ? (u.concepts || [])
                .slice(0, 4)
                .map(
                  (c) => `
                <div class="pc-concept-box">
                  <strong>【重點】${esc(c.title || '')}</strong>：${esc(c.lead || '')}
                  ${Array.isArray(c.body) && c.body.length ? `<div>${c.body.map(esc).join(' ')}</div>` : ''}
                </div>`,
                )
                .join('')
            : '';

          const qsHtml = qs
            .map((q) => {
              qNo += 1;
              const opts = Array.isArray(q.options) ? q.options : [];
              const ansIdx = opts.findIndex((o) => o.id === q.answer);
              const ansLetter = ansIdx >= 0 ? LETTERS[ansIdx] : '?';
              const ansOpt = ansIdx >= 0 ? opts[ansIdx] : null;
              const optHtml = opts
                .map((o, idx) => `<div>(${LETTERS[idx] || idx + 1}) ${esc(o.text)}</div>`)
                .join('');
              const ansHtml = showAnswers
                ? `<div class="pc-ans-box"><strong>答案：(${ansLetter})</strong>${ansOpt && ansOpt.explanation ? `　${esc(ansOpt.explanation)}` : ''}</div>`
                : '';
              return `
                <div class="pc-q-item">
                  <div class="pc-q-stem">(　　) ${qNo}. ${esc(q.question)}</div>
                  <div class="pc-q-opts">${optHtml}</div>
                  ${ansHtml}
                </div>
              `;
            })
            .join('');

          return header + notesHtml + qsHtml;
        })
        .join('');
      return `<div class="${bodyClass}">${inner}</div>`;
    }

    if (mode === 'exam') {
      return examHead(modeLabels.exam) + buildAnswerGridHtml(flatAnswers, false) + renderQuestionsPart(false, false);
    }
    if (mode === 'answer') {
      return examHead(modeLabels.answer) + buildAnswerGridHtml(flatAnswers, true) + renderQuestionsPart(true, false);
    }
    if (mode === 'notes_exam') {
      return examHead(modeLabels.notes_exam) + buildAnswerGridHtml(flatAnswers, false) + renderQuestionsPart(false, true);
    }
    // both
    return (
      examHead('學生測驗卷') +
      buildAnswerGridHtml(flatAnswers, false) +
      renderQuestionsPart(false, false) +
      `<div class="pc-page-break"></div>` +
      examHead('參考解答與詳解') +
      buildAnswerGridHtml(flatAnswers, true) +
      renderQuestionsPart(true, false)
    );
  }

  function renderLinkedResources(D, sMap) {
    const allRes = (D.freeResources && Array.isArray(D.freeResources.resources)) ? D.freeResources.resources : [];
    const subjName = state.subject === 'all' ? null : (sMap[state.subject] || state.subject);
    const matched = allRes.filter((r) => {
      if (subjName && r.subject !== subjName) return false;
      if (state.grade !== 'all' && Array.isArray(r.grades) && !r.grades.includes(Number(state.grade))) return false;
      return true;
    });
    const shownCourses = matched.slice(0, 5);
    const gradeTag = state.grade === 'all' ? '7–9 年級' : `${state.grade} 年級`;
    const subjTag = subjName || '全部 11 科';
    const paperHref = state.grade === 'all' ? '#/papers?g=7' : `#/papers?g=${encodeURIComponent(state.grade)}`;
    const resParams = [];
    if (state.grade !== 'all') resParams.push(`g=${encodeURIComponent(state.grade)}`);
    if (subjName) resParams.push(`s=${encodeURIComponent(subjName)}`);
    const resHref = resParams.length ? `#/resources?${resParams.join('&')}` : '#/resources';

    const courseCards = shownCourses.length
      ? shownCourses
          .map(
            (r) => `
          <a class="pc-link-card" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
            <div>
              <strong>${esc(r.title)}</strong>
              <small>${esc(r.platform || '')}・${esc(r.subject || '')}${Array.isArray(r.grades) ? `・${r.grades.join('/')}年級` : ''}</small>
            </div>
            <span class="pc-link-arrow">去上課 ↗</span>
          </a>`,
          )
          .join('')
      : `<p class="pc-linked-desc">點下方按鈕開啟完整 75 筆免費教學課程總表。</p>`;

    const examCards = [
      ...OFFICIAL_EXAM_BANKS.map(
        (b) => `
        <a class="pc-link-card" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">
          <div>
            <strong>${esc(b.title)}</strong>
            <small>${esc(b.desc)}</small>
          </div>
          <span class="pc-link-arrow">印真題 ↗</span>
        </a>`,
      ),
      `<a class="pc-link-card" href="${paperHref}">
        <div>
          <strong>永和國中歷屆段考原卷與逐題詳解（站內 40 份）</strong>
          <small>對應 ${esc(gradeTag)} 歷屆段考原題本連結與原創逐題解析</small>
        </div>
        <span class="pc-link-arrow">看詳解 →</span>
      </a>`,
    ].join('');

    return `
      <section class="pc-panel" data-pc-linked>
        <div class="pc-label">🎓 延伸免費上課課程＆官方真題考卷（依目前篩選：${esc(gradeTag)}・${esc(subjTag)}）</div>
        <div class="pc-linked-grid">
          <div class="pc-linked-box">
            <h3>📺 免費線上課程（不會寫先看影片）</h3>
            <p class="pc-linked-desc">已自動帶出符合「${esc(gradeTag)}・${esc(subjTag)}」的官方免費課程（共 ${matched.length} 筆可選）：</p>
            <div class="pc-linked-list">
              ${courseCards}
              <a class="pc-link-card" href="${resHref}">
                <div><strong>查看全部 ${matched.length} 筆免費課程資源</strong><small>均一、酷課雲、因材網、酷英網、學習吧、PhET 等</small></div>
                <span class="pc-link-arrow">全部 →</span>
              </a>
            </div>
          </div>
          <div class="pc-linked-box">
            <h3>📄 免費官方真題考卷（加練學校段考＆會考）</h3>
            <p class="pc-linked-desc">本站 4,578 題寫完想再刷全台學校真實段考原卷或歷屆會考，直接點這裡免費印：</p>
            <div class="pc-linked-list">${examCards}</div>
          </div>
        </div>
      </section>
    `;
  }

  function render(D, params) {
    if (params) {
      const getP = (k) => (typeof params.get === 'function' ? params.get(k) : params[k]);
      const g = getP('g');
      const s = getP('s');
      const sem = getP('sem');
      if (g && ['7', '8', '9', 'all'].includes(String(g))) state.grade = String(g);
      if (s) state.subject = String(s);
      if (sem && ['1', '2', 'all'].includes(String(sem))) state.semester = String(sem);
    }
    const sMap = subjectNameMap(D);
    const filtered = filterUnits(D);
    const picked = (D.units || []).filter((u) => state.selected.has(u.id));
    const totalQs = picked.reduce((sum, u) => sum + unitQuestions(u, state.perUnit).length, 0);

    const subjCounts = {};
    (D.units || []).forEach((u) => {
      if (state.grade !== 'all' && String(u.grade) !== String(state.grade)) return;
      if (state.semester !== 'all' && String(u.semester) !== String(state.semester)) return;
      subjCounts[u.subject] = (subjCounts[u.subject] || 0) + 1;
    });

    const gradeBtns = [
      ['all', '全部年級（7–9）'],
      ['7', '7年級（國一）'],
      ['8', '8年級（國二）'],
      ['9', '9年級（國三）'],
    ]
      .map(([v, lbl]) => `<button type="button" class="pc-pill${state.grade === v ? ' on' : ''}" data-pc-grade="${v}">${lbl}</button>`)
      .join('');

    const semBtns = [
      ['all', '全學年'],
      ['1', '上學期'],
      ['2', '下學期'],
    ]
      .map(([v, lbl]) => `<button type="button" class="pc-pill${state.semester === v ? ' on' : ''}" data-pc-sem="${v}">${lbl}</button>`)
      .join('');

    const subjBtns = [
      `<button type="button" class="pc-pill${state.subject === 'all' ? ' on' : ''}" data-pc-subj="all">全部 11 科（${Object.values(subjCounts).reduce((a, b) => a + b, 0)}）</button>`,
      ...(D.subjects || []).map(
        (s) =>
          `<button type="button" class="pc-pill${state.subject === s.id ? ' on' : ''}" data-pc-subj="${esc(s.id)}">${esc(s.name)}（${subjCounts[s.id] || 0}）</button>`,
      ),
    ].join('');

    const modeBtns = [
      ['exam', '📝 純考卷（印出來寫）'],
      ['answer', '📖 解答詳解卷'],
      ['both', '📄 考卷＋解答雙份'],
      ['notes_exam', '📚 章節重點＋考卷'],
    ]
      .map(([v, lbl]) => `<button type="button" class="pc-pill${state.mode === v ? ' on' : ''}" data-pc-mode="${v}">${lbl}</button>`)
      .join('');

    const layoutBtns = [
      ['two-col', '📰 學校段考雙欄（省紙＋答案格）'],
      ['single-col', '📄 單欄大字版（旁留算式空間）'],
    ]
      .map(([v, lbl]) => `<button type="button" class="pc-pill${state.layout === v ? ' on' : ''}" data-pc-layout="${v}">${lbl}</button>`)
      .join('');

    const perUnitBtns = [
      ['all', '每單元全印（6題）'],
      ['4', '每單元 4 題'],
      ['2', '每單元 2 題（精簡）'],
    ]
      .map(([v, lbl]) => `<button type="button" class="pc-pill${state.perUnit === v ? ' on' : ''}" data-pc-per="${v}">${lbl}</button>`)
      .join('');

    const unitsHtml =
      filtered.length === 0
        ? `<p style="color:#64748b;padding:12px;">目前篩選條件沒有符合的章節，請切換年級、學期或清除關鍵字。</p>`
        : filtered
            .map((u) => {
              const checked = state.selected.has(u.id);
              const qLen = Array.isArray(u.quiz) ? u.quiz.length : 0;
              return `
                <label class="pc-unit-card${checked ? ' checked' : ''}">
                  <input type="checkbox" data-pc-unit="${esc(u.id)}" ${checked ? 'checked' : ''} />
                  <div>
                    <div class="pc-unit-title">${esc(u.title)}</div>
                    <div class="pc-unit-meta">${esc(u.grade)}年級${semLabel(u.semester)}・${esc(sMap[u.subject] || u.subject)}・${esc(u.chapter || '')}・${qLen} 題</div>
                  </div>
                </label>
              `;
            })
            .join('');

    return `
      <div class="pc-wrap" data-print-center>
        <header class="pc-hero">
          <h1>🖨️ 永和國中・知識小站｜全科分章節印考卷中心</h1>
          <p>完整涵蓋國中三年（7／8／9 年級上、下學期）全部 ${(D.subjects || []).length} 科、${(D.units || []).length} 個章節。你可以單獨勾選 1 個章節印出來練習，也可以跨科目、跨年級自由組合專屬考卷！</p>
        </header>

        <section class="pc-panel">
          <div class="pc-label">1. 選擇年級與學期</div>
          <div class="pc-row">${gradeBtns}</div>
          <div class="pc-row" style="margin-top:8px">${semBtns}</div>

          <div class="pc-label" style="margin-top:14px">2. 選擇科目（切換科目時，先前已勾選的章節會自動保留）</div>
          <div class="pc-row">${subjBtns}</div>

          <div class="pc-controls-grid">
            <div>
              <div class="pc-label">3. 選擇考卷模式與版型</div>
              <div class="pc-row">${modeBtns}</div>
              <div class="pc-row" style="margin-top:8px">${layoutBtns}</div>
            </div>
            <div>
              <div class="pc-label">4. 每單元題數＆自訂考卷抬頭</div>
              <div class="pc-row" style="margin-bottom:8px">${perUnitBtns}</div>
              <input class="pc-input" id="pc-title-input" type="text" value="${esc(state.title)}" placeholder="考卷抬頭（選填，例：七上第二次段考 國英數自測卷）" />
            </div>
          </div>
        </section>

        ${renderLinkedResources(D, sMap)}

        <section class="pc-panel">
          <div class="pc-row" style="justify-content:space-between;margin-bottom:8px">
            <div class="pc-label" style="margin:0">5. 勾選要印的章節（目前顯示 ${filtered.length} 個章節）</div>
            <div class="pc-row">
              <button type="button" class="pc-pill" data-pc-act="select-filtered">全選目前 ${filtered.length} 章</button>
              <button type="button" class="pc-pill" data-pc-act="unselect-filtered">取消目前篩選</button>
              <button type="button" class="pc-pill${state.showSelectedOnly ? ' on' : ''}" data-pc-act="toggle-selected-only">只看已選（${picked.length}）</button>
              <button type="button" class="pc-pill" data-pc-act="clear-all">全部清空</button>
            </div>
          </div>
          <input class="pc-input" id="pc-query-input" type="search" value="${esc(state.query)}" placeholder="搜尋章節名稱或關鍵字（例如：光合作用、一元一次、臺灣史、機率…）" />
          <div class="pc-unit-list">${unitsHtml}</div>
        </section>

        <div class="pc-sticky-bar">
          <div class="pc-summary">已選 <strong>${picked.length}</strong> 個章節・共 <strong>${totalQs}</strong> 題</div>
          <button type="button" class="pc-print-btn" id="pc-do-print" ${picked.length === 0 ? 'disabled' : ''}>🖨️ 立即列印／另存 A4 PDF 考卷</button>
        </div>
      </div>
    `;
  }

  function mount(D, mainEl) {
    if (!mainEl) return;
    const rerender = () => {
      mainEl.innerHTML = render(D);
      mount(D, mainEl);
    };

    mainEl.querySelectorAll('[data-pc-grade]').forEach((b) => {
      b.addEventListener('click', () => {
        state.grade = b.getAttribute('data-pc-grade');
        rerender();
      });
    });
    mainEl.querySelectorAll('[data-pc-sem]').forEach((b) => {
      b.addEventListener('click', () => {
        state.semester = b.getAttribute('data-pc-sem');
        rerender();
      });
    });
    mainEl.querySelectorAll('[data-pc-subj]').forEach((b) => {
      b.addEventListener('click', () => {
        state.subject = b.getAttribute('data-pc-subj');
        rerender();
      });
    });
    mainEl.querySelectorAll('[data-pc-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        state.mode = b.getAttribute('data-pc-mode');
        rerender();
      });
    });
    mainEl.querySelectorAll('[data-pc-layout]').forEach((b) => {
      b.addEventListener('click', () => {
        state.layout = b.getAttribute('data-pc-layout');
        rerender();
      });
    });
    mainEl.querySelectorAll('[data-pc-per]').forEach((b) => {
      b.addEventListener('click', () => {
        state.perUnit = b.getAttribute('data-pc-per');
        rerender();
      });
    });

    const titleEl = mainEl.querySelector('#pc-title-input');
    if (titleEl) {
      titleEl.addEventListener('input', () => {
        state.title = titleEl.value;
      });
    }
    const queryEl = mainEl.querySelector('#pc-query-input');
    if (queryEl) {
      queryEl.addEventListener('input', () => {
        state.query = queryEl.value;
        const pos = queryEl.selectionStart;
        rerender();
        const nextQ = mainEl.querySelector('#pc-query-input');
        if (nextQ) {
          nextQ.focus();
          try { nextQ.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    mainEl.querySelectorAll('input[data-pc-unit]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-pc-unit');
        if (cb.checked) state.selected.add(id);
        else state.selected.delete(id);
        rerender();
      });
    });

    mainEl.querySelectorAll('[data-pc-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-pc-act');
        if (act === 'select-filtered') {
          filterUnits(D).forEach((u) => state.selected.add(u.id));
        } else if (act === 'unselect-filtered') {
          filterUnits(D).forEach((u) => state.selected.delete(u.id));
        } else if (act === 'toggle-selected-only') {
          state.showSelectedOnly = !state.showSelectedOnly;
        } else if (act === 'clear-all') {
          state.selected.clear();
          state.showSelectedOnly = false;
        }
        rerender();
      });
    });

    const printBtn = mainEl.querySelector('#pc-do-print');
    if (printBtn) {
      printBtn.addEventListener('click', async () => {
        const picked = (D.units || []).filter((u) => state.selected.has(u.id));
        if (picked.length === 0) return;
        const origText = printBtn.textContent;
        if (root.StudyContent && typeof root.StudyContent.ensure === 'function') {
          try {
            printBtn.disabled = true;
            printBtn.textContent = '⏳ 正在載入選取章節題庫…';
            await root.StudyContent.ensure(picked.map((u) => u.id));
          } catch (_err) {
            printBtn.disabled = false;
            printBtn.textContent = origText;
            if (typeof root.alert === 'function') {
              root.alert('題庫載入失敗，請確認網路連線後再試一次。');
            }
            return;
          }
          printBtn.disabled = false;
          printBtn.textContent = origText;
        }
        let sheet = document.getElementById('pc-print-sheet');
        if (!sheet) {
          sheet = document.createElement('div');
          sheet.id = 'pc-print-sheet';
          sheet.className = 'pc-print-sheet';
          document.body.appendChild(sheet);
        }
        sheet.innerHTML = buildPrintableHtml(D, picked, {
          mode: state.mode,
          layout: state.layout,
          perUnit: state.perUnit,
          title: state.title,
        });
        document.body.classList.add('pc-printing');
        const cleanup = () => {
          document.body.classList.remove('pc-printing');
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
        setTimeout(cleanup, 2500);
      });
    }
  }

  const api = { homeLink, render, mount, buildPrintableHtml, state };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PrintCenterUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
