import './menu.css';
import { RADIO_STATIONS } from './audio.js';

const STORAGE_KEY = 'midnight_impala_saves_v1';
const SLOT_IDS = ['autosave', 'slot1', 'slot2', 'slot3'];
const SLOT_TITLES = {
  autosave: 'Otomatik kayıt',
  slot1: 'Kayıt yuvası 1',
  slot2: 'Kayıt yuvası 2',
  slot3: 'Kayıt yuvası 3',
};

function readAllSaves() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllSaves(saves) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saves));
  } catch {
    // localStorage kısıtlıysa sessizce geç
  }
}

function formatDate(ts) {
  try {
    return new Date(ts).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getStationShort(ch) {
  if (ch === -1) return 'Radyo kapalı';
  const st = RADIO_STATIONS[ch];
  return st ? st.name.split('—')[0].trim() : '66.6 FM';
}

/**
 * MIDNIGHT IMPALA '67 — Klasik Sol Şerit Ana Menü, Kayıtlı Oyunlar, Öğren & Ara Menü (ESC)
 * - Güvenli DOM oluşturma (innerHTML kullanmaz)
 * - Klavye (Yukarı/Aşağı/Enter/ESC) + Fare destekli
 */
export function createMenuSystem(callbacks = {}) {
  const mainMenu = document.getElementById('main-menu');
  const pauseMenu = document.getElementById('pause-menu');
  const drawer = document.getElementById('menu-drawer');
  const drawerTitle = document.getElementById('drawer-title');
  const drawerBody = document.getElementById('drawer-body');
  const drawerClose = document.getElementById('drawer-close');

  const preloader = document.getElementById('preloader');
  const preloaderText = document.getElementById('preloader-text');
  const preloaderFill = document.getElementById('preloader-fill');

  const btnContinue = document.getElementById('menu-continue');
  const btnContinueSub = document.getElementById('menu-continue-sub');
  const btnStart = document.getElementById('menu-start');
  const btnSaves = document.getElementById('menu-saves');
  const btnLearn = document.getElementById('menu-learn');
  const btnQualityMain = document.getElementById('menu-quality');
  const btnFullscreenMain = document.getElementById('menu-fullscreen');
  const btnExit = document.getElementById('menu-exit');
  const mainToast = document.getElementById('main-menu-toast');

  // Pause Menu elemanları
  const btnResume = document.getElementById('pause-resume');
  const btnPauseSave = document.getElementById('pause-save');
  const btnPauseLearn = document.getElementById('pause-learn');
  const btnQualityPause = document.getElementById('pause-quality');
  const btnReturnMain = document.getElementById('pause-return-main');
  const pauseToast = document.getElementById('pause-menu-toast');

  const pauseDistVal = document.getElementById('pause-dist-val');
  const pauseSpeedVal = document.getElementById('pause-speed-val');
  const pauseRadioVal = document.getElementById('pause-radio-val');
  const pauseCigVal = document.getElementById('pause-cig-val');

  let modelReady = false;
  let activeDrawer = null; // null | 'saves-load' | 'saves-write' | 'learn'
  let activeMenuMode = 'main'; // 'main' | 'pause' | 'none'
  let focusedIndex = 0;
  let toastTimer = null;

  function showToast(msg, isPause = false) {
    const el = isPause ? pauseToast : mainToast;
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2400);
  }

  function getLatestSave() {
    const saves = readAllSaves();
    let best = null;
    for (const id of SLOT_IDS) {
      const s = saves[id];
      if (s && (!best || s.savedAt > best.savedAt)) {
        best = { slotId: id, ...s };
      }
    }
    return best;
  }

  function refreshContinueButton() {
    const latest = getLatestSave();
    if (latest) {
      btnContinue.classList.remove('hidden');
      const km = ((latest.distanceMeters || 0) / 1000).toFixed(2);
      btnContinueSub.textContent = `${km} km · ${getStationShort(latest.radioChannel ?? 0)}`;
    } else {
      btnContinue.classList.add('hidden');
    }
  }

  function saveToSlot(slotId, snapshot, showMsg = true) {
    const saves = readAllSaves();
    saves[slotId] = {
      distanceMeters: snapshot.distanceMeters || 0,
      carX: snapshot.carX || 0,
      radioChannel: snapshot.radioChannel ?? 0,
      headlightMode: snapshot.headlightMode ?? 1,
      cameraMode: snapshot.cameraMode ?? 0,
      cigPuffsLeft: snapshot.cigPuffsLeft ?? 8,
      engineRunning: snapshot.engineRunning ?? true,
      savedAt: Date.now(),
    };
    writeAllSaves(saves);
    refreshContinueButton();
    if (showMsg) {
      showToast(`${SLOT_TITLES[slotId] || slotId} kaydedildi`, activeMenuMode === 'pause');
    }
  }

  function deleteSlot(slotId) {
    const saves = readAllSaves();
    delete saves[slotId];
    writeAllSaves(saves);
    refreshContinueButton();
    if (activeDrawer === 'saves-load' || activeDrawer === 'saves-write') {
      renderSavesDrawer(activeDrawer === 'saves-write');
    }
  }

  function closeDrawer() {
    activeDrawer = null;
    drawer.classList.add('hidden');
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function renderSavesDrawer(writeMode = false) {
    activeDrawer = writeMode ? 'saves-write' : 'saves-load';
    drawerTitle.textContent = writeMode ? 'Oyunu kaydet' : 'Kayıtlı oyunlar';
    clearEl(drawerBody);

    const saves = readAllSaves();
    const list = document.createElement('div');
    list.className = 'save-slots-list';

    const idsToShow = writeMode ? ['slot1', 'slot2', 'slot3'] : SLOT_IDS;

    for (const slotId of idsToShow) {
      const data = saves[slotId];
      const card = document.createElement('div');
      card.className = 'save-slot-card';

      const info = document.createElement('div');
      info.className = 'save-slot-info';

      const nameEl = document.createElement('div');
      nameEl.className = 'save-slot-name';
      nameEl.textContent = SLOT_TITLES[slotId];
      info.appendChild(nameEl);

      const metaEl = document.createElement('div');
      metaEl.className = 'save-slot-meta';
      if (data) {
        const km = ((data.distanceMeters || 0) / 1000).toFixed(2);
        const puffs = data.cigPuffsLeft ?? 8;
        metaEl.textContent = `${km} km · ${getStationShort(data.radioChannel ?? 0)} · Sigara ${puffs}/8`;
      } else {
        metaEl.textContent = 'Boş yuva';
      }
      info.appendChild(metaEl);

      if (data && data.savedAt) {
        const dateEl = document.createElement('div');
        dateEl.className = 'save-slot-date';
        dateEl.textContent = formatDate(data.savedAt);
        info.appendChild(dateEl);
      }

      const actions = document.createElement('div');
      actions.className = 'save-slot-actions';

      if (writeMode) {
        const saveBtn = document.createElement('button');
        saveBtn.className = 'slot-btn';
        saveBtn.textContent = data ? 'Üzerine yaz' : 'Kaydet';
        saveBtn.addEventListener('click', () => {
          if (callbacks.getSnapshot) {
            saveToSlot(slotId, callbacks.getSnapshot(), true);
            renderSavesDrawer(true);
          }
        });
        actions.appendChild(saveBtn);
      } else if (data) {
        const loadBtn = document.createElement('button');
        loadBtn.className = 'slot-btn';
        loadBtn.textContent = 'Yükle';
        loadBtn.disabled = !modelReady;
        loadBtn.addEventListener('click', () => {
          if (!modelReady) return;
          closeDrawer();
          if (callbacks.onLoadSave) callbacks.onLoadSave(data);
        });
        actions.appendChild(loadBtn);

        const delBtn = document.createElement('button');
        delBtn.className = 'slot-btn danger';
        delBtn.textContent = 'Sil';
        delBtn.addEventListener('click', () => deleteSlot(slotId));
        actions.appendChild(delBtn);
      }

      card.appendChild(info);
      card.appendChild(actions);
      list.appendChild(card);
    }

    drawerBody.appendChild(list);
    drawer.classList.remove('hidden');
  }

  function renderLearnDrawer() {
    activeDrawer = 'learn';
    drawerTitle.textContent = 'Kontroller ve rehber';
    clearEl(drawerBody);

    const ctrlTitle = document.createElement('div');
    ctrlTitle.className = 'learn-section-title';
    ctrlTitle.textContent = 'Sürüş ve kokpit kontrolleri';
    drawerBody.appendChild(ctrlTitle);

    const controls = [
      ['W / S', 'Gaz / Fren'],
      ['A / D', 'Direksiyon'],
      ['Shift', 'Hellfire Turbo'],
      ['X', 'El freni / Drift'],
      ['E', 'Kontak aç / kapa'],
      ['H', 'Far (Kapalı / Kısa / Uzun)'],
      ['C', 'Kamera açısı'],
      ['F', 'Sigara nefes (8 nefes)'],
      ['G', 'White Horse viski'],
      ['R / 1–5', 'Delco radyo ve Off'],
      ['Space', 'Korna'],
      ['Q / M / Esc', 'Bloom / Tam ekran / Ara menü'],
    ];

    const grid = document.createElement('div');
    grid.className = 'learn-controls-grid';
    for (const [keyTxt, descTxt] of controls) {
      const row = document.createElement('div');
      row.className = 'learn-ctrl';
      const desc = document.createElement('span');
      desc.textContent = descTxt;
      const kbd = document.createElement('kbd');
      kbd.textContent = keyTxt;
      row.appendChild(desc);
      row.appendChild(kbd);
      grid.appendChild(row);
    }
    drawerBody.appendChild(grid);

    const tipTitle = document.createElement('div');
    tipTitle.className = 'learn-section-title';
    tipTitle.style.marginTop = '16px';
    tipTitle.textContent = 'Route 666 notları';
    drawerBody.appendChild(tipTitle);

    const tips = [
      ['Paranormal olaylar: ', 'Yolda hayalet figürler, gölge siluetler ve ani sis duvarları belirir. Radyo parazitlenip kadranlar titrediğinde yola odaklan.'],
      ['Hellfire Turbo (Shift): ', 'Egzoz alevlerini ateşler ve 280 km/h hıza çıkarır. Bıraktığında turbo barı yeniden dolar.'],
      ['Sigara ve viski (F / G): ', 'Sol eldeki sigara 8 nefeste kısalır ve biter; tekrar F ile yeni sigara yakılır. Viski sürüşe geçici salınım ve bulanıklık ekler.'],
      ['Kayıt sistemi: ', 'Esc ile ara menüyü açıp sürüşünü 3 yuvadan birine kaydedebilir, sonraki açılışta kaldığın yerden devam edebilirsin.'],
    ];

    const tipsWrap = document.createElement('div');
    tipsWrap.className = 'learn-tips';
    for (const [strongTxt, bodyTxt] of tips) {
      const tip = document.createElement('div');
      tip.className = 'learn-tip';
      const st = document.createElement('strong');
      st.textContent = strongTxt;
      tip.appendChild(st);
      tip.appendChild(document.createTextNode(bodyTxt));
      tipsWrap.appendChild(tip);
    }
    drawerBody.appendChild(tipsWrap);
    drawer.classList.remove('hidden');
  }

  function getVisibleMenuButtons() {
    const container = activeMenuMode === 'pause' ? pauseMenu : mainMenu;
    return Array.from(container.querySelectorAll('.menu-item')).filter(
      (b) => !b.classList.contains('hidden') && !b.disabled
    );
  }

  function syncFocusVisual() {
    const all = document.querySelectorAll('.menu-item');
    all.forEach((b) => b.classList.remove('focused'));
    const list = getVisibleMenuButtons();
    if (list.length === 0) return;
    focusedIndex = ((focusedIndex % list.length) + list.length) % list.length;
    list[focusedIndex].classList.add('focused');
  }

  // Fare üzerine gelince klavye odağını da senkronla
  document.querySelectorAll('.menu-item').forEach((btn) => {
    btn.addEventListener('mouseenter', () => {
      const list = getVisibleMenuButtons();
      const idx = list.indexOf(btn);
      if (idx >= 0) {
        focusedIndex = idx;
        syncFocusVisual();
      }
    });
  });

  // Buton olayları
  drawerClose.addEventListener('click', closeDrawer);

  btnContinue.addEventListener('click', () => {
    if (!modelReady) return;
    const latest = getLatestSave();
    if (latest && callbacks.onLoadSave) {
      closeDrawer();
      callbacks.onLoadSave(latest);
    }
  });

  btnStart.addEventListener('click', () => {
    if (!modelReady) return;
    closeDrawer();
    if (callbacks.onStartNew) callbacks.onStartNew();
  });

  btnSaves.addEventListener('click', () => {
    if (activeDrawer === 'saves-load') closeDrawer();
    else renderSavesDrawer(false);
  });

  btnLearn.addEventListener('click', () => {
    if (activeDrawer === 'learn') closeDrawer();
    else renderLearnDrawer();
  });

  btnQualityMain.addEventListener('click', () => {
    if (callbacks.onToggleQuality) callbacks.onToggleQuality();
  });

  btnFullscreenMain.addEventListener('click', () => {
    if (callbacks.onToggleFullscreen) callbacks.onToggleFullscreen();
  });

  btnExit.addEventListener('click', () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    window.close();
    showToast('Pencereyi kapatmak için ALT + F4 kullanabilirsin', false);
  });

  // Pause Menu olayları
  btnResume.addEventListener('click', () => {
    closeDrawer();
    if (callbacks.onResume) callbacks.onResume();
  });

  btnPauseSave.addEventListener('click', () => {
    if (activeDrawer === 'saves-write') closeDrawer();
    else renderSavesDrawer(true);
  });

  btnPauseLearn.addEventListener('click', () => {
    if (activeDrawer === 'learn') closeDrawer();
    else renderLearnDrawer();
  });

  btnQualityPause.addEventListener('click', () => {
    if (callbacks.onToggleQuality) callbacks.onToggleQuality();
  });

  btnReturnMain.addEventListener('click', () => {
    closeDrawer();
    if (callbacks.getSnapshot) {
      saveToSlot('autosave', callbacks.getSnapshot(), false);
    }
    if (callbacks.onReturnToMain) callbacks.onReturnToMain();
  });

  function setLoadingProgress(pct) {
    if (modelReady) return;
    if (preloaderText) preloaderText.textContent = `Modeller yükleniyor — ${pct}%`;
    if (preloaderFill) preloaderFill.style.width = `${pct}%`;
  }

  function setModelReady() {
    modelReady = true;
    if (preloaderFill) preloaderFill.style.width = '100%';
    if (preloaderText) preloaderText.textContent = 'Hazır';
    btnStart.disabled = false;
    btnContinue.disabled = false;
    refreshContinueButton();
    if (activeMenuMode === 'main') {
      focusedIndex = 0;
      syncFocusVisual();
    }
    // 2 kare sonra (3D sahne ilk kez çizildiğinde) perdeyi yumuşakça kaldır — sıfır boşluk!
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (preloader) preloader.classList.add('hidden');
      });
    });
  }

  function setQualityLabel(isHigh) {
    const txt = isHigh ? 'Bloom' : 'Standart';
    const sub1 = btnQualityMain.querySelector('.item-sub');
    const sub2 = btnQualityPause.querySelector('.item-sub');
    if (sub1) sub1.textContent = txt;
    if (sub2) sub2.textContent = txt;
  }

  function showMainMenu() {
    activeMenuMode = 'main';
    closeDrawer();
    refreshContinueButton();
    pauseMenu.classList.add('hidden');
    mainMenu.classList.remove('hidden');
    document.body.classList.add('cinema-bars-on');
    focusedIndex = 0;
    syncFocusVisual();
  }

  function hideAllMenus(keepCinemaBars = false) {
    activeMenuMode = 'none';
    closeDrawer();
    mainMenu.classList.add('hidden');
    pauseMenu.classList.add('hidden');
    if (!keepCinemaBars) {
      document.body.classList.remove('cinema-bars-on');
    }
  }

  function setCinemaBars(on) {
    document.body.classList.toggle('cinema-bars-on', on);
  }

  function showPauseMenu(snapshot) {
    activeMenuMode = 'pause';
    closeDrawer();
    if (snapshot) {
      pauseDistVal.textContent = `${((snapshot.distanceMeters || 0) / 1000).toFixed(2)} km`;
      pauseSpeedVal.textContent = `${Math.round(snapshot.speedKmh || 0)} km/h`;
      pauseRadioVal.textContent = getStationShort(snapshot.radioChannel ?? 0);
      pauseCigVal.textContent = `${snapshot.cigPuffsLeft ?? 8}/8`;
    }
    mainMenu.classList.add('hidden');
    pauseMenu.classList.remove('hidden');
    focusedIndex = 0;
    syncFocusVisual();
  }

  /**
   * Menü açıkken klavye navigasyonu (Yukarı/Aşağı/Enter/ESC).
   * Tüketilirse true döner -> oyun tuşlarıyla sıfır çakışma!
   */
  function handleKeyDown(code) {
    if (activeMenuMode === 'none') return false;

    if (code === 'Escape') {
      if (activeDrawer) {
        closeDrawer();
        return true;
      }
      if (activeMenuMode === 'pause' && callbacks.onResume) {
        callbacks.onResume();
        return true;
      }
      return true;
    }

    if (activeDrawer) return true;

    if (code === 'ArrowDown' || code === 'KeyS') {
      focusedIndex++;
      syncFocusVisual();
      return true;
    }
    if (code === 'ArrowUp' || code === 'KeyW') {
      focusedIndex--;
      syncFocusVisual();
      return true;
    }
    if (code === 'Enter' || code === 'Space') {
      const list = getVisibleMenuButtons();
      if (list[focusedIndex]) list[focusedIndex].click();
      return true;
    }
    return false;
  }

  // Başlangıç durumu: model yüklenene kadar başlatma tuşları kilitli
  btnStart.disabled = true;
  btnContinue.disabled = true;
  refreshContinueButton();
  document.body.classList.add('cinema-bars-on');

  return {
    setLoadingProgress,
    setModelReady,
    setQualityLabel,
    showMainMenu,
    hideAllMenus,
    setCinemaBars,
    showPauseMenu,
    autoSave(snapshot) {
      saveToSlot('autosave', snapshot, false);
    },
    handleKeyDown,
    getActiveMode: () => activeMenuMode,
  };
}
