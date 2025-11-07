/**
 * @file game.js
 * This file initializes the game state for the USDG Rewards Master simulation
 * and provides the core actions and attribution logic.
 *
 * PROMPT 1: Foundation (Complete)
 * PROMPT 2: Core Game Actions (Complete)
 * PROMPT 3: The "Brain" - Attribution Engine (Complete)
 * PROMPT 4: The Payoff - Rewards Engine (Complete)
 * PROMPT 5: The "Partner Pain" Loop (Complete)
 * PROMPT 6: The "Guided Experience" - Scenario Engine (This file)
 */

// --- GAME STATE (Modified from P5) ---

const gameState = {
    gameState: 'START_SCREEN', // 'START_SCREEN', 'GAME_PLAYING'
    modelToggle: 'PROPOSED',
    currentDay: 1,
    entities: {
        PartnerA: {
            onNetworkBalance: 0, 
            attributedOffNetwork: 0,
            claimableRewards: 0,
            claimedProfit: 0,
            userPayoutTask: null 
        },
        PartnerB: {
            onNetworkBalance: 0,
            attributedOffNetwork: 0,
            claimableRewards: 0,
            claimedProfit: 0,
            userPayoutTask: null
        },
        PartnerC: {
            onNetworkBalance: 0,
            attributedOffNetwork: 0,
            claimableRewards: 0,
            claimedProfit: 0,
            userPayoutTask: null
        },
        OffNetworkZone: {
            fundLedger: []
        }
    },
    
    mintLedger: {
        PartnerA: 0,
        PartnerB: 0,
        PartnerC: 0
    },

    rates: {
        custodyAPY: 4.2,
        distributionYieldPercent: 75,
        netYield: 4.0
    },

    pendingClaims: [], 

    log: [], 
    _fundPacketIdCounter: 0,

    // --- NEW in Prompt 6: Scenario Engine ---
    /**
     * The array of pre-defined steps for the "guided experience".
     * The player will click "Next Step" to execute these one by one.
     */
    scenario: [
        { 
            title: "Start: Mint 100M to Partner A",
            action: 'mint', 
            params: ['PartnerA', 100000000]
        },
        {
            title: "Partner A sends 60M to Partner B (On-Network)",
            action: 'transfer',
            params: ['PartnerA', 'PartnerB', 60000000]
        },
        {
            title: "Partner A sends 40M to Off-Network",
            action: 'transfer',
            params: ['PartnerA', 'OffNetworkZone', 40000000]
        },
        {
            title: "Advance Day 1: Calculate Rewards",
            action: 'advanceDay',
            params: []
        },
        {
            title: "Advance Day 2: Calculate Rewards",
            action: 'advanceDay',
            params: []
        },
        {
            title: "Off-Network funds move 10M to Partner C",
            action: 'transfer',
            params: ['OffNetworkZone', 'PartnerC', 10000000]
        },
        {
            title: "Advance Day 3: Rewards change!",
            action: 'advanceDay',
            params: []
        },
        {
            title: "Partner A: Claim Rewards",
            action: 'claimRewards',
            params: ['PartnerA']
        },
        {
            title: "Partner B: Claim Rewards",
            action: 'claimRewards',
            params: ['PartnerB']
        },
        {
            title: "SCENARIO COMPLETE",
            action: 'logAction',
            params: ['--- SCENARIO COMPLETE --- You can now use the controls manually or advance days.', 'system']
        }
    ],

    /**
     * The current step the player is on in the scenario.
     */
    _scenarioStep: 0
};

// --- GAME LOOP (Modified from P5) ---

let gameInterval;
// let opportunitySpawnInterval; // REMOVED: Replaced by scenario engine
let dayInterval;
// let dailyEarnInterval; // REMOVED: Replaced by manual 'advanceDay' action

/**
 * Initializes the game loop.
 * --- MODIFIED in Prompt 6 ---
 * Removed opportunity spawner and daily earn interval.
 * The game is now driven by player actions ('nextStep', 'advanceDay').
 */
function startGameLoop() {
    // Main game loop - only used for UI updates now
    gameInterval = setInterval(() => {
        if (gameState.gameState !== 'GAME_PLAYING') {
            return;
        }
        // updateUI(); // We will call this manually after actions
    }, 1000);
    
    // Day progression - now only used for payout task CHECKS
    // 'advanceDay()' is now a *manual* player action.
    dayInterval = setInterval(() => {
        if (gameState.gameState !== 'GAME_PLAYING') {
            return;
        }
        
        // This interval *only* handles the 'cost' side of the loop
        if (gameState.currentDay % 7 === 0) {
            spawnUserPayoutTasks();
        }
        checkFailedPayouts();
        
    }, 60000); // Check for failed payouts every minute
}

