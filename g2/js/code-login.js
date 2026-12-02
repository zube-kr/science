// 중2 워크시트 공통 · 개인코드 로그인
// ------------------------------------------------------------------
// 반·번호와 선생님께 받은 개인코드를 넣으면, 학년 시트(아화중_중2_워크시트)의 학습 관리 모듈(lms/code.gs)에
// 확인한 뒤 명렬표의 이름으로 연결합니다. 연결되면 워크시트의 반·번호·이름 칸을 채우고 잠그며,
// 연결하지 않으면 [제출]을 막습니다.
// 한 번 연결하면 다른 중2 워크시트(탐구 학습 흐름 키트 포함)와 학습 성장 기록(LMS)도 같은 학생으로 열려요.
// 이 파일은 config.js 다음, 페이지 스크립트보다 먼저(<head>) 불러야 합니다.
(function () {
  var CFG = window.KISPP_CONFIG || {};
  var URL_ = CFG.LMS_URL || CFG.SUBMIT_URL || "";
  var GRADE = (CFG.GRADE_TAB || "").replace(/[^0-9]/g, "") || "2";
  var SKEY = "kispp-student", LKEY = "lms-student-v1";

  function load() { try { var s = JSON.parse(localStorage.getItem(SKEY) || "null"); return s && s.code ? s : null; } catch (e) { return null; } }
  function save(s) { try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch (e) {} }
  function sidOf(c, n) { return GRADE + "-" + Number(c) + "-" + ("0" + Number(n)).slice(-2); }
  // 학습 성장 관리(lms-client.js)도 같은 학생으로 열리게
  function toLms(s) {
    try {
      if (s) sessionStorage.setItem(LKEY, JSON.stringify({ sid: sidOf(s.cls, s.num), grade: Number(GRADE), cls: Number(s.cls), num: Number(s.num), code: s.code, name: s.name || "" }));
      else sessionStorage.removeItem(LKEY);
    } catch (e) {}
  }
  var cur = load();
  if (cur) toLms(cur);

  var FIELD_SETS = [["stuClass", "stuNumber", "stuName"], ["ws-class", "ws-number", "ws-name"]];
  function fields() {
    for (var i = 0; i < FIELD_SETS.length; i++) {
      var f = FIELD_SETS[i].map(function (id) { return document.getElementById(id); });
      if (f[2]) return f;
    }
    return [null, null, null];
  }
  function fill() {
    var f = fields(), v = cur ? [cur.cls, cur.num, cur.name] : ["", "", ""];
    f.forEach(function (e, i) {
      if (!e) return;
      if (cur) { e.value = v[i]; e.readOnly = true; e.title = "개인코드로 연결된 학생이에요"; }
      else if (e.readOnly) { e.readOnly = false; e.value = ""; e.title = ""; }
    });
  }
  function verify(c, n, code) {
    var u = URL_ + (URL_.indexOf("?") < 0 ? "?" : "&") + "action=login&stu=" + encodeURIComponent(sidOf(c, n)) + "&code=" + encodeURIComponent(code);
    return fetch(u, { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) { return JSON.parse(t); });
  }
  function adopt(st) {
    cur = { cls: String(Number(st.cls)), num: String(Number(st.num)), name: st.name || "", code: String(st.code) };
    save(cur); toLms(cur); fill(); paint();
  }
  function logout() { cur = null; save(null); toLms(null); fill(); paint(); }

  // ── 화면 ─────────────────────────────────────
  var bar = null;
  function css() {
    var s = document.createElement("style");
    s.textContent =
      ".g2-login{max-width:1000px;margin:16px auto;padding:12px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;" +
      "background:linear-gradient(135deg,#f5f7ff,#effaf9);border:1px solid #dfe5f5;border-radius:16px;font-family:'Pretendard','Noto Sans KR',system-ui,sans-serif;box-sizing:border-box;transition:box-shadow .3s}" +
      ".g2-login *{box-sizing:border-box}.g2-login.flash{box-shadow:0 0 0 4px rgba(79,70,229,.35)}" +
      ".g2-login .t{display:flex;flex-direction:column;gap:2px;font-size:14px;color:#1f3133}.g2-login .t b{font-size:15px}" +
      ".g2-login .t span{font-size:12.5px;font-weight:600;color:#5e7375}.g2-login .t span.err{color:#c0392b}.g2-login .t span.ok{color:#2e9e5b}" +
      ".g2-login .f{display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px}" +
      ".g2-login label{display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;color:#5e7375}.g2-login label[hidden]{display:none}" +
      ".g2-login input{width:58px;font:inherit;font-size:14px;padding:7px 9px;border:1px solid #d3e3e1;border-radius:9px;background:#fff;color:#1f3133}" +
      ".g2-login input.code{width:92px}.g2-login input[disabled],.g2-login input[readonly]{background:#f4f7f7;color:#5e7375}" +
      ".g2-login .go{border:none;border-radius:9px;padding:8px 14px;font:inherit;font-size:13px;font-weight:800;background:#14a3a8;color:#fff;cursor:pointer}" +
      ".g2-login .go:disabled{opacity:.55;cursor:default}.g2-login .go.done,.g2-login .go.done:disabled{background:#2e9e5b;opacity:1}" +
      ".g2-login .chg{border:none;background:none;padding:4px 2px;font:inherit;font-size:12px;font-weight:700;color:#5e7375;text-decoration:underline;cursor:pointer}.g2-login .chg[hidden]{display:none}" +
      ".g2-login.on{background:linear-gradient(135deg,#eafaf0,#e3f7f1);border-color:#a9dfc0}.g2-login.on .t b::after{content:' · 연결됨';color:#2e9e5b}" +
      "@media(max-width:640px){.g2-login{margin:12px}}";
    document.head.appendChild(s);
  }
  function build() {
    bar = document.createElement("div");
    bar.className = "g2-login";
    bar.innerHTML =
      '<div class="t"><b>🔗 내 학습 기록 연결</b><span class="st"></span></div>' +
      '<div class="f"><label>학년<input value="중' + GRADE + '" disabled></label>' +
      '<label>반<input class="cls" inputmode="numeric" maxlength="2"></label>' +
      '<label>번호<input class="num" inputmode="numeric" maxlength="2"></label>' +
      '<label class="lc">개인코드<input class="code" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="4자리"></label>' +
      '<button type="button" class="go">연결하기</button><button type="button" class="chg" hidden>다른 학생으로 바꾸기</button></div>';
    var q = function (s) { return bar.querySelector(s); };
    q(".chg").addEventListener("click", function () { logout(); q(".cls").focus(); });
    q(".code").addEventListener("keydown", function (e) { if (e.key === "Enter") q(".go").click(); });
    q(".go").addEventListener("click", function () {
      var c = q(".cls").value.trim(), n = q(".num").value.trim(), code = q(".code").value.trim(), st = q(".st");
      if (!c || !n || !code) { st.className = "st err"; st.textContent = "반, 번호, 개인코드를 모두 넣어 주세요. 개인코드는 선생님께 받은 4자리 숫자예요."; return; }
      if (!URL_) { st.className = "st err"; st.textContent = "선생님이 아직 학년 시트를 연결하지 않았어요."; return; }
      q(".go").disabled = true; st.className = "st"; st.textContent = "개인코드 확인 중…";
      verify(c, n, code).then(function (j) {
        if (j && j.ok) { q(".code").value = ""; adopt({ cls: c, num: n, name: j.name, code: code }); }
        else if (j && j.code === "auth") { st.className = "st err"; st.textContent = "❌ 반·번호 또는 개인코드가 맞지 않아요. 다시 확인해 주세요."; }
        else { st.className = "st err"; st.textContent = "❌ 지금은 개인코드를 확인할 수 없어요. 잠시 뒤 다시 눌러 주세요."; }
      }).catch(function () { st.className = "st err"; st.textContent = "❌ 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요."; })
        .then(function () { if (!cur) q(".go").disabled = false; });
    });
    // 맨 위 첫 내용 앞에 둠
    var anchor = document.querySelector("main section, main .card, section.card, section, .container, .wrap");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor); else document.body.insertBefore(bar, document.body.firstChild);
  }
  function paint() {
    if (!bar) return;
    var q = function (s) { return bar.querySelector(s); }, on = !!cur, st = q(".st");
    bar.classList.toggle("on", on);
    q(".go").textContent = on ? "✓ 연결됨" : "연결하기"; q(".go").disabled = on; q(".go").classList.toggle("done", on);
    q(".chg").hidden = !on; q(".lc").hidden = on;
    q(".cls").readOnly = on; q(".num").readOnly = on;
    if (on) { q(".cls").value = cur.cls; q(".num").value = cur.num; st.className = "st ok"; st.textContent = "✅ " + cur.cls + "반 " + cur.num + "번 " + cur.name + " · 제출하면 내 기록으로 저장돼요"; }
    else if (!/err/.test(st.className)) { st.className = "st"; st.textContent = "반·번호와 선생님께 받은 개인코드를 넣고 [연결하기]를 누르면, 내 이름으로 답안이 제출돼요."; }
  }
  function nudge() {
    var target = bar || document.querySelector(".lms-bar, [class*='lms-']");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("flash"); setTimeout(function () { target.classList.remove("flash"); }, 1600);
      var i = target.querySelector("input:not([disabled]):not([readonly])"); if (i) setTimeout(function () { i.focus(); }, 400);
    }
  }

  // 연결하지 않으면 제출 막기
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#submitBtn, #ws-submit");
    if (!b || cur) return;
    e.preventDefault(); e.stopImmediatePropagation();
    alert("먼저 맨 위 '내 학습 기록 연결'에서 반·번호와 개인코드로 연결해 주세요.");
    nudge();
  }, true);

  function start() {
    // 학습 성장 관리(LMS) 연결창이 있는 워크시트는 그 창을 쓰고, 없으면 이 연결창을 만듦
    if (!window.LMS) { css(); build(); }
    fill(); paint();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.G2Login = { student: function () { return cur; }, adopt: adopt, logout: logout, grade: GRADE };
})();
