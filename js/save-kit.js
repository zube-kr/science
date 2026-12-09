// 아화중학교 과학 워크시트 공통 · 중간 저장 / 이어서 하기
// ------------------------------------------------------------------
// [💾 중간 저장]을 누르면 지금까지 쓴 답(입력 칸, 선택 단추, 순서 맞추기)을 그 학년 스프레드시트의
// '중간저장' 탭에 학생 번호·워크시트별로 저장합니다. 다음 시간에 같은 워크시트를 열고 개인코드로
// 연결하면 저장한 답을 불러와 이어서 할 수 있어요(다른 기기에서도).
// 저장 단추를 누르지 않아도 이 기기에는 자동으로 임시 저장됩니다.
//
// 사용: 워크시트 맨 아래에 <script src="(사이트 루트)/js/save-kit.js" data-grade="1"></script>
//   - 학년은 data-grade, 없으면 주소(g1/, g2/)로 알아냅니다.
//   - 학습 기록 연결창(lms-client)·중2 개인코드 연결창(code-login)·탐구 학습 흐름 키트가 있으면
//     그 연결창의 '다른 학생으로 바꾸기' 옆에 단추를 붙이고, 없으면 이 파일이 연결창을 만듭니다.
(function () {
  if (window.SaveKit) return;
  var me = document.currentScript;
  var ROOT = me ? me.src.replace(/js\/save-kit\.js(\?.*)?$/, "") : "";
  var GRADE = Number((me && me.dataset.grade) || (/\/g([123])\//.exec(location.pathname) || [])[1] || 0);
  var URLS = (window.LMS_CONFIG && window.LMS_CONFIG.apiUrls) || {
    1: "https://script.google.com/macros/s/AKfycbw5vnU4-PzBtzfB4SiJWCI9PMH8DWvBjYdp4NuDylHKhwrKwBR-zx9FlJU6p8-nNAZu/exec",
    2: "https://script.google.com/macros/s/AKfycbwSwS4qcP-m9l-iTmlXxVM9t3qbay9yeuJ92pKvAMG-kUvxqINIzx3fDG3_Fr6s7gaX/exec",
    3: "https://script.google.com/macros/s/AKfycbzwRey-af1BoWs7MKBSDzUsB5aM6zMV04YnDZiTCLasXkCFnGG17kZ_KVmnUx-uMxY1ZA/exec"
  };
  var URL_ = URLS[GRADE] || "";
  var PAGE = decodeURIComponent((location.href.split(/[?#]/)[0]).replace(ROOT, "")) || location.pathname;
  var NAME_IDS = ["stuClass", "stuNumber", "stuName", "ws-class", "ws-number", "ws-name", "ws-grade"];
  var SKIP = ".g2-login, .lms-bar, .iq-link, .sk-bar, .iq-ai, .lms-meta-login";

  /* ---------- 저장소 ---------- */
  function lget(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lset(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function sget(k) { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function sset(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var pad2 = function (n) { return ("0" + Number(n)).slice(-2); };
  var sidOf = function (c, n) { return GRADE + "-" + Number(c) + "-" + pad2(n); };

  // 연결된 학생: 학습 기록 연결창(LMS) → 중2 연결창·탐구 키트 → 이 파일의 연결창 순서로 찾음
  function student() {
    var l = sget("lms-student-v1");
    if (l && Number(l.grade) === GRADE && l.code) return { sid: l.sid, cls: String(l.cls), num: String(l.num), name: l.name || "", code: String(l.code) };
    if (GRADE === 2) { var k = lget("kispp-student"); if (k && k.code) return { sid: sidOf(k.cls, k.num), cls: String(k.cls), num: String(k.num), name: k.name || "", code: String(k.code) }; }
    var o = lget("sk-student-g" + GRADE);
    if (o && o.code) return { sid: sidOf(o.cls, o.num), cls: String(o.cls), num: String(o.num), name: o.name || "", code: String(o.code) };
    return null;
  }
  function remember(s) {
    lset("sk-student-g" + GRADE, s ? { cls: s.cls, num: s.num, name: s.name, code: s.code } : null);
    if (GRADE === 2) lset("kispp-student", s ? { cls: s.cls, num: s.num, name: s.name, code: s.code } : null);
    sset("lms-student-v1", s ? { sid: sidOf(s.cls, s.num), grade: GRADE, cls: Number(s.cls), num: Number(s.num), code: s.code, name: s.name } : null);
  }

  /* ---------- 서버 ---------- */
  function get(params) {
    var u = URL_ + (URL_.indexOf("?") < 0 ? "?" : "&") + Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
    return fetch(u, { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) { return JSON.parse(t); });
  }
  function post(body) {
    return fetch(URL_, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.text(); }).then(function (t) { return JSON.parse(t); });
  }

  /* ---------- 답 모으기 / 되살리기 ---------- */
  function fields() {
    return Array.prototype.filter.call(document.querySelectorAll("input, textarea, select"), function (e) {
      if (e.closest(SKIP) || NAME_IDS.indexOf(e.id) >= 0) return false;
      var t = (e.type || "").toLowerCase();
      return ["password", "file", "button", "submit", "reset", "hidden", "image"].indexOf(t) < 0;
    });
  }
  var PICK_SEL = ".choice-btn, .multi-btn, .toggle-opt";
  var PICK_ON = ["picked", "selected", "active", "on"];
  function isOn(e) { return PICK_ON.some(function (c) { return e.classList.contains(c); }); }
  function picks() { return Array.prototype.filter.call(document.querySelectorAll(PICK_SEL), function (e) { return !e.closest(SKIP); }); }

  function snapshot() {
    var f = {}, n = 0;
    fields().forEach(function (e, i) {
      var t = (e.type || "").toLowerCase(), key = (e.id ? "#" + e.id : "@" + i);
      if (t === "checkbox" || t === "radio") { if (e.checked) { f[key] = { c: 1 }; n++; } else f[key] = { c: 0 }; }
      else { var v = e.value; f[key] = { v: v }; if (v && String(v).trim() && !e.readOnly && e.defaultValue !== v) n++; }
    });
    var p = []; picks().forEach(function (e, i) { if (isOn(e)) p.push(i); });
    var o = {};
    document.querySelectorAll(".order-list").forEach(function (ul, i) {
      if (!ul.closest(SKIP)) o[i] = Array.prototype.map.call(ul.children, function (li) { return li.dataset.id || li.textContent.trim().slice(0, 40); });
    });
    return { v: 1, page: PAGE, ts: Date.now(), f: f, p: p, o: o, filled: n + p.length };
  }
  // 페이지가 처음 열렸을 때의 상태(스크립트가 미리 채운 값 포함)와 비교해 학생이 바꾼 곳 수
  var base = null;
  function changed(d) {
    d = d || snapshot();
    if (!base) return d.filled;
    var n = 0;
    Object.keys(d.f).forEach(function (k) { if (JSON.stringify(d.f[k]) !== JSON.stringify(base.f[k])) n++; });
    if (JSON.stringify(d.p) !== JSON.stringify(base.p)) n++;
    if (JSON.stringify(d.o) !== JSON.stringify(base.o)) n++;
    return n;
  }
  function fire(e) { e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }
  function restore(d) {
    if (!d || !d.f) return 0;
    var list = fields(), byId = {}, n = 0;
    list.forEach(function (e, i) { byId[e.id ? "#" + e.id : "@" + i] = e; });
    Object.keys(d.f).forEach(function (k) {
      var e = byId[k], x = d.f[k];
      if (!e || e.readOnly || e.disabled) return;
      if ("c" in x) { var want = !!x.c; if (e.checked !== want) { if (e.type === "radio" && !want) return; e.checked = want; fire(e); n++; } }
      else if (x.v != null && e.value !== x.v) { e.value = x.v; fire(e); n++; }
    });
    var ps = picks();
    (d.p || []).forEach(function (i) { var e = ps[i]; if (e && !isOn(e)) { e.click(); n++; } });
    var uls = document.querySelectorAll(".order-list");
    Object.keys(d.o || {}).forEach(function (i) {
      var ul = uls[i]; if (!ul) return;
      var kids = Array.prototype.slice.call(ul.children);
      d.o[i].forEach(function (id) {
        var li = kids.filter(function (x) { return (x.dataset.id || x.textContent.trim().slice(0, 40)) === id; })[0];
        if (li) ul.appendChild(li);
      });
      Array.prototype.forEach.call(ul.children, function (li, j) { var ord = li.querySelector(".ord"); if (ord) ord.textContent = j + 1; });
      n++;
    });
    return n;
  }

  /* ---------- 이 기기 자동 임시 저장 ---------- */
  function localKey(s) { return "sk-draft:" + PAGE + ":" + (s ? s.sid : "anon"); }
  var timer = null, restoring = false;
  function autosave() {
    if (restoring) return;
    clearTimeout(timer);
    timer = setTimeout(function () { var s = student(), d = snapshot(); if (changed(d)) lset(localKey(s), d); }, 1200);
  }
  document.addEventListener("input", function (e) { if (!e.target.closest || !e.target.closest(SKIP)) autosave(); }, true);
  document.addEventListener("change", function (e) { if (!e.target.closest || !e.target.closest(SKIP)) autosave(); }, true);
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(PICK_SEL + ", .order-list")) autosave(); }, true);

  /* ---------- 화면 ---------- */
  function css() {
    if (document.getElementById("sk-css")) return;
    var s = document.createElement("style"); s.id = "sk-css";
    s.textContent =
      ".sk-tools{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;margin-left:4px;vertical-align:middle}" +
      ".sk-btn{border:1.5px solid #c9b8f5;background:#fff;color:#4b3aa8;border-radius:10px;padding:7px 12px;font:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap}" +
      ".sk-btn.save{background:#5b4bd5;border-color:#5b4bd5;color:#fff}.sk-btn:disabled{opacity:.5;cursor:default}" +
      ".sk-btn.glow{box-shadow:0 0 0 3px rgba(91,75,213,.3);animation:skglow 1.2s ease-in-out 3}" +
      "@keyframes skglow{50%{box-shadow:0 0 0 7px rgba(91,75,213,.12)}}" +
      ".sk-st{font-size:12px;font-weight:700;color:#5e6b80}.sk-st.ok{color:#2e9e5b}.sk-st.err{color:#c0392b}" +
      ".sk-bar{max-width:1000px;margin:16px auto;padding:12px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;" +
      "background:linear-gradient(135deg,#f5f3ff,#eef6ff);border:1px solid #d9d4f5;border-radius:16px;font-family:'Pretendard','Noto Sans KR',system-ui,sans-serif;box-sizing:border-box;color:#1f2a44}" +
      ".sk-bar *{box-sizing:border-box}.sk-bar.on{background:linear-gradient(135deg,#eafaf0,#e9f3ff);border-color:#a9dfc0}" +
      ".sk-bar .t{display:flex;flex-direction:column;gap:2px;font-size:14px}.sk-bar .t b{font-size:15px}.sk-bar.on .t b::after{content:' · 연결됨';color:#2e9e5b}" +
      ".sk-bar .t span{font-size:12.5px;font-weight:600;color:#5e6b80}.sk-bar .t span.err{color:#c0392b}" +
      ".sk-bar .f{display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px}" +
      ".sk-bar label{display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;color:#5e6b80}.sk-bar label[hidden]{display:none}" +
      ".sk-bar input{width:58px;font:inherit;font-size:14px;padding:7px 9px;border:1px solid #d3d9e8;border-radius:9px;background:#fff;color:#1f2a44}" +
      ".sk-bar input.code{width:92px}.sk-bar input[disabled],.sk-bar input[readonly]{background:#f4f6fa;color:#5e6b80}" +
      ".sk-bar .go{border:none;border-radius:9px;padding:8px 14px;font:inherit;font-size:13px;font-weight:800;background:#14a3a8;color:#fff;cursor:pointer}" +
      ".sk-bar .go.done,.sk-bar .go.done:disabled{background:#2e9e5b;opacity:1;cursor:default}" +
      ".sk-bar .chg{border:none;background:none;padding:4px 2px;font:inherit;font-size:12px;font-weight:700;color:#5e6b80;text-decoration:underline;cursor:pointer}.sk-bar .chg[hidden]{display:none}" +
      ".sk-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;background:#1f2a44;color:#fff;padding:11px 18px;border-radius:12px;font:700 14px/1.4 'Pretendard','Noto Sans KR',sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.2);max-width:90vw}" +
      "@media(max-width:640px){.sk-bar{margin:12px}}";
    document.head.appendChild(s);
  }
  function toast(t) {
    var d = document.createElement("div"); d.className = "sk-toast"; d.textContent = t; document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 3200);
  }
  var fmt = function (ts) { var d = new Date(ts); return (d.getMonth() + 1) + "/" + d.getDate() + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()); };

  var tools = null, best = null;   // best: 불러올 수 있는 가장 최근 저장 {data, savedAt, where}
  function makeTools() {
    var w = document.createElement("span"); w.className = "sk-tools";
    w.innerHTML = '<button type="button" class="sk-btn save">💾 중간 저장</button><button type="button" class="sk-btn load" disabled>📂 이어서 하기</button><span class="sk-st"></span>';
    w.querySelector(".save").addEventListener("click", saveNow);
    w.querySelector(".load").addEventListener("click", function () { if (best) apply(best, true); });
    return w;
  }
  function setSt(t, cls) { if (!tools) return; var e = tools.querySelector(".sk-st"); e.textContent = t || ""; e.className = "sk-st" + (cls ? " " + cls : ""); }
  function paintLoad() {
    if (!tools) return;
    var b = tools.querySelector(".load");
    b.disabled = !best; b.title = best ? fmt(best.savedAt) + "에 저장한 답" : "저장된 답이 없어요";
    b.textContent = best ? "📂 이어서 하기 (" + fmt(best.savedAt) + ")" : "📂 이어서 하기";
  }

  function saveNow() {
    var s = student(); if (!s) { toast("먼저 개인코드로 연결해 주세요."); return; }
    var d = snapshot();
    lset(localKey(s), d);
    if (!URL_) { setSt("이 기기에 저장했어요", "ok"); return; }
    var b = tools.querySelector(".save"); b.disabled = true; setSt("저장하는 중…");
    post({ action: "log", sid: s.sid, code: s.code, rows: [], draft: { page: PAGE, data: JSON.stringify(d) } }).then(function (j) {
      if (j && j.ok && !j.savedAt) { setSt("⚠️ 선생님 시트가 아직 중간 저장을 준비하지 않아 이 기기에만 저장했어요.", "err"); return; }   // 예전 학습 관리 모듈
      if (j && j.ok) { best = { data: d, savedAt: j.savedAt || Date.now(), where: "server" }; paintLoad(); setSt("✅ " + fmt(best.savedAt) + " 저장됨 · 다음 시간에 이어서 할 수 있어요", "ok"); toast("💾 중간 저장했어요. 다음 시간에 개인코드로 연결하면 이어서 할 수 있어요."); }
      else if (j && j.code === "auth") setSt("❌ 개인코드가 맞지 않아요. 다시 연결해 주세요.", "err");
      else setSt("⚠️ 선생님 시트에 저장하지 못했어요(이 기기에는 저장됨). " + ((j && j.error) || ""), "err");
    }).catch(function () { setSt("⚠️ 인터넷 연결이 안 돼서 이 기기에만 저장했어요. 다시 눌러 주세요.", "err"); })
      .then(function () { b.disabled = false; });
  }
  function apply(src, manual) {
    var cur = snapshot();
    if (manual && changed(cur) && !confirm(fmt(src.savedAt) + "에 저장한 답을 불러올까요?\n지금 화면에 쓴 답은 저장한 답으로 바뀌어요.")) return;
    restoring = true;
    var n = restore(src.data);
    setTimeout(function () { restoring = false; }, 300);
    setSt("📂 " + fmt(src.savedAt) + "에 저장한 답을 불러왔어요", "ok");
    toast("📂 " + fmt(src.savedAt) + "에 저장한 답을 불러왔어요" + (n ? "" : " (바뀐 칸은 없어요)") + ". 이어서 해 보세요!");
  }
  var checkedFor = null;
  function check() {
    var s = student();
    if (!s || checkedFor === s.sid) return;
    checkedFor = s.sid;
    best = null;
    var loc = lget(localKey(s));
    if (loc && loc.f) best = { data: loc, savedAt: loc.ts, where: "local" };
    var finish = function () {
      paintLoad();
      if (!best) { setSt("아직 저장한 답이 없어요. 중간에 💾 중간 저장을 눌러 두세요."); return; }
      if (!changed()) apply(best, false);       // 아직 손대지 않은 화면이면 바로 이어서
      else { setSt("저장한 답이 있어요 → 📂 이어서 하기"); var lb = tools && tools.querySelector(".load"); if (lb) { lb.classList.remove("glow"); void lb.offsetWidth; lb.classList.add("glow"); } }
    };
    if (!URL_) { finish(); return; }
    setSt("저장한 답 찾는 중…");
    get({ action: "draftLoad", stu: s.sid, code: s.code, page: PAGE }).then(function (j) {
      if (j && j.ok && j.found && j.data) {
        var d = null; try { d = JSON.parse(j.data); } catch (e) {}
        if (d && (!best || (j.savedAt || 0) >= (best.savedAt || 0))) best = { data: d, savedAt: j.savedAt || d.ts, where: "server" };
      }
    }).catch(function () {}).then(finish);
  }
  function fillNames(s) {
    var v = { stuClass: s && s.cls, stuNumber: s && s.num, stuName: s && s.name, "ws-class": s && s.cls, "ws-number": s && s.num, "ws-name": s && s.name };
    Object.keys(v).forEach(function (id) {
      var e = document.getElementById(id); if (!e) return;
      if (s && v[id]) { if (!e.value || e.dataset.skFilled) { e.value = v[id]; e.dataset.skFilled = "1"; } }
      else if (e.dataset.skFilled) { e.value = ""; delete e.dataset.skFilled; }
    });
    var g = document.getElementById("ws-grade"); if (g && s && !g.value) g.value = String(GRADE);
  }

  /* 다른 연결창이 있으면 그 옆에, 없으면 이 파일의 연결창 */
  var host = null, own = null;
  function attach() {
    var lms = document.querySelector(".lms-bar"), g2 = document.querySelector(".g2-login .f"), kit = document.querySelector(".iq-link .iq-link-f");
    var s = student();
    if (lms) {
      // 연결창이 다시 그려질 때마다(로그인·바꾸기) 단추를 다시 붙임
      var rows = lms.querySelectorAll(".lms-row"), row = rows[rows.length - 1];
      if (s && row && !lms.contains(tools)) { tools = tools || makeTools(); row.appendChild(tools); paintLoad(); }
      if (!s && tools && lms.contains(tools)) tools.remove();
      host = lms;
    } else if (g2 || kit) {
      var box = g2 || kit;
      if (!tools) { tools = makeTools(); box.appendChild(tools); paintLoad(); }
      tools.style.display = s ? "" : "none";
      host = box;
    } else if (!own) {
      buildOwn();
    }
    if (own) paintOwn();
    fillNames(s);
    if (s) check(); else { checkedFor = null; best = null; }
  }
  function buildOwn() {
    css();
    own = document.createElement("div"); own.className = "sk-bar";
    own.innerHTML = '<div class="t"><b>🔗 내 학습 기록 연결</b><span class="st"></span></div>' +
      '<div class="f"><label>학년<input value="중' + GRADE + '" disabled></label>' +
      '<label>반<input class="cls" inputmode="numeric" maxlength="2"></label><label>번호<input class="num" inputmode="numeric" maxlength="2"></label>' +
      '<label class="lc">개인코드<input class="code" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="4자리"></label>' +
      '<button type="button" class="go">연결하기</button><button type="button" class="chg" hidden>다른 학생으로 바꾸기</button></div>';
    var q = function (x) { return own.querySelector(x); };
    tools = makeTools(); q(".f").appendChild(tools);
    q(".chg").addEventListener("click", function () { remember(null); attach(); q(".cls").focus(); });
    q(".code").addEventListener("keydown", function (e) { if (e.key === "Enter") q(".go").click(); });
    q(".go").addEventListener("click", function () {
      var c = q(".cls").value.trim(), n = q(".num").value.trim(), code = q(".code").value.trim(), st = q(".st");
      if (!c || !n || !code) { st.className = "st err"; st.textContent = "반, 번호, 개인코드를 모두 넣어 주세요. 개인코드는 선생님께 받은 4자리 숫자예요."; return; }
      if (!URL_) { st.className = "st err"; st.textContent = "이 워크시트의 학년 시트가 아직 연결되지 않았어요."; return; }
      q(".go").disabled = true; st.className = "st"; st.textContent = "개인코드 확인 중…";
      get({ action: "login", stu: sidOf(c, n), code: code }).then(function (j) {
        if (j && j.ok) { q(".code").value = ""; remember({ cls: String(Number(c)), num: String(Number(n)), name: j.name || "", code: code }); attach(); }
        else if (j && j.code === "auth") { st.className = "st err"; st.textContent = "❌ 반·번호 또는 개인코드가 맞지 않아요. 다시 확인해 주세요."; }
        else { st.className = "st err"; st.textContent = "❌ 지금은 개인코드를 확인할 수 없어요. 잠시 뒤 다시 눌러 주세요."; }
      }).catch(function () { st.className = "st err"; st.textContent = "❌ 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요."; })
        .then(function () { if (!student()) q(".go").disabled = false; });
    });
    var anchor = document.querySelector("main section, main .card, section.card, .lb-hero, section, .container, .wrap");
    if (anchor && anchor.parentNode) {
      // 맨 위 소개(hero) 다음, 첫 활동 앞에 둠
      var hero = document.querySelector(".lb-hero, header.hero, .hero");
      if (hero && hero.parentNode && hero.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING) hero.parentNode.insertBefore(own, hero.nextSibling);
      else anchor.parentNode.insertBefore(own, anchor);
    } else document.body.insertBefore(own, document.body.firstChild);
  }
  function paintOwn() {
    var q = function (x) { return own.querySelector(x); }, s = student(), st = q(".st");
    own.classList.toggle("on", !!s);
    q(".go").textContent = s ? "✓ 연결됨" : "연결하기"; q(".go").disabled = !!s; q(".go").classList.toggle("done", !!s);
    q(".chg").hidden = !s; q(".lc").hidden = !!s; q(".cls").readOnly = !!s; q(".num").readOnly = !!s;
    tools.style.display = s ? "" : "none";
    if (s) { q(".cls").value = s.cls; q(".num").value = s.num; st.className = "st"; st.textContent = "✅ " + s.cls + "반 " + s.num + "번 " + s.name + " · 💾 중간 저장하면 다음 시간에 이어서 할 수 있어요"; }
    else if (!/err/.test(st.className)) { st.className = "st"; st.textContent = "반·번호와 선생님께 받은 개인코드를 넣고 연결하면, 💾 중간 저장으로 다음 시간에 이어서 할 수 있어요."; }
  }

  function start() {
    css();
    base = snapshot();
    attach();
    // 다른 연결창은 늦게 그려지거나 로그인할 때 다시 그려지므로 지켜보다가 단추를 다시 붙임
    var mo = new MutationObserver(function () { clearTimeout(start.t); start.t = setTimeout(attach, 150); });
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("storage", function () { attach(); });
    setInterval(function () { var s = student(); if ((s ? s.sid : null) !== checkedFor) attach(); }, 1500);
  }
  function ready() { setTimeout(start, 500); }   // 페이지 스크립트가 화면을 다 그린 뒤
  if (document.readyState === "complete") ready(); else window.addEventListener("load", ready);

  window.SaveKit = { snapshot: snapshot, restore: restore, save: saveNow, student: student, page: PAGE, grade: GRADE };
})();