// --- NEW SCENARIO FUNCTIONS (Prompt 6) ---

/**
 * Executes the next step in the 'gameState.scenario' array.
 * This is the primary action button for the player.
 */
function nextStep() {
    if (gameState._scenarioStep >= gameState.scenario.length) {
        logAction("Scenario complete. Feel free to experiment.", 'info');
        return;
    }

    // Get the current step
    const step = gameState.scenario[gameState._scenarioStep];
    
    // Execute the action
    const actionFn = window[step.action]; // Get the function (e.g., mint, transfer)
    if (typeof actionFn === 'function') {
        actionFn.apply(null, step.params); // Call the function with its parameters
        logAction(`STEP ${gameState._scenarioStep + 1}: ${step.title}`, 'system');
    } else {
        console.error(`Scenario Error: Action "${step.action}" is not a function.`);
    }

    // Advance to the next step
    gameState._scenarioStep++;
    
    // We will call updateUI() from the HTML button to refresh
}

/**
 * Restarts the simulation to Day 1.
 */
function restartScenario() {
    // This is a complex reset. For now, we'll just reload the page.
    // A more robust implementation would reset the gameState object.
    logAction("--- RESTARTING SIMULATION ---", 'system');
    location.reload();
}


// --- CORE GAME ACTIONS (From P2 & P3) ---
// (No changes)

function mint(partnerKey, amount) {
    const partner = gameState.entities[partnerKey];
    if (!partner) { console.error(`Mint failed: Partner "${partnerKey}" not found.`); return; }
    if (amount <= 0) { console.error("Mint failed: Amount must be positive."); return; }
    partner.onNetworkBalance += amount;
    gameState.mintLedger[partnerKey] += amount;
    logAction(`MINT: Paxos minted $${formatNumber(amount)} to ${partnerKey}.`, 'success');
}

function transfer(fromKey, toKey, amount) {
    const fromEntity = gameState.entities[fromKey];
    const toEntity = gameState.entities[toKey];
    if (!fromEntity || !toEntity) { console.error(`Transfer failed: Entity not found.`); return; }
    if (amount <= 0) { console.error("Transfer failed: Amount must be positive."); return; }
    let sourceBalance = (fromKey === 'OffNetworkZone') ? getOffNetworkBalance() : fromEntity.onNetworkBalance;
    if (sourceBalance < amount) {
        logAction(`TRANSFER FAILED: ${fromKey} has insufficient funds.`, 'error');
        return;
    }
    if (fromKey === 'OffNetworkZone') {
        debitOffNetworkFunds(amount, toKey); 
    } else {
        fromEntity.onNetworkBalance -= amount;
    }
    if (toKey === 'OffNetworkZone') {
        creditOffNetworkFunds(amount, fromKey); 
        } else {
        toEntity.onNetworkBalance += amount;
    }
    logAction(`TRANSFER: $${formatNumber(amount)} moved from ${fromKey} to ${toKey}.`, 'info');
    recalculateAttribution();
}

function burn(partnerKey, amount) {
    const partner = gameState.entities[partnerKey];
    if (!partner) { console.error(`Burn failed: Partner "${partnerKey}" not found.`); return; }
    if (amount <= 0) { console.error("Burn failed: Amount must be positive."); return; }
    if (partner.onNetworkBalance < amount) {
        logAction(`BURN FAILED: ${partnerKey} has insufficient funds.`, 'error');
            return;
    }
    partner.onNetworkBalance -= amount;
    if (gameState.mintLedger[partnerKey] >= amount) {
         gameState.mintLedger[partnerKey] -= amount;
    } else {
         gameState.mintLedger[partnerKey] = 0; 
    }
    logAction(`BURN: $${formatNumber(amount)} was burned by ${partnerKey}.`, 'info');
    recalculateAttribution();
}

// --- ATTRIBUTION ENGINE (From P3) ---
// (No changes)

function recalculateAttribution() {
    for (const partnerKey in gameState.entities) {
        if (partnerKey !== 'OffNetworkZone') {
            gameState.entities[partnerKey].attributedOffNetwork = 0;
        }
    }
    if (gameState.modelToggle === 'CURRENT') {
        for (const partnerKey in gameState.mintLedger) {
            const totalMinted = gameState.mintLedger[partnerKey];
            if (totalMinted > 0) {
                gameState.entities[partnerKey].attributedOffNetwork = totalMinted;
            }
        }
    } else {
        const ledger = gameState.entities.OffNetworkZone.fundLedger;
        for (const packet of ledger) {
            const partnerKey = packet.lastPartner;
            const partner = gameState.entities[partnerKey];
            if (partner) {
                partner.attributedOffNetwork += packet.amount;
            }
        }
    }
    logAttributionState();
}

