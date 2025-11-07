/**
 * @file ui.js
 * This file handles all DOM manipulation for the USDG Rewards Master simulation.
 * It reads from the 'gameState' object (in game.js) and updates the HTML.
 * It provides "handle" functions for the HTML onclick events.
 */

// --- GLOBAL UI UPDATE FUNCTION ---

/**
 * Updates all UI elements on the page to reflect the current gameState.
 */
function updateUI() {
    if (!window.gameState) {
        console.error("game.js is not loaded or gameState is not defined.");
        return;
    }

    // Update Header
    document.getElementById('header-day').textContent = gameState.currentDay;

    // Update Scenario Panel
    updateScenarioPanel();

    // Update Model Details Panel
    updateModelDetails();

    // Update Network Status Panels
    updateEntityCards();

    // Update Activity Log
    updateActivityLog();
}

/**
 * Updates the Scenario panel with the current step.
 */
function updateScenarioPanel() {
    const step = gameState.scenario[gameState._scenarioStep];
    const nextStepTitleEl = document.getElementById('next-step-title');
    const progressFillEl = document.getElementById('scenario-progress-fill');
    const nextStepBtn = document.querySelector('.sim-btn.next-step');
    
    if (step) {
        nextStepTitleEl.textContent = step.title;
        if (nextStepBtn) nextStepBtn.disabled = false;
    } else {
        nextStepTitleEl.textContent = "All scenarios complete.";
        if (nextStepBtn) nextStepBtn.disabled = true;
    }

    // Calculate progress (use length - 1 because last step is "COMPLETE")
    const progressPercent = (gameState._scenarioStep / (gameState.scenario.length - 1)) * 100;
    progressFillEl.style.width = `${progressPercent}%`;
}

/**
 * Updates the "Model Details" panel based on the current toggle state.
 */
function updateModelDetails() {
    const detailsEl = document.getElementById('model-details-content');
    if (!detailsEl) return;

    if (gameState.modelToggle === 'PROPOSED') {
        detailsEl.className = 'proposed';
        detailsEl.innerHTML = `
            <h3 class="model-details-title">Proposed Model (Distribution)</h3>
            <ul class="model-details-list">
                <li><strong>Rewards Basis:</strong> Earns on USDG you distribute <strong>Off-Network</strong>.</li>
                <li><strong>Attribution:</strong> You are the "last-touch" partner. You <strong>lose attribution</strong> if funds are sent to another partner.</li>
                <li><strong>Claiming:</strong> Rewards are <strong>Instant</strong>. This solves the "fronting capital" problem for partners.</li>
            </ul>
        `;
    } else {
        detailsEl.className = 'current';
        detailsEl.innerHTML = `
            <h3 class="model-details-title">Current Model (Minting)</h3>
            <ul class="model-details-list">
                <li><strong>Rewards Basis:</strong> Earns on all USDG you <strong>originally minted</strong>, no matter where it is.</li>
                <li><strong>Attribution:</strong> You are the "original minter." You <strong>keep attribution</strong> even if funds are sent to Partner B or C.</li>
                <li><strong>Claiming:</strong> Rewards have a <strong>30-Day Delay</strong>. This creates the "fronting capital" problem.</li>
            </ul>
        `;
    }
}

/**
 * Updates all entity cards (Partners and Off-Network).
 */
function updateEntityCards() {
    for (const entityKey in gameState.entities) {
        if (entityKey === 'OffNetworkZone') {
            updateOffNetworkCard();
        } else {
            updatePartnerCard(entityKey);
        }
    }
}

/**
 * Updates a single Partner card.
 * @param {string} partnerKey - (e.g., 'PartnerA')
 */
