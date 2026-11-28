import { soundEngine } from './audio.js';
import { DealerAI } from './ai.js';
import { formatMessage, SUPPORTED_LANGS } from './i18n.js';

export const STATES = {
  TITLE: 'TITLE',
  DEAL_ITEMS: 'DEAL_ITEMS',
  LOAD_SHELLS: 'LOAD_SHELLS',
  PLAYER_TURN: 'PLAYER_TURN',
  RESOLVE_SHOT: 'RESOLVE_SHOT',
  DEALER_TURN: 'DEALER_TURN',
  ROUND_TRANSITION: 'ROUND_TRANSITION',
  GAME_OVER: 'GAME_OVER',
};

const ROUND_CONFIGS = {
  1: { maxHp: 2, itemsPerReload: 0, suddenDeath: false, subtitleKey: 'round1Sub' },
  2: { maxHp: 4, itemsPerReload: 2, suddenDeath: false, subtitleKey: 'round2Sub' },
  3: { maxHp: 6, itemsPerReload: 4, suddenDeath: true, subtitleKey: 'round3Sub' },
};

const MAX_ITEMS = 8;

const ITEMS = {
  magnifying_glass: {
    id: 'magnifying_glass',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#d9a441" stroke-width="2">
      <circle cx="10" cy="10" r="6" fill="rgba(217,164,65,0.12)"/>
      <line x1="14.5" y1="14.5" x2="21" y2="21" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`,
  },
  cigarettes: {
    id: 'cigarettes',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
      <rect x="3" y="13" width="13" height="5" rx="1" fill="#d7ddd0" stroke="#586651"/>
      <rect x="16" y="13" width="5" height="5" rx="0.5" fill="#c97a34" stroke="#586651"/>
      <path d="M5 10 C5 7, 8 7, 8 4" stroke="#848e7b" stroke-linecap="round"/>
      <path d="M9 10 C9 8, 11 7, 11 5" stroke="#848e7b" stroke-linecap="round"/>
    </svg>`,
  },
  beer: {
    id: 'beer',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#8d9b76" stroke-width="1.8">
      <rect x="7" y="5" width="10" height="16" rx="2" fill="#2a3826" stroke="#8d9b76"/>
      <line x1="7" y1="9" x2="17" y2="9" stroke="#d9a441"/>
      <rect x="9" y="2.5" width="6" height="2.5" rx="0.5" fill="#d9a441" stroke="none"/>
    </svg>`,
  },
  handsaw: {
    id: 'handsaw',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#c9342c" stroke-width="1.8">
      <path d="M3 14 L15 5 L18 8 L6 17 Z" fill="#636b61" stroke="#b6c0b2"/>
      <path d="M15 5 L19 4 L21 7 L18 8" fill="#463123" stroke="#8d9b76"/>
      <path d="M6 17 L8 18 L9 15 L11 16 L12 13 L14 14" stroke="#d7ddd0" stroke-width="1.2"/>
    </svg>`,
  },
  handcuffs: {
    id: 'handcuffs',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#b9c3b4" stroke-width="2">
      <circle cx="7" cy="15" r="4"/>
      <circle cx="17" cy="15" r="4"/>
      <path d="M9 11 L11 8 L13 8 L15 11" stroke="#d9a441"/>
    </svg>`,
  },
};

const ITEM_KEYS = Object.keys(ITEMS);

function shellSvg(type) {
  const isLive = type === 'live';
  const body = isLive ? '#c9342c' : '#4a6b82';
  const highlight = isLive ? '#ff6a62' : '#7eb0d4';
  return `<svg width="20" height="32" viewBox="0 0 20 32" aria-hidden="true">
    <rect x="3" y="3" width="14" height="20" rx="2" fill="${body}" stroke="#121412" stroke-width="1.5"/>
    <line x1="6" y1="6" x2="6" y2="20" stroke="${highlight}" stroke-width="1.5" opacity="0.65"/>
    <rect x="2.5" y="22" width="15" height="7" rx="1" fill="#c79b3b" stroke="#121412" stroke-width="1.5"/>
  </svg>`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

class BuckshotGame {
  constructor() {
    this.ai = new DealerAI();
    this.lang = this._loadLang();
    this.state = STATES.TITLE;
    this.round = 1;
    this.currentTurn = 'player';
    this.chamber = [];
    this.totalLoaded = 0;
    this.sawedOff = false;
    this.playerKnownShell = null;
    this.isInputLocked = true;
    this.dealerLoopActive = false;

    this.lastLog = {
      primaryKey: 'logInitialP',
      primaryParams: {},
      secondaryKey: 'logInitialS',
      secondaryParams: {},
    };
    this.shellTrayMode = 'standby';
    this.displayedShells = [];
    this.lastKnownBanner = null;
    this.lastGameOverWon = false;

    this.player = this._createCombatant(2);
    this.dealer = this._createCombatant(2);

    this.dom = this._bindDom();
    this._attachEvents();
    this._applyLanguage();
    this._renderAll();
  }

  _loadLang() {
    try {
      const saved = localStorage.getItem('buckshot_lang');
      if (SUPPORTED_LANGS.includes(saved)) return saved;
    } catch {
      // Ignore storage failures in restricted contexts
    }
    return 'en';
  }

  _saveLang(lang) {
    try {
      localStorage.setItem('buckshot_lang', lang);
    } catch {
      // Ignore storage failures
    }
  }

  t(key, params = {}) {
    return formatMessage(this.lang, key, params);
  }

  _shellParam(type) {
    return { $key: type === 'live' ? 'shellLive' : 'shellBlank' };
  }

  _actorParam(actor) {
    return { $key: actor === 'player' ? 'actorYou' : 'actorDealer' };
  }

  _resolveParams(params = {}) {
    const out = {};
    for (const [k, v] of Object.entries(params)) {
      out[k] = v && typeof v === 'object' && v.$key ? this.t(v.$key) : v;
    }
    return out;
  }

  setLanguage(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) return;
    this.lang = lang;
    this._saveLang(lang);
    this._applyLanguage();
    this._renderAll();
  }

  toggleLanguage() {
    this.setLanguage(this.lang === 'en' ? 'zh-TW' : 'en');
  }

  _applyLanguage() {
    document.documentElement.lang = this.lang;
    document.title = this.t('docTitle');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = this.t(el.dataset.i18n);
    });

    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = this.t(el.dataset.i18nHtml);
    });

    const langLabel = this.t('langToggleBtn');
    this.dom.langBtn.textContent = langLabel;
    this.dom.titleLangBtn.textContent = langLabel;

    this.dom.muteLabel.textContent = soundEngine.isMuted() ? this.t('soundOff') : this.t('soundOn');
    this._populateRulesModal();
    this._renderLog();
    this._renderShellTray();
    this._renderKnownShellBanner();

    if (!this.dom.roundModal.classList.contains('hidden')) {
      this.dom.roundModalTitle.textContent = this.t('roundIndicator', { round: this.round });
      this.dom.roundModalDesc.textContent = this.t(ROUND_CONFIGS[this.round].subtitleKey);
    }

    if (this.state === STATES.GAME_OVER) {
      this._renderGameOverText(this.lastGameOverWon);
    }
  }

  _createCombatant(maxHp) {
    return {
      hp: maxHp,
      maxHp,
      items: [],
      cuffed: false,
      wiresCut: false,
    };
  }

  _bindDom() {
    return {
      app: document.getElementById('app'),
      flashOverlay: document.getElementById('flash-overlay'),
      roundIndicator: document.getElementById('round-indicator'),
      suddenDeathBanner: document.getElementById('sudden-death-banner'),
      langBtn: document.getElementById('lang-btn'),
      titleLangBtn: document.getElementById('title-lang-btn'),
      muteBtn: document.getElementById('mute-btn'),
      muteLabel: document.getElementById('mute-label'),
      rulesBtn: document.getElementById('rules-btn'),
      dealerZone: document.getElementById('dealer-zone'),
      playerZone: document.getElementById('player-zone'),
      dealerHpBar: document.getElementById('dealer-hp-bar'),
      playerHpBar: document.getElementById('player-hp-bar'),
      dealerItems: document.getElementById('dealer-items'),
      playerItems: document.getElementById('player-items'),
      dealerCuffedBadge: document.getElementById('dealer-cuffed-badge'),
      playerCuffedBadge: document.getElementById('player-cuffed-badge'),
      dealerWiresBadge: document.getElementById('dealer-wires-badge'),
      playerWiresBadge: document.getElementById('player-wires-badge'),
      chamberCounter: document.getElementById('chamber-counter'),
      sawedBadge: document.getElementById('sawed-badge'),
      knownShellIndicator: document.getElementById('known-shell-indicator'),
      shellTray: document.getElementById('shell-tray'),
      shotgunWrapper: document.getElementById('shotgun-wrapper'),
      shotgunSvg: document.getElementById('shotgun-svg'),
      muzzleFlashSvg: document.getElementById('muzzle-flash-svg'),
      logPrimary: document.getElementById('log-primary'),
      logSecondary: document.getElementById('log-secondary'),
      shootDealerBtn: document.getElementById('shoot-dealer-btn'),
      shootSelfBtn: document.getElementById('shoot-self-btn'),
      titleModal: document.getElementById('title-modal'),
      startGameBtn: document.getElementById('start-game-btn'),
      titleRulesBtn: document.getElementById('title-rules-btn'),
      roundModal: document.getElementById('round-modal'),
      roundModalTitle: document.getElementById('round-modal-title'),
      roundModalDesc: document.getElementById('round-modal-desc'),
      rulesModal: document.getElementById('rules-modal'),
      closeRulesBtn: document.getElementById('close-rules-btn'),
      rulesItemsList: document.getElementById('rules-items-list'),
      gameoverModal: document.getElementById('gameover-modal'),
      gameoverStamp: document.getElementById('gameover-stamp'),
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverDesc: document.getElementById('gameover-desc'),
      restartGameBtn: document.getElementById('restart-game-btn'),
    };
  }

  _populateRulesModal() {
    this.dom.rulesItemsList.innerHTML = ITEM_KEYS.map((key) => {
      const item = ITEMS[key];
      const name = this.t(`item_${key}_name`);
      const desc = this.t(`item_${key}_desc`);
      return `
        <div class="rule-item-row">
          ${item.svg}
          <div>
            <div class="rule-item-name">${name}</div>
            <div class="rule-item-desc">${desc}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  _attachEvents() {
    this.dom.startGameBtn.addEventListener('click', () => {
      soundEngine.init();
      soundEngine.playShotgunPump();
      this.dom.titleModal.classList.add('hidden');
      this.startNewGame();
    });

    this.dom.restartGameBtn.addEventListener('click', () => {
      soundEngine.init();
      soundEngine.playShotgunPump();
      this.dom.gameoverModal.classList.add('hidden');
      this.startNewGame();
    });

    this.dom.langBtn.addEventListener('click', () => this.toggleLanguage());
    this.dom.titleLangBtn.addEventListener('click', () => this.toggleLanguage());

    this.dom.muteBtn.addEventListener('click', () => {
      soundEngine.init();
      const muted = soundEngine.toggleMute();
      this.dom.muteLabel.textContent = muted ? this.t('soundOff') : this.t('soundOn');
      this.dom.muteBtn.classList.toggle('muted', muted);
    });

    this.dom.rulesBtn.addEventListener('click', () => {
      this.dom.rulesModal.classList.remove('hidden');
    });

    this.dom.titleRulesBtn.addEventListener('click', () => {
      this.dom.rulesModal.classList.remove('hidden');
    });

    this.dom.closeRulesBtn.addEventListener('click', () => {
      this.dom.rulesModal.classList.add('hidden');
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.dom.rulesModal.classList.contains('hidden')) {
        this.dom.rulesModal.classList.add('hidden');
      }
    });

    this.dom.shootDealerBtn.addEventListener('click', () => {
      if (!this._canPlayerAct()) return;
      this.resolveShot('player', 'dealer');
    });

    this.dom.shootSelfBtn.addEventListener('click', () => {
      if (!this._canPlayerAct()) return;
      this.resolveShot('player', 'self');
    });
  }

  _canPlayerAct() {
    return this.state === STATES.PLAYER_TURN && !this.isInputLocked;
  }

  setState(nextState) {
    this.state = nextState;
    this._syncLockAndTurnUI();
  }

  _syncLockAndTurnUI() {
    const canAct = this._canPlayerAct();
    this.dom.shootDealerBtn.disabled = !canAct;
    this.dom.shootSelfBtn.disabled = !canAct;
    this.dom.playerZone.classList.toggle('active-turn', this.state === STATES.PLAYER_TURN);
    this.dom.dealerZone.classList.toggle('active-turn', this.state === STATES.DEALER_TURN);
    this._renderItems();
  }

  setLogKey(primaryKey, primaryParams = {}, secondaryKey = '', secondaryParams = {}) {
    this.lastLog = { primaryKey, primaryParams, secondaryKey, secondaryParams };
    this._renderLog();
  }

  _renderLog() {
    const { primaryKey, primaryParams, secondaryKey, secondaryParams } = this.lastLog;
    this.dom.logPrimary.textContent = primaryKey
      ? this.t(primaryKey, this._resolveParams(primaryParams))
      : '';
    this.dom.logSecondary.textContent = secondaryKey
      ? this.t(secondaryKey, this._resolveParams(secondaryParams))
      : '';
  }

  async startNewGame() {
    this.round = 1;
    await this.enterRoundTransition(1);
  }

  async enterRoundTransition(roundNumber) {
    this.round = roundNumber;
    this.setState(STATES.ROUND_TRANSITION);
    this.isInputLocked = true;
    this.dealerLoopActive = false;

    const cfg = ROUND_CONFIGS[roundNumber];
    this.player = this._createCombatant(cfg.maxHp);
    this.dealer = this._createCombatant(cfg.maxHp);
    this.chamber = [];
    this.totalLoaded = 0;
    this.sawedOff = false;
    this.playerKnownShell = null;
    this.lastKnownBanner = null;
    this.shellTrayMode = 'standby';
    this.displayedShells = [];
    this.currentTurn = 'player';
    this.ai.resetLoad(0, 0);

    this.dom.roundModalTitle.textContent = this.t('roundIndicator', { round: roundNumber });
    this.dom.roundModalDesc.textContent = this.t(cfg.subtitleKey);
    this.dom.roundModal.classList.remove('hidden');

    this.setLogKey('logRoundInitP', { round: roundNumber }, cfg.subtitleKey);
    this._renderAll();
    soundEngine.playHeartbeat();

    await sleep(1450);
    this.dom.roundModal.classList.add('hidden');
    await this.runReloadSequence();
  }

  async runReloadSequence() {
    this.isInputLocked = true;
    this.playerKnownShell = null;
    this._setKnownShellBanner(null);

    const cfg = ROUND_CONFIGS[this.round];
    if (cfg.itemsPerReload > 0) {
      await this.enterDealItems(cfg.itemsPerReload);
    }
    await this.enterLoadShells();

    if (this.currentTurn === 'player') {
      this.setState(STATES.PLAYER_TURN);
      this.isInputLocked = false;
      this.setLogKey('logYourTurnP', {}, 'logYourTurnS1');
      this._syncLockAndTurnUI();
    } else {
      this.setState(STATES.DEALER_TURN);
      this.setLogKey('logDealerTurnP', {}, 'logDealerTurnS1');
      this._syncLockAndTurnUI();
      if (!this.dealerLoopActive) {
        this.runDealerTurn();
      }
    }
  }

  async enterDealItems(count) {
    this.setState(STATES.DEAL_ITEMS);
    this.setLogKey('logDealItemsP', { count }, 'logDealItemsS');

    for (let i = 0; i < count; i++) {
      let dealtThisStep = false;
      if (this.player.items.length < MAX_ITEMS) {
        this.player.items.push(ITEM_KEYS[randInt(0, ITEM_KEYS.length - 1)]);
        dealtThisStep = true;
      }
      if (this.dealer.items.length < MAX_ITEMS) {
        this.dealer.items.push(ITEM_KEYS[randInt(0, ITEM_KEYS.length - 1)]);
        dealtThisStep = true;
      }
      if (dealtThisStep) {
        soundEngine.playItemPickup();
        this._renderItems();
        await sleep(220);
      }
    }
  }

  async enterLoadShells() {
    this.setState(STATES.LOAD_SHELLS);
    const total = randInt(2, 8);
    const liveCount = randInt(1, total - 1);
    const blankCount = total - liveCount;

    const orderedShells = [
      ...Array(liveCount).fill('live'),
      ...Array(blankCount).fill('blank'),
    ];

    this.setLogKey(
      'logLoadShellsP',
      { total, live: liveCount, blank: blankCount },
      'logLoadShellsS'
    );

    this.shellTrayMode = 'showing';
    this.displayedShells = [];
    this.dom.shellTray.innerHTML = '';

    for (let i = 0; i < orderedShells.length; i++) {
      const type = orderedShells[i];
      this.displayedShells.push(type);
      const pill = document.createElement('div');
      pill.className = `shell-pill ${type}`;
      pill.innerHTML = `${shellSvg(type)}<span class="shell-pill-label">${this.t(type === 'live' ? 'shellLive' : 'shellBlank')}</span>`;
      this.dom.shellTray.appendChild(pill);
      soundEngine.playShellClink();
      await sleep(160);
    }

    await sleep(1550);

    // Fisher-Yates shuffle into chamber
    const shuffled = [...orderedShells];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    this.chamber = shuffled;
    this.totalLoaded = total;
    this.ai.resetLoad(liveCount, blankCount);

    this.shellTrayMode = 'locked';
    this._renderShellTray();
    this.dom.shotgunWrapper.classList.add('rack-anim');
    soundEngine.playShotgunPump();
    this._renderTableState();

    await sleep(450);
    this.dom.shotgunWrapper.classList.remove('rack-anim');
  }

  _canUsePlayerItem(itemId) {
    if (!this._canPlayerAct()) return false;
    switch (itemId) {
      case 'cigarettes':
        return !this.player.wiresCut && this.player.hp < this.player.maxHp;
      case 'handsaw':
        return !this.sawedOff;
      case 'handcuffs':
        return !this.dealer.cuffed;
      case 'magnifying_glass':
        return this.playerKnownShell === null && this.chamber.length > 0;
      case 'beer':
        return this.chamber.length > 0;
      default:
        return false;
    }
  }

  async usePlayerItem(index) {
    if (!this._canPlayerAct()) return;
    const itemId = this.player.items[index];
    if (!itemId) return;

    if (!this._canUsePlayerItem(itemId)) {
      if (itemId === 'cigarettes' && this.player.wiresCut) {
        this.setLogKey('logCigsDisabledP', {}, 'logCigsDisabledS');
      } else if (itemId === 'cigarettes' && this.player.hp >= this.player.maxHp) {
        this.setLogKey('logFullHpP', {}, 'logFullHpS');
      } else if (itemId === 'handsaw' && this.sawedOff) {
        this.setLogKey('logSawStackedP', {}, 'logSawStackedS');
      } else if (itemId === 'handcuffs' && this.dealer.cuffed) {
        this.setLogKey('logCuffStackedP', {}, 'logCuffStackedS');
      }
      return;
    }

    this.isInputLocked = true;
    this._syncLockAndTurnUI();

    const triggerReload = await this._applyItem('player', index, itemId);
    if (triggerReload) {
      await this.runReloadSequence();
      return;
    }

    if (this.state === STATES.PLAYER_TURN) {
      this.isInputLocked = false;
      this._syncLockAndTurnUI();
    }
  }

  /**
   * Executes an item effect for 'player' or 'dealer'.
   * @returns {Promise<boolean>} true if Beer emptied the chamber and reload is required.
   */
  async _applyItem(actor, itemIndex, itemId) {
    const isPlayer = actor === 'player';
    const user = isPlayer ? this.player : this.dealer;
    const opponent = isPlayer ? this.dealer : this.player;
    const actorParam = this._actorParam(actor);
    const oppParam = this._actorParam(isPlayer ? 'dealer' : 'player');

    user.items.splice(itemIndex, 1);
    soundEngine.playItemUse(itemId);
    this._renderItems();

    switch (itemId) {
      case 'magnifying_glass': {
        const current = this.chamber[0];
        if (isPlayer) {
          this.playerKnownShell = current;
          this._setKnownShellBanner(current, 'chambered');
          this.setLogKey(
            'logGlassPlayerP',
            { shell: this._shellParam(current) },
            current === 'live' ? 'logGlassLiveS' : 'logGlassBlankS'
          );
        } else {
          this.ai.setKnownShell(current);
          this.setLogKey('logGlassDealerP', {}, 'logGlassDealerS');
        }
        await sleep(550);
        return false;
      }

      case 'cigarettes': {
        if (user.wiresCut) {
          this.setLogKey('logCigsNoEffectP', { actor: actorParam }, 'logCigsNoEffectS');
        } else {
          user.hp = Math.min(user.maxHp, user.hp + 1);
          this.setLogKey('logCigsHealP', { actor: actorParam }, 'logCigsHealS', { actor: actorParam });
        }
        this._renderCombatantStats();
        await sleep(550);
        return false;
      }

      case 'handsaw': {
        this.sawedOff = true;
        this._renderTableState();
        this.setLogKey('logSawP', { actor: actorParam }, 'logSawS');
        await sleep(550);
        return false;
      }

      case 'handcuffs': {
        opponent.cuffed = true;
        this._renderCombatantStats();
        this.setLogKey('logCuffsP', { actor: actorParam, opp: oppParam }, 'logCuffsS', { opp: oppParam });
        await sleep(550);
        return false;
      }

      case 'beer': {
        const ejected = this.chamber.shift();
        this.ai.onShellRemoved(ejected);
        this.playerKnownShell = null;
        this._setKnownShellBanner(ejected, 'ejected');
        this.dom.shotgunWrapper.classList.add('rack-anim');
        soundEngine.playShellClink(0.12);
        this._renderTableState();

        this.setLogKey('logBeerP', { actor: actorParam }, 'logBeerS', { shell: this._shellParam(ejected) });

        await sleep(650);
        this.dom.shotgunWrapper.classList.remove('rack-anim');

        if (this.chamber.length === 0) {
          this.setLogKey('logBeerEmptyP', {}, 'logBeerEmptyS');
          await sleep(650);
          return true;
        }
        return false;
      }

      default:
        return false;
    }
  }

  async resolveShot(shooter, choice) {
    this.isInputLocked = true;
    this.setState(STATES.RESOLVE_SHOT);

    const targetSide =
      choice === 'self'
        ? shooter
        : shooter === 'player'
          ? 'dealer'
          : 'player';

    // Aim shotgun toward target
    const aimClass = targetSide === 'dealer' ? 'aim-dealer' : 'aim-player';
    this.dom.shotgunWrapper.classList.remove('aim-neutral', 'aim-dealer', 'aim-player');
    this.dom.shotgunWrapper.classList.add(aimClass);

    const shooterParam = this._actorParam(shooter);
    const targetParam =
      targetSide === shooter
        ? { $key: shooter === 'player' ? 'targetSelfYou' : 'targetSelfDealer' }
        : this._actorParam(targetSide);

    this.setLogKey('logAimP', { shooter: shooterParam, target: targetParam }, 'logAimS');
    await sleep(550);

    // Pop chambered shell
    const shell = this.chamber.shift();
    this.ai.onShellRemoved(shell);
    this.playerKnownShell = null;
    this._setKnownShellBanner(null);

    const damage = this.sawedOff ? 2 : 1;
    const wasSawedOff = this.sawedOff;
    // Sawed-off resets after shot is fired (even if blank)
    this.sawedOff = false;

    if (shell === 'live') {
      soundEngine.playLiveBlast();
      this.dom.muzzleFlashSvg.classList.remove('hidden');
      this.dom.shotgunWrapper.classList.add(targetSide === 'dealer' ? 'recoil-dealer' : 'recoil-player');
      this._triggerScreenFlash('live');
      this._triggerScreenShake();

      const targetObj = targetSide === 'player' ? this.player : this.dealer;
      targetObj.hp = Math.max(0, targetObj.hp - damage);

      let suddenDeathTriggered = false;
      if (ROUND_CONFIGS[this.round].suddenDeath && targetObj.hp > 0 && targetObj.hp <= 2 && !targetObj.wiresCut) {
        targetObj.wiresCut = true;
        suddenDeathTriggered = true;
      }

      this._renderCombatantStats();
      this._renderTableState();

      this.setLogKey(
        targetSide === 'player' ? 'logHitPlayerP' : 'logHitDealerP',
        { dmg: damage },
        suddenDeathTriggered ? 'logSuddenDeathS' : wasSawedOff ? 'logSawSpentS' : ''
      );

      if (suddenDeathTriggered) {
        soundEngine.playDefibBuzz();
      }

      await sleep(520);
      this.dom.muzzleFlashSvg.classList.add('hidden');
      this.dom.shotgunWrapper.classList.remove('recoil-dealer', 'recoil-player');
    } else {
      soundEngine.playBlankClick();
      this._triggerScreenFlash('blank');
      this._renderTableState();

      this.setLogKey(
        'logBlankP',
        {},
        choice === 'self'
          ? 'logBlankExtraS'
          : wasSawedOff
            ? 'logBlankSawSpentS'
            : 'logBlankNoDmgS',
        { shooter: shooterParam }
      );
      await sleep(520);
    }

    // Reset shotgun angle
    this.dom.shotgunWrapper.classList.remove('aim-dealer', 'aim-player');
    this.dom.shotgunWrapper.classList.add('aim-neutral');
    await sleep(340);

    // Check lethal damage before turn/reload logic
    if (this.player.hp <= 0) {
      await this._endGame(false);
      return;
    }

    if (this.dealer.hp <= 0) {
      if (this.round < 3) {
        this.setLogKey('logRoundClearP', { round: this.round }, 'logRoundClearS');
        await sleep(1100);
        await this.enterRoundTransition(this.round + 1);
      } else {
        await this._endGame(true);
      }
      return;
    }

    // Determine next turn:
    // Shooting self with a Blank keeps currentTurn without consuming opponent's Handcuffs.
    const keepTurn = choice === 'self' && shell === 'blank';
    if (!keepTurn) {
      const candidate = shooter === 'player' ? 'dealer' : 'player';
      const candidateObj = candidate === 'player' ? this.player : this.dealer;
      if (candidateObj.cuffed) {
        candidateObj.cuffed = false;
        this.currentTurn = shooter;
        this._renderCombatantStats();
        this.setLogKey(
          candidate === 'player' ? 'logCuffSnapPlayerP' : 'logCuffSnapDealerP',
          {},
          candidate === 'player' ? 'logCuffSnapPlayerS' : 'logCuffSnapDealerS'
        );
        await sleep(750);
      } else {
        this.currentTurn = candidate;
      }
    } else {
      this.currentTurn = shooter;
    }

    // Reload immediately if chamber is now empty
    if (this.chamber.length === 0) {
      this.setLogKey('logChamberEmptyP', {}, 'logChamberEmptyS');
      await sleep(700);
      await this.runReloadSequence();
      return;
    }

    if (this.currentTurn === 'player') {
      this.setState(STATES.PLAYER_TURN);
      this.isInputLocked = false;
      this.setLogKey('logYourTurnP', {}, 'logYourTurnS2');
      this._syncLockAndTurnUI();
    } else {
      this.setState(STATES.DEALER_TURN);
      this.setLogKey('logDealerTurnP', {}, 'logDealerTurnS2');
      this._syncLockAndTurnUI();
      if (!this.dealerLoopActive) {
        this.runDealerTurn();
      }
    }
  }

  async runDealerTurn() {
    if (this.dealerLoopActive) return;
    this.dealerLoopActive = true;

    try {
      while (this.state === STATES.DEALER_TURN) {
        await sleep(randInt(850, 1150));
        if (this.state !== STATES.DEALER_TURN) break;

        const action = this.ai.decideNextAction({
          dealerHp: this.dealer.hp,
          dealerMaxHp: this.dealer.maxHp,
          dealerWiresCut: this.dealer.wiresCut,
          dealerItems: this.dealer.items,
          playerCuffed: this.player.cuffed,
          sawedOff: this.sawedOff,
        });

        if (action.type === 'use_item') {
          const triggerReload = await this._applyItem('dealer', action.itemIndex, action.itemId);
          if (triggerReload) {
            this.dealerLoopActive = false;
            await this.runReloadSequence();
            return;
          }
          continue;
        }

        if (action.type === 'shoot') {
          this.dealerLoopActive = false;
          await this.resolveShot('dealer', action.target);
          return;
        }
      }
    } finally {
      this.dealerLoopActive = false;
    }
  }

  _renderGameOverText(playerWon) {
    if (playerWon) {
      this.dom.gameoverStamp.textContent = this.t('victoryStamp');
      this.dom.gameoverTitle.textContent = this.t('victoryTitle');
      this.dom.gameoverDesc.textContent = this.t('victoryDesc');
    } else {
      this.dom.gameoverStamp.textContent = this.t('defeatStamp', { round: this.round });
      this.dom.gameoverTitle.textContent = this.t('defeatTitle');
      this.dom.gameoverDesc.textContent = this.t('defeatDesc');
    }
  }

  async _endGame(playerWon) {
    this.lastGameOverWon = playerWon;
    this.setState(STATES.GAME_OVER);
    this.isInputLocked = true;
    this.dealerLoopActive = false;

    this._renderGameOverText(playerWon);
    if (playerWon) {
      soundEngine.playItemUse('magnifying_glass');
    } else {
      soundEngine.playDefibBuzz();
    }

    await sleep(650);
    this.dom.gameoverModal.classList.remove('hidden');
  }

  _triggerScreenFlash(kind) {
    const el = this.dom.flashOverlay;
    el.classList.remove('flash-live', 'flash-blank');
    void el.offsetWidth;
    el.classList.add(kind === 'live' ? 'flash-live' : 'flash-blank');
  }

  _triggerScreenShake() {
    const el = this.dom.app;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  _renderAll() {
    this._renderCombatantStats();
    this._renderItems();
    this._renderTableState();
    this._syncLockAndTurnUI();
  }

  _renderCombatantStats() {
    this.dom.roundIndicator.textContent = this.t('roundIndicator', { round: this.round });
    const anySuddenDeath =
      ROUND_CONFIGS[this.round].suddenDeath &&
      (this.player.wiresCut || this.dealer.wiresCut);
    this.dom.suddenDeathBanner.classList.toggle('hidden', !anySuddenDeath);

    this.dom.dealerCuffedBadge.classList.toggle('hidden', !this.dealer.cuffed);
    this.dom.playerCuffedBadge.classList.toggle('hidden', !this.player.cuffed);
    this.dom.dealerWiresBadge.classList.toggle('hidden', !this.dealer.wiresCut);
    this.dom.playerWiresBadge.classList.toggle('hidden', !this.player.wiresCut);

    this._renderHpRow(this.dom.dealerHpBar, this.dealer);
    this._renderHpRow(this.dom.playerHpBar, this.player);
  }

  _renderHpRow(container, combatant) {
    const isCritical = ROUND_CONFIGS[this.round].suddenDeath && combatant.hp <= 2;
    let html = '';
    for (let i = 0; i < combatant.maxHp; i++) {
      const filled = i < combatant.hp;
      html += `<div class="hp-pip ${filled ? 'filled' : ''} ${filled && isCritical ? 'critical' : ''}"></div>`;
    }
    html += `<span class="hp-text">${combatant.hp}/${combatant.maxHp}</span>`;
    container.innerHTML = html;
  }

  _renderItems() {
    this._renderSideItems(this.dom.dealerItems, this.dealer.items, false);
    this._renderSideItems(this.dom.playerItems, this.player.items, true);
  }

  _renderSideItems(container, items, interactive) {
    container.innerHTML = '';
    for (let i = 0; i < MAX_ITEMS; i++) {
      const itemId = items[i];
      if (!itemId) {
        const empty = document.createElement('div');
        empty.className = 'item-slot empty';
        empty.innerHTML = '<span class="item-short">—</span>';
        container.appendChild(empty);
        continue;
      }

      const item = ITEMS[itemId];
      const name = this.t(`item_${itemId}_name`);
      const short = this.t(`item_${itemId}_short`);
      const desc = this.t(`item_${itemId}_desc`);

      if (!interactive) {
        const slot = document.createElement('div');
        slot.className = 'item-slot filled';
        slot.title = `${name}: ${desc}`;
        slot.innerHTML = `${item.svg}<span class="item-short">${short}</span>`;
        container.appendChild(slot);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        const usable = this._canUsePlayerItem(itemId);
        btn.className = `item-slot filled usable ${usable ? '' : 'blocked'}`;
        btn.disabled = !this._canPlayerAct() || !usable;
        btn.title = `${name}: ${desc}`;
        btn.dataset.itemId = itemId;
        btn.innerHTML = `${item.svg}<span class="item-short">${short}</span>`;
        btn.addEventListener('click', () => this.usePlayerItem(i));
        container.appendChild(btn);
      }
    }
  }

  _renderTableState() {
    this.dom.chamberCounter.textContent = this.t('chamberCounter', {
      rem: this.chamber.length,
      total: this.totalLoaded,
    });
    this.dom.sawedBadge.classList.toggle('hidden', !this.sawedOff);
    this.dom.shotgunSvg.classList.toggle('sawed-off', this.sawedOff);
  }

  _renderShellTray() {
    if (this.shellTrayMode === 'standby') {
      this.dom.shellTray.innerHTML = `<span class="tray-empty-text">${this.t('trayStandby')}</span>`;
      return;
    }
    if (this.shellTrayMode === 'locked') {
      this.dom.shellTray.innerHTML = `<span class="tray-empty-text">${this.t('trayLocked')}</span>`;
      return;
    }
    if (this.shellTrayMode === 'showing') {
      this.dom.shellTray.innerHTML = '';
      for (const type of this.displayedShells) {
        const pill = document.createElement('div');
        pill.className = `shell-pill ${type}`;
        pill.innerHTML = `${shellSvg(type)}<span class="shell-pill-label">${this.t(type === 'live' ? 'shellLive' : 'shellBlank')}</span>`;
        this.dom.shellTray.appendChild(pill);
      }
    }
  }

  _setKnownShellBanner(shellType, mode = 'chambered') {
    this.lastKnownBanner = shellType ? { type: shellType, mode } : null;
    this._renderKnownShellBanner();
  }

  _renderKnownShellBanner() {
    const el = this.dom.knownShellIndicator;
    if (!this.lastKnownBanner) {
      el.className = 'known-shell-pill hidden';
      el.textContent = '';
      return;
    }
    const { type, mode } = this.lastKnownBanner;
    el.className = `known-shell-pill ${type}`;
    const key = mode === 'ejected' ? 'knownEjected' : 'knownChambered';
    el.textContent = this.t(key, { shell: this.t(type === 'live' ? 'shellLive' : 'shellBlank') });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__buckshotGame = new BuckshotGame();
});