// --- REWARDS ENGINE & PARTNER PAIN (From P4 & P5) ---
// (Functions are now called manually by scenario, not on a timer)

/**
 * Simulates the passage of one day.
 * Calculates rewards, processes claims, and creates costs.
 */
function advanceDay() {
    gameState.currentDay++;
    logAction(`--- ADVANCE DAY: Day ${gameState.currentDay} ---`, 'system');
    
    // 1. Process Pending Claims (for 'CURRENT' model)
    processPendingClaims();

    // 2. Check for Failed Payout Tasks
    checkFailedPayouts();

    // 3. Create New Payout Tasks (every 7 days)
    if (gameState.currentDay % 7 === 0) {
        spawnUserPayoutTasks();
    }

    // 4. Calculate and Deposit Daily Rewards
    const custodyDailyRate = gameState.rates.custodyAPY / 100 / 365;
    const distributionAPY = (gameState.rates.distributionYieldPercent / 100) * gameState.rates.netYield;
    const distributionDailyRate = (distributionAPY / 100) / 365;
    let totalDailyEarnings = 0;

    for (const partnerKey in gameState.entities) {
        if (partnerKey === 'OffNetworkZone') continue;
        const partner = gameState.entities[partnerKey];
        
        const custodyEarnings = partner.onNetworkBalance * custodyDailyRate;
        const distributionEarnings = partner.attributedOffNetwork * distributionDailyRate;
        const dailyTotal = custodyEarnings + distributionEarnings;
        
        if (dailyTotal > 0) {
            partner.claimableRewards += dailyTotal;
            totalDailyEarnings += dailyTotal;
        }
    }
    
    if (totalDailyEarnings > 0) {
        logAction(`REWARDS: $${formatNumber(totalDailyEarnings)} in new rewards are ready to claim.`, 'info');
    }
}

/**
 * Simulates a partner claiming their accrued rewards.
 * Behavior CHANGES based on the modelToggle.
 */
function claimRewards(partnerKey) {
    const partner = gameState.entities[partnerKey];
    if (!partner) { console.error(`Claim failed: Partner "${partnerKey}" not found.`); return; }

    const amountToClaim = partner.claimableRewards;
    if (amountToClaim <= 0) {
        logAction(`CLAIM [${partnerKey}]: No rewards to claim.`, 'warning');
        return;
    }

    partner.claimableRewards = 0;

    if (gameState.modelToggle === 'PROPOSED') {
        // "PROPOSED" Model: INSTANT
        partner.claimedProfit += amountToClaim;
        logAction(`CLAIM [${partnerKey}]: $${formatNumber(amountToClaim)} claimed instantly! Profit is now $${formatNumber(partner.claimedProfit)}.`, 'success');
        
    } else {
        // "CURRENT" Model: 30-DAY DELAY
        const payoutDay = gameState.currentDay + 30;
        gameState.pendingClaims.push({
            partnerKey: partnerKey,
            amount: amountToClaim,
            payoutDay: payoutDay
        });
        logAction(`CLAIM [${partnerKey}]: $${formatNumber(amountToClaim)} claim submitted. Funds will be available on Day ${payoutDay}.`, 'warning');
    }
}

/**
 * Allows a partner to pay their "User Payout" task.
 */
function payUserCosts(partnerKey) {
    const partner = gameState.entities[partnerKey];
    if (!partner) { console.error(`Pay failed: Partner "${partnerKey}" not found.`); return; }

    const task = partner.userPayoutTask;
    if (!task) {
        logAction(`PAY [${partnerKey}]: No user payout task is active.`, 'info');
        return;
    }
    if (partner.claimedProfit < task.amount) {
        logAction(`PAY FAILED [${partnerKey}]: Not enough profit! Needs $${formatNumber(task.amount)}, has $${formatNumber(partner.claimedProfit)}.`, 'error');
        // showNotification is not implemented - using logAction instead
        return;
    }
    
    partner.claimedProfit -= task.amount;
    partner.userPayoutTask = null; // Task is complete
    
    logAction(`PAY [${partnerKey}]: Paid $${formatNumber(task.amount)} to users. Profit is now $${formatNumber(partner.claimedProfit)}.`, 'success');
}

/**
 * [HELPER] Called by advanceDay() to process the pending claims queue.
 */
function processPendingClaims() {
    let i = gameState.pendingClaims.length;
    while (i--) {
        const claim = gameState.pendingClaims[i];
        if (gameState.currentDay >= claim.payoutDay) {
            const partner = gameState.entities[claim.partnerKey];
            if (partner) {
                partner.claimedProfit += claim.amount;
                logAction(`CLAIM PAYOUT [${claim.partnerKey}]: $${formatNumber(claim.amount)} from Day ${claim.payoutDay - 30} is now available.`, 'success');
            }
            gameState.pendingClaims.splice(i, 1);
        }
    }
}