function updatePartnerCard(partnerKey) {
    const partner = gameState.entities[partnerKey];
    if (!partner) return;
    
    // Check if formatNumber is available
    if (typeof formatNumber === 'undefined') {
        console.error('formatNumber function not found');
        return;
    }
    
    // Balances
    document.getElementById(`${partnerKey}-onNetworkBalance`).textContent = `$${formatNumber(partner.onNetworkBalance)}`;
    document.getElementById(`${partnerKey}-attributedOffNetwork`).textContent = `$${formatNumber(partner.attributedOffNetwork)}`;
    document.getElementById(`${partnerKey}-claimableRewards`).textContent = `$${formatNumber(partner.claimableRewards)}`;
    document.getElementById(`${partnerKey}-claimedProfit`).textContent = `$${formatNumber(partner.claimedProfit)}`;

    // Payout Task Warning
    const taskWarningEl = document.getElementById(`task-${partnerKey}`);
    const payBtn = document.querySelector(`#card-${partnerKey} .action-btn.pay`);
    
    if (partner.userPayoutTask) {
        taskWarningEl.textContent = `⚠️ Payout Due: $${formatNumber(partner.userPayoutTask.amount)}`;
        taskWarningEl.style.display = 'block';
        // Enable pay button IF they have enough profit
        payBtn.disabled = partner.claimedProfit < partner.userPayoutTask.amount;
    } else {
        taskWarningEl.style.display = 'none';
        payBtn.disabled = true;
    }

    // Claim Button State
    const claimBtn = document.querySelector(`#card-${partnerKey} .action-btn.claim`);
    claimBtn.disabled = partner.claimableRewards <= 0;
}

/**
 * Updates the Off-Network Zone card with its total balance and ledger.
 */
function updateOffNetworkCard() {
    const zone = gameState.entities.OffNetworkZone;
    
    // Check if helper functions are available
    if (typeof getOffNetworkBalance === 'undefined' || typeof formatNumber === 'undefined') {
        console.error('Helper functions (getOffNetworkBalance, formatNumber) not found');
        return;
    }
    
    const totalBalance = getOffNetworkBalance(); // This function is in game.js
    
    document.getElementById('OffNetworkZone-totalBalance').textContent = `$${formatNumber(totalBalance)}`;

    // Update the ledger
    const ledgerEl = document.getElementById('OffNetworkZone-ledger');
    if (zone.fundLedger.length === 0) {
        ledgerEl.innerHTML = '<p>No funds Off-Network.</p>';
        return;
    }

    ledgerEl.innerHTML = zone.fundLedger.map(packet => {
        let attribution = `Attributed to: ${packet.lastPartner}`;
        
        // This is the key UI change for the "Current" model
        if (gameState.modelToggle === 'CURRENT') {
             // In 'CURRENT' model, attribution is not per-packet.
             // We'll just show the original minter of the packet.
            attribution = `(Minted by: ${packet.lastPartner})`; 
        }
        
        return `
            <div class="ledger-item">
                <strong>$${formatNumber(packet.amount)}</strong> ${attribution}
            </div>
        `;
    }).join('');
}

/**
 * Updates the Activity Log panel.
 */
function updateActivityLog() {
    const logContentEl = document.getElementById('activity-log');
    if (!logContentEl) return;
    
    logContentEl.innerHTML = gameState.log.map(entry => {
        return `
            <div class="log-entry log-type-${entry.type}">
                <span class="log-timestamp">[${entry.timestamp}]</span>
                <span class="log-message">${entry.message}</span>
            </div>
        `;
    }).join('');
    
    // Auto-scroll to top
    logContentEl.scrollTop = 0;
}


// --- UI-SPECIFIC ACTIONS (HTML -> game.js) ---
// These "handle" functions are called by the HTML onclick="" events.
// They call the real game.js logic and then call updateUI().

function handleToggleModel(newModel) {
    if (!window.gameState) {
        console.error('gameState not found');
        return;
    }
    
    // 1. Change the state
    gameState.modelToggle = newModel;
    
    // 2. Update the button active states
    const currentBtn = document.getElementById('toggle-current');
    const proposedBtn = document.getElementById('toggle-proposed');
    
    if (newModel === 'PROPOSED') {
        proposedBtn.classList.add('active');
        currentBtn.classList.remove('active');
    } else {
        currentBtn.classList.add('active');
        proposedBtn.classList.remove('active');
    }

    // 3. CRITICAL: Recalculate attribution based on the new rules
    if (typeof recalculateAttribution !== 'undefined') {
        recalculateAttribution(); // from game.js
    } else {
        console.error('recalculateAttribution function not found');
    }
    
    // 4. Update all UI to reflect the change
    updateUI();
    
    // 5. Log the change
    if (typeof logAction !== 'undefined') {
        logAction(`MODEL CHANGED to ${gameState.modelToggle}. Attribution recalculated.`, 'system'); // from game.js
    }
}

