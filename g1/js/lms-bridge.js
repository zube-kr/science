// 1학년 워크시트(ws-kit) ↔ 학습성장관리(LMS) 연결
//
// 워크시트에서 쓰는 법:
//   <body data-submit="full" data-lms-unit="G1-SOL-BODIES" data-lms-activity="g1-7-taeyanggye">
//   … ws-kit.js 다음에
//   <script src="../../../lms/config.js"></script><script src="../../../lms/objectives.js"></script>
//   <script src="../../../lms/lms-core.js"></script><script src="../../../lms/lms-client.js"></script>
//   <script src="../../js/lms-bridge.js"></script>
//
// 문항(data-key) → 학습 목표·오개념 연결표는 lms/objectives.js 의 단원 activities[…].items 에 있어요.
// 하는 일 (학습 순환: 목표 → 활동 → 메타질문 → 루브릭(교사) → 피드백·재학습)
//   ① 맨 위에 '내 학습 기록 연결'(학년·반·번호 + 개인코드) — 연결해야 제출할 수 있어요
//   ② 학습 전 메타질문(질문 만들기·사전 생각) → 활동 중 메타질문 → 제출 직전 '돌아보기'
//   ③ 카드의 [확인하기] 전에 확신도를 고르고, 처음 시도의 정오·오개념을 기록
//   ④ 제출하면 학습 목표별 수준·오개념 피드백, 약한 목표만 다시 푸는 재학습, '나의 다음 질문'
(function () {
  "use strict";
  var qs = new URLSearchParams(location.search);
  if (qs.get("part") || qs.get("embed")) return;                 // 구간 보기·끼워 넣기 화면에서는 연결하지 않음
  var unitCode = document.body.dataset.lmsUnit, actCode = document.body.dataset.lmsActivity;
  if (!unitCode || !window.LMS || !window.WS || !window.LMS_DB) return;
  var DB = window.LMS_DB, U = DB.UNITS[unitCode], A = U && U.activities[actCode];
  if (!A) { console.warn("lms-bridge: 단원/활동을 찾지 못했어요", unitCode, actCode); return; }
  var ITEMS = A.items, S = LMS.state;

  var css = [
    ".lms-fb{border:2px solid #c7d2fe;background:linear-gradient(180deg,#f5f7ff,#fff);}",
    ".lms-fb h3{margin:4px 0 8px;font-size:17px}",
    ".lms-fb .st{font-size:13px;color:var(--ink-soft,#5b6787);margin-bottom:10px}",
    ".lms-ob{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px dashed #dde3f5}",
    ".lms-ob:last-child{border-bottom:0}",
    ".lms-lv{flex:none;min-width:58px;text-align:center;font-weight:800;font-size:12.5px;border-radius:999px;padding:3px 8px;background:#eef0f6;color:#6b7280}",
    ".lms-lv.l1{background:#fde8e6;color:#b42318}.lms-lv.l2{background:#fff3d6;color:#8a5a00}.lms-lv.l3{background:#e3f5ec;color:#16794a}.lms-lv.l4{background:#e7e3ff;color:#4c35c8}",
    ".lms-ob .t{font-weight:700;font-size:14px;line-height:1.5}",
    ".lms-ob .nx{font-size:13px;color:#4b5563;margin-top:3px;line-height:1.55}",
    ".lms-mc{background:#fff6f4;border:1px solid #f6c9c1;border-radius:12px;padding:9px 12px;margin:8px 0;font-size:13.5px;line-height:1.6}",
    ".lms-rl{border:1.5px solid #e2e6f3;border-radius:14px;padding:12px 14px;margin:10px 0;background:#fff}",
    ".lms-rl .q{font-weight:700;font-size:14.5px;margin-bottom:8px;line-height:1.55}",
    ".lms-rl .op{display:flex;flex-direction:column;gap:6px}",
    ".lms-rl .op button{text-align:left;border:1.5px solid #d4d8e8;background:#fff;border-radius:10px;padding:8px 11px;font:inherit;font-size:14px;cursor:pointer;color:inherit}",
    ".lms-rl .op button.picked{border-color:#4f46e5;background:#eef0ff;font-weight:700}",
    ".lms-rl .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px}",
    ".lms-rl .res{font-size:13.5px;font-weight:700}.lms-rl .res.ok{color:#16794a}.lms-rl .res.bad{color:#b42318}",
    ".lms-tip{display:block;margin-top:6px;color:#7c3aed !important}",
    ".ws-student input[readonly]{background:#f3f5fb;color:#334155}",
    ".lms-need{outline:3px solid #f59e0b;outline-offset:3px;border-radius:16px;transition:outline-color .3s}",
    "@media (prefers-color-scheme:dark){.lms-fb{background:#161b2e;border-color:#34406b}.lms-ob{border-color:#2b3355}.lms-ob .nx{color:#c3c9de}.lms-mc{background:#2a1c1f;border-color:#6b3a33}.lms-rl{background:#121628;border-color:#2b3355}.lms-rl .op button{background:#0f1324;border-color:#34406b}.lms-rl .op button.picked{background:#262a5a}.ws-student input[readonly]{background:#1b2135;color:#dfe5f7}}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var el = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  var graded = function (key) { var c = ITEMS[key]; return c && c.kind !== "text" && !/^re-/.test(key); };

  /* ---------- 오개념 찾기 ---------- */
  function miscOf(cfg, v) {
    if (!cfg.misc) return [];
    if (typeof cfg.misc === "string") return [cfg.misc];
    var out = [], norm = WS.norm;
    String(v).split(",").forEach(function (one) {
      var hit = cfg.misc[one];
      if (!hit) Object.keys(cfg.misc).some(function (k) { if (norm(k) === norm(one)) { hit = cfg.misc[k]; return true; } return false; });
      if (hit && out.indexOf(hit) < 0) out.push(hit);
    });
    if (!out.length && cfg.misc["*"]) out.push(cfg.misc["*"]);
    return out;
  }

  /* ---------- 순서 맞추기는 학생이 한 번이라도 움직였을 때만 '푼 것'으로 봄 ---------- */
  var touched = new Set();
  document.querySelectorAll(".order-list").forEach(function (l) {
    var mark = function () { touched.add(l.dataset.key); };
    l.addEventListener("click", function (e) { if (e.target.closest(".mv")) mark(); });
    l.addEventListener("dragend", mark);
  });

  /* ---------- 문항 등록 ---------- */
  function registerItems() {
    Object.keys(ITEMS).forEach(function (key) {
      var cfg = ITEMS[key];
      if (/^re-/.test(key)) return;
      if (cfg.kind === "text") {
        LMS.text(key, { objectives: cfg.objectives, get: function () { var it = WS.itemByKey(key); return it ? WS.valueOf(it) : ""; } });
        return;
      }
      LMS.item(key, { objectives: cfg.objectives, kind: cfg.kind, hint: false, check: function () {
        var it = WS.itemByKey(key); if (!it) return null;
        if (it.el && it.el.classList && it.el.classList.contains("order-list") && !touched.has(key)) return null;
        var v = WS.valueOf(it); if (v === "" || v == null) return null;
        var ok = WS.checkItem(it); if (ok === null) return null;
        return { correct: !!ok, answer: v, misc: ok ? [] : miscOf(cfg, v) };
      } });
    });
  }
  function keysIn(sec) {
    var seen = {};
    return WS.items(sec).map(function (it) { return it.key; }).filter(function (k) { if (seen[k] || !graded(k)) return false; seen[k] = 1; return true; });
  }

  /* ---------- 카드 [확인하기]: 확신도 → 처음 시도 기록 → 오개념 도움말 ---------- */
  function wireCards() {
    document.querySelectorAll("section.card").forEach(function (sec) {
      var row = sec.querySelector(":scope > .check-row"), btn = row && row.querySelector("button");
      var keys = keysIn(sec);
      if (!btn || !keys.length) return;
      var box = el("div", "lms-conf"); box.appendChild(el("b", null, "이 카드의 내 답에 얼마나 확신하나요?"));
      var conf = 0;
      DB.CONFIDENCE.forEach(function (c) {
        var b = el("button", null, esc(c.name)); b.type = "button";
        b.onclick = function () {
          conf = c.v; box.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); }); box.classList.remove("need");
          keys.forEach(function (k) { var it = S.items.get(k); if (it) it.conf = c.v; });
        };
        box.appendChild(b);
      });
      row.parentNode.insertBefore(box, row);
      row.addEventListener("click", function (e) {      // 확신도를 먼저 고르게 (답을 확인하기 전의 확신이 중요)
        if (e.target.closest("button") !== btn || conf) return;
        e.stopImmediatePropagation(); e.preventDefault();
        box.classList.remove("need"); void box.offsetWidth; box.classList.add("need");
      }, true);
    });
    WS.onCheck.push(function (sec) {
      sec.querySelectorAll(".lms-tip").forEach(function (t) { t.remove(); });
      var tipsByFb = new Map();
      keysIn(sec).forEach(function (k) {
        var r = LMS.attempt(k, null);
        if (!r || r.correct || !(r.misc || []).length) return;
        var it = WS.itemByKey(k), q = it && it.el && it.el.closest(".q"), fb = q && q.querySelector(".fb");
        if (!fb) return;
        var list = tipsByFb.get(fb) || []; r.misc.forEach(function (m) { if (DB.MISC[m] && list.indexOf(m) < 0) list.push(m); }); tipsByFb.set(fb, list);
      });
      tipsByFb.forEach(function (list, fb) {
        if (!list.length) return;
        fb.appendChild(el("span", "why lms-tip", "🧭 오개념 점검: " + list.map(function (m) { return esc(DB.MISC[m].fix); }).join(" ")));
      });
    });
  }

  /* ---------- 학생 정보 칸: 연결한 학생으로 채우고 잠금 ---------- */
  function fillStudent(s) {
    var set = function (id, v) { var e = document.getElementById(id); if (e) { e.value = v; e.readOnly = true; } };
    if (!s) return;
    set("ws-grade", s.grade); set("ws-class", s.cls); set("ws-number", s.num);
    set("ws-name", s.name || (s.grade + "-" + s.cls + "-" + s.num));
  }
  function lockStudentFields() {
    ["ws-grade", "ws-class", "ws-number", "ws-name"].forEach(function (id) {
      var e = document.getElementById(id); if (!e) return;
      e.readOnly = true; if (!S.student) { e.value = id === "ws-grade" ? String(U.grade) : ""; }
    });
    var hint = document.querySelector("[data-part=submit] .card-hint");
    if (hint && !hint.querySelector(".lms-h")) hint.insertAdjacentHTML("beforeend", "<br><b class='lms-h'>📊 맨 위 '내 학습 기록 연결'에서 개인코드로 연결하면 학생 정보가 자동으로 채워지고, 학습 목표별 성장 기록이 쌓여요.</b>");
  }

  /* ---------- 메타질문 카드 배치 ---------- */
  function placeMeta(firstCard, submitCard) {
    LMS.meta(firstCard, "before");
    var during = (U.meta && U.meta.during) || [], anchors = A.duringAfter || [];
    if (during.length && anchors.length) {
      anchors.forEach(function (key, i) {
        var it = WS.itemByKey(key), sec = it && it.el && it.el.closest("section.card");
        if (!sec) return;
        var ids = anchors.length === 1 ? during.map(function (q) { return q.id; }) : (i < anchors.length - 1 ? [during[i] && during[i].id] : during.slice(i).map(function (q) { return q.id; }));
        ids = ids.filter(Boolean); if (ids.length) LMS.meta(sec, "during", { only: ids, position: "after" });
      });
    }
    if (submitCard) LMS.meta(submitCard, "after");
  }

  /* ---------- 제출 ---------- */
  var sent = false, fbSec = null;
  function needLogin() {
    var bar = S.bar; if (!bar) return;
    bar.scrollIntoView({ behavior: "smooth", block: "center" });
    bar.classList.remove("lms-need"); void bar.offsetWidth; bar.classList.add("lms-need");
    setTimeout(function () { bar.classList.remove("lms-need"); }, 2600);
  }
  WS.beforeSubmit = function () {
    if (!S.student) {
      alert("먼저 맨 위 '내 학습 기록 연결'에서 학년·반·번호와 개인코드를 넣고 [연결하기]를 눌러 주세요.");
      needLogin(); return false;
    }
    fillStudent(S.student); return true;
  };
  WS.afterSubmit = async function () {
    if (sent) { if (fbSec) fbSec.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    sent = true;
    var res = await LMS.submit();
    showFeedback(res);
  };

  /* ---------- 피드백 · 재학습 · 나의 다음 질문 ---------- */
  function levelName(lv) { var L = DB.LEVELS.find(function (x) { return x.lv === lv; }); return L ? L.name : "기록 없음"; }
  function showFeedback(res) {
    var submitCard = document.querySelector("section.card[data-part=submit]");
    var sum = LMS.summary();
    fbSec = el("section", "card lms-fb"); fbSec.dataset.part = "feedback";
    var msg = res.ok ? "✓ 내 학습 기록에 저장했어요 (" + res.n + "개 기록). 선생님이 루브릭으로 평가하고 피드백을 남기면 '내 학습 성장 보기'에서 볼 수 있어요."
      : res.queued ? "인터넷이 불안정해서 이 기기에 잠시 보관했어요. 연결되면 자동으로 보낼게요."
      : res.reason === "empty" ? "아직 푼 문항이 없어서 기록할 내용이 없어요." : "기록을 보내지 못했어요.";
    fbSec.innerHTML = '<div class="card-title"><span class="badge">피드백 · 재학습</span>학습 목표별 결과와 다음 학습</div><div class="st">' + esc(msg) + "</div>";

    // ① 학습 목표별 수준
    var weak = [];
    U.objectives.forEach(function (o) {
      var lv = sum.levels[o.code] || 0;
      if (lv && lv <= 2) weak.push(o.code);
      var next = !lv ? "이번 활동에서 아직 이 목표의 증거가 없어요. 빈칸으로 남긴 문항을 풀어 보세요."
        : lv <= 2 ? "📘 다시 다지기: " + o.basic : "🚀 더 나아가기: " + o.deep;
      var row = el("div", "lms-ob", '<span class="lms-lv l' + lv + '">' + (lv ? "L" + lv + " " : "") + esc(levelName(lv)) + '</span><div><div class="t">' + o.no + ". " + esc(o.text) + '</div><div class="nx">' + esc(next) + "</div></div>");
      fbSec.appendChild(row);
    });

    // 숙달(L3)한 목표가 있으면 심화·전이 도전으로 (워크시트를 다시 푸는 대신 새로운 상황 문제)
    var strong = U.objectives.filter(function (o) { return (sum.levels[o.code] || 0) >= 3; });
    if (U.challenge && strong.length) {
      var ch = el("div", "lms-mc", "🚀 <b>L3 숙달한 목표 " + strong.length + "개</b>를 워크시트에 없던 새로운 상황에 적용해 <b>L4 심화·전이</b>에 도전해 보세요. ");
      ch.style.background = "#fffbeb"; ch.style.borderColor = "#fcd34d";
      var a = el("a", "btn main small", "심화·전이 도전 열기"); a.href = "../../../lms/challenge.html?unit=" + encodeURIComponent(unitCode); a.target = "_blank";
      ch.appendChild(a); fbSec.appendChild(ch);
    }

    // ② 드러난 오개념
    var mc = sum.misc.map(function (m) { return DB.MISC[m]; }).filter(Boolean);
    if (mc.length) {
      fbSec.appendChild(el("h3", null, "🧭 다시 생각해 볼 점"));
      mc.forEach(function (m) { fbSec.appendChild(el("div", "lms-mc", "<b>" + esc(m.text) + "</b><br>💡 " + esc(m.fix))); });
    }

    // ③ 재학습: 약한 목표의 변형 문제
    var rl = (U.relearn || []).filter(function (r) { return weak.indexOf(r.obj) >= 0; });
    // '처음 내 질문 다시 보기'가 새 회차에서도 처음 질문을 찾도록, 학습 전 답을 '저장한 기록'으로 남겨 둠(다시 보내지는 않음)
    S.cards.forEach(function (c, k) {
      var filled = Object.keys(c.vals).some(function (q) { var v = c.vals[q]; return Array.isArray(v) ? v.length : !!v; });
      if (c.stage === "before" && filled && !S.metas.has(k)) S.metas.set(k, { stage: c.stage, qs: c.qs, vals: JSON.parse(JSON.stringify(c.vals)), ts: Date.now() });
    });
    LMS.beginSession("-re");                                     // 재학습은 새 회차로 기록
    if (rl.length) {
      fbSec.appendChild(el("h3", null, "🔁 재학습 · 약한 목표만 다시 도전"));
      fbSec.appendChild(el("div", "st", "L1·L2인 목표를 비슷한 새 문제로 다시 풀어 봐요. 확신도를 고르고 [확인]을 누른 뒤, 다 풀면 [재도전 결과 저장]을 눌러요."));
      rl.forEach(function (r) { fbSec.appendChild(relearnBox(r)); });
      var save = el("button", "btn primary", "재도전 결과 저장"); save.type = "button";
      var out = el("span", "score");
      save.onclick = async function () {
        save.disabled = true; out.textContent = "저장하는 중…";
        var r2 = await LMS.submit();
        save.disabled = false;
        out.textContent = r2.ok ? "✓ 재학습 기록을 저장했어요." : r2.reason === "empty" ? "아직 확인한 재도전 문제가 없어요." : r2.queued ? "인터넷이 연결되면 보낼게요." : "저장하지 못했어요.";
      };
      var row = el("div", "check-row"); row.appendChild(save); row.appendChild(out); fbSec.appendChild(row);
    } else {
      fbSec.appendChild(el("div", "lms-mc", weak.length ? "약한 목표가 있어요. 위의 '다시 다지기' 활동을 해 보세요." : "🎉 이번 활동의 학습 목표를 모두 숙달했어요! 위의 '더 나아가기' 중 하나에 도전해 보세요."));
    }

    // ④ 나의 다음 질문 (가치·태도 · 발산적 사고)
    var mount = el("div"); fbSec.appendChild(mount);
    submitCard.after(fbSec);
    LMS.meta(mount, "extend");
    fbSec.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function relearnBox(r) {
    var box = el("div", "lms-rl"); box.appendChild(el("div", "q", "🔁 " + esc(r.q)));
    var op = el("div", "op"), pick = null, choices = r.choices.slice();
    for (var i = choices.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = choices[i]; choices[i] = choices[j]; choices[j] = t; }  // 보기 순서 섞기
    choices.forEach(function (c) {
      var b = el("button", null, esc(c[1])); b.type = "button";
      b.onclick = function () { pick = c; op.querySelectorAll("button").forEach(function (x) { x.classList.toggle("picked", x === b); }); };
      op.appendChild(b);
    });
    box.appendChild(op);
    var row = el("div", "row"), btn = el("button", "btn main small", "확인"), res = el("span", "res check-result");
    btn.type = "button"; row.appendChild(btn); row.appendChild(res); box.appendChild(row);
    LMS.item(r.id, { objectives: [r.obj], kind: "core", button: btn, check: function () {
      if (!pick) return null;
      return { correct: pick[0] === r.answer, answer: pick[1], misc: pick[0] === r.answer || !pick[2] ? [] : [pick[2]] };
    } });
    btn.addEventListener("click", function () {
      var it = S.items.get(r.id); if (!it || !it.conf) return;
      if (!pick) { res.className = "res bad"; res.textContent = "보기를 하나 골라 주세요."; return; }
      var ok = pick[0] === r.answer;
      res.className = "res " + (ok ? "ok" : "bad");
      res.textContent = ok ? "✅ 정답이에요!" : "❌ 다시 생각해 보세요.";
    });
    return box;
  }

  /* ---------- 시작 ---------- */
  function start() {
    var firstCard = document.querySelector("section.card");
    var submitCard = document.querySelector("section.card[data-part=submit]");
    if (!firstCard) return;
    LMS.init({ unit: unitCode, activity: actCode, mount: firstCard, onLogin: function (s) { fillStudent(s); } });
    registerItems();
    wireCards();
    lockStudentFields();
    if (S.student) fillStudent(S.student);
    placeMeta(firstCard, submitCard);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
