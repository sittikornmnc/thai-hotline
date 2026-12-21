/* สายด่วนไทย — เว็บรวมเบอร์หน่วยงาน
 * เว็บแบบ static ทำงานบน GitHub Pages ได้เลย ไม่ต้องมีเซิร์ฟเวอร์
 * - ข้อมูลเบอร์อยู่ในไฟล์ data.json
 * - ระบบสมาชิกเก็บในเบราว์เซอร์ (localStorage) ของผู้ใช้แต่ละคน
 * - หลังบ้านแก้ไขข้อมูล แล้วกด "เผยแพร่" เพื่อบันทึก data.json ขึ้น GitHub
 */
(() => {
  'use strict';

  const DEFAULT_ADMIN_PASSWORD = '1234';
  const K = {
    users: 'th_users',
    session: 'th_session',
    favs: 'th_favs',
    theme: 'th_theme',
    draft: 'th_draft',
    adminPw: 'th_admin_pw',
    adminOk: 'th_admin_ok',
    recent: 'th_recent',
    ghToken: 'th_gh_token',
    ghRepo: 'th_gh_repo',
  };

  // ---------- ตัวช่วย ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const telHref = (p) => 'tel:' + String(p).replace(/[^\d+]/g, '');
  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const norm = (s) => String(s || '').toLowerCase().replace(/[\s\-()]/g, '');

  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2200);
  }

  function showView(name) {
    $$('.view').forEach((v) => (v.hidden = v.id !== 'view-' + name));
    window.scrollTo(0, 0);
  }

  // ---------- ธีม ----------
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    $('meta[name="theme-color"]').content = t === 'dark' ? '#0b0b0d' : '#ffffff';
  }
  applyTheme(load(K.theme, matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('#btn-theme').onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    save(K.theme, next);
    applyTheme(next);
  };

  // ---------- ข้อมูล ----------
  let published = null; // ข้อมูลจาก data.json
  let data = null;       // ข้อมูลที่ใช้แสดง (ฉบับร่างของแอดมิน ถ้ามี)

  async function loadData() {
    try {
      const res = await fetch('data.json?v=' + Date.now(), { cache: 'no-store' });
      published = await res.json();
    } catch {
      published = { updated: '', categories: [], contacts: [] };
      toast('โหลดข้อมูลไม่สำเร็จ');
    }
    data = load(K.draft, null) || structuredClone(published);
  }
  const hasDraft = () => !!localStorage.getItem(K.draft);
  function saveDraft() {
    data.updated = new Date().toISOString().slice(0, 10);
    save(K.draft, data);
  }
  const catOf = (id) => data.categories.find((c) => c.id === id) || { name: 'อื่น ๆ', icon: '📌' };

  // ---------- สมาชิก ----------
  let guest = false;
  const currentUser = () => {
    const s = load(K.session, null);
    return s && load(K.users, {})[s] ? { username: s, ...load(K.users, {})[s] } : null;
  };

  $$('.auth .tab').forEach((b) => (b.onclick = () => {
    $$('.auth .tab').forEach((x) => x.classList.toggle('active', x === b));
    $('#form-login').hidden = b.dataset.tab !== 'login';
    $('#form-register').hidden = b.dataset.tab !== 'register';
  }));

  function formError(form, msg) {
    const e = $('.error', form);
    e.textContent = msg;
    e.hidden = !msg;
  }

  $('#form-register').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const username = f.username.value.trim().toLowerCase();
    const users = load(K.users, {});
    if (users[username]) return formError(f, 'ชื่อผู้ใช้นี้ถูกใช้แล้ว');
    const salt = crypto.getRandomValues(new Uint32Array(2)).join('');
    users[username] = {
      display: f.display.value.trim(),
      salt,
      hash: await sha256(salt + f.password.value),
      created: new Date().toISOString(),
    };
    save(K.users, users);
    save(K.session, username);
    f.reset();
    formError(f, '');
    enterApp();
    toast('สมัครสมาชิกสำเร็จ ยินดีต้อนรับ');
  };

  $('#form-login').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const username = f.username.value.trim().toLowerCase();
    const u = load(K.users, {})[username];
    if (!u || u.hash !== (await sha256(u.salt + f.password.value))) {
      return formError(f, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }
    save(K.session, username);
    f.reset();
    formError(f, '');
    enterApp();
  };

  $('#btn-guest').onclick = () => {
    guest = true;
    activeCat = 'emergency';
    enterApp();
  };

  function logout() {
    localStorage.removeItem(K.session);
    sessionStorage.removeItem(K.adminOk);
    guest = false;
    activeCat = 'all';
    query = '';
    $('#search').value = '';
    showView('auth');
  }

  // ---------- หน้าหลัก ----------
  let activeCat = 'all';
  let query = '';

  function enterApp() {
    const u = currentUser();
    $('#menu-user').innerHTML = guest
      ? 'โหมดผู้เยี่ยมชม (ดูเฉพาะเบอร์ฉุกเฉิน)'
      : `สวัสดี <b>${esc(u.display)}</b>`;
    $('[data-action="logout"]').textContent = guest ? '→ เข้าสู่ระบบ' : '↩︎ ออกจากระบบ';
    $('[data-action="admin"]').hidden = guest;
    $('.search').hidden = guest;
    showView('app');
    renderApp();
  }

  const favs = () => load(K.favs, []);
  function toggleFav(id) {
    const f = favs();
    const i = f.indexOf(id);
    i >= 0 ? f.splice(i, 1) : f.push(id);
    save(K.favs, f);
    toast(i >= 0 ? 'นำออกจากรายการโปรดแล้ว' : 'เพิ่มในรายการโปรดแล้ว ⭐');
    renderApp();
  }

  function itemHTML(c, { admin = false } = {}) {
    if (admin) {
      const cat = catOf(c.category);
      const sub = [cat.icon + ' ' + cat.name, c.note].filter(Boolean).join(' · ');
      return `<div class="item">
        <div class="item-body">
          <div class="item-name">${esc(c.name)}</div>
          <div class="item-sub"><span class="item-phone">${esc(c.phone)}</span> · ${esc(sub)}</div>
        </div>
        <div class="item-actions">
          <button class="act" data-edit="${esc(c.id)}" title="แก้ไข">✏️</button>
          <button class="act" data-del="${esc(c.id)}" title="ลบ">🗑️</button>
        </div>
      </div>`;
    }
    const isFav = favs().includes(c.id);
    return `<div class="item tappable" data-open="${esc(c.id)}">
      <div class="item-body">
        <div class="item-name">${isFav ? '<span class="star">★</span> ' : ''}${hl(c.name)}</div>
        ${c.note ? `<div class="item-sub">${esc(c.note)}</div>` : ''}
      </div>
      <a class="call-pill" href="${telHref(c.phone)}" data-call="${esc(c.id)}">${hl(c.phone)}</a>
    </div>`;
  }

  // ไฮไลต์คำที่ค้นหา
  function hl(text) {
    const t = esc(text);
    const q = query.trim();
    if (!q) return t;
    const i = t.toLowerCase().indexOf(esc(q).toLowerCase());
    return i < 0 ? t : t.slice(0, i) + '<mark>' + t.slice(i, i + esc(q).length) + '</mark>' + t.slice(i + esc(q).length);
  }

  // ---------- โทรล่าสุด (บันทึกอัตโนมัติ) ----------
  const recents = () => load(K.recent, []).filter((id) => data.contacts.some((c) => c.id === id));
  function recordCall(id) {
    if (!id) return;
    save(K.recent, [id, ...load(K.recent, []).filter((x) => x !== id)].slice(0, 5));
    setTimeout(renderApp, 300);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-call]');
    if (a) recordCall(a.dataset.call);
  });

  function renderApp() {
    // แถบเบอร์ฉุกเฉิน
    $('#emergency-bar').innerHTML = data.contacts
      .filter((c) => c.category === 'emergency')
      .slice(0, 6)
      .map((c) => `<a class="sos" href="${telHref(c.phone)}" data-call="${esc(c.id)}"><b>${esc(c.phone)}</b><small>${esc(c.name.replace(/\s*\(.*\)/, ''))}</small></a>`)
      .join('');

    // ชิปหมวดหมู่
    const chips = guest ? [] : [
      { id: 'all', name: 'ทั้งหมด', icon: '' },
      { id: 'fav', name: 'รายการโปรด', icon: '⭐' },
      ...data.categories,
    ];
    $('#chips').innerHTML = chips
      .map((c) => `<button class="chip ${activeCat === c.id ? 'active' : ''}" data-cat="${esc(c.id)}">${esc(c.icon)} ${esc(c.name)}</button>`)
      .join('');

    // กรองข้อมูล
    const q = norm(query);
    const f = favs();
    let list = data.contacts.filter((c) => {
      if (activeCat === 'fav' && !f.includes(c.id)) return false;
      if (activeCat !== 'all' && activeCat !== 'fav' && c.category !== activeCat) return false;
      if (q && !norm(c.name + c.phone + c.note + catOf(c.category).name).includes(q)) return false;
      return true;
    });

    // จัดกลุ่มตามหมวดหมู่
    const order = data.categories.map((c) => c.id);
    const groups = {};
    list.forEach((c) => (groups[c.category] ||= []).push(c));
    const keys = Object.keys(groups).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const rec = !guest && activeCat === 'all' && !q ? recents().map((id) => data.contacts.find((c) => c.id === id)) : [];
    const recentHTML = rec.length
      ? `<div class="group-title">🕘 โทรล่าสุด <button class="link small" id="btn-clear-recent">ล้าง</button></div>
         <div class="card group">${rec.map((c) => itemHTML(c)).join('')}</div>`
      : '';
    $('#list').innerHTML = recentHTML + keys
      .map((k) => `<div class="group-title">${esc(catOf(k).icon)} ${esc(catOf(k).name)}</div>
        <div class="card group">${groups[k].map((c) => itemHTML(c)).join('')}</div>`)
      .join('') + (guest ? `<p class="empty">เข้าสู่ระบบเพื่อดูเบอร์ทั้งหมด ${data.contacts.length} หน่วยงาน</p>` : '');
    $('#empty').hidden = list.length > 0 || guest;
    $('#empty').textContent = activeCat === 'fav' && !q ? 'ยังไม่มีรายการโปรด กด ☆ เพื่อเพิ่ม' : 'ไม่พบข้อมูลที่ค้นหา';
    $('#updated').textContent = data.updated || '-';
  }

  $('#search').oninput = (e) => { query = e.target.value; renderApp(); };
  $('#chips').onclick = (e) => {
    const b = e.target.closest('[data-cat]');
    if (b) { activeCat = b.dataset.cat; renderApp(); }
  };
  $('#list').onclick = (e) => {
    if (e.target.closest('#btn-clear-recent')) { localStorage.removeItem(K.recent); return renderApp(); }
    if (e.target.closest('a')) return;
    const row = e.target.closest('[data-open]');
    if (row) openSheet(row.dataset.open);
  };

  // ---------- เมนูของแต่ละเบอร์ ----------
  let sheetId = null;
  function openSheet(id) {
    const c = data.contacts.find((x) => x.id === id);
    if (!c) return;
    sheetId = id;
    const cat = catOf(c.category);
    $('#sheet-cat').textContent = cat.icon + ' ' + cat.name;
    $('#sheet-name').textContent = c.name;
    $('#sheet-note').textContent = c.note || '';
    $('#sheet-call').href = telHref(c.phone);
    $('#sheet-call').dataset.call = c.id;
    $('#sheet-call span').textContent = c.phone;
    $('#sheet-fav').textContent = favs().includes(id) ? '★ นำออกจากโปรด' : '☆ เพิ่มในโปรด';
    $('#modal-sheet').hidden = false;
  }
  $('#modal-sheet').addEventListener('click', async (e) => {
    const c = data.contacts.find((x) => x.id === sheetId);
    const act = e.target.closest('[data-sheet]')?.dataset.sheet;
    if (!c || !act) return;
    if (act === 'fav') { toggleFav(c.id); $('#modal-sheet').hidden = true; }
    if (act === 'copy') {
      try { await navigator.clipboard.writeText(c.phone); toast('คัดลอก ' + c.phone + ' แล้ว'); }
      catch { toast('คัดลอกไม่สำเร็จ'); }
    }
    if (act === 'share') {
      const text = `${c.name} โทร ${c.phone}`;
      if (navigator.share) navigator.share({ title: c.name, text, url: location.href }).catch(() => {});
      else { await navigator.clipboard.writeText(text + '\n' + location.href).catch(() => {}); toast('คัดลอกข้อความสำหรับแชร์แล้ว'); }
    }
  });

  // กด / เพื่อค้นหา
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.target.closest('input, textarea, select') && !$('#view-app').hidden && !guest) {
      e.preventDefault();
      $('#search').focus();
    }
  });

  // เมนู
  $('#btn-menu').onclick = (e) => { e.stopPropagation(); $('#menu').hidden = !$('#menu').hidden; };
  document.addEventListener('click', (e) => { if (!e.target.closest('#menu')) $('#menu').hidden = true; });
  $('#menu').onclick = (e) => {
    const a = e.target.closest('[data-action]')?.dataset.action;
    $('#menu').hidden = true;
    if (a === 'logout') logout();
    if (a === 'admin') openAdmin();
    if (a === 'install' && installPrompt) { installPrompt.prompt(); installPrompt = null; $('[data-action="install"]').hidden = true; }
  };

  // ---------- Modal ----------
  function openModal(id) { $(id).hidden = false; setTimeout(() => $('input', $(id))?.focus(), 30); }
  function closeModal(el) { el.closest('.modal').hidden = true; }
  $$('.modal').forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.modal').forEach((m) => (m.hidden = true)); });

  // ---------- หลังบ้าน ----------
  async function adminHash() { return load(K.adminPw, null) || sha256(DEFAULT_ADMIN_PASSWORD); }

  function openAdmin() {
    if (sessionStorage.getItem(K.adminOk)) return enterAdmin();
    formError($('#form-admin-login'), '');
    $('#form-admin-login').reset();
    openModal('#modal-adminpw');
  }

  $('#form-admin-login').onsubmit = async (e) => {
    e.preventDefault();
    if ((await sha256(e.target.pw.value)) !== (await adminHash())) {
      return formError(e.target, 'รหัสผ่านไม่ถูกต้อง');
    }
    sessionStorage.setItem(K.adminOk, '1');
    closeModal(e.target);
    enterAdmin();
  };

  function enterAdmin() {
    showView('admin');
    renderAdmin();
  }

  $('#btn-admin-exit').onclick = () => { enterApp(); };

  $$('.admin-tabs .tab').forEach((b) => (b.onclick = () => {
    $$('.admin-tabs .tab').forEach((x) => x.classList.toggle('active', x === b));
    $$('.apanel').forEach((p) => (p.hidden = p.dataset.apanel !== b.dataset.atab));
    renderAdmin();
  }));

  let adminQuery = '';
  $('#admin-search').oninput = (e) => { adminQuery = e.target.value; renderAdmin(); };

  function renderAdmin() {
    const q = norm(adminQuery);
    $('#admin-list').innerHTML = data.contacts
      .filter((c) => !q || norm(c.name + c.phone + c.note).includes(q))
      .map((c) => itemHTML(c, { admin: true }))
      .join('') || '';

    $('#cat-list').innerHTML = data.categories
      .map((c) => {
        const n = data.contacts.filter((x) => x.category === c.id).length;
        return `<div class="item"><div class="item-icon">${esc(c.icon)}</div>
          <div class="item-body"><div class="item-name">${esc(c.name)}</div><div class="item-sub">${n} เบอร์</div></div>
          <div class="item-actions">
            <button class="act" data-catup="${esc(c.id)}" title="เลื่อนขึ้น">↑</button>
            <button class="act" data-catedit="${esc(c.id)}" title="เปลี่ยนชื่อ">✏️</button>
            <button class="act" data-catdel="${esc(c.id)}" title="ลบ">🗑️</button>
          </div></div>`;
      })
      .join('');

    const users = load(K.users, {});
    $('#user-list').innerHTML = Object.entries(users)
      .map(([name, u]) => `<div class="item"><div class="item-icon">👤</div>
        <div class="item-body"><div class="item-name">${esc(u.display)}</div>
        <div class="item-sub">@${esc(name)} · สมัคร ${esc((u.created || '').slice(0, 10))}</div></div>
        <div class="item-actions"><button class="act" data-userdel="${esc(name)}" title="ลบสมาชิก">🗑️</button></div></div>`)
      .join('');

    $('#pub-status').textContent = hasDraft()
      ? `⚠️ มีการแก้ไขที่ยังไม่ได้เผยแพร่ (เห็นเฉพาะเบราว์เซอร์นี้) · ทั้งหมด ${data.contacts.length} เบอร์`
      : `✅ ข้อมูลตรงกับที่เผยแพร่แล้ว · ทั้งหมด ${data.contacts.length} เบอร์`;
    $('#gh-token').value = load(K.ghToken, '');
    $('#gh-repo').value = load(K.ghRepo, '') || guessRepo();
  }

  function guessRepo() {
    const m = location.hostname.match(/^([^.]+)\.github\.io$/);
    if (!m) return '';
    const path = location.pathname.split('/').filter(Boolean)[0];
    return m[1] + '/' + (path && !path.includes('.') ? path : m[1] + '.github.io');
  }

  // เพิ่ม/แก้ไขเบอร์
  let editingId = null;
  function openEdit(c) {
    editingId = c?.id || null;
    $('#edit-title').textContent = c ? 'แก้ไขเบอร์' : 'เพิ่มเบอร์';
    $('#edit-cat').innerHTML = data.categories.map((x) => `<option value="${esc(x.id)}">${esc(x.icon)} ${esc(x.name)}</option>`).join('');
    const f = $('#form-edit');
    f.name.value = c?.name || '';
    f.phone.value = c?.phone || '';
    f.category.value = c?.category || data.categories[0]?.id || '';
    f.note.value = c?.note || '';
    catTouched = false;
    dupWarning();
    openModal('#modal-edit');
  }
  // เดาหมวดหมู่จากชื่อหน่วยงานอัตโนมัติ
  const CAT_HINTS = [
    ['emergency', /ฉุกเฉิน|ดับเพลิง|ไฟไหม้|กู้ภัย|กู้ชีพ|กู้ชีวิต|ภัยพิบัติ|สาธารณภัย/],
    ['police', /ตำรวจ|ป\.ป\.ส|โจร|มิจฉาชีพ|ฉ้อโกง|ยาเสพติด|สภ\.|สน\./],
    ['health', /โรงพยาบาล|รพ\.|สุขภาพ|แพทย์|โรค|อย\.|สปสช|คลินิก|ยา/],
    ['utility', /ไฟฟ้า|ประปา|น้ำประปา|กฟ|กปน|กปภ/],
    ['transport', /ขนส่ง|รถไฟ|ทางหลวง|การบิน|สนามบิน|ท่าอากาศยาน|BTS|MRT|รถไฟฟ้า|จราจร|แท็กซี่|เรือ/i],
    ['finance', /ธนาคาร|ประกัน|ก\.ล\.ต|ผู้บริโภค|สคบ|บัตรเครดิต|การเงิน/],
    ['social', /ช่วยเหลือ|มูลนิธิ|พม\.|ผู้สูงอายุ|เด็ก|สตรี|คนพิการ/],
    ['gov', /กรม|กระทรวง|สำนักงาน|ศูนย์|เขต|อำเภอ|จังหวัด|เทศบาล|อบต/],
  ];
  let catTouched = false;
  $('#form-edit').name.addEventListener('input', (e) => {
    if (catTouched || editingId) return;
    const hit = CAT_HINTS.find(([id, re]) => re.test(e.target.value) && data.categories.some((c) => c.id === id));
    if (hit) $('#edit-cat').value = hit[0];
  });
  $('#edit-cat').addEventListener('change', () => (catTouched = true));

  // จัดรูปแบบเบอร์อัตโนมัติ + เตือนเบอร์ซ้ำ
  function formatPhone(p) {
    const d = p.replace(/\D/g, '');
    if (/^0[2-7]\d{7}$/.test(d) && d.startsWith('02')) return d.replace(/(\d{2})(\d{3})(\d{4})/, '$1-$2-$3');
    if (/^0[3-7]\d{7}$/.test(d)) return d.replace(/(\d{3})(\d{3})(\d{3})/, '$1-$2-$3');
    if (/^0[689]\d{8}$/.test(d)) return d.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
    return p.trim();
  }
  function dupWarning() {
    const f = $('#form-edit');
    const d = f.phone.value.replace(/\D/g, '');
    const dup = d && data.contacts.find((c) => c.id !== editingId && c.phone.replace(/\D/g, '') === d);
    $('#edit-warn').textContent = dup ? `⚠️ เบอร์นี้มีอยู่แล้ว: ${dup.name}` : '';
    $('#edit-warn').hidden = !dup;
  }
  $('#form-edit').phone.addEventListener('input', dupWarning);
  $('#form-edit').phone.addEventListener('blur', (e) => { e.target.value = formatPhone(e.target.value); });

  $('#btn-add').onclick = () => openEdit(null);
  $('#form-edit').onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const v = { name: f.name.value.trim(), phone: formatPhone(f.phone.value), category: f.category.value, note: f.note.value.trim() };
    if (editingId) Object.assign(data.contacts.find((c) => c.id === editingId), v);
    else data.contacts.unshift({ id: uid(), ...v });
    saveDraft();
    closeModal(f);
    renderAdmin();
    toast('บันทึกแล้ว อย่าลืมกด "เผยแพร่"');
  };

  $('#admin-list').onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.edit) openEdit(data.contacts.find((c) => c.id === t.dataset.edit));
    if (t.dataset.del) {
      const c = data.contacts.find((x) => x.id === t.dataset.del);
      if (confirm(`ลบ "${c.name}" ?`)) {
        data.contacts = data.contacts.filter((x) => x.id !== c.id);
        saveDraft();
        renderAdmin();
      }
    }
  };

  // หมวดหมู่
  $('#form-cat').onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    data.categories.push({ id: 'cat' + Date.now().toString(36), name: f.name.value.trim(), icon: f.icon.value.trim() || '📌' });
    saveDraft();
    f.reset();
    renderAdmin();
  };
  $('#cat-list').onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const cats = data.categories;
    if (t.dataset.catup) {
      const i = cats.findIndex((c) => c.id === t.dataset.catup);
      if (i > 0) [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]];
    }
    if (t.dataset.catedit) {
      const c = cats.find((x) => x.id === t.dataset.catedit);
      const name = prompt('ชื่อหมวดหมู่', c.name);
      if (!name) return;
      c.name = name.trim();
    }
    if (t.dataset.catdel) {
      const n = data.contacts.filter((x) => x.category === t.dataset.catdel).length;
      if (n) return toast(`ลบไม่ได้ ยังมี ${n} เบอร์ในหมวดนี้`);
      if (!confirm('ลบหมวดหมู่นี้?')) return;
      data.categories = cats.filter((c) => c.id !== t.dataset.catdel);
    }
    saveDraft();
    renderAdmin();
  };

  // สมาชิก
  $('#user-list').onclick = (e) => {
    const name = e.target.closest('[data-userdel]')?.dataset.userdel;
    if (!name || !confirm(`ลบสมาชิก @${name} ?`)) return;
    const users = load(K.users, {});
    delete users[name];
    save(K.users, users);
    renderAdmin();
  };

  // รหัสผ่านหลังบ้าน
  $('#form-adminpw').onsubmit = async (e) => {
    e.preventDefault();
    save(K.adminPw, await sha256(e.target.pw.value));
    e.target.reset();
    toast('เปลี่ยนรหัสผ่านหลังบ้านแล้ว');
  };

  // นำออก / นำเข้า / ล้าง
  $('#btn-export').onclick = () => {
    const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'data.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('#file-import').onchange = async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(d.contacts) || !Array.isArray(d.categories)) throw 0;
      data = d;
      saveDraft();
      renderAdmin();
      toast('นำเข้าข้อมูลแล้ว');
    } catch { toast('ไฟล์ไม่ถูกต้อง'); }
    e.target.value = '';
  };
  $('#btn-reset').onclick = () => {
    if (!confirm('ล้างการแก้ไขทั้งหมดที่ยังไม่ได้เผยแพร่?')) return;
    localStorage.removeItem(K.draft);
    data = structuredClone(published);
    renderAdmin();
  };

  // เผยแพร่ขึ้น GitHub
  $('#btn-publish').onclick = async () => {
    const msg = $('#pub-msg');
    const token = $('#gh-token').value.trim();
    const repo = $('#gh-repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
    if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      msg.className = 'msg err';
      msg.textContent = 'กรุณาใส่ GitHub Token และ Repository ให้ครบ';
      return;
    }
    save(K.ghToken, token);
    save(K.ghRepo, repo);
    msg.className = 'msg';
    msg.textContent = 'กำลังเผยแพร่...';
    const api = `https://api.github.com/repos/${repo}/contents/data.json`;
    const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
    try {
      const cur = await fetch(api + '?t=' + Date.now(), { headers });
      const sha = cur.ok ? (await cur.json()).sha : undefined;
      saveDraft();
      const json = JSON.stringify(data, null, 2) + '\n';
      const content = btoa(String.fromCharCode(...new TextEncoder().encode(json)));
      const res = await fetch(api, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ message: 'อัปเดตข้อมูลเบอร์โทร ' + data.updated, content, sha }),
      });
      if (!res.ok) throw new Error((await res.json()).message || res.status);
      published = structuredClone(data);
      localStorage.removeItem(K.draft);
      msg.className = 'msg ok';
      msg.textContent = '✅ เผยแพร่สำเร็จ ทุกคนจะเห็นข้อมูลใหม่ภายใน 1–2 นาที';
      renderAdmin();
    } catch (err) {
      msg.className = 'msg err';
      msg.textContent = 'เผยแพร่ไม่สำเร็จ: ' + err.message + ' (ตรวจสอบ Token ว่ามีสิทธิ์ Contents: Read and write)';
    }
  };

  // ---------- ติดตั้งเป็นแอป / ใช้งานออฟไลน์ ----------
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    $('[data-action="install"]').hidden = false;
  });

  // ---------- เริ่มต้น ----------
  (async () => {
    await loadData();
    if (currentUser()) enterApp();
    else showView('auth');
  })();
})();