function handleNextStep() {
    if (typeof nextStep === 'undefined') {
        console.error('nextStep function not found');
        return;
    }
    nextStep(); // from game.js
    updateUI();
}

function handleAdvanceDay() {
    if (typeof advanceDay === 'undefined') {
        console.error('advanceDay function not found');
        return;
    }
    advanceDay(); // from game.js
    updateUI();
}

function handleClaimRewards(partnerKey) {
    if (typeof claimRewards === 'undefined') {
        console.error('claimRewards function not found');
        return;
    }
    claimRewards(partnerKey); // from game.js
    updateUI();
}

function handlePayUserCosts(partnerKey) {
    if (typeof payUserCosts === 'undefined') {
        console.error('payUserCosts function not found');
        return;
    }
    payUserCosts(partnerKey); // from game.js
    updateUI();
}

function handleRestart() {
    // Reset game state and show start screen
    gameState.gameState = 'START_SCREEN';
    gameState.currentDay = 1;
    gameState._scenarioStep = 0;
    
    // Reset all entities
    for (const entityKey in gameState.entities) {
        if (entityKey !== 'OffNetworkZone') {
            const entity = gameState.entities[entityKey];
            entity.onNetworkBalance = 0;
            entity.attributedOffNetwork = 0;
            entity.claimableRewards = 0;
            entity.claimedProfit = 0;
            entity.userPayoutTask = null;
        } else {
            gameState.entities[entityKey].fundLedger = [];
        }
    }
    
    // Reset mint ledger
    gameState.mintLedger = {
        PartnerA: 0,
        PartnerB: 0,
        PartnerC: 0
    };
    
    // Reset pending claims
    gameState.pendingClaims = [];
    gameState.log = [];
    gameState._fundPacketIdCounter = 0;
    
    // Show start screen
    showStartScreen();
}

function handleStartGame() {
    gameState.gameState = 'GAME_PLAYING';
    hideStartScreen();
    updateUI();
    if (typeof logAction !== 'undefined') {
        logAction('Simulation started. Ready to begin!', 'system');
    }
}

function showStartScreen() {
    const startScreen = document.getElementById('start-screen');
    const gameContainer = document.getElementById('game-container');
    if (startScreen) {
        startScreen.classList.remove('hidden');
    }
    if (gameContainer) {
        gameContainer.style.display = 'none';
    }
}

function hideStartScreen() {
    const startScreen = document.getElementById('start-screen');
    const gameContainer = document.getElementById('game-container');
    if (startScreen) {
        startScreen.classList.add('hidden');
    }
    if (gameContainer) {
        gameContainer.style.display = 'block';
    }
}

// Expose handleStartGame to global scope for HTML onclick
window.handleStartGame = handleStartGame;

// --- INITIALIZATION ---
// Perform an initial render when the script loads
document.addEventListener('DOMContentLoaded', () => {
    // Ensure game.js functions are accessible
    // Since game.js is loaded before ui.js in the HTML, these should be available
    // But we'll add a check to make sure
    
    // Wait a tiny bit to ensure game.js has fully loaded
    setTimeout(() => {
        if (typeof nextStep === 'undefined') {
            console.error('game.js functions not found. Make sure game.js is loaded before ui.js');
            return;
        }
        
        // Show start screen initially
        if (gameState.gameState === 'START_SCREEN') {
            showStartScreen();
        } else {
            hideStartScreen();
            updateUI();
            if (typeof logAction !== 'undefined') {
                logAction('Simulation initialized. Awaiting first action.', 'system');
            }
        }
    }, 10);
});
