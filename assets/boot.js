/* assets/boot.js — 交互绑定与初始化 */

const MODAL_FOCUS = new Map();

function visibleModals(){
  return [...document.querySelectorAll('.modal.show, .zone-modal.show')];
}

function modalFocusables(el){
  return [...el.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(node => node.getClientRects().length && !node.closest('[hidden]'));
}

function openModal(id, initialSelector){
  const el = document.getElementById(id);
  if(!el) return;
  MODAL_FOCUS.set(id, document.activeElement);
  el.setAttribute('role', id === 'modal' ? 'alertdialog' : 'dialog');
  el.setAttribute('aria-modal', 'true');
  const title = el.querySelector('h3');
  if(title){
    if(!title.id) title.id = id + 'Title';
    el.setAttribute('aria-labelledby', title.id);
  }
  el.classList.add('show');
  const app = document.querySelector('.app');
  if(app) app.inert = true;
  requestAnimationFrame(() => {
    const target = (initialSelector && el.querySelector(initialSelector)) || modalFocusables(el)[0] || title;
    if(target){
      if(target === title) target.tabIndex = -1;
      target.focus({ preventScroll:true });
    }
  });
}

function closeModal(id){
  const el = document.getElementById(id);
  if(!el) return;
  el.classList.remove('show');
  if(!visibleModals().length){
    const app = document.querySelector('.app');
    if(app) app.inert = false;
  }
  const previous = MODAL_FOCUS.get(id);
  MODAL_FOCUS.delete(id);
  if(previous && previous.isConnected && previous.getClientRects().length) previous.focus({ preventScroll:true });
}

function moveListFocus(dir){
  const list = [...document.querySelectorAll('#scroll [data-pin], #scroll [data-ach], #scroll [data-best], #zList [data-zpin]')]
    .filter(el => el.getClientRects().length);
  if(!list.length) return;
  let i = list.indexOf(document.activeElement);
  i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
  list[i].focus();
  list[i].scrollIntoView({ block:'nearest', behavior:'smooth' });
}

document.addEventListener('keydown', e => {
  if(e.key !== 'Tab') return;
  const modals = visibleModals();
  const el = modals[modals.length - 1];
  if(!el) return;
  const list = modalFocusables(el);
  if(!list.length){ e.preventDefault(); return; }
  const first = list[0], last = list[list.length - 1];
  if(e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))){
    e.preventDefault(); last.focus();
  }else if(!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))){
    e.preventDefault(); first.focus();
  }
});

