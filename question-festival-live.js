// 질문탐구한마당 🃏 실시간 팀 테이블 — 실전 연습 워크시트(학생)와 교사용 테이블 화면이 함께 쓰는 그리기 코드
// 서버(Apps Script)에서 받은 글(events)·접속자(members)·방 상태(room)를 피드, 관심어 구름, 질문 모음, 포커 테이블로 보여 준다.
window.QFLive = (function(){
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const hhmm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const mmss = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
  const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  // 대회 1부 진행표 (실전 90분 기준, 분). 짧은 연습은 절반.
  const PLAN = [
    { at:0,   to:10,  name:'① 탐색 — 관심어 찾기', tip:'지문을 읽고 깊이 생각할 단어를 찾아요. 전자기기 금지!' },
    { at:10,  to:20,  name:'② 생성 — 개인별 질문 만들기', tip:'관심어를 넣어 한 사람이 2~3개씩 질문을 만들어요.' },
    { at:20,  to:25,  name:'🧑‍🏫 지도교사 찬스 ① (13:30~13:35)', tip:'질문 생성 후 선생님께 딱 한 번 물어볼 수 있어요.', chance:true },
    { at:25,  to:35,  name:'③ 선정 — 2개 고르고 다듬기 → 질문지 제출', tip:'탐구 시간과 방법을 생각해 2개를 고르고 다듬어 질문지를 내요.' },
    { at:35,  to:50,  name:'④ 탐구 — 검색·토의', tip:'질문지를 냈다면 이제 검색과 AI(뤼튼)를 쓸 수 있어요.' },
    { at:50,  to:55,  name:'🧑‍🏫 지도교사 찬스 ② (14:00~14:05)', tip:'탐구 중 선생님께 한 번 물어볼 수 있어요.', chance:true },
    { at:55,  to:70,  name:'④ 탐구 — 잠정적인 답 · 이어진 질문', tip:'2개 질문의 잠정적인 답과 탐구 중 생긴 또 다른 질문을 정리해요.' },
    { at:70,  to:90,  name:'⑤ 자료 제작 — 발표 슬라이드', tip:'PPT 10쪽 내외. 출처와 앱 사용 표기를 잊지 마세요.' },
    { at:90,  to:105, name:'휴식 · 제출물 업로드 (14:40~14:55)', tip:'발표 자료, 개인 성찰 일지, 팀 활동 보고서를 패들렛에 올려요.' },
    { at:105, to:110, name:'🧑‍🏫 지도교사 찬스 ③ (14:55~15:00)', tip:'발표를 위해 선생님께 한 번 물어볼 수 있어요.', chance:true },
    { at:110, to:110, name:'2부 발표 — 3분 발표 + 1분 즉답', tip:'발표 연습 타이머로 연습해요.' }
  ];
  const stage = (min, mode) => { const k = mode === 'short' ? 0.5 : 1; let cur = PLAN[0]; PLAN.forEach(s => { if(min >= s.at * k) cur = s; }); return cur; };
  // 방(room) 기준 지난 시간(초). offset = 서버 시각 - 이 기기 시각
  const elapsed = (room, offset) => {
    if(!room || !room.startAt) return 0;
    const now = room.pausedAt || (Date.now() + (offset || 0));
    return Math.max(0, (now - room.startAt - (room.pausedMs || 0)) / 1000);
  };
  const STATUS = { idle:'선생님이 아직 시작하지 않았어요', ready:'곧 시작해요', run:'진행 중', pause:'잠깐 멈춤', end:'1부 끝' };

  const KIND = {
    kw:   { label:'관심어', icon:'🔑' },
    q:    { label:'질문', icon:'❓' },
    pick: { label:'선정 질문', icon:'⭐' },
    ans:  { label:'잠정적인 답', icon:'💡' },
    next: { label:'이어진 질문', icon:'↪' },
    say:  { label:'생각', icon:'💬' },
    sys:  { label:'안내', icon:'📣' }
  };
  const hue = n => n === 'T' ? 42 : (Number(n) * 47 + 250) % 360;
  const av = (n, nm, size) => `<span class="lv-av" style="--h:${hue(n)}${size ? `;--s:${size}px` : ''}" title="${esc(nm || '')}">${n === 'T' ? '🧑‍🏫' : esc(n)}</span>`;

  // 글 목록 → 화면에 보일 항목 (같은 학생의 같은 칸(key)은 마지막 것만, 지운 것은 빼고, 공감 수를 센다)
  function model(events, rid){
    const items = new Map(), likes = {};
    (events || []).forEach(e => {
      if(rid != null && (e.r || '') !== rid) return;
      const id = e.n + '|' + (e.key || '#' + e.id);
      if(e.k === 'del'){ items.delete(id); return; }
      if(e.k === 'like'){ const set = likes[e.ref] || (likes[e.ref] = new Set()); if(e.x === '-') set.delete(e.n); else set.add(e.n); return; }
      const prev = items.get(id);
      items.delete(id);
      items.set(id, Object.assign({}, e, { uid:id, edited:!!prev }));
    });
    const list = [...items.values()];
    list.forEach(it => { const s = likes[it.uid]; it.likes = s ? s.size : 0; it.likers = s ? [...s] : []; });
    return list;
  }
  const canLike = it => it.k !== 'sys';

  function itemHTML(it, me){
    if(it.k === 'sys') return `<div class="lvf-sys">${esc(it.x)} <time>${hhmm(it.t)}</time></div>`;
    const K = KIND[it.k] || KIND.say, mine = me && String(it.n) === String(me), liked = me && it.likers.includes(String(me));
    return `<div class="lvf-it k-${it.k}${mine ? ' mine' : ''}${it.n === 'T' ? ' teacher' : ''}">${av(it.n, it.nm)}
      <div class="lvf-bd"><div class="lvf-hd"><b>${esc(it.nm)}</b><span class="lvf-k">${K.icon} ${K.label}</span>${it.edited ? '<i>고침</i>' : ''}<time>${hhmm(it.t)}</time></div>
      <div class="lvf-x">${esc(it.x)}</div>${it.s ? `<div class="lvf-s">${it.k === 'ans' || it.k === 'next' ? '↳ ' : ''}${esc(it.s)}</div>` : ''}</div>
      ${canLike(it) ? `<button type="button" class="lvf-like${liked ? ' on' : ''}" data-like="${esc(it.uid)}" data-liked="${liked ? 1 : 0}" title="공감해요"${mine ? ' disabled' : ''}>👍${it.likes ? ' ' + it.likes : ''}</button>` : ''}
    </div>`;
  }
  function feedHTML(list, me, kinds){
    const xs = kinds ? list.filter(it => kinds.includes(it.k)) : list;
    return xs.length ? xs.map(it => itemHTML(it, me)).join('') : '<p class="lv-empty">아직 올라온 글이 없어요.</p>';
  }
  // 관심어 구름: 여러 사람이 고른 단어일수록 크게
  function cloudData(list){
    const m = new Map();
    list.filter(it => it.k === 'kw').forEach(it => {
      const w = it.x.trim(); if(!w) return;
      const o = m.get(w) || { w, who:new Set(), likes:0 };
      o.who.add(it.nm); o.likes += it.likes; m.set(w, o);
    });
    return [...m.values()].map(o => ({ w:o.w, n:o.who.size, who:[...o.who], score:o.who.size * 2 + o.likes })).sort((a, b) => b.score - a.score || a.w.localeCompare(b.w));
  }
  const CLOUD_COLORS = ['#F2C46B', '#8FD3B6', '#B9A8FF', '#FF9E9E', '#8EC5FF', '#FFD08A', '#C6F08B'];
  function cloudHTML(list, max, light){
    const d = cloudData(list).slice(0, max || 40);
    if(!d.length) return '<p class="lv-empty">관심어가 올라오면 여기에 구름처럼 모여요.</p>';
    const top = Math.max(...d.map(x => x.score)), low = Math.min(...d.map(x => x.score));
    // 큰 단어가 가운데 오도록 섞어서 놓는다
    const order = []; d.forEach((x, i) => { if(i % 2) order.push(x); else order.unshift(x); });
    return `<div class="lv-cloud${light ? ' light' : ''}">${order.map(x => {
      const r = top === low ? 0.5 : (x.score - low) / (top - low), i = d.indexOf(x);
      return `<span style="font-size:${(1 + r * 1.6).toFixed(2)}em;color:${light ? ['#4B3A8C', '#245B3A', '#8A5A00', '#B0522F', '#2F6FDB'][i % 5] : CLOUD_COLORS[i % CLOUD_COLORS.length]}" title="${esc(x.who.join(', '))}">${esc(x.w)}${x.n > 1 ? `<sup>${x.n}</sup>` : ''}</span>`;
    }).join('')}</div>`;
  }
  // 질문 모음: 공감 많은 순
  function questionsHTML(list, me){
    const qs = list.filter(it => ['q', 'pick', 'next'].includes(it.k)).sort((a, b) => b.likes - a.likes || b.id - a.id);
    return qs.length ? qs.map(it => itemHTML(it, me)).join('') : '<p class="lv-empty">질문이 올라오면 공감 많은 순으로 모여요.</p>';
  }
  const stats = st => {
    st = st || {};
    const b = [];
    if(st.kw) b.push(`🔑${st.kw}`);
    if(st.q) b.push(`❓${st.q}`);
    if(st.sheet) b.push('📮'); else if(st.pick) b.push(`⭐${st.pick}`);
    if(st.ans) b.push(`💡${st.ans}`);
    if(st.next) b.push(`↪${st.next}`);
    return b.join(' ') || '준비 중';
  };
  // 자리: 교사 화면은 명단 전체(접속 안 한 학생은 흐리게), 학생 화면은 한 번이라도 들어온 학생
  function seats(members, roster){
    const on = {}; (members || []).forEach(m => { on[m.n] = m; });
    const base = roster && roster.length ? roster.map(r => ({ n:String(r.num), nm:r.name })) : (members || []).filter(m => m.n !== 'T').map(m => ({ n:String(m.n), nm:m.nm }));
    const out = base.map(s => Object.assign({ on:false, st:{} }, s, on[s.n] || {}, { nm:s.nm || (on[s.n] || {}).nm }));
    return out.sort((a, b) => Number(a.n) - Number(b.n));
  }
  function seatsHTML(members, me, roster){
    const ss = seats(members, roster), T = (members || []).find(m => m.n === 'T');
    return (T ? `<span class="lv-seat${T.on ? ' on' : ''}">${av('T', '선생님')}<b>선생님</b></span>` : '') +
      ss.map(s => `<span class="lv-seat${s.on ? ' on' : ''}${String(s.n) === String(me) ? ' me' : ''}" title="${esc(stats(s.st))}">${av(s.n, s.nm)}<b>${esc(s.nm)}</b></span>`).join('');
  }

  // 🃏 포커 테이블: 가운데 펠트에 지문·시간·관심어 구름·질문 카드, 둘레에 학생 자리
  function tableHTML(o){
    const list = o.list || [], ss = seats(o.members, o.roster), room = o.room || {}, me = o.me;
    // 내 자리가 맨 아래 가운데 오도록 돌린다
    let order = ss;
    const mi = ss.findIndex(s => String(s.n) === String(me));
    if(mi >= 0){ const half = Math.floor(ss.length / 2); order = ss.map((_, i) => ss[(mi - half + i + ss.length * 2) % ss.length]); }
    const N = order.length || 1, latest = {};
    list.forEach(it => { if(it.k !== 'sys') latest[it.n] = it; });
    const seatHTML = order.map((s, i) => {
      const deg = -62 + 304 * (i + 0.5) / N, rad = deg * Math.PI / 180;   // 위쪽 가운데(선생님 자리)는 비운다
      const x = 50 + 45.5 * Math.cos(rad), y = 50 + 43 * Math.sin(rad), last = latest[s.n];
      return `<div class="qft-seat${s.on ? ' on' : ''}${String(s.n) === String(me) ? ' me' : ''}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%">
        <div class="qft-who">${av(s.n, s.nm, 34)}<div><b>${esc(s.nm)}</b><small>${s.on ? esc(stats(s.st)) : '접속 안 함'}</small></div></div>
        ${last ? `<div class="qft-bub"><i>${(KIND[last.k] || KIND.say).icon}</i>${esc(cut(last.x, 46))}</div>` : ''}
      </div>`;
    }).join('');
    const T = (o.members || []).find(m => m.n === 'T'), tLast = latest.T;
    const dealer = `<div class="qft-seat dealer${T && T.on ? ' on' : ''}" style="left:50%;top:6.5%"><div class="qft-who">${av('T', '선생님', 34)}<div><b>선생님</b><small>${esc(STATUS[room.status] || '')}</small></div></div>${tLast ? `<div class="qft-bub"><i>📣</i>${esc(cut(tLast.x, 50))}</div>` : ''}</div>`;
    // 같은 글(질문을 골라 선정 질문이 된 것 등)은 카드 한 장만
    const seen = new Set(), cards = list.filter(it => ['q', 'pick', 'next'].includes(it.k)).sort((a, b) => b.likes - a.likes || (b.k === 'pick') - (a.k === 'pick') || b.id - a.id)
      .filter(it => { const k = it.x.replace(/\s+/g, ''); if(seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
    const ps = o.passage, sec = elapsed(room, o.offset), st = room.startAt ? stage(sec / 60, room.mode) : null;
    return `<div class="qft">
      <div class="qft-felt"><div class="qft-center">
        <div class="qft-top">${ps ? `<span class="qft-no">지문 ${ps.no}번</span> ${esc(ps.icon || '')} 『${esc(ps.book || '')}』 <b>${esc(ps.title || '')}</b>` : `<span class="qft-no">🃏</span> ${esc(STATUS[room.status] || '')}`}</div>
        ${room.startAt ? `<div class="qft-clock"><b>${mmss(sec)}</b><span>${room.status === 'pause' ? '⏸ 멈춤 · ' : room.status === 'end' ? '■ 끝 · ' : ''}${esc(st.name)}</span></div>` : ''}
        <div class="qft-cloud">${cloudHTML(list, 16)}</div>
        <div class="qft-cards">${cards.map((c, i) => `<div class="qft-card" style="--r:${[-4, 3, -2, 5][i]}deg"><small>${(KIND[c.k] || {}).icon} ${esc(c.nm)}${c.likes ? ` · 👍${c.likes}` : ''}</small>${esc(cut(c.x, 70))}</div>`).join('')}</div>
      </div></div>
      ${dealer}${seatHTML}
    </div>`;
  }

  const CSS = `
  .lv-av{ --s:26px; width:var(--s); height:var(--s); flex:none; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:calc(var(--s) * .44); font-weight:900; color:#fff; background:hsl(var(--h) 52% 46%); box-shadow:inset 0 -2px 0 rgba(0,0,0,.18); }
  .lv-empty{ color:#8A8FA0; font-size:13px; text-align:center; margin:18px 0; }
  .lvf-it{ display:flex; gap:8px; align-items:flex-start; padding:8px 8px; border-radius:12px; background:#fff; border:1px solid #ECE8DC; margin-bottom:6px; animation:lvIn .35s ease; }
  .lvf-it.mine{ background:#F6F3FF; border-color:#DCD3F7; }
  .lvf-it.teacher{ background:#FFF8E5; border-color:#F2D58F; }
  @keyframes lvIn{ from{ opacity:0; transform:translateY(6px); } to{ opacity:1; transform:none; } }
  .lvf-bd{ flex:1; min-width:0; }
  .lvf-hd{ display:flex; gap:6px; align-items:center; font-size:11.5px; color:#6B7080; flex-wrap:wrap; }
  .lvf-hd b{ color:#1F2430; font-size:12.5px; }
  .lvf-hd i{ font-style:normal; font-size:10.5px; background:#EEF0FA; color:#3b3f8f; border-radius:99px; padding:0 6px; }
  .lvf-hd time{ margin-left:auto; font-size:11px; }
  .lvf-k{ font-weight:800; }
  .k-kw .lvf-k{ color:#8A5A00; } .k-q .lvf-k, .k-pick .lvf-k{ color:#5b21b6; } .k-ans .lvf-k{ color:#245B3A; } .k-next .lvf-k{ color:#2F6FDB; } .k-say .lvf-k{ color:#B0522F; }
  .lvf-x{ font-size:14px; line-height:1.5; word-break:keep-all; overflow-wrap:anywhere; color:#1F2430; }
  .k-kw .lvf-x{ font-weight:800; }
  .lvf-s{ font-size:12.5px; color:#5B6172; line-height:1.5; margin-top:2px; overflow-wrap:anywhere; }
  .lvf-like{ all:unset; cursor:pointer; font-size:12px; font-weight:800; border:1px solid #E4DFD2; border-radius:99px; padding:2px 8px; color:#5B6172; background:#fff; white-space:nowrap; }
  .lvf-like.on{ background:#FFF1C2; border-color:#F2C46B; color:#5B3B00; }
  .lvf-like:disabled{ cursor:default; opacity:.6; }
  .lvf-sys{ text-align:center; font-size:12px; font-weight:800; color:#8A5A00; background:#FFF6DD; border-radius:99px; padding:4px 10px; margin:4px auto 8px; width:fit-content; max-width:100%; }
  .lvf-sys time{ font-weight:500; color:#A08040; margin-left:4px; }
  .lv-cloud{ display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:4px 12px; line-height:1.15; padding:6px; font-weight:900; }
  .lv-cloud span{ cursor:default; }
  .lv-cloud sup{ font-size:.45em; opacity:.8; margin-left:1px; }
  .lv-seat{ display:inline-flex; align-items:center; gap:4px; font-size:12px; padding:3px 8px 3px 3px; border-radius:99px; background:#F3F0E6; opacity:.5; position:relative; }
  .lv-seat.on{ opacity:1; background:#E8F6EE; }
  .lv-seat.on::after{ content:''; position:absolute; left:20px; top:2px; width:8px; height:8px; border-radius:50%; background:#22C55E; border:1.5px solid #fff; }
  .lv-seat.me b{ color:#5b21b6; }
  /* 포커 테이블 */
  .qft{ position:relative; width:100%; aspect-ratio:16 / 10; min-height:520px; }
  .qft-felt{ position:absolute; inset:14% 12.5%; border-radius:50%; background:radial-gradient(ellipse at 50% 40%, #2E7D5B 0%, #1E5E44 55%, #154532 100%); box-shadow:0 0 0 12px #6B4426, 0 0 0 15px #3E2614, 0 18px 40px rgba(0,0,0,.45), inset 0 0 60px rgba(0,0,0,.35); display:flex; align-items:center; justify-content:center; }
  .qft-center{ width:78%; max-height:88%; overflow:hidden; text-align:center; color:#F4F1E6; display:flex; flex-direction:column; align-items:center; gap:6px; }
  .qft-top{ font-size:14px; color:#E9F5EE; }
  .qft-top b{ color:#fff; }
  .qft-no{ display:inline-block; background:#100F24; color:#F2C46B; border-radius:8px; padding:1px 9px; font-weight:900; margin-right:4px; }
  .qft-clock{ display:flex; gap:10px; align-items:baseline; justify-content:center; flex-wrap:wrap; }
  .qft-clock b{ font-size:30px; font-weight:900; color:#F2C46B; font-variant-numeric:tabular-nums; }
  .qft-clock span{ font-size:13px; color:#D7EEE2; }
  .qft-cloud{ width:100%; font-size:15px; }
  .qft-cloud .lv-empty{ color:#BFE3D0; margin:6px 0; }
  .qft-cards{ display:flex; gap:10px; justify-content:center; flex-wrap:wrap; }
  .qft-card{ width:150px; background:#FFFDF7; color:#1F2430; border-radius:10px; padding:8px 10px; font-size:12.5px; line-height:1.45; text-align:left; transform:rotate(var(--r)); box-shadow:0 6px 14px rgba(0,0,0,.35); border:1px solid #E8DFC8; }
  .qft-card small{ display:block; font-size:10.5px; color:#6B7080; font-weight:800; margin-bottom:2px; }
  .qft-seat{ position:absolute; transform:translate(-50%,-50%); width:158px; display:flex; flex-direction:column; align-items:center; gap:4px; opacity:.45; transition:opacity .3s; }
  .qft-seat.on{ opacity:1; }
  .qft-who{ display:flex; align-items:center; gap:6px; background:#1B1A3A; color:#fff; border:2px solid #3A3870; border-radius:999px; padding:3px 12px 3px 3px; box-shadow:0 6px 14px rgba(0,0,0,.3); max-width:100%; }
  .qft-seat.on .qft-who{ border-color:#22C55E; }
  .qft-seat.me .qft-who{ border-color:#F2C46B; box-shadow:0 0 0 3px rgba(242,196,107,.35), 0 6px 14px rgba(0,0,0,.3); }
  .qft-seat.dealer .qft-who{ background:#3E2614; border-color:#F2C46B; }
  .qft-who b{ display:block; font-size:13px; line-height:1.2; white-space:nowrap; }
  .qft-who small{ display:block; font-size:10.5px; color:#CFCBEA; white-space:nowrap; }
  .qft-bub{ background:#fff; color:#1F2430; border-radius:12px; padding:5px 9px; font-size:11.5px; line-height:1.4; box-shadow:0 4px 12px rgba(0,0,0,.25); max-width:158px; animation:lvIn .35s ease; }
  .qft-bub i{ font-style:normal; margin-right:3px; }
  @media (max-width:760px){
    .qft{ aspect-ratio:auto; min-height:0; display:flex; flex-direction:column; gap:8px; }
    .qft-felt{ position:relative; inset:auto; border-radius:28px; padding:16px 10px; order:-1; box-shadow:0 0 0 6px #6B4426, 0 10px 24px rgba(0,0,0,.35); margin:6px; }
    .qft-center{ width:100%; }
    .qft-seat{ position:static; transform:none; width:auto; flex-direction:row; align-items:center; }
    .qft-bub{ max-width:none; flex:1; }
  }`;
  function css(){ if(document.getElementById('qflive-css')) return; const s = document.createElement('style'); s.id = 'qflive-css'; s.textContent = CSS; document.head.appendChild(s); }

  return { PLAN, stage, elapsed, STATUS, KIND, model, feedHTML, cloudHTML, cloudData, questionsHTML, seatsHTML, seats, tableHTML, stats, css, esc, hhmm, mmss };
})();
