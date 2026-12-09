(function () {
  const C = window.LMS_CORE, DB = C.DB;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY_LS = "lms-teacher-key";
  const ST = { source: null, roster: [], rows: [], A: null, sel: null, tab: "allws" };
  // 예시 전용 보기 (lms/demo.html 에서 teacher.html?demo=1 로 열림): 서버·설정 숨기고 가상 데이터만
  const DEMO_ONLY = new URLSearchParams(location.search).has("demo");
  if (DEMO_ONLY) document.body.classList.add("demo-only");

  /* ---------- 기본 화면 ---------- */
  // 단원 목록: 고른 학년의 단원만 (대단원별로 묶어서)
  // 그 학년 단원: grade(기본 학년) 또는 grades(함께 쓰는 학년들), 그리고 불러온 기록에 실제로 나온 단원
  const inGrade = (code, U, g) => +U.grade === g || (U.grades || []).map(Number).includes(g) || (ST.rows || []).some(r => r.unit === code);
  function fillUnits(prefer){
    const g = +$("f-grade").value, sel = $("f-unit"), cur = prefer || sel.value;
    const list = Object.entries(DB.UNITS).filter(([k, U]) => inGrade(k, U, g));
    const groups = {};
    list.forEach(([k, U]) => { (groups[U.chapter || "기타"] = groups[U.chapter || "기타"] || []).push([k, U]); });
    sel.innerHTML = list.length ? Object.entries(groups).map(([ch, us]) => `<optgroup label="${g}학년 · ${esc(ch)}">` + us.map(([k, U]) => `<option value="${k}">${esc(U.title)}</option>`).join("") + "</optgroup>").join("")
      : `<option value="">${g}학년 단원이 아직 없어요</option>`;
    if (list.some(([k]) => k === cur)) sel.value = cur;
  }
  /* 불러온 기록에 맞춰, 지금 단원에 기록이 없으면 가장 최근에 기록된 단원으로 */
  function pickUnitFromRows(){
    if (!ST.rows || !ST.rows.length || ST.rows.some(r => r.unit === $("f-unit").value)) return;
    const last = ST.rows.filter(r => DB.UNITS[r.unit] && inGrade(r.unit, DB.UNITS[r.unit], +$("f-grade").value)).sort((a, b) => (+b.ts || 0) - (+a.ts || 0))[0];
    if (last) $("f-unit").value = last.unit;
  }
  fillUnits();
  try { $("f-key").value = localStorage.getItem(KEY_LS) || ""; } catch (e) {}
  // 마지막으로 고른 학년·반·단원 기억
  try { const f = JSON.parse(localStorage.getItem("lms-teacher-filter") || "null"); if (f){ $("f-grade").value = f.grade; $("f-cls").value = f.cls; fillUnits(f.unit); } } catch (e) {}
  const saveFilter = () => { try { localStorage.setItem("lms-teacher-filter", JSON.stringify({ grade: $("f-grade").value, cls: $("f-cls").value, unit: $("f-unit").value })); } catch (e) {} };
  if (C.demo()){
    $("key-box").classList.add("hidden");
    banner(`아직 서버(구글 시트)가 연결되지 않았어요. <b>⚙️ 처음 설정</b>을 따라 연결하면 반 전체 기록이 모여요. 지금은 <b>예시 데이터로 보기</b>로 둘러보거나, 시험 모드로 푼 워크시트 기록을 <b>이 기기 기록</b>으로 볼 수 있어요.`);
  }
  document.querySelectorAll(".tab").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  function showTab(t){ ST.tab = t; document.querySelectorAll(".tab").forEach(b => b.classList.toggle("on", b.dataset.tab === t)); for (const s of ["allws", "overview", "student", "cycle", "misc", "setup"]) $("t-" + s).classList.toggle("hidden", s !== t); }
  function banner(h){ const b = $("banner"); b.innerHTML = h; b.classList.toggle("hidden", !h); }
  function pill(t, cls){ const p = $("src-pill"); p.textContent = t; p.className = "pill " + (cls || ""); }
  const unit = () => $("f-unit").value;
  const lvBadge = l => `<span class="lv l${l}">${l ? "L" + l : "-"}</span>`;
  const fmtD = ts => { if (!ts) return ""; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const stName = s => `${s.num || +s.sid.split("-")[2]}번${s.name ? " " + s.name : ""}`;

  /* ---------- 불러오기 ---------- */
  $("b-load").onclick = async () => {
    if (C.demo()) return loadLocal();
    const key = $("f-key").value.trim(); if (!key){ $("load-msg").textContent = "교사 비밀번호를 넣어 주세요."; return; }
    try { localStorage.setItem(KEY_LS, key); } catch (e) {}
    $("load-msg").textContent = "불러오는 중…";
    try {
      const r = await C.apiGet({ action: "class", key, grade: $("f-grade").value, cls: $("f-cls").value });
      ST.source = "server"; ST.roster = r.roster || []; ST.rows = r.rows || []; fillUnits(); pickUnitFromRows();
      const src = await C.sourceOf($("f-grade").value);
      pill(src === "grade" ? `중${$("f-grade").value} 워크시트 시트 연결됨` : "예전 통합 시트 연결됨", "ok"); saveFilter();
      $("load-msg").textContent = ST.roster.length ? `${$("f-grade").value}학년 ${$("f-cls").value}반 학생 ${ST.roster.length}명 · 기록 ${ST.rows.length}줄을 불러왔어요 (${fmtD(Date.now())}).`
        : `${$("f-grade").value}학년 ${$("f-cls").value}반 학생이 '학생' 시트에 없어요. 학년·반을 확인해 주세요.`;
      render();
      loadAllWs(key, +$("f-grade").value, +$("f-cls").value);
    } catch (e) { $("load-msg").textContent = e.code === "key" ? "교사 비밀번호가 맞지 않아요." : "불러오지 못했어요: " + e.message; }
  };

  /* ---------- 모든 워크시트 제출 현황 (학년 시트의 워크시트 탭들) ---------- */
  const WS_HIDE = ["중간저장", "학생", "학습기록", "탐구기록", "AI조사_기록"];
  const COLS = { cls: ["classNum", "반", "stuClass"], num: ["number", "번호", "stuNumber"], name: ["name", "이름"], score: ["score", "점수"], total: ["total", "만점"], time: ["timestamp", "제출시각", "제출 시각", "시각"] };
  let wsToken = 0;
  async function wsGet(base, params){
    const u = new URL(base); u.searchParams.set("action", "dash"); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    const r = await fetch(u.toString(), { redirect: "follow" }); const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch (e) {}
    if (!j) throw Object.assign(new Error("이 학년 시트의 Apps Script가 답안 보기 기능이 없는 예전 버전이에요"), { code: "old" });
    if (!j.ok) throw Object.assign(new Error(j.error === "key" ? "교사 비밀번호가 맞지 않아요" : j.error === "setup" ? "시트의 DASHBOARD_KEY가 아직 정해지지 않았어요" : (j.error || "요청 실패")), { code: j.error });
    return j;
  }
  async function loadAllWs(key, g, c){
    const token = ++wsToken, base = (C.CFG.apiUrls || {})[g];
    const msg = $("ws-msg");
    if (!base){ msg.textContent = `${g}학년 시트 주소가 설정되지 않았어요.`; return; }
    msg.textContent = "워크시트 목록을 불러오는 중…"; $("ws-mx").innerHTML = ""; $("ws-kpis").innerHTML = "";
    try {
      const list = (await wsGet(base, { key })).sheets.filter(s => !WS_HIDE.includes(s.name) && s.rows > 0);
      if (!list.length){ msg.textContent = `${g}학년 시트에 아직 제출된 워크시트가 없어요.`; return; }
      const out = []; let done = 0;
      const queue = list.slice();
      const worker = async () => { while (queue.length){ const s = queue.shift(); try { out.push({ name: s.name, ...(await wsGet(base, { key, sheet: s.name })) }); } catch (e) { out.push({ name: s.name, error: e.message }); } done++; if (token === wsToken) msg.textContent = `워크시트 ${list.length}개 중 ${done}개 불러오는 중…`; } };
      await Promise.all([1, 2, 3, 4, 5].map(worker));
      if (token !== wsToken) return;
      ST.ws = { g, c, sheets: out.sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true })) };
      renderAllWs();
      msg.textContent = `${g}학년 ${c}반 · 제출된 워크시트 ${out.length}개 (${fmtD(Date.now())} 기준) · 칸의 숫자는 마지막 제출의 점수, ✓는 점수 없이 제출`;
    } catch (e) { if (token === wsToken) msg.textContent = "워크시트를 불러오지 못했어요: " + e.message; }
  }
  function wsSubs(sh, cls){
    const H = sh.header || [], idx = k => COLS[k].map(n => H.indexOf(n)).find(i => i >= 0);
    const ic = idx("cls"), inn = idx("num"), inm = idx("name"), isc = idx("score"), itt = idx("total"), iti = idx("time");
    const by = {};
    (sh.rows || []).forEach(r => {
      const cl = String(r[ic] ?? "").trim(), nu = String(r[inn] ?? "").trim();
      if (!nu || (cls && cl && +cl !== +cls)) return;
      let sc = isc >= 0 ? r[isc] : "", tt = itt >= 0 ? r[itt] : "";
      const m = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(String(sc));
      if (m){ sc = +m[1]; tt = +m[2]; }
      const ts = Date.parse(r[iti]) || 0, k = +nu;
      if (!by[k] || ts >= by[k].ts) by[k] = { ts, name: inm >= 0 ? String(r[inm] || "") : "", score: sc === "" || isNaN(+sc) ? null : +sc, total: tt === "" || isNaN(+tt) ? null : +tt };
    });
    return by;
  }
  function renderAllWs(){
    const W = ST.ws; if (!W) return;
    const cols = W.sheets.map(sh => ({ name: sh.name, short: sh.name.replace(/^중\s?[123]\s*/, ""), by: sh.error ? {} : wsSubs(sh, W.c), error: sh.error }));
    const nums = new Map();
    (ST.roster || []).filter(s => !W.c || +s.cls === +W.c).forEach(s => nums.set(+s.num, s.name || ""));
    cols.forEach(col => Object.entries(col.by).forEach(([n, x]) => { if (!nums.has(+n)) nums.set(+n, x.name); }));
    const students = [...nums.entries()].sort((a, b) => a[0] - b[0]);
    const pct = x => x && x.score != null && x.total ? Math.round(x.score / x.total * 100) : null;
    const cell = x => { if (!x) return `<td class="none">·</td>`; const p = pct(x); const t = esc(fmtD(x.ts));
      return p == null ? `<td class="sc done" title="${t} 제출">✓</td>` : `<td class="sc ${p >= 80 ? "hi" : p >= 50 ? "mid" : "lo"}" title="${t} 제출 · ${x.score}/${x.total}">${x.score}/${x.total}</td>`; };
    let subs = 0, ps = [];
    const body = students.map(([n, nm]) => {
      const mine = cols.map(c => c.by[n]); const cnt = mine.filter(Boolean).length; subs += cnt;
      const pp = mine.map(pct).filter(v => v != null); ps.push(...pp);
      const avg = pp.length ? Math.round(pp.reduce((a, b) => a + b, 0) / pp.length) + "%" : "-";
      return `<tr><td class="nm">${n}번 ${esc(nm)}</td><td>${cnt}/${cols.length}</td><td>${avg}</td>${mine.map(cell).join("")}</tr>`;
    }).join("");
    const foot = cols.map(c => { const xs = students.map(([n]) => c.by[n]).filter(Boolean), pp = xs.map(pct).filter(v => v != null);
      return `<td>${xs.length}명${pp.length ? "<br>" + Math.round(pp.reduce((a, b) => a + b, 0) / pp.length) + "%" : ""}</td>`; }).join("");
    $("ws-kpis").innerHTML = `<div>워크시트<b>${cols.length}개</b></div><div>학생<b>${students.length}명</b></div><div>제출<b>${subs}건</b></div><div>평균 점수<b>${ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) + "%" : "-"}</b></div>`;
    $("ws-mx").innerHTML = `<table><thead><tr><th class="nm">학생</th><th>제출</th><th>평균</th>${cols.map(c => `<th title="${esc(c.name)}${c.error ? " · " + esc(c.error) : ""}"><span class="h">${esc(c.short)}</span></th>`).join("")}</tr></thead>
      <tbody>${body || `<tr><td class="nm" colspan="${cols.length + 3}">이 반 학생이 없어요.</td></tr>`}</tbody>
      <tfoot><tr><td class="nm">제출 학생 · 평균</td><td></td><td></td>${foot}</tr></tfoot></table>`;
  }
  $("b-demo").onclick = () => { const d = makeDemo(); ST.source = "demo"; ST.roster = d.roster; ST.rows = d.rows; $("f-grade").value = 3; $("f-cls").value = 1; fillUnits("ASTRO-PARALLAX"); pill("예시 데이터 (가상)", "demo"); $("load-msg").textContent = "가상의 3학년 1반 28명 데이터예요. 실제 학생 기록이 아니에요."; $("ws-msg").textContent = "예시 데이터에는 워크시트 제출 현황이 없어요. 구글 시트에서 불러오면 볼 수 있어요."; showTab("overview"); render(); };
  $("b-local").onclick = loadLocal;
  function loadLocal(){
    $("ws-msg").textContent = "이 기기 기록 모드에서는 워크시트 제출 현황을 볼 수 없어요. 구글 시트에서 불러오면 볼 수 있어요.";
    const rows = C.localRecords(); const g = +$("f-grade").value, c = +$("f-cls").value;
    const mine = rows.filter(r => String(r.sid).startsWith(`${g}-${c}-`));
    ST.source = "local"; ST.rows = mine; ST.roster = [...new Set(mine.map(r => r.sid))].map(sid => ({ sid, grade: g, cls: c, num: +sid.split("-")[2], name: "" }));
    fillUnits(); pickUnitFromRows(); pill("이 기기 기록 (시험 모드)", "demo");
    $("load-msg").innerHTML = mine.length ? `이 기기에 저장된 ${g}학년 ${c}반 기록 ${mine.length}줄` : `이 기기에 ${g}학년 ${c}반 기록이 없어요. 워크시트를 시험 모드로 풀어 보거나 <b>예시 데이터로 보기</b>를 눌러 보세요.`;
    render();
  }
  $("f-unit").onchange = () => { saveFilter(); ST.source && render(); };
  $("f-grade").addEventListener("change", () => { fillUnits(); saveFilter(); });

  /* ---------- 그리기 ---------- */
  function render(){
    if (!DB.UNITS[unit()]) {   // 이 학년에 등록된 단원도, 불러온 기록도 없을 때
      $("load-msg").textContent += " · 이 학년에서 볼 단원이 아직 없어요(학습 성장 기록이 연결된 워크시트를 학생이 풀면 생겨요).";
      return;
    }
    const A = ST.A = C.classAnalysis(ST.rows, ST.roster, unit());
    renderCycleBar(A); renderOverview(A); renderStudentList(A); renderCycleTab(A); renderMisc(A);
    if (ST.sel && A.students.find(s => s.sid === ST.sel)) renderStudent(ST.sel); else $("stdetail").innerHTML = `<div class="card empty">왼쪽에서 학생을 고르세요.</div>`;
  }
  function renderOverview(A){
    const k = A.kpi, pct = v => v == null ? "-" : Math.round(v * 100) + "%";
    $("kpis").innerHTML = `
      <div class="card kpi"><small>전체 학생</small><b>${k.students}명</b><span>기록 있는 학생 ${k.active}명</span></div>
      <div class="card kpi good"><small>학습 목표 평균 달성률</small><b>${pct(k.rate)}</b><span>목표별 판정 중 L3 이상 비율</span></div>
      <div class="card kpi"><small>모든 목표 숙달 학생</small><b>${k.mastered}명</b><span>${A.unit.objectives.length}개 목표 모두 L3 이상</span></div>
      <div class="card kpi bad"><small>추가 지도 필요</small><b>${k.needHelp}명</b><span>미도달 3개 이상 · 같은 오개념 반복</span></div>`;
    $("objbars").innerHTML = A.objStats.map(o => {
      const r = o.rate, col = r == null ? "var(--l0)" : r >= .75 ? "#22a06b" : r >= .5 ? "#e08a1e" : "#d9534f";
      return `<div class="objbar" title="${esc(o.obj.code)} · ${esc(DB.area(o.obj.area).name)}"><div class="lbl"><em>${o.obj.no}</em>${esc(o.obj.text)}</div><div class="val">${r == null ? "-" : Math.round(r * 100) + "%"}</div><div class="track"><i style="width:${(r || 0) * 100}%;background:${col}"></i></div></div>`;
    }).join("");
    $("alerts").innerHTML = A.alerts.length ? A.alerts.map(a => `<div class="alert"><span class="ic">${{ obj: "📉", pair: "🔀", misc: "🔁", conf: "⚠️", text: "✍️", over: "🪞", rubric: "📋" }[a.kind]}</span><div>${esc(a.text)}<div class="chips">${a.sids.slice(0, 30).map(sid => { const s = A.students.find(x => x.sid === sid); return `<button class="chip" data-sid="${sid}">${esc(stName(s))}</button>`; }).join("")}</div></div></div>`).join("") : `<div class="empty">아직 알림이 없어요.</div>`;
    $("legend").innerHTML = DB.LEVELS.map(l => `${lvBadge(l.lv)} ${esc(l.name)}`).join(" &nbsp; ");
    const objs = A.unit.objectives;
    $("heat").innerHTML = `<tr><th class="st">학생</th>${objs.map(o => `<th title="${esc(o.text)}">${o.no}<br><span class="muted" style="font-weight:600">${esc(DB.area(o.area).name)}</span></th>`).join("")}<th>숙달</th></tr>` +
      (A.students.length ? A.students.map(s => `<tr><td class="st" data-sid="${s.sid}">${esc(stName(s))}</td>${objs.map(o => { const m = s.mast[o.code]; return `<td><span class="lv l${m.level}" data-sid="${s.sid}" title="${esc(o.text)}${m.misc.length ? " · 오개념: " + m.misc.map(x => DB.MISC[x] ? DB.MISC[x].text : x).join(", ") : ""}">${m.level ? "L" + m.level : "-"}${m.misc.length ? "•" : ""}</span></td>`; }).join("")}<td class="sum">${s.ok}/${objs.length}</td></tr>`).join("") : `<tr><td colspan="${objs.length + 2}" class="empty">학생 기록이 없어요.</td></tr>`);
  }
  document.addEventListener("click", e => { const t = e.target.closest("[data-sid]"); if (t && !t.closest("#stlist")) { openStudent(t.dataset.sid); } });
  function openStudent(sid){ ST.sel = sid; showTab("student"); renderStudentList(ST.A); renderStudent(sid); window.scrollTo({ top: 0, behavior: "smooth" }); }

  function renderStudentList(A){
    $("stlist").innerHTML = A.students.map(s => `<button class="stbtn ${s.sid === ST.sel ? "on" : ""}" data-pick="${s.sid}"><span>${esc(stName(s))}</span><span class="muted" style="font-size:12px">${s.rows.length ? s.ok + "/" + A.unit.objectives.length : "기록 없음"}</span></button>`).join("") || `<div class="empty">학생이 없어요.</div>`;
    $("stlist").querySelectorAll("[data-pick]").forEach(b => b.onclick = () => { ST.sel = b.dataset.pick; renderStudentList(A); renderStudent(b.dataset.pick); });
  }

  /* 학습 순환 막대 (반 전체) */
  const ST_LBL = { done: "완료", partial: "진행 중", todo: "아직" };
  function renderCycleBar(A){
    const n = A.active.length || 0;
    $("cyclebar").innerHTML = A.cycleStats.map((x, i) => {
      const done = x.c.key === "goal" ? n : x.done, pct = n ? done / n : 0, cls = !n ? "" : pct >= .8 ? "done" : done || x.partial ? "partial" : "";
      return `${i ? '<div class="arr">→</div>' : ""}<div class="st ${cls}"><small>${i + 1}단계</small><b>${esc(x.c.name)}</b><span>${x.c.key === "goal" ? `목표 ${A.unit.objectives.length}개` : `${done}/${n}명${x.partial ? ` · 진행 중 ${x.partial}` : ""}`}</span><div class="bar"><i style="width:${pct * 100}%"></i></div></div>`;
    }).join("") + `<div class="arr">↻</div>`;
  }
  const ideasHtml = v => String(v).split(" | ").filter(Boolean).map(x => esc(x)).join("<br>• ").replace(/^/, String(v).includes(" | ") ? "• " : "");
  const rlBadge = (lv, confirmed) => `<span class="rl r${lv} ${confirmed ? "" : "sug"}" title="${confirmed ? "교사 확정" : "증거 기반 제안"}">${lv ? lv : "-"}</span>`;
  const domTag = k => `<span class="dom ${k}">${esc((DB.DOMAINS.find(d => d.key === k) || {}).name || k)}</span>`;
  /* 메타질문 · 루브릭 탭 */
  function renderCycleTab(A){
    const R = A.unit.rubric || [];
    $("rlegend").innerHTML = DB.RUBRIC_LEVELS.map(l => `${rlBadge(l.lv, true)} ${esc(l.name)}`).join(" &nbsp; ") + ` &nbsp; ${rlBadge(3, false)} 제안(확정 전)`;
    $("rheat").innerHTML = `<tr><th class="st">학생</th>${R.map(c => `<th title="${esc(c.name)}">${domTag(c.domain)}<br>${esc(c.name)}</th>`).join("")}<th>확정</th></tr>` +
      (A.students.length ? A.students.map(s => `<tr><td class="st" data-sid="${s.sid}">${esc(stName(s))}</td>${s.rub.map(x => `<td data-sid="${s.sid}" style="cursor:pointer">${rlBadge(x.show, x.confirmed)}</td>`).join("")}<td class="sum">${s.rub.filter(x => x.confirmed).length}/${R.length}</td></tr>`).join("") : "") +
      `<tr><td class="st muted">반 평균</td>${A.rubricStats.map(r => `<td class="sum">${r.avg == null ? "-" : r.avg.toFixed(1)}</td>`).join("")}<td></td></tr>`;
    const M = A.metaStats, n = A.active.length || 1;
    $("metabars").innerHTML = M.stages.map(x => `<div class="objbar"><div class="lbl">${esc(x.st.name)} <em>${esc(x.st.type)}</em></div><div class="val">${x.done}명</div><div class="track"><i style="width:${x.done / n * 100}%;background:#8b5cf6"></i></div></div>`).join("") +
      (M.nRate ? `<div class="note" style="margin-top:10px">학습 전·후 자기평가(1~4) 평균: <b>${M.rateBefore.toFixed(1)}</b> → <b>${M.rateAfter.toFixed(1)}</b> (${M.nRate}명)</div>` : "");
    const chips = list => list.length ? `<div class="chips">${list.map(s => `<button class="chip" data-sid="${s.sid}">${esc(stName(s))}</button>`).join("")}</div>` : '<div class="muted" style="font-size:12.5px">없어요</div>';
    $("calib").innerHTML = `<div class="alert"><span class="ic">⚠️</span><div><b>과대평가</b> — 잘 안다고 했지만(자기평가 3~4) 실제 숙달 평균이 L2.5 미만${chips(M.over)}</div></div>
      <div class="alert"><span class="ic">🌱</span><div><b>과소평가</b> — 잘 모른다고 했지만(자기평가 1~2) 실제로는 숙달(L3 이상)${chips(M.under)}</div></div>
      <p class="muted" style="font-size:12.5px">자기평가와 실제 성취가 크게 다르면 메타인지 점검이 필요해요. 과대평가 학생은 '스스로 설명해 보기', 과소평가 학생은 칭찬과 자신감 피드백이 효과적이에요.</p>`;
    const ch = A.active.map(s => { const st = s.meta.stages.find(x => x.stage.key === "after"); const it = st && st.items.find(i => i.q.id && i.q.type === "text" && i.value); const b = s.meta.stages.find(x => x.stage.key === "before"); const bt = b && b.items.find(i => i.q.type === "text" && i.value); return it ? { s, a: it.value, b: bt ? bt.value : "" } : null; }).filter(Boolean);
    const val = (s, id) => { const it = s.meta.stages.flatMap(x => x.items).find(i => i.q.id === id); return it && it.value ? String(it.value) : ""; };
    const qs = A.active.map(s => ({ s, q: val(s, "mb-question"), main: val(s, "mb-main"), rv: val(s, "me-revisit"), next: val(s, "me-next"), apply: val(s, "me-apply") })).filter(x => x.q || x.main || x.next);
    $("questions").innerHTML = qs.length ? `<div class="scroll"><table class="ev"><tr><th>학생</th><th>처음 만든 질문 · 탐구 질문</th><th>처음 질문 되돌아보기</th><th>다음에 탐구하고 싶은 질문 · 적용</th></tr>${qs.map(x => `<tr><td><button class="chip" data-sid="${x.s.sid}">${esc(stName(x.s))}</button></td>
      <td>${x.q ? ideasHtml(x.q) : ""}${x.main ? `<div style="margin-top:4px">🔎 <b>${esc(x.main)}</b></div>` : ""}</td><td class="soft">${x.rv ? ideasHtml(x.rv) : ""}</td><td>${x.next ? ideasHtml(x.next) : ""}${x.apply ? `<div class="muted" style="margin-top:4px">적용: ${esc(x.apply.split(" | ").join(", "))}</div>` : ""}</td></tr>`).join("")}</table></div>` : `<div class="empty">아직 학생들이 만든 질문이 없어요.</div>`;
    $("changes").innerHTML = ch.length ? `<div class="scroll"><table class="ev"><tr><th>학생</th><th>학습 전 내 생각</th><th>처음 생각과 지금 생각은 어떻게 달라졌나?</th></tr>${ch.map(x => `<tr><td><button class="chip" data-sid="${x.s.sid}">${esc(stName(x.s))}</button></td><td class="soft">${esc(x.b)}</td><td>${esc(x.a)}</td></tr>`).join("")}</table></div>` : `<div class="empty">아직 답이 없어요.</div>`;
  }

  /* 학생 한 명 — 학습 순환 순서: 목표·활동 → 메타질문 → 루브릭 → 피드백·재학습 */
  function renderStudent(sid){
    const A = ST.A, s = A.students.find(x => x.sid === sid); if (!s) return;
    const U = A.unit, steps = C.nextSteps(s.mast), cyc = s.cyc;
    const stepper = DB.CYCLE.map((c, i) => `${i ? '<div class="arr">→</div>' : ""}<div class="st ${cyc[c.key] === "todo" ? "" : cyc[c.key]}"><small>${i + 1}단계</small><b>${esc(c.name)}</b><span>${c.key === "goal" ? `목표 ${U.objectives.length}개` : ST_LBL[cyc[c.key]]}</span></div>`).join("");
    const areas = s.profile.filter(p => U.objectives.some(o => o.area === p.area.key)).map(p => {
      const lv = Math.round(p.level), col = ["var(--l0)", "var(--l1)", "var(--l2)", "var(--l3)", "var(--l4)"][lv];
      return `<div class="area-row"><span>${esc(p.area.name)}</span><span class="dots">${[1, 2, 3, 4].map(i => `<i style="background:${i <= lv ? col : "var(--l0)"}"></i>`).join("")}</span></div>`;
    }).join("");
    const pts = growthPoints(s);
    // ② 메타질문
    const rateName = v => (DB.RATE.find(r => r.v === +v) || {}).name || "-";
    const m = s.meta;
    const metaHtml = `${m.before != null || m.after != null ? `<div class="ratechg">자기평가 <b>${m.before != null ? `${m.before} · ${esc(rateName(m.before))}` : "-"}</b> → <b>${m.after != null ? `${m.after} · ${esc(rateName(m.after))}` : "-"}</b>
        ${m.after != null && s.avgLv ? `<span class="muted">· 실제 숙달 평균 L${s.avgLv.toFixed(1)}${m.after >= 3 && s.avgLv < 2.5 ? ' <b style="color:var(--bad)">과대평가</b>' : m.after <= 2 && s.avgLv >= 3 ? ' <b style="color:var(--good)">과소평가</b>' : ""}</span>` : ""}</div>` : ""}
      <div class="meta-grid" style="margin-top:8px">${m.stages.map(st => `<div class="mcard"><h4>${esc(st.stage.name)} <span class="muted" style="font-weight:600">· ${esc(st.stage.type)}</span></h4>${st.items.map(i => `<div class="q">${esc(i.q.q)}</div><div class="a">${i.value ? (i.q.type === "rate" ? esc(`${i.value} · ${rateName(i.value)}`) : ideasHtml(i.value)) : '<span class="muted">아직 답하지 않음</span>'}</div>`).join("")}</div>`).join("")}</div>`;
    // ③ 루브릭
    const rubHtml = s.rub.map(x => {
      const cur = x.confirmed ? x.level : x.suggested;
      return `<div class="rb" data-rk="${x.c.key}" data-lv="${cur || ""}">
        <div class="top">${domTag(x.c.domain)}<b>${esc(x.c.name)}</b><span class="muted" style="font-size:12px">${x.c.meta ? "메타질문 답 기반" : "목표 " + x.c.objectives.map(o => DB.OBJ[o].no).join("·")} · 증거 기반 제안 ${x.suggested ? rlBadge(x.suggested, false) : "-"}${x.self ? ` · 학생 자기평가 <b>${x.self}</b>` : ""}</span>${x.confirmed ? `<span class="pill ok" style="margin-left:auto">확정 ${x.level} · ${fmtD(x.ts)}</span>` : '<span class="pill" style="margin-left:auto">확정 전</span>'}</div>
        <div class="lvls">${DB.RUBRIC_LEVELS.map(l => `<button type="button" data-rv="${l.lv}" class="${l.lv === cur ? "on" : ""} ${l.lv === x.suggested ? "sug" : ""}">${l.lv} ${esc(l.name)}</button>`).join("")}</div>
        <div class="desc" data-desc>${cur ? `<b>${cur} ${esc(DB.RUBRIC_LEVELS.find(l => l.lv === cur).name)}</b> — ${esc(x.c.desc[cur])}` : "수준을 골라 주세요."}</div>
        <input type="text" data-rm placeholder="이 영역 피드백 (학생 화면에 보여요)" value="${esc(x.memo)}" style="width:100%;margin-top:6px">
      </div>`;
    }).join("");
    // ④ 피드백·재학습
    const pathTxt = { basic: ["기초 보충 경로", "개념이 아직 부족한 목표부터 차근차근"], core: ["표준 경로", "약한 목표를 보완하고 확인 문제로 숙달 확인"], deep: ["심화 탐구 경로", "이미 숙달 — 실제 자료와 새로운 상황으로"] }[steps.path];
    const lowRub = s.rub.filter(x => x.show && x.show <= 2).map(x => `📋 ${x.c.name}: '${DB.RUBRIC_LEVELS.find(l => l.lv === x.show + 1).name}' 단계로 가려면 — ${x.c.desc[x.show + 1]}`);
    const recs = lowRub.concat(steps.path === "deep" ? steps.strong.slice(0, 3).map(m => m.obj.deep) : steps.weak.slice(0, 3).map(m => m.obj.basic)).concat(steps.due.slice(0, 2).map(m => `🔁 복습: ${m.obj.text}`));
    // 목표별 증거 (기존)
    const objRows = U.objectives.map(o => {
      const mm = s.mast[o.code];
      const misc = mm.misc.map(x => `<div class="muted" style="font-size:12px">⚠️ ${esc(DB.MISC[x] ? DB.MISC[x].text : x)}</div>`).join("");
      const texts = mm.texts.map(t => `<div class="note" style="margin-top:4px">✍️ ${esc((DB.item(t.activity, t.item) || {}).label || t.item)}<br>${esc(t.answer)}</div>`).join("");
      const ev = mm.evidence.filter(r => r.kind === "core" || r.kind === "transfer" || r.kind === "diag").map(r => { const it = DB.item(r.activity, r.item);
        return `<div style="font-size:12px">${r.correct ? "✅" : "❌"} ${esc(it ? it.label : r.item)} ${r.kind === "transfer" ? '<span class="pill" style="padding:1px 6px">전이</span>' : r.kind === "diag" ? '<span class="pill" style="padding:1px 6px">학습 전</span>' : /-re$/.test(r.session) ? '<span class="pill ok" style="padding:1px 6px">재학습</span>' : ""} · 시도 ${r.attempts}번${r.confidence ? " · 확신 " + esc(DB.CONFIDENCE.find(c => c.v === r.confidence).name) : ""}${r.answer ? ` · <span class="muted">답: ${esc(r.answer)}</span>` : ""}</div>`; }).join("");
      const teach = mm.hist.filter(h => h.by === "teacher").map(h => `<div style="font-size:12px">👩‍🏫 교사 판정 L${h.level} ${h.note ? "· " + esc(h.note) : ""} <span class="muted">${fmtD(h.ts)}</span></div>`).join("");
      return `<tr><td><b>${o.no}.</b> ${esc(o.text)}<div class="muted" style="font-size:11.5px">${esc(o.code)} · ${esc(DB.area(o.area).name)}${mm.due ? " · 🔁 복습할 때" : ""}</div>${misc}</td>
        <td>${lvBadge(mm.level)}${mm.pendingText ? '<div class="pill" style="margin-top:4px">판정 대기</div>' : ""}</td>
        <td>${ev || '<span class="muted">-</span>'}${teach}${texts}
          <div class="bar-row" style="margin-top:6px"><select data-ov="${o.code}"><option value="">교사 판정…</option>${DB.LEVELS.slice(1).map(l => `<option value="${l.lv}">${l.short} ${esc(l.name)}</option>`).join("")}</select><input type="text" placeholder="학생에게 남길 말 (학생 화면에 보여요)" data-ovm="${o.code}" style="flex:1;min-width:150px"><button class="btn small" data-ovs="${o.code}">저장</button></div></td></tr>`;
    }).join("");
    $("stdetail").innerHTML = `
      <div class="card"><div class="bar-row"><h2 style="margin:0">${esc(s.grade || sid.split("-")[0])}학년 ${esc(s.cls || sid.split("-")[1])}반 ${esc(stName(s))}</h2><span class="muted">${esc(U.title)} · 마지막 기록 ${fmtD(s.lastTs) || "없음"}</span><span class="grow"></span><span class="pill">숙달 ${s.ok}/${U.objectives.length}</span></div>
        <div class="cycle" style="margin-top:10px">${stepper}<div class="arr">↻</div></div></div>
      <h3 style="margin:16px 2px 6px">① 학습 목표 · 학습 활동 결과</h3>
      <div class="grid g2e"><div class="card"><h2>영역별 학습 수준</h2>${areas}</div><div class="card"><h2>최근 학습 변화 <small>회차별 평균 숙달 수준</small></h2>${growthSvg(pts)}</div></div>
      <h3 style="margin:16px 2px 6px">② 메타질문 — 생각의 변화</h3>
      <div class="card">${m.any || m.before != null ? metaHtml : '<div class="empty">아직 메타질문 답이 없어요.</div>'}</div>
      <h3 style="margin:16px 2px 6px">③ 루브릭 평가 <small class="muted" style="font-weight:600;font-size:12.5px">점선 = 증거로 계산한 제안 · 고르고 저장하면 확정돼요</small></h3>
      <div class="card">${U.rubricFocus ? `<div class="note" style="margin-bottom:6px">🎯 이 주제의 평가 초점: ${esc(U.rubricFocus)}</div>` : ""}${rubHtml}<div class="bar-row" style="margin-top:6px"><button class="btn primary" id="b-rub">루브릭 평가 저장</button><span class="muted" id="rub-msg" style="font-size:12.5px"></span></div></div>
      <h3 style="margin:16px 2px 6px">④ 피드백 · 재학습</h3>
      <div class="path ${steps.path}"><h3>🧭 추천: ${pathTxt[0]} <span class="muted" style="font-weight:600">— ${pathTxt[1]}</span></h3>${recs.length ? `<ul>${recs.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : '<span class="muted">추천할 활동이 아직 없어요.</span>'}
        <div class="muted" style="font-size:12.5px;margin-top:6px">${cyc.relearn ? "✅ 피드백 뒤에 다시 학습한 기록이 있어요." : cyc.lastFb ? "피드백을 받았어요. 재학습 기록을 기다리는 중이에요." : "루브릭 피드백이나 교사 판정 메모를 남기면 학생 화면에 보여요."}</div></div>
      <details class="more" style="margin-top:12px"><summary>학습 목표별 증거 · 목표별 교사 판정 자세히</summary>
        <div class="card" style="margin-top:6px"><div class="scroll"><table class="ev"><tr><th style="width:34%">학습 목표</th><th>수준</th><th>증거 · 교사 판정</th></tr>${objRows}</table></div></div></details>`;
    $("stdetail").querySelectorAll("[data-ovs]").forEach(b => b.onclick = () => saveOverride(sid, b.dataset.ovs));
    $("stdetail").querySelectorAll(".rb").forEach(box => box.querySelectorAll("[data-rv]").forEach(b => b.onclick = () => {
      const lv = +b.dataset.rv, c = U.rubric.find(x => x.key === box.dataset.rk); box.dataset.lv = lv;
      box.querySelectorAll("[data-rv]").forEach(x => x.classList.toggle("on", x === b));
      box.querySelector("[data-desc]").innerHTML = `<b>${lv} ${esc(DB.RUBRIC_LEVELS.find(l => l.lv === lv).name)}</b> — ${esc(c.desc[lv])}`;
    }));
    $("b-rub").onclick = () => saveRubric(sid);
  }
  async function saveRubric(sid){
    const ts = Date.now(), rows = [];
    document.querySelectorAll("#stdetail .rb").forEach(box => {
      const lv = +box.dataset.lv; if (!lv) return; const c = ST.A.unit.rubric.find(x => x.key === box.dataset.rk);
      rows.push({ ts, sid, unit: unit(), activity: "rubric", session: "rubric-" + ts, item: "rubric:" + c.key, objectives: c.objectives.join(","), kind: "rubric", correct: lv >= 3, attempts: 0, level: lv, confidence: 0, misconceptions: "", answer: box.querySelector("[data-rm]").value.trim(), aided: false });
    });
    if (!rows.length){ $("rub-msg").textContent = "평가할 수준을 골라 주세요."; return; }
    $("rub-msg").textContent = "저장하는 중…";
    try {
      if (ST.source === "server") await C.apiPost({ action: "teacher", key: $("f-key").value.trim(), rows });
      else if (ST.source === "local") C.saveLocal(rows);
      ST.rows.push(...rows); render(); renderStudent(sid); $("rub-msg").textContent = `✅ ${rows.length}개 영역을 확정했어요.`;
    } catch (e) { $("rub-msg").textContent = "저장하지 못했어요: " + e.message; }
  }
  function growthPoints(s){
    const m = new Map();
    for (const st of Object.values(s.mast)) for (const h of st.hist){ const k = h.by === "teacher" ? "t" + h.ts : h.session; const o = m.get(k) || { ts: h.ts, lv: [], by: h.by }; o.lv.push(h.level); o.ts = Math.max(o.ts, h.ts); m.set(k, o); }
    return [...m.values()].sort((a, b) => a.ts - b.ts).map(o => ({ ts: o.ts, v: o.lv.reduce((x, y) => x + y, 0) / o.lv.length, by: o.by }));
  }
  function growthSvg(pts){
    if (!pts.length) return `<div class="empty">아직 기록이 없어요.</div>`;
    const W = 460, H = 190, x0 = 34, y0 = 14, pad = 44, w = W - x0 - 14 - pad * 2, h = H - y0 - 34;
    const X = i => x0 + pad + (pts.length === 1 ? w / 2 : i / (pts.length - 1) * w), Y = v => y0 + h - (v / 4) * h;
    const name = p => p.by === "teacher" ? "교사 판정" : ((Object.values(DB.UNITS).flatMap(U => Object.entries(U.activities)).find(([k]) => k === p.by) || [0, { title: p.by }])[1].title);
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%" role="img" aria-label="회차별 평균 숙달 수준">
      ${[1, 2, 3, 4].map(v => `<line x1="${x0}" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${x0 - 8}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="var(--mute)">L${v}</text>`).join("")}
      <polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="${pts.map((p, i) => X(i) + "," + Y(p.v)).join(" ")}"/>
      ${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="4.5" fill="var(--accent)"><title>${esc(name(p))} ${fmtD(p.ts)}: 평균 L${p.v.toFixed(1)}</title></circle><text x="${X(i)}" y="${H - 14}" font-size="10.5" text-anchor="middle" fill="var(--soft)">${esc(name(p)).slice(0, 9)}</text><text x="${X(i)}" y="${H - 2}" font-size="10" text-anchor="middle" fill="var(--mute)">${new Date(p.ts).getMonth() + 1}/${new Date(p.ts).getDate()}</text>`).join("")}
    </svg>`;
  }
  async function saveOverride(sid, obj){
    const lv = +document.querySelector(`[data-ov="${obj}"]`).value; if (!lv){ alert("판정 수준을 골라 주세요."); return; }
    const memo = document.querySelector(`[data-ovm="${obj}"]`).value.trim(), ts = Date.now();
    const row = { ts, sid, unit: unit(), activity: "teacher", session: "teacher-" + ts, item: "teacher:" + obj, objectives: obj, kind: "teacher", correct: lv >= 3, attempts: 0, level: lv, confidence: 0, misconceptions: "", answer: memo, aided: false };
    try {
      if (ST.source === "server") await C.apiPost({ action: "teacher", key: $("f-key").value.trim(), rows: [row] });
      else if (ST.source === "local") C.saveLocal([row]);
      ST.rows.push(row); render(); renderStudent(sid);
    } catch (e) { alert("저장하지 못했어요: " + e.message); }
  }

  /* 오개념 · 확신도 */
  function renderMisc(A){
    const max = Math.max(1, ...A.miscStats.map(x => x.students.length));
    $("miscbars").innerHTML = A.miscStats.length ? A.miscStats.map(x => `<div class="objbar"><div class="lbl" title="${esc(x.m.text)}">${esc(x.m.text)}</div><div class="val">${x.students.length}명</div><div class="track"><i style="width:${x.students.length / max * 100}%;background:#8b5cf6"></i></div></div>
      <div class="muted" style="font-size:12px;margin:-2px 0 4px">관련 목표: ${esc(DB.OBJ[x.m.obj].text)}${x.repeat.length ? ` · <b style="color:var(--bad)">반복 ${x.repeat.length}명</b>` : ""} · 처방: ${esc(x.m.fix)}</div>
      <div class="chips" style="margin-bottom:10px">${x.students.map(s => `<button class="chip" data-sid="${s.sid}">${esc(stName(s))}</button>`).join("")}</div>`).join("") : `<div class="empty">발견된 오개념이 없어요.</div>`;
    const q = A.quad, tot = q.hc + q.lc + q.hw + q.lw || 1, p = v => Math.round(v / tot * 100) + "%";
    $("quad").innerHTML = `<div class="quad"><div></div><div class="h">정답</div><div class="h">오답</div>
      <div class="h">높은 확신</div><div class="c"><b>${q.hc}</b>${p(q.hc)} · 안정적인 이해 가능성</div><div class="c alarm"><b>${q.hw}</b>${p(q.hw)} · 강한 오개념 가능성 — 반드시 확인</div>
      <div class="h">낮은 확신</div><div class="c"><b>${q.lc}</b>${p(q.lc)} · 불안정한 이해, 추가 확인</div><div class="c"><b>${q.lw}</b>${p(q.lw)} · 개념 부족 또는 추측</div></div>
      <p class="muted" style="font-size:12.5px">정답률만 보면 놓치기 쉬운 '오답 + 높은 확신'을 따로 모아 아래에 보여 줘요.</p>`;
    const list = A.active.flatMap(s => s.confWrong.map(r => ({ s, r }))).sort((a, b) => b.r.ts - a.r.ts);
    $("confwrong").innerHTML = list.length ? `<div class="scroll"><table class="ev"><tr><th>학생</th><th>문항</th><th>학생 답</th><th>확신도</th><th>드러난 오개념</th></tr>${list.slice(0, 80).map(({ s, r }) => { const it = DB.item(r.activity, r.item); return `<tr><td><button class="chip" data-sid="${s.sid}">${esc(stName(s))}</button></td><td>${esc(it ? it.label : r.item)}</td><td>${esc(r.answer)}</td><td>${esc((DB.CONFIDENCE.find(c => c.v === r.confidence) || {}).name || "")}</td><td>${r.misconceptions.map(m => esc(DB.MISC[m] ? DB.MISC[m].text : m)).join("<br>")}</td></tr>`; }).join("")}</table></div>` : `<div class="empty">없어요.</div>`;
  }

  /* CSV */
  $("b-csv").onclick = () => {
    const A = ST.A; if (!A) return alert("먼저 데이터를 불러오세요.");
    const head = ["학년", "반", "번호", "이름", ...A.unit.objectives.map(o => `${o.no}.${o.text}`), "숙달 수", "오개념"];
    const lines = [head].concat(A.students.map(s => { const [g, c, n] = s.sid.split("-"); return [g, c, +n, s.name || "", ...A.unit.objectives.map(o => s.mast[o.code].level ? "L" + s.mast[o.code].level : ""), s.ok, Object.keys(s.miscCount).map(m => DB.MISC[m] ? DB.MISC[m].text : m).join(" / ")]; }));
    const csv = "﻿" + lines.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `학습성장_${$("f-grade").value}-${$("f-cls").value}_${A.unit.code}.csv`; a.click();
  };

  /* 설정 */
  fetch("code.gs").then(r => r.text()).then(t => { $("gs").textContent = t; }).catch(() => { $("gs").textContent = "code.gs 를 불러오지 못했어요. 저장소의 lms/code.gs 파일을 여세요."; });
  $("b-copy").onclick = async () => { try { await navigator.clipboard.writeText($("gs").textContent); $("b-copy").textContent = "복사됨!"; } catch (e) { alert("복사하지 못했어요. 직접 선택해서 복사해 주세요."); } };
  /* 학년별 시트 연결 상태 */
  async function pingOne(u){
    try {
      const t = await (await fetch(u + (u.includes("?") ? "&" : "?") + "action=ping")).text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      if (j && j.app === "science-lms") return j.ready === false ? "⚠️ 모듈은 있지만 lmsSetup(또는 lmsImport)을 아직 실행하지 않았어요" : "✅ 연결됨 (학습 관리 모듈 " + (j.version || "") + ")";
      return "↪ 학습 관리 모듈이 아직 없어요 — 예전 통합 시트를 대신 써요";
    } catch (e) { return "❌ 연결하지 못했어요(배포 액세스가 '모든 사용자'인지 확인)"; }
  }
  $("b-ping").onclick = async () => {
    const urls = C.CFG.apiUrls || {}, extra = $("ping-url").value.trim();
    $("ping-msg").innerHTML = "확인 중…";
    const lines = [];
    for (const g of [1, 2, 3]) if (urls[g]) lines.push(`<b>중${g} 워크시트 시트</b> · ${esc(await pingOne(urls[g]))}`);
    if (C.CFG.apiUrl) lines.push(`<b>예전 통합 시트</b> · ${esc(await pingOne(C.CFG.apiUrl))}`);
    if (extra) lines.push(`<b>입력한 주소</b> · ${esc(await pingOne(extra))}`);
    $("ping-msg").innerHTML = lines.join("<br>") || "설정된 주소가 없어요.";
  };
  $("b-codes").onclick = async () => {
    if (C.demo()){ $("codes").innerHTML = `<div class="note">서버가 연결된 뒤에 쓸 수 있어요. (개인코드는 구글 시트 '학생' 시트에 있어요)</div>`; return; }
    try {
      const r = await C.apiGet({ action: "codes", key: $("f-key").value.trim(), grade: $("f-grade").value, cls: $("f-cls").value });
      const w = window.open("", "_blank");
      w.document.write(`<meta charset="utf-8"><title>개인코드 쪽지</title><style>body{font-family:sans-serif}.s{display:inline-block;width:31%;margin:1%;border:1px dashed #999;padding:10px;box-sizing:border-box}.s b{font-size:22px;letter-spacing:3px}</style>` +
        r.roster.map(s => `<div class="s">${s.grade}학년 ${s.cls}반 ${s.num}번 ${esc(s.name)}<br>개인코드 <b>${esc(s.code)}</b><br><small>과학 워크시트 위 '내 학습 기록 연결'에 입력하세요</small></div>`).join("") + `<script>print()<\/script>`);
    } catch (e) { $("codes").textContent = "불러오지 못했어요: " + e.message; }
  };

  /* ---------- 예시 데이터 (가상) ---------- */
  function makeDemo(){
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const names = ["김서연", "이도윤", "박하은", "최지호", "정민준", "강서아", "조예준", "윤지유", "장시우", "임수아", "한주원", "오하린", "서건우", "신채원", "권도현", "황지아", "안선우", "송다은", "전유준", "홍예린", "유시윤", "고은우", "문서진", "양지안", "손태윤", "배나윤", "백승민", "허소율"];
    const roster = names.map((name, i) => ({ sid: C.sidOf(3, 1, i + 1), grade: 3, cls: 1, num: i + 1, name }));
    const act = "parallax-ws", items = DB.UNITS["ASTRO-PARALLAX"].activities[act].items;
    const diff = { "exp-data": 1.2, concept1: 1.0, concept2: .3, xy: .8, q1: -.2, q2: -.6, "probe-move": .4, "draw-angle": -.1, limit: .2, "t-calc": -.8, "t-stereo": -.5 };
    const miscOf = { concept1: ["M-PLX-REVERSE"], concept2: ["M-PLX-INTERVAL", "M-PLX-REVERSE"], xy: ["M-PLX-REVERSE"], q1: ["M-PLX-HALF", "M-PLX-INTERVAL", "M-PLX-REVERSE"], q2: ["M-PLX-FORMULA"], "probe-move": ["M-PLX-STARMOVE", "M-PLX-VIEWPOINT"], "draw-angle": ["M-PLX-HALF"], limit: ["M-PLX-REVERSE"], "t-calc": ["M-PLX-FORMULA"], "t-stereo": ["M-PLX-REVERSE"] };
    const rows = [], now = Date.now(), sig = x => 1 / (1 + Math.exp(-x));
    roster.forEach((st, si) => {
      if (si === 27) return;                       // 한 명은 아직 기록 없음
      const ab = (R() + R() + R() - 1.5) * 2 + .9, rev = R() < .2;   // rev: 거리-시차를 반대로 아는 학생
      const sessions = R() < .45 ? 2 : 1;
      for (let k = 0; k < sessions; k++){
        const t0 = now - (sessions - k) * 4 * C.DAY - R() * C.DAY, session = `${act}-demo${si}-${k}`, gain = k * .9;
        for (const [id, it] of Object.entries(items)){
          if (id.startsWith("re-")) continue;                       // 재도전 문항은 아래 재학습 회차에서
          if (it.kind === "diag"){                                  // 사전 진단: 배우기 전이라 정답률 낮게
            if (k > 0) continue;
            const ok = R() < sig(ab - 1);
            rows.push({ ts: t0 - 6e5, sid: st.sid, unit: "ASTRO-PARALLAX", activity: act, session, item: id, objectives: it.objectives.join(","), kind: "diag", correct: ok, attempts: 1, level: ok ? 3 : 1, confidence: 0, misconceptions: ok ? "" : (id === "diag-near" ? "M-PLX-REVERSE" : "M-PLX-VIEWPOINT"), answer: ok ? "정답" : "오답", aided: false });
            continue;
          }
          if (it.kind === "text"){
            if (k === 0 && R() < .8) rows.push({ ts: t0 + 3e5, sid: st.sid, unit: "ASTRO-PARALLAX", activity: act, session, item: id, objectives: it.objectives.join(","), kind: "text", correct: false, attempts: 1, level: 0, confidence: 0, misconceptions: "", answer: id === "ex2AltMethod" ? "한쪽 눈으로 두 위치에서 번갈아 보며 빨대 끝이 가리키는 눈금을 비교한다." : "팔을 굽히면 물체가 눈에 가까워져서 두 눈으로 본 방향 차이가 커지기 때문이다.", aided: false });
            continue;
          }
          let p = sig(ab + gain + (diff[id] != null ? diff[id] : .3)); const relRev = rev && k === 0 && ["concept1", "xy", "t-stereo", "limit", "concept2"].includes(id);
          if (relRev) p *= .25;
          const first = R() < p, fin = first || R() < .6;
          const conf = first ? (R() < .75 ? 4 : 3) : (relRev && R() < .7 ? (R() < .5 ? 4 : 3) : 1 + (R() * 3 | 0));
          const mo = miscOf[id] || (id === "cer-claim" ? ["M-PLX-REVERSE"] : []);
          const ms = !fin ? [relRev ? "M-PLX-REVERSE" : mo[(R() * mo.length) | 0]].filter(Boolean) : (!first && mo.length && R() < .5 ? [mo[0]] : []);
          const lvl = first ? (it.kind === "transfer" ? 4 : 3) : fin ? (it.kind === "transfer" ? 3 : 2) : 1;
          rows.push({ ts: t0 + R() * 2e5, sid: st.sid, unit: "ASTRO-PARALLAX", activity: act, session, item: id, objectives: it.objectives.join(","), kind: it.kind, correct: fin, attempts: first ? 1 : 2 + (R() * 2 | 0), level: lvl, confidence: conf, misconceptions: (ms || []).join(","), answer: fin ? "정답" : ({ q2: "2", "t-calc": "0.1", concept1: "작아지고 / 커진다", "probe-move": "별이 실제로 움직여서" }[id] || "오답"), aided: false });
        }
      }
      // 재학습 (가상): 약한 목표 두 개를 비슷한 새 문제로 다시 도전
      if (R() < .5){
        const re = Object.entries(items).filter(([id]) => id.startsWith("re-")).sort(() => R() - .5).slice(0, 2), ts = now - 3 * C.DAY;
        for (const [id, it] of re){ const ok = R() < sig(ab + 1.3);
          rows.push({ ts, sid: st.sid, unit: "ASTRO-PARALLAX", activity: act, session: `${act}-demo${si}-0-re`, item: id, objectives: it.objectives.join(","), kind: "core", correct: ok, attempts: ok ? 1 : 2, level: ok ? 3 : 2, confidence: 3, misconceptions: "", answer: ok ? "정답" : "오답", aided: false }); }
      }
      // 메타질문 (가상)
      if (R() < .85){
        const t1 = now - 4 * C.DAY - 4e5, sess = `${act}-demo${si}-0`, mk = (id, level, answer, t) => rows.push({ ts: t, sid: st.sid, unit: "ASTRO-PARALLAX", activity: act, session: sess, item: "meta:" + id, objectives: "", kind: "meta", correct: false, attempts: 1, level, confidence: 0, misconceptions: "", answer, aided: false });
        const rb = 1 + (R() * 2 | 0), skill = sig(ab), ra = Math.max(1, Math.min(4, Math.round(rb + skill * 2 + (R() - .3))));
        mk("mb-question", 2, ["왜 별의 위치가 바뀌었을까? | 별도 움직일까?", "별까지 거리는 어떻게 잴까? | 6개월 동안 무엇이 변했을까?", "민준이와 서연이 중 누가 맞을까? | 다른 별들은 왜 그대로일까? | 별 A가 더 가까운 걸까?"][(R() * 3) | 0], t1);
        mk("mb-main", 0, ["별까지의 거리는 어떻게 잴 수 있을까?", "왜 별 A만 위치가 바뀌어 보일까?", "움직인 것은 별일까 지구일까?"][(R() * 3) | 0], t1);
        mk("mb-rate", rb, DB.RATE[rb - 1].name, t1);
        mk("mb-prior", 0, ["망원경으로 보면 알 수 있을 것 같다.", "빛이 오는 시간을 재면 될 것 같다.", "모르겠다. 별이 너무 멀다.", "별의 밝기로 알 수 있지 않을까?"][(R() * 4) | 0], t1);
        if (R() < .75) mk("md-strategy", 0, ["빨대와 눈 사이 거리를 다시 재 보고, 같은 사람이 여러 번 측정해 평균을 내겠다.", "예상과 같았다. 그래도 관측 지점 사이 거리를 바꿔서 한 번 더 확인하고 싶다."][(R() * 2) | 0], t1 + 3e5);
        if (R() < .8) mk("md-why", 0, ["팔을 굽히면 물체가 가까워져서 두 눈이 보는 방향 차이가 커졌다. 번호 차이가 근거다.", "번호 차이가 더 컸기 때문인데 근거가 충분한지는 잘 모르겠다."][(R() * 2) | 0], t1 + 2e5);
        if (R() < .75){ mk("ma-rate", ra, DB.RATE[ra - 1].name, t1 + 5e5);
          mk("ma-change", 0, ["처음엔 망원경으로 본다고 생각했는데, 지구가 공전하며 보는 위치가 바뀌는 시차로 거리를 잰다는 걸 알았다.", "시차가 클수록 멀다고 생각했는데 반대였다. 가까울수록 시차가 크다.", "별이 움직여서 위치가 바뀌는 줄 알았는데 지구가 움직인 것이었다."][(R() * 3) | 0], t1 + 5e5);
          if (R() < .7) mk("ma-check", 0, "가까운 물체일수록 두 곳에서 본 방향 차이(시차)가 크고, 먼 별은 시차가 작다.", t1 + 5e5); }
        if (R() < .55){ mk("me-apply", 2, ["우리 두 눈 | 자동차 카메라", "드론 센서 | 3D 영화", "측량 | 로봇 눈 | VR"][(R() * 3) | 0], t1 + 6e5);
          mk("me-next", 2, ["더 먼 별은 어떻게 재지? | 은하까지 거리는?", "가이아 망원경은 얼마나 정확할까? | 별이 진짜 움직이기도 할까?", "빛의 속도로 거리를 잴 수는 없을까?"][(R() * 3) | 0], t1 + 6e5);
          mk("me-revisit", 0, "별까지 거리는 어떻게 잴까? → 해결됐다 | 별도 움직일까? → 아직 궁금", t1 + 6e5);
          mk("me-value", 0, ["직접 가지 않고도 우주의 크기를 알 수 있다는 게 놀랍다. 생각하는 힘이 중요하다.", "우리 은하의 지도를 만들 수 있게 되었다."][(R() * 2) | 0], t1 + 6e5);
          mk("me-self", 0, ["질문을 많이 만든 건 잘했다. 다음엔 실험 결과를 더 꼼꼼히 기록하겠다.", "처음엔 반대로 알고 있었는데 실험으로 고쳤다. 다음엔 근거를 먼저 찾겠다."][(R() * 2) | 0], t1 + 6e5); }
      }
      if (R() < .4){ const ts = now - C.DAY / 2, sess = "rubric-" + si;
        for (const c of DB.UNITS["ASTRO-PARALLAX"].rubric){ const lv = Math.max(1, Math.min(4, Math.round(2.4 + ab * .8 + (R() - .5)))); rows.push({ ts, sid: st.sid, unit: "ASTRO-PARALLAX", activity: "rubric", session: sess, item: "rubric:" + c.key, objectives: c.objectives.join(","), kind: "rubric", correct: lv >= 3, attempts: 0, level: lv, confidence: 0, misconceptions: "", answer: lv <= 2 ? "다음 단계 기준을 보고 다시 도전해 보자!" : "", aided: false }); } }
      if (R() < .35){ const ts = now - C.DAY; rows.push({ ts, sid: st.sid, unit: "ASTRO-PARALLAX", activity: "teacher", session: "teacher-" + ts, item: "teacher:ASTRO-PARALLAX-08", objectives: "ASTRO-PARALLAX-08", kind: "teacher", correct: true, attempts: 0, level: 3, confidence: 0, misconceptions: "", answer: "다른 방법 설계가 타당함", aided: false }); }
    });
    return { roster, rows };
  }
  if (DEMO_ONLY){ $("b-demo").click(); $("load-msg").textContent = "가상의 3학년 1반 28명으로 만든 예시 화면이에요. 실제 학생 기록이 아니에요. 평가·판정을 눌러 봐도 저장되지 않아요."; }
  window.__lmsTeacher = { ST, render, makeDemo };
})();