function boot(){
  initPins();
  load();
  viewport = document.getElementById('viewport');
  stage = document.getElementById('stage');
  pinsLayer = document.getElementById('pins');   // 新布局下无此元素，仅作兼容占位

  const svg = document.getElementById('mapsvg');
  if(svg){
    if(typeof paintMap === 'function'){
      window.__REG_STATS = (typeof regionStats === 'function') ? regionStats() : {};
      paintMap();
      if(typeof bindBadges === 'function') bindBadges();
      if(typeof bindZoneEntries === 'function') bindZoneEntries();
    }
    else if(typeof buildSVG === 'function') svg.innerHTML = buildSVG();
    if(svg.parentNode && document.getElementById('mapimg')) document.getElementById('mapimg').remove();
  }
  if(typeof renderLabels === 'function') renderLabels();
  if(typeof mountMap === 'function' && !document.getElementById('mapsvg')) mountMap();

  if(typeof buildSVG !== 'function'){ console.warn('buildSVG 未加载'); }
  if(typeof renderLabels !== 'function'){ console.warn('renderLabels 未加载'); }

  renderPins();
  renderSidebar();
  renderLegend();
  updateOverall();

  /* 顶栏按钮 */
  document.querySelector('.tabs').setAttribute('role', 'tablist');
  document.querySelector('.tabs').setAttribute('aria-label', '资料页签');
  document.querySelectorAll('.tab').forEach(t => {
    t.setAttribute('role', 'tab');
    t.setAttribute('aria-controls', 'scroll');
    t.setAttribute('aria-selected', t.classList.contains('on'));
    t.addEventListener('click', () => {
    state.tab = t.dataset.tab;
    document.querySelectorAll('.tab').forEach(x => {
      x.classList.toggle('on', x === t);
      x.setAttribute('aria-selected', x === t);
    });
    const searchable = state.tab === 'all' || state.tab === 'ach' || state.tab === 'best';
    document.getElementById('toolbar').style.display = searchable ? 'flex' : 'none';
    document.getElementById('btnExpand').style.display = state.tab === 'all' ? '' : 'none';
    search.placeholder = state.tab === 'ach' ? '搜索成就名称或条件…' : state.tab === 'best' ? '搜索图鉴名称、编号或位置…' : '搜索点位、区域或需求…';
    if(state.tab !== 'all'){ document.getElementById('detail').classList.remove('show'); }
    // 图鉴/路线页签时收起图层面板，避免压住清单
    const lgEl = document.getElementById('legend');
    if(lgEl) lgEl.classList.toggle('closed', state.tab === 'best' || state.tab === 'route' || state.tab === 'grim');
    // 小屏：切页签时自动展开侧栏（移动端用 .open 控制显示），否则看不到列表
    if(state.tab !== 'all' && window.innerWidth <= 820 && typeof window.setSidebar === 'function'){
      window.setSidebar(true);
    }
    renderSidebar();
    document.getElementById('scroll').scrollTop = 0;
  });
  });

  const search = document.getElementById('search');
  let tmr;
  search.addEventListener('input', () => {
    clearTimeout(tmr);
    tmr = setTimeout(() => { state.q = search.value.trim(); renderSidebar(); }, 110);
  });

  document.getElementById('btnExpand').addEventListener('click', () => {
    const allOpen = CATS.every(c => !state.collapsed.has(c.id));
    if(allOpen) CATS.forEach(c => state.collapsed.add(c.id));
    else CATS.forEach(c => state.collapsed.delete(c.id));
    renderSidebar();
  });

  document.getElementById('btnReset').addEventListener('click', () => openModal('modal', '#mCancel'));
  document.getElementById('mCancel').onclick = () => closeModal('modal');
  document.getElementById('mOk').onclick = () => {
    state.done.clear(); state.ach.clear(); state.best.clear();
    if(typeof R_DONE !== 'undefined'){ R_DONE.clear(); rsave(); }
    save(); refreshPinStates(); renderSidebar(); renderLegend(); updateOverall();
    closeModal('modal');
    toast('进度已重置');
  };
  document.getElementById('modal').addEventListener('click', e => {
    if(e.target.id === 'modal') closeModal('modal');
  });

  document.getElementById('btnBackup').addEventListener('click', () => openModal('backupModal', '#backupExport'));
  document.getElementById('backupExport').onclick = exportProgress;
  document.getElementById('backupImport').onclick = () => document.getElementById('backupFile').click();
  document.getElementById('backupFile').addEventListener('change', async e => {
    await importProgress(e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('backupClose').onclick = () => closeModal('backupModal');
  document.getElementById('backupModal').addEventListener('click', e => {
    if(e.target.id === 'backupModal') closeModal('backupModal');
  });

  /* 侧栏开合（抽屉式） */
  const sbEl = document.getElementById('sidebar');
  const mainEl = sbEl ? sbEl.parentNode : null;
  let sbTimer = null;
  function setSidebar(open){
    if(!sbEl) return;
    sbEl.classList.toggle('collapsed', !open);
    sbEl.classList.toggle('open', open);
    if(mainEl){
      mainEl.classList.toggle('sb-closed', !open);
      mainEl.classList.toggle('sb-open', open);
    }
    try{ localStorage.setItem('qd_sb_open', open ? '1' : '0'); }catch(e){}
    const menu = document.getElementById('btnMenu');
    if(menu){ menu.setAttribute('aria-expanded', open); menu.setAttribute('aria-controls', 'sidebar'); }
    // 缩放与位移是相对视口计算的，视口尺寸本身在动画中连续变化，
    // 所以地图内容会自然跟着缩放位置走 —— 不要在这里再 fitView，
    // 否则动画结束时会突然跳一次比例（用户看到的就是「抖一下」）。
  }
  window.setSidebar = setSidebar;
  if(document.getElementById('btnMenu')){
    document.getElementById('btnMenu').addEventListener('click', () => {
      setSidebar(sbEl.classList.contains('collapsed'));
    });
  }
  if(document.getElementById('sbToggle')){
    document.getElementById('sbToggle').addEventListener('click', () => {
      setSidebar(sbEl.classList.contains('collapsed'));
    });
  }
  // 恢复上次状态（小屏默认收起）
  try{
    const saved = localStorage.getItem('qd_sb_open');
    if(saved === '0' || (saved === null && window.innerWidth <= 820)) setSidebar(false);
    else setSidebar(true);
  }catch(e){ setSidebar(window.innerWidth > 820); }

  /* 地图控件 */
  document.getElementById('zin').onclick = () => zoomAt(viewport.clientWidth/2, viewport.clientHeight/2, 1.35);
  document.getElementById('zout').onclick = () => zoomAt(viewport.clientWidth/2, viewport.clientHeight/2, 1/1.35);
  document.getElementById('zfit').onclick = () => fitView(0.03);
  document.getElementById('btnNext').onclick = jumpNext;

  /* 区域细部图 */
  document.getElementById('zClose').innerHTML = ICONS.close;
  document.getElementById('zClose').onclick = closeZone;
  document.getElementById('zoneModal').addEventListener('click', e => {
    if(e.target.id === 'zoneModal') closeZone();
  });
  document.getElementById('zIn').onclick = () => zzoom(1.3);
  document.getElementById('zOut').onclick = () => zzoom(1/1.3);
  document.getElementById('zFit').onclick = () => zfit();

  const grid = document.getElementById('zoneGrid');
  function drawZoneGrid(){
    grid.innerHTML = Object.keys(ZONES).map(k => {
      const z = ZONES[k];
      const areas = Object.keys(AREA_TO_ZONE).filter(a => AREA_TO_ZONE[a] === k);
      const pins = PIN_INDEX.filter(p => areas.indexOf(p.area) >= 0 && state.catOn[p.cat] !== false);
      const d = pins.filter(p => state.done.has(p.id)).length;
      return `<button class="zpick" data-zone="${k}">
        <b>${z.name}</b><em>${pins.length ? d + '/' + pins.length + ' 点位' : '无收集项'}</em>
      </button>`;
    }).join('');
    grid.querySelectorAll('[data-zone]').forEach(b => b.onclick = () => {
      closeModal('zonePick');
      openZone(b.dataset.zone, 0);
    });
  }
  drawZoneGrid();
  document.getElementById('zpickClose').onclick = () => closeModal('zonePick');
  document.getElementById('zonePick').addEventListener('click', e => {
    if(e.target.id === 'zonePick') closeModal('zonePick');
  });
  document.getElementById('btnZone').onclick = () => { drawZoneGrid(); openModal('zonePick'); };

  /* 细部图内拖拽与滚轮缩放 */
  const zvp = document.getElementById('zViewport');
  let zd = false, zsx = 0, zsy = 0, zox = 0, zoy = 0, zpid = null, zMoved = false;
  zvp.addEventListener('pointerdown', e => {
    // 点在收集物圆点上时不进入拖拽，否则会抢走 click
    if(e.target.closest && e.target.closest('.cdot')) return;
    zd = true; zMoved = false; zpid = e.pointerId;
    zsx = e.clientX; zsy = e.clientY; zox = ZV.x; zoy = ZV.y;
  });
  zvp.addEventListener('pointermove', e => {
    if(!zd) return;
    const dx = e.clientX - zsx, dy = e.clientY - zsy;
    if(!zMoved){
      if(Math.abs(dx) + Math.abs(dy) < 4) return;   // 抖动阈值，避免误判
      zMoved = true;
      zvp.classList.add('dragging');
      try{ zvp.setPointerCapture(zpid); }catch(_){}
    }
    ZV.x = zox + dx; ZV.y = zoy + dy;
    if(typeof clampZonePan === 'function') clampZonePan();
    applyZoneTransform();
  });
  const zend = () => { zd = false; zMoved = false; zvp.classList.remove('dragging'); };
  zvp.addEventListener('pointerup', zend);
  zvp.addEventListener('pointercancel', zend);
  zvp.addEventListener('pointerleave', () => { if(!zMoved) zend(); });
  zvp.addEventListener('wheel', e => {
    e.preventDefault();
    zzoom(Math.exp(-e.deltaY * 0.0016));
  }, { passive: false });

  /* 拖动轨迹可吸附 */
  const lb = document.getElementById('legend');
  if(window.innerWidth < 820) lb.classList.add('closed');
  // 默认收起：地图优先，需要时点开
  lb.classList.add('closed');
  lb.querySelector('.legend-head').setAttribute('aria-expanded', 'false');
  lb.querySelector('.legend-head').onclick = () => {
    lb.classList.toggle('closed');
    lb.querySelector('.legend-head').setAttribute('aria-expanded', !lb.classList.contains('closed'));
  };

  /* 拖拽 */
  let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
  viewport.addEventListener('pointerdown', e => {
    if(e.target.closest('.pin') || e.target.closest('.gate') || e.target.closest('.rhot') || e.target.closest('.rlab')) return;
    dragging = true; sx = e.clientX; sy = e.clientY; ox = view.x; oy = view.y;
    viewport.classList.add('dragging');
    try{ viewport.setPointerCapture(e.pointerId); }catch(_){}
  });
  viewport.addEventListener('pointermove', e => {
    if(!dragging) return;
    view.x = ox + (e.clientX - sx);
    view.y = oy + (e.clientY - sy);
    applyTransform();
  });
  const endDrag = e => {
    if(!dragging) return;
    dragging = false;
    viewport.classList.remove('dragging');
    clampPan(); applyTransform();
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);

  /* 滚轮缩放 */
  viewport.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const f = Math.exp(-e.deltaY * 0.0016);
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, f);
  }, { passive: false });

  /* 触摸双指缩放 */
  let pinch = null;
  viewport.addEventListener('touchstart', e => {
    if(e.touches.length === 2){
      const [a, b] = e.touches;
      pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), s: view.scale };
    }
  }, { passive: true });
  viewport.addEventListener('touchmove', e => {
    if(e.touches.length === 2 && pinch){
      const [a, b] = e.touches;
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const rect = viewport.getBoundingClientRect();
      const cx = (a.clientX + b.clientX) / 2 - rect.left;
      const cy = (a.clientY + b.clientY) / 2 - rect.top;
      zoomAt(cx, cy, (pinch.s * d / pinch.d) / view.scale);
      e.preventDefault();
    }
  }, { passive: false });
  viewport.addEventListener('touchend', () => { pinch = null; });

  /* 键盘 */
  window.addEventListener('keydown', e => {
    if(e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
    if(e.key === 'Escape'){
      const modals = visibleModals();
      if(modals.length){
        const current = modals[modals.length - 1];
        if(current.id === 'zoneModal') closeZone(); else closeModal(current.id);
        return;
      }
      document.getElementById('detail').classList.remove('show');
      closeRegionPop();
      state.sel = null; refreshPinStates();
      return;
    }
    if(visibleModals().length) return;
    if(e.target.classList && e.target.classList.contains('tab') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')){
      e.preventDefault();
      cycleTab(e.key === 'ArrowRight' ? 1 : -1);
      const current = document.querySelector('.tab.on');
      if(current) current.focus();
      return;
    }
    if(e.key === '+' || e.key === '=') zoomAt(viewport.clientWidth/2, viewport.clientHeight/2, 1.3);
    if(e.key === '-' || e.key === '_') zoomAt(viewport.clientWidth/2, viewport.clientHeight/2, 1/1.3);
    if(e.key === '0') fitView(0.03);
    if(/^[1-5]$/.test(e.key)){
      const tab = document.querySelectorAll('.tab')[Number(e.key) - 1];
      if(tab){ e.preventDefault(); tab.click(); }
    }
    if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      moveListFocus(e.key === 'ArrowDown' ? 1 : -1);
    }
  });

  window.addEventListener('resize', () => { clampPan(); applyTransform(); });

  // 布局稳定后再适配一次：侧栏展开会改变视口宽度，过早 fitView 会被 clampPan 修正
  // 布局（侧栏展开/收起）会改变视口宽度，必须等布局稳定后再适配，
  // 并在稍后补算一次，避免 clampPan 用旧宽度修正偏移
  const settleView = () => { fitView(0.02); clampPan(); applyTransform(); };
  requestAnimationFrame(() => {
    settleView();
    setTimeout(settleView, 120);
    setTimeout(settleView, 360);
    setTimeout(settleView, 700);
  });

  const srcBtn = document.getElementById('btnSrc');
  if(srcBtn){
    srcBtn.addEventListener('click', () => openModal('srcModal'));
    document.getElementById('srcOk').onclick = () => closeModal('srcModal');
    document.getElementById('srcModal').addEventListener('click', e => {
      if(e.target.id === 'srcModal') closeModal('srcModal');
    });
  }

  /* 说明 / 关于 */
  const openDoc = id => {
    const el = document.getElementById(id);
    if(el){ el.querySelector('.doc-body').scrollTop = 0; openModal(id, '#' + id + 'Title'); }
  };
  const closeDoc = id => closeModal(id);
  document.getElementById('btnHelp').addEventListener('click', () => openDoc('helpModal'));
  document.getElementById('btnColophon').addEventListener('click', () => openDoc('colophonModal'));
  document.getElementById('helpOk').onclick = () => closeDoc('helpModal');
  document.getElementById('colophonOk').onclick = () => closeDoc('colophonModal');
  ['helpModal','colophonModal'].forEach(id => {
    document.getElementById(id).addEventListener('click', e => {
      if(e.target.id === id) closeModal(id);
    });
  });

  document.getElementById('btnPad').addEventListener('click', () => openModal('padModal', '#padOk'));
  document.getElementById('padOk').onclick = () => closeModal('padModal');
  document.getElementById('padModal').addEventListener('click', e => {
    if(e.target.id === 'padModal') closeModal('padModal');
  });

  /* 键盘导航（手柄仅作按键说明，不读取真实手柄输入） */
  if(typeof initGamepad === 'function'){ initGamepad(); }
  if(typeof watchFocus === 'function'){ watchFocus(); }
  if(typeof markFocusables === 'function'){ markFocusables(); }
}

/* 跳到下一个未收集项 */
function jumpNext(){
  const pool = PIN_INDEX.filter(p => !state.done.has(p.id) && state.catOn[p.cat] !== false);
  if(!pool.length){ toast('当前筛选下已全部收集'); return; }
  const cur = state.sel ? pool.findIndex(p => p.id === state.sel) : -1;
  const next = pool[(cur + 1) % pool.length];
  selectPin(next.id, true);
  centerOn(next.x, next.y, Math.max(view.scale, 1.1));
}

document.addEventListener('DOMContentLoaded', boot);