/**
 * [HELPER] Called by advanceDay() to check for overdue tasks.
 */
function checkFailedPayouts() {
    for (const partnerKey in gameState.entities) {
        if (partnerKey === 'OffNetworkZone') continue;
        const partner = gameState.entities[partnerKey];
        
        if (partner.userPayoutTask && gameState.currentDay > partner.userPayoutTask.dueDay) {
            logAction(`PAY FAILED [${partnerKey}]: User Payout of $${formatNumber(partner.userPayoutTask.amount)} is OVERDUE! Partner is unhappy.`, 'error');
            partner.userPayoutTask = null;
        }
    }
}

/**
 * [HELPER] Called by advanceDay() to create new payout tasks.
 */
function spawnUserPayoutTasks() {
    for (const partnerKey in gameState.entities) {
        if (partnerKey === 'OffNetworkZone') continue;
        const partner = gameState.entities[partnerKey];
        
        if (!partner.userPayoutTask) {
            const baseCost = 1000;
            const scalingCost = (partner.onNetworkBalance + partner.attributedOffNetwork) * 0.0001;
            const totalCost = Math.floor(baseCost + scalingCost);
            
            if (totalCost > 0) {
                partner.userPayoutTask = {
                    amount: totalCost,
                    dueDay: gameState.currentDay + 7
                };
                logAction(`NEW TASK [${partnerKey}]: User Payout of $${formatNumber(totalCost)} is due by Day ${partner.userPayoutTask.dueDay}.`, 'warning');
            }
        }
    }
}


// --- HELPER FUNCTIONS (Unchanged) ---

function creditOffNetworkFunds(amount, fromPartnerKey) {
    gameState._fundPacketIdCounter++;
    const newPacket = {
        id: `pkt-${gameState._fundPacketIdCounter}`,
        amount: amount,
        lastPartner: fromPartnerKey
    };
    gameState.entities.OffNetworkZone.fundLedger.push(newPacket);
}

function debitOffNetworkFunds(amount, toPartnerKey) {
    let amountToDebit = amount;
    const ledger = gameState.entities.OffNetworkZone.fundLedger;
    for (let i = 0; i < ledger.length; i++) {
        if (amountToDebit <= 0) break;
        const packet = ledger[i];
        if (packet.amount <= amountToDebit) {
            amountToDebit -= packet.amount;
            ledger.splice(i, 1); i--; 
        } else {
            packet.amount -= amountToDebit;
            amountToDebit = 0;
        }
    }
}

function getOffNetworkBalance() {
    return gameState.entities.OffNetworkZone.fundLedger.reduce((total, packet) => {
        return total + packet.amount;
    }, 0);
}

function logAction(message, type = 'info') {
    const timestamp = `Day ${gameState.currentDay}`;
    gameState.log.unshift({ timestamp, message, type });
    if (gameState.log.length > 50) {
        gameState.log.pop();
    }
    console.log(`[${type}] ${timestamp}: ${message}`);
}

function formatNumber(num) {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(2) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(2) + 'K';
    } else {
        return num.toFixed(2);
    }
}

function logAttributionState() {
    console.log(`--- RECALCULATE ATTRIBUTION (Model: ${gameState.modelToggle}) ---`);
    for (const partnerKey in gameState.entities) {
        if (partnerKey !== 'OffNetworkZone') {
            const partner = gameState.entities[partnerKey];
            console.log(
                `${partnerKey}: ` +
                `On-Net: $${formatNumber(partner.onNetworkBalance)}, ` +
                `Attributed: $${formatNumber(partner.attributedOffNetwork)}, ` +
                `Claimable: $${formatNumber(partner.claimableRewards)}, ` +
                `Profit: $${formatNumber(partner.claimedProfit)}`
            );
        }
    }
    console.log(`OffNetworkZone Total: $${formatNumber(getOffNetworkBalance())}`);
    console.log("---------------------------------");
}

// --- INITIALIZATION ---
// Explicitly expose functions and gameState to global scope for ui.js
window.gameState = gameState;
window.nextStep = nextStep;
window.advanceDay = advanceDay;
window.claimRewards = claimRewards;
window.payUserCosts = payUserCosts;
window.recalculateAttribution = recalculateAttribution;
window.logAction = logAction;
window.getOffNetworkBalance = getOffNetworkBalance;
window.formatNumber = formatNumber;
window.restartScenario = restartScenario;

console.log("--- PROMPT 6 COMPLETE ---");
console.log("Scenario Engine ('scenario' array and 'nextStep()' function) is now active.");
console.log("Game loop is now driven by player actions.");
