// Probabilistic Dealer AI for Buckshot Roulette

export class DealerAI {
  constructor() {
    this.liveCount = 0;
    this.blankCount = 0;
    this.knownCurrentShell = null;
  }

  resetLoad(liveCount, blankCount) {
    this.liveCount = liveCount;
    this.blankCount = blankCount;
    this.knownCurrentShell = null;
  }

  onShellRemoved(shellType) {
    if (shellType === 'live') {
      this.liveCount = Math.max(0, this.liveCount - 1);
    } else if (shellType === 'blank') {
      this.blankCount = Math.max(0, this.blankCount - 1);
    }
    this.knownCurrentShell = null;
  }

  setKnownShell(shellType) {
    this.knownCurrentShell = shellType;
  }

  /**
   * Decide the Dealer's next single action (either use an item or fire).
   * @param {Object} ctx
   * @returns {{ type: 'use_item', itemIndex: number, itemId: string } | { type: 'shoot', target: 'player' | 'self' }}
   */
  decideNextAction(ctx) {
    const {
      dealerHp,
      dealerMaxHp,
      dealerWiresCut,
      dealerItems,
      playerCuffed,
      sawedOff,
    } = ctx;

    const L = this.liveCount;
    const B = this.blankCount;
    const total = L + B;
    const known = this.knownCurrentShell;

    const findItem = (id) => dealerItems.indexOf(id);

    // 1. Cigarettes: heal if missing HP and not in Sudden Death
    if (dealerHp < dealerMaxHp && !dealerWiresCut) {
      const idx = findItem('cigarettes');
      if (idx !== -1) {
        return { type: 'use_item', itemIndex: idx, itemId: 'cigarettes' };
      }
    }

    // 2. Handcuffs: cuff opponent if not cuffed and >= 2 shells remain
    if (!playerCuffed && total >= 2) {
      const idx = findItem('handcuffs');
      if (idx !== -1) {
        return { type: 'use_item', itemIndex: idx, itemId: 'handcuffs' };
      }
    }

    // 3. Magnifying Glass: inspect if shell unknown and both L > 0 and B > 0
    if (known === null && L > 0 && B > 0) {
      const idx = findItem('magnifying_glass');
      if (idx !== -1) {
        return { type: 'use_item', itemIndex: idx, itemId: 'magnifying_glass' };
      }
    }

    // 4. Hand Saw: double damage if known Live or L / (L + B) >= 0.65 (and not already sawed)
    if (!sawedOff && known !== 'blank' && L > 0 && total > 0) {
      const liveProb = L / total;
      if (known === 'live' || B === 0 || liveProb >= 0.65) {
        const idx = findItem('handsaw');
        if (idx !== -1) {
          return { type: 'use_item', itemIndex: idx, itemId: 'handsaw' };
        }
      }
    }

    // 5. Beer: eject if uncertain and L == B, or to clear a known Blank when player is cuffed
    const uncertainTie = known === null && L > 0 && B > 0 && L === B;
    const clearCuffedBlank = (known === 'blank' || (L === 0 && B > 0)) && playerCuffed;
    if (uncertainTie || clearCuffedBlank) {
      const idx = findItem('beer');
      if (idx !== -1) {
        return { type: 'use_item', itemIndex: idx, itemId: 'beer' };
      }
    }

    // 6. Targeting decision
    if (known === 'live') {
      return { type: 'shoot', target: 'player' };
    }
    if (known === 'blank') {
      return { type: 'shoot', target: 'self' };
    }
    if (L >= B) {
      return { type: 'shoot', target: 'player' };
    }
    return { type: 'shoot', target: 'self' };
  }
}
