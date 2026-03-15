// Game Constants

const SUITS = ['♠', '♥', '♦', '♣'];
const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const PLAYERS = ['bottom', 'left', 'top', 'right'];
const PLAYER_NAMES = {
    'bottom': 'You',
    'left': 'Bot 2',
    'top': 'Bot 1',
    'right': 'Bot 3'
};

// Debug mode for showing all cards
let debugMode = false;

// Belot point values
const POINTS = {
    '7': 0, '8': 0, '9': 0,
    '10': 10,
    'J': 2, 'Q': 3, 'K': 4, 'A': 11
};

// Trump point values (higher)
const TRUMP_POINTS = {
    '7': 0, '8': 0, '9': 14,
    '10': 10,
    'J': 20, 'Q': 3, 'K': 4, 'A': 11
};

// Card order for comparison (non-trump)
const CARD_ORDER = {
    '7': 0, '8': 1, '9': 2, '10': 3,
    'J': 4, 'Q': 5, 'K': 6, 'A': 7
};

// Trump card order (different)
// Rules: J; 9; A; 10; K; Q; 8; 7 (descending order, highest to lowest)
// For comparison (ascending): 7 < 8 < Q < K < 10 < A < 9 < J
const TRUMP_ORDER = {
    '7': 0,  // Lowest
    '8': 1,
    'Q': 2,
    'K': 3,
    '10': 4,
    'A': 5,
    '9': 6,
    'J': 7   // Highest
};

// Contract types
const CONTRACT_TYPES = {
    NO_TRUMPS: 'no-trumps',
    COLOR_TRUMP: 'color-trump',
    ALL_TRUMPS: 'all-trumps'
};

// Contract ranking (higher number = higher contract)


// Order: Clubs → Diamonds → Hearts → Spades → No Trumps → All Trumps
const CONTRACT_RANK = {
    '♣': 1,  // Clubs
    '♦': 2,  // Diamonds
    '♥': 3,  // Hearts
    '♠': 4,  // Spades
    'no-trumps': 5,
    'all-trumps': 6
};

// Get contract rank for comparison
function getContractRank(contract, suit) {
    if (contract === 'color-trump' && suit) {
        return CONTRACT_RANK[suit];
    }
    return CONTRACT_RANK[contract] || 0;
}

// Game State
let gameState = {
    deck: [],
    hands: {
        bottom: [],
        left: [],
        top: [],
        right: []
    },
    trump: null,
    contractType: null,  // 'no-trumps', 'color-trump', 'all-trumps'
    contractSuit: null,  // For color-trump, which suit
    contractMultiplier: 1,  // 1 = normal, 2 = double, 4 = redouble
    dealer: null,
    currentBidder: null,
    biddingHistory: [],
    highestBid: null,
    currentPlayer: null,
    trick: [],
    trickLeader: null,
    scores: {
        team1: 0,  // bottom + top
        team2: 0   // left + right
    },
    roundScore: {
        team1: 0,
        team2: 0
    },
    tricksWon: {
        team1: 0,
        team2: 0
    },
    gameOver: false,
    roundNumber: 1,
    isProcessing: false,
    biddingPhase: true,  // true during bidding, false during play
    declaringTeam: null,  // Team that won the bid
    premiums: {
        team1: 0,
        team2: 0
    },
    hangingPoints: 0,  // Points that hang from previous rounds
    announcements: {
        team1: null,  // { type: 'tierce'|'quarte'|'quint'|'square', cards: [], points: 0 }
        team2: null
    },
    playerCombinations: {
        bottom: [],
        left: [],
        top: [],
        right: []
    },
    // Bot memory system
    botMemory: {
        playedCards: [],  // All cards played so far
        playedTrumps: [],  // Trump cards played
        playedAces: [],  // Aces played
        playedTens: [],  // 10s played
        suitCounts: {  // Remaining cards per suit (approximate)
            '♠': 8,
            '♥': 8,
            '♦': 8,
            '♣': 8
        }
    }
};

// Initialize Game
function initGame() {
    // Reset bidding phase state
    gameState.biddingPhase = true;
    gameState.biddingHistory = [];
    gameState.highestBid = null;
    gameState.currentBidder = null;
    gameState.announcements = { team1: null, team2: null };
    gameState.playerCombinations = { bottom: [], left: [], top: [], right: [] };
    
    // PART IX: Reset bot memory
    gameState.botMemory = {
        playedCards: [],
        playedTrumps: [],
        playedAces: [],
        playedTens: [],
        suitCounts: {
            '♠': 8,
            '♥': 8,
            '♦': 8,
            '♣': 8
        },
        opponentDiscards: {},
        weakOpponentSuits: {},
        // Trump tracking
        trumpsVoid: {},            // { player: true } when a player is known to have no trumps
        estimatedTrumps: {         // estimated trump count per player (updated as game progresses)
            bottom: 2, left: 2, top: 2, right: 2
        }
    };
    
    createDeck();
    shuffleDeck();
    // Deal 3 cards first, then 2 more = 5 cards total
    dealCards(3);
    dealCards(2);
    selectDealer();
    updateDisplay();
    setupEventListeners();
    
    // Start bidding phase
    startBidding();
}

// Select dealer (first dealer is random, then rotates)
function selectDealer() {
    if (!gameState.dealer) {
        const randomIndex = Math.floor(Math.random() * PLAYERS.length);
        gameState.dealer = PLAYERS[randomIndex];
    } else {
        // Rotate dealer to next player (counterclockwise)
        const dealerIndex = PLAYERS.indexOf(gameState.dealer);
        gameState.dealer = PLAYERS[(dealerIndex - 1 + PLAYERS.length) % PLAYERS.length];
    }
}

// Start bidding phase
function startBidding() {
    gameState.biddingPhase = true;
    gameState.biddingHistory = [];
    gameState.highestBid = null;
    gameState.contractMultiplier = 1;
    
    // Ensure dealer is set
    if (!gameState.dealer) {
        selectDealer();
    }
    
    // First bidder is to the right of dealer
    const dealerIndex = PLAYERS.indexOf(gameState.dealer);
    if (dealerIndex === -1) {
        console.error('Invalid dealer:', gameState.dealer, 'Resetting to first player');
        gameState.dealer = PLAYERS[0];
        gameState.currentBidder = PLAYERS[(0 - 1 + PLAYERS.length) % PLAYERS.length]; // Counterclockwise
    } else {
        gameState.currentBidder = PLAYERS[(dealerIndex - 1 + PLAYERS.length) % PLAYERS.length]; // Counterclockwise
    }
    
    // Safety check
    if (!gameState.currentBidder) {
        console.error('currentBidder is null after calculation');
        gameState.currentBidder = PLAYERS[0];
    }
    
    if (!PLAYER_NAMES[gameState.currentBidder]) {
        console.error('Invalid currentBidder:', gameState.currentBidder);
        console.error('Available players:', PLAYERS);
        console.error('Available names:', Object.keys(PLAYER_NAMES));
        // Fallback to first player
        gameState.currentBidder = PLAYERS[0];
    }
    
    console.log('Starting bidding - Dealer:', gameState.dealer, 'Current bidder:', gameState.currentBidder);
    
    // Refresh contract label at the start of bidding (will show "-" until a contract is bid)
    updateTrumpDisplay();
    
    // Show bidding interface
    showBiddingInterface();
}

// Create 32-card deck
function createDeck() {
    gameState.deck = [];
    for (let suit of SUITS) {
        for (let rank of RANKS) {
            gameState.deck.push({
                suit: suit,
                suitName: SUIT_NAMES[SUITS.indexOf(suit)],
                rank: rank,
                id: `${rank}${suit}`
            });
        }
    }
}

// Shuffle deck
function shuffleDeck() {
    for (let i = gameState.deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [gameState.deck[i], gameState.deck[j]] = [gameState.deck[j], gameState.deck[i]];
    }
}

// Deal cards to each player
function dealCards(cardsPerPlayer) {
    for (let i = 0; i < cardsPerPlayer; i++) {
        for (let player of PLAYERS) {
            if (gameState.deck.length > 0) {
                gameState.hands[player].push(gameState.deck.pop());
            }
        }
    }
    // Initial sort: Diamonds, Clubs, Hearts, Spades; then by rank within suit (non‑trump order).
    // Hands will be re‑sorted dynamically for display based on the current contract.
    const SUIT_ORDER = { 'diamonds': 0, 'clubs': 1, 'hearts': 2, 'spades': 3 };
    for (let player of PLAYERS) {
        gameState.hands[player].sort((a, b) => {
            const orderA = SUIT_ORDER[a.suitName] ?? 4;
            const orderB = SUIT_ORDER[b.suitName] ?? 4;
            if (orderA !== orderB) return orderA - orderB;
            return CARD_ORDER[a.rank] - CARD_ORDER[b.rank];
        });
    }
}

// Helper: sort a hand for display so that within each suit
// cards go from weakest (left) to strongest (right) according to the current contract,
// while keeping suits grouped (no mixing suits together).
function sortHandForDisplay(hand) {
    if (!hand || hand.length === 0) return hand;
    
    const SUIT_ORDER = { 'diamonds': 0, 'clubs': 1, 'hearts': 2, 'spades': 3 };
    
    function strengthValue(card) {
        // Default: non‑trump order
        let order = CARD_ORDER;
        
        if (gameState.contractType === CONTRACT_TYPES.ALL_TRUMPS) {
            // All suits are trump – always use trump order (J highest, 7 lowest)
            order = TRUMP_ORDER;
        } else if (gameState.contractType === CONTRACT_TYPES.NO_TRUMPS) {
            // No trumps – standard non‑trump order (A highest, 7 lowest)
            order = CARD_ORDER;
        } else if (gameState.contractType === CONTRACT_TYPES.COLOR_TRUMP) {
            // Color trump – trump suit uses trump order, others use non‑trump order
            if (card.suit === gameState.trump) {
                order = TRUMP_ORDER;
            } else {
                order = CARD_ORDER;
            }
        } else {
            // During bidding (no contract yet) fall back to non‑trump order
            order = CARD_ORDER;
        }
        
        return order[card.rank] ?? 0;
    }
    
    hand.sort((a, b) => {
        const suitOrderA = SUIT_ORDER[a.suitName] ?? 4;
        const suitOrderB = SUIT_ORDER[b.suitName] ?? 4;
        if (suitOrderA !== suitOrderB) return suitOrderA - suitOrderB;
        return strengthValue(a) - strengthValue(b); // weakest left, strongest right
    });
    
    return hand;
}

// Show bidding interface
function showBiddingInterface() {
    // Safety check - prevent infinite loops
    if (gameState.biddingHistory.length > 20) {
        console.error('Bidding loop detected, ending bidding');
        endBidding();
        return;
    }
    
    // Safety check for currentBidder
    if (!gameState.currentBidder || !PLAYER_NAMES[gameState.currentBidder]) {
        console.error('Invalid currentBidder in showBiddingInterface:', gameState.currentBidder);
        // Reset to first player
        if (!gameState.dealer) {
            gameState.dealer = PLAYERS[0];
        }
        const dealerIndex = PLAYERS.indexOf(gameState.dealer);
        gameState.currentBidder = PLAYERS[(dealerIndex - 1 + PLAYERS.length) % PLAYERS.length]; // Counterclockwise
    }
    
    // Only show bidding panel for human player
    if (gameState.currentBidder === 'bottom') {
        const panel = document.getElementById('bidding-panel');
        if (!panel) {
            console.error('Bidding panel not found');
            return;
        }
        
        setupBiddingButtons();
        panel.style.display = 'block';
    } else {
        // Hide panel for bots
        const panel = document.getElementById('bidding-panel');
        if (panel) {
            panel.style.display = 'none';
        }
        
        // Trigger bot bid immediately if it's a bot's turn
        setTimeout(() => {
            if (gameState.currentBidder !== 'bottom' && gameState.biddingPhase) {
                botBid();
            }
        }, 500);
    }
}

// Setup bidding buttons for human player
function setupBiddingButtons() {
    const bidButtons = document.querySelectorAll('.bid-btn-panel');
    const passBtn = document.querySelector('.pass-btn-panel');
    const doubleBtn = document.getElementById('double-btn-panel');
    const redoubleBtn = document.getElementById('redouble-btn-panel');
    
    // Reset all buttons
    bidButtons.forEach(btn => {
        btn.onclick = null;
        btn.disabled = false;
    });
    
    // Enable/disable bid buttons based on current highest bid
    bidButtons.forEach(btn => {
        const contract = btn.dataset.contract;
        const suit = btn.dataset.suit;
        
        btn.onclick = () => {
            if (contract === 'color-trump') {
                makeBid(contract, suit);
            } else {
                makeBid(contract, null);
            }
        };
        
        // Disable if bid is not higher than current highest
        if (gameState.highestBid) {
            const bidRank = getContractRank(contract, suit);
            const highestRank = getContractRank(
                gameState.highestBid.contract, 
                gameState.highestBid.suit
            );
            
            if (bidRank <= highestRank) {
                btn.disabled = true;
            } else {
                btn.disabled = false;
            }
        } else {
            btn.disabled = false;
        }
    });
    
    // Pass button
    passBtn.onclick = () => makeBid('pass', null);
    
    // Double/Redouble buttons
    const canDouble = canPlayerDouble();
    const canRedouble = canPlayerRedouble();
    
    if (canDouble) {
        doubleBtn.style.display = 'block';
        doubleBtn.onclick = () => makeBid('double', null);
    } else {
        doubleBtn.style.display = 'none';
    }
    
    if (canRedouble) {
        redoubleBtn.style.display = 'block';
        redoubleBtn.onclick = () => makeBid('redouble', null);
    } else {
        redoubleBtn.style.display = 'none';
    }
}

// Check if current player can double
function canPlayerDouble() {
    // Must have a contract chosen (not just a bid, but an actual contract)
    if (!gameState.highestBid || !gameState.highestBid.contract) return false;
    
    // Cannot double if already doubled (multiplier is 2 or more)
    // When it's on double, the only choices are pass or redouble
    if (gameState.contractMultiplier >= 2) {
        return false;
    }
    
    // Check bidding history for restrictions
    if (gameState.biddingHistory.length > 0) {
        const lastBid = gameState.biddingHistory[gameState.biddingHistory.length - 1];
        
        // If last bid was double or redouble, cannot double again
        if (lastBid.action === 'double' || lastBid.action === 'redouble') {
            return false;
        }
        
        // If last bid was a pass after a redouble, cannot double again
        // After a pass on redouble, no more doubles/redoubles are allowed
        if (lastBid.action === 'pass' && gameState.contractMultiplier === 4) {
            return false;
        }
    }
    
    // Can only double opponent's bid (not your own team's bid)
    const highestBidder = gameState.highestBid.player;
    const currentBidder = gameState.currentBidder;
    
    // Check if they're on different teams
    const highestTeam = (highestBidder === 'bottom' || highestBidder === 'top') ? 1 : 2;
    const currentTeam = (currentBidder === 'bottom' || currentBidder === 'top') ? 1 : 2;
    
    return highestTeam !== currentTeam;
}

// Check if current player can redouble
function canPlayerRedouble() {
    // Must have a contract chosen (not just a bid, but an actual contract)
    if (!gameState.highestBid || !gameState.highestBid.contract) return false;
    if (gameState.biddingHistory.length === 0) return false;
    
    // Cannot redouble if already redoubled (multiplier is 4)
    // After a redouble, no more doubling/redoubling is allowed
    if (gameState.contractMultiplier >= 4) {
        return false;
    }
    
    const lastBid = gameState.biddingHistory[gameState.biddingHistory.length - 1];
    
    // Cannot redouble if the last bid was already a redouble
    if (lastBid.action === 'redouble') {
        return false;
    }
    
    // If last bid was a pass after a redouble, cannot redouble again
    // After a pass on redouble, no more doubles/redoubles are allowed
    if (lastBid.action === 'pass' && gameState.contractMultiplier === 4) {
        return false;
    }
    
    // Check if the last bid was a double (only way to redouble)
    if (lastBid.action !== 'double') {
        return false;
    }
    
    // Can only redouble if opponent doubled your bid
    // Find the original contract bid (before double)
    let originalContractBid = null;
    for (let i = gameState.biddingHistory.length - 2; i >= 0; i--) {
        const bid = gameState.biddingHistory[i];
        if (bid.action !== 'pass' && bid.action !== 'double' && bid.action !== 'redouble') {
            originalContractBid = bid;
            break;
        }
    }
    
    if (!originalContractBid) return false;
    
    const originalBidder = originalContractBid.player;
    const currentBidder = gameState.currentBidder;
    const doubleBidder = lastBid.player;
    
    // Check teams: can redouble if you're on the same team as the original bidder
    // and the double was made by the opponent team
    const originalTeam = (originalBidder === 'bottom' || originalBidder === 'top') ? 1 : 2;
    const doubleTeam = (doubleBidder === 'bottom' || doubleBidder === 'top') ? 1 : 2;
    const currentTeam = (currentBidder === 'bottom' || currentBidder === 'top') ? 1 : 2;
    
    // Can redouble if: you're on the same team as original bidder, and opponent team doubled
    return originalTeam === currentTeam && doubleTeam !== currentTeam;
}

// Make a bid
function makeBid(action, suit) {
    // Validate double/redouble actions
    if (action === 'double') {
        if (!canPlayerDouble()) {
            console.error('Invalid bid: cannot double at this time');
            return; // Don't make invalid bid
        }
    } else if (action === 'redouble') {
        if (!canPlayerRedouble()) {
            console.error('Invalid bid: cannot redouble at this time');
            return; // Don't make invalid bid
        }
    } else if (action !== 'pass') {
        // Validate bid if it's a new contract
        // Check if bid is higher than current highest
        if (gameState.highestBid) {
            const bidRank = getContractRank(action, suit);
            const highestRank = getContractRank(
                gameState.highestBid.contract, 
                gameState.highestBid.suit
            );
            
            if (bidRank <= highestRank) {
                console.error('Invalid bid: must be higher than current highest bid');
                return; // Don't make invalid bid
            }
        }
    }
    
    const bid = {
        player: gameState.currentBidder,
        action: action,
        contract: action === 'pass' || action === 'double' || action === 'redouble' 
            ? (gameState.highestBid ? gameState.highestBid.contract : null)
            : action,
        suit: suit || (gameState.highestBid ? gameState.highestBid.suit : null)
    };
    
    gameState.biddingHistory.push(bid);
    
    // Update highest bid if it's a valid contract bid
    if (action !== 'pass') {
        if (action === 'double') {
            // Cannot double if already at redouble (multiplier is 4)
            if (gameState.contractMultiplier >= 4) {
                console.error('Invalid bid: cannot double after redouble');
                gameState.biddingHistory.pop(); // Remove invalid bid
                return;
            }
            gameState.contractMultiplier = 2;
        } else if (action === 'redouble') {
            // Cannot redouble if already at redouble (multiplier is 4)
            if (gameState.contractMultiplier >= 4) {
                console.error('Invalid bid: cannot redouble after redouble');
                gameState.biddingHistory.pop(); // Remove invalid bid
                return;
            }
            gameState.contractMultiplier = 4;
        } else {
            // New contract bid - reset multiplier and update highest bid
            gameState.highestBid = bid;
            gameState.contractMultiplier = 1;
        }
    }
    
    // Update player bid displays and contract label
    updatePlayerBids();
    updateTrumpDisplay();
    
    // Hide bidding panel immediately after human player bids
    if (gameState.currentBidder === 'bottom') {
        const panel = document.getElementById('bidding-panel');
        if (panel) {
            panel.style.display = 'none';
        }
    }
    
    // Move to next bidder
    nextBidder();
}

// Move to next bidder
function nextBidder() {
    // Don't continue if bidding phase is over
    if (!gameState.biddingPhase) {
        return;
    }
    
    // Safety check
    if (!gameState.currentBidder) {
        console.error('currentBidder is null in nextBidder');
        return;
    }
    
    const currentIndex = PLAYERS.indexOf(gameState.currentBidder);
    if (currentIndex === -1) {
        console.error('Invalid currentBidder:', gameState.currentBidder);
        gameState.currentBidder = PLAYERS[0];
    } else {
        gameState.currentBidder = PLAYERS[(currentIndex - 1 + PLAYERS.length) % PLAYERS.length]; // Counterclockwise
    }
    
    // Update bid displays first (so teammate's bid is visible)
    updatePlayerBids();
    
    // Only show modal if it's human player's turn
    if (gameState.currentBidder === 'bottom') {
        showBiddingInterface();
    } else {
        // Bot's turn - hide panel and let bot bid
        const panel = document.getElementById('bidding-panel');
        if (panel) {
            panel.style.display = 'none';
        }
        
        setTimeout(() => {
            // Double check it's still the bot's turn
            if (gameState.currentBidder !== 'bottom' && gameState.biddingPhase) {
                botBid();
            }
        }, 1500);
    }
    
    // Check if bidding should end AFTER showing interface
    // This ensures the next player gets a chance to bid before we check
    if (checkBiddingEnd()) {
        // Use setTimeout to allow the interface to show first
        setTimeout(() => {
            if (gameState.biddingPhase) {
                endBidding();
            }
        }, 100);
    }
}

// Check if bidding should end
function checkBiddingEnd() {
    // Need at least 4 bids (one from each player) to check
    if (gameState.biddingHistory.length < 4) {
        return false;
    }
    
    // If all passed without a contract, end bidding
    if (!gameState.highestBid) {
        const allPassed = gameState.biddingHistory.length === 4 && 
            gameState.biddingHistory.every(b => b.action === 'pass');
        if (allPassed) return true;
    }
    
    // If 3 consecutive passes after a valid contract
    // Find the last valid contract bid (not pass, double, or redouble)
    let lastContractIndex = -1;
    for (let i = gameState.biddingHistory.length - 1; i >= 0; i--) {
        const bid = gameState.biddingHistory[i];
        if (bid.action !== 'pass' && bid.action !== 'double' && bid.action !== 'redouble') {
            lastContractIndex = i;
            break;
        }
    }
    
    if (lastContractIndex >= 0) {
        // Check if there are 3 consecutive passes after the last contract
        const bidsAfterContract = gameState.biddingHistory.slice(lastContractIndex + 1);
        if (bidsAfterContract.length >= 3) {
            const lastThree = bidsAfterContract.slice(-3);
            if (lastThree.every(b => b.action === 'pass')) {
                return true;
            }
        }
    }
    
    return false;
}

// End bidding phase
function endBidding() {
    const panel = document.getElementById('bidding-panel');
    if (panel) {
        panel.style.display = 'none';
    }
    
    // Clear bid displays
    for (let player of PLAYERS) {
        const bidEl = document.getElementById(`bid-${player}`);
        if (bidEl) {
            bidEl.textContent = '';
            bidEl.className = 'player-bid';
        }
    }
    
    // Reset announcements for new round
    gameState.announcements = { team1: null, team2: null };
    
    // If all passed, redeal
    if (!gameState.highestBid) {
        // Return cards to deck and redeal
        returnCardsToDeck();
        // Don't call createDeck() here - cards are already in the deck from returnCardsToDeck()
        // Shuffle the deck
        shuffleDeck();
        // Rotate dealer counterclockwise by 1 (this changes the first player to play)
        selectDealer();
        // Deal 3 cards first, then 2 more = 5 cards total
        dealCards(3);
        dealCards(2);
        // Update display to show new hands
        updateDisplay();
        // Reset bidding state for new round
        gameState.biddingHistory = [];
        gameState.highestBid = null;
        gameState.contractMultiplier = 1;
        // Reset current bidder to player counterclockwise from new dealer
        const newDealerIndex = PLAYERS.indexOf(gameState.dealer);
        gameState.currentBidder = PLAYERS[(newDealerIndex - 1 + PLAYERS.length) % PLAYERS.length]; // Counterclockwise
        startBidding();
        return;
    }
    
    // Set contract
    gameState.contractType = gameState.highestBid.contract;
    if (gameState.contractType === 'color-trump') {
        gameState.trump = gameState.highestBid.suit;
    } else if (gameState.contractType === 'all-trumps') {
        gameState.trump = 'all';  // Special marker
    } else {
        gameState.trump = null;  // No trumps
    }
    
    // Determine declaring team
    const highestBidder = gameState.highestBid.player;
    gameState.declaringTeam = (highestBidder === 'bottom' || highestBidder === 'top') ? 1 : 2;
    
    // Deal 3 more cards to each player (total 8 cards)
    dealCards(3);
    
    // Pre-compute combinations once for all players using the full 8-card hand
    preComputePlayerCombinations();
    
    // Start playing phase
    gameState.biddingPhase = false;
    // Player counterclockwise from dealer begins (not the bidder)
    const dealerIndex = PLAYERS.indexOf(gameState.dealer);
    gameState.trickLeader = PLAYERS[(dealerIndex - 1 + PLAYERS.length) % PLAYERS.length]; // Counterclockwise
    gameState.currentPlayer = gameState.trickLeader;
    
    updateDisplay();
    
    // If first player is a bot, start their turn
    if (gameState.currentPlayer !== 'bottom') {
        setTimeout(() => botPlay(), 1000);
    }
}

// Return cards to deck
function returnCardsToDeck() {
    for (let player of PLAYERS) {
        gameState.deck.push(...gameState.hands[player]);
        gameState.hands[player] = [];
    }
}

// Update player bid displays (show latest bid above each player)
function updatePlayerBids() {
    // Clear all bid displays first
    for (let player of PLAYERS) {
        const bidEl = document.getElementById(`bid-${player}`);
        if (bidEl) {
            bidEl.textContent = '';
            bidEl.className = 'player-bid';
        }
    }
    
    // Find the latest bid for each player
    const latestBids = {};
    for (let bid of gameState.biddingHistory) {
        latestBids[bid.player] = bid;
    }
    
    // Update each player's bid display
    for (let player of PLAYERS) {
        const bidEl = document.getElementById(`bid-${player}`);
        if (!bidEl) continue;
        
        const bid = latestBids[player];
        if (bid) {
            let bidText = '';
            if (bid.action === 'pass') {
                bidText = 'Pass';
                bidEl.className = 'player-bid bid-pass';
            } else if (bid.action === 'double') {
                bidText = 'Double';
                bidEl.className = 'player-bid bid-double';
            } else if (bid.action === 'redouble') {
                bidText = 'Redouble';
                bidEl.className = 'player-bid bid-redouble';
            } else {
                const suitNames = { '♠': 'Spades', '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs' };
                if (bid.contract === 'no-trumps') {
                    bidText = 'No Trumps';
                } else if (bid.contract === 'all-trumps') {
                    bidText = 'All Trumps';
                } else if (bid.contract === 'color-trump' && bid.suit) {
                    const suitName = suitNames[bid.suit] || '';
                    bidText = suitName ? `${bid.suit} ${suitName}` : `${bid.suit}`;
                } else {
                    bidText = bid.contract || 'Bid';
                }
                bidEl.className = 'player-bid bid-contract';
            }
            bidEl.textContent = bidText;
        }
    }
}

// ============================================
// PROFESSIONAL BELOT BOT INTELLIGENCE SYSTEM
// ============================================

// PART I: Hand Evaluation System
function evaluateHandStrength(hand, trumpSuit = null, mode = "normal") {

    let score = 0;

    if (mode === "no-trumps") {

        for (let card of hand) {
            switch (card.rank) {
                case 'A': score += 4; break;
                case '10': score += 3; break;
                case 'K': score += 1; break;
            }
        }

    } else if (mode === "all-trumps") {

        for (let card of hand) {
            switch (card.rank) {
                case 'J': score += 5; break;
                case '9': score += 4; break;
                case 'A': score += 3; break;
                case '10': score += 2; break;
                case 'K': score += 1; break;
            }
        }

    } else {

        if (trumpSuit) {
            score += evaluateSuitAsTrump(hand, trumpSuit);
            score += evaluateNonTrumpStrength(hand, trumpSuit);
        } else {

            const suits = ['♣','♦','♥','♠'];
            let best = 0;

            for (let suit of suits) {
                const suitScore =
                    evaluateSuitAsTrump(hand, suit) +
                    evaluateNonTrumpStrength(hand, suit);

                if (suitScore > best) best = suitScore;
            }

            score = best;
        }
    }

    return score;
}

function evaluateSuitAsTrump(hand, trumpSuit) {
    const trumps = hand.filter(c => c.suit === trumpSuit);
    let score = 0;

    for (let card of trumps) {
        switch (card.rank) {
            case 'J': score += 5; break;
            case '9': score += 4; break;
            case 'A': score += 3; break;
            case '10': score += 2; break;
            case 'K': score += 1; break;
            case 'Q': score += 0.5; break;
        }
    }

    if (trumps.length >= 4) score += 5;
    else if (trumps.length >= 3) score += 2;

    return score;
}

function evaluateNonTrumpStrength(hand, excludeSuit = null) {
    let score = 0;

    for (let card of hand) {
        if (excludeSuit && card.suit === excludeSuit) continue;

        switch (card.rank) {
            case 'A': score += 3; break;
            case '10': score += 2; break;
            case 'K': score += 1; break;
        }
    }

    return score;
}

function calculateTeamHandStrength(player) {

    const playerHand = gameState.hands[player];

    const playerScore = evaluateHandStrength(playerHand);

    const estimatedPartnerScore = 6 + Math.random() * 3;

    let total = playerScore + estimatedPartnerScore;

    const confidence = 0.75 + Math.random() * 0.5;

    return total * confidence;
}

function botBid() {

    const player = gameState.currentBidder;
    const hand = gameState.hands[player];

    if (gameState.contractMultiplier === 4) {
        makeBid('pass', null);
        return;
    }

    if (gameState.highestBid && gameState.highestBid.contract) {

        const teamStrength = calculateTeamHandStrength(player);
        const opponentStrength = 12;

        if (canPlayerDouble()) {

            if (teamStrength >= opponentStrength + 10 && Math.random() < 0.35) {
                makeBid('double', null);
                return;
            }
        }

        if (canPlayerRedouble()) {

            if (teamStrength >= opponentStrength + 14 && Math.random() < 0.2) {
                makeBid('redouble', null);
                return;
            }
        }
    }

    if (gameState.highestBid) {

        const highestRank = getContractRank(
            gameState.highestBid.contract,
            gameState.highestBid.suit
        );

        const availableContracts = [
            { contract: 'color-trump', suit: '♣', rank: 1 },
            { contract: 'color-trump', suit: '♦', rank: 2 },
            { contract: 'color-trump', suit: '♥', rank: 3 },
            { contract: 'color-trump', suit: '♠', rank: 4 },
            { contract: 'no-trumps', suit: null, rank: 5 },
            { contract: 'all-trumps', suit: null, rank: 6 }
        ];

        const higherContracts = availableContracts.filter(c => c.rank > highestRank);

        let bestContract = null;
        let bestScore = 0;

        for (let contract of higherContracts) {

            let contractScore = 0;

            if (contract.contract === 'color-trump') {
                contractScore = evaluateHandStrength(hand, contract.suit);

            } else if (contract.contract === 'no-trumps') {
                contractScore = evaluateHandStrength(hand, null, 'no-trumps');

            } else if (contract.contract === 'all-trumps') {
                contractScore = evaluateHandStrength(hand, null, 'all-trumps');
            }

            if (contractScore > bestScore) {
                bestScore = contractScore;
                bestContract = contract;
            }
        }

        if (bestContract && bestScore >= 12) {

            if (Math.random() < 0.85) {
                makeBid(bestContract.contract, bestContract.suit);
                return;
            }
        }

    } else {

        const handStrength = evaluateHandStrength(hand);

        if (handStrength >= 22 && Math.random() < 0.9) {

            makeBid('all-trumps', null);
            return;

        } else if (handStrength >= 17 && Math.random() < 0.85) {

            makeBid('no-trumps', null);
            return;

        } else if (handStrength >= 11) {

            let bestSuit = null;
            let bestScore = 0;

            const suits = ['♣','♦','♥','♠'];

            for (let suit of suits) {

                const score =
                    evaluateSuitAsTrump(hand, suit) +
                    evaluateNonTrumpStrength(hand, suit);

                if (score > bestScore) {
                    bestScore = score;
                    bestSuit = suit;
                }
            }

            if (bestSuit && bestScore >= 11 && Math.random() < 0.9) {

                makeBid('color-trump', bestSuit);
                return;
            }
        }
    }

    makeBid('pass', null);
}

// Select first player randomly
function selectFirstPlayer() {
    const randomIndex = Math.floor(Math.random() * PLAYERS.length);
    gameState.currentPlayer = PLAYERS[randomIndex];
    gameState.trickLeader = PLAYERS[randomIndex];
}

// Update display
function updateDisplay() {
    updateTrumpDisplay();
    updateHands();
    // Update played cards from gameState.trick
    updatePlayedCardsFromTrick();
    updateScores();
    updateTurnIndicator();
    updateCardCounts();
}

// Update played cards display from gameState.trick
function updatePlayedCardsFromTrick() {
    // Only update if not currently animating
    // The animateCardToTable function will handle displaying the card
    // This function is mainly for re-rendering after state changes
    if (gameState.trick.length > 0) {
        // Clear slots that don't have cards in the current trick
        const trickPlayers = gameState.trick.map(t => t.player);
        for (let player of PLAYERS) {
            if (!trickPlayers.includes(player)) {
                const slot = document.getElementById(`slot-${player}`);
                if (slot) {
                    slot.innerHTML = '';
                }
            }
        }
        
        // Display cards that are already in the trick (for re-rendering)
        // But skip if we're in the middle of an animation
        gameState.trick.forEach(({ card, player }) => {
            const slot = document.getElementById(`slot-${player}`);
            if (slot && slot.children.length === 0) {
                displayPlayedCard(card, player);
            }
        });
    } else {
        // Clear all slots if no cards in trick
        for (let player of PLAYERS) {
            const slot = document.getElementById(`slot-${player}`);
            if (slot) {
                slot.innerHTML = '';
            }
        }
    }
}

// Check if a card is trump based on current contract
function isCardTrump(card) {
    if (gameState.contractType === 'all-trumps') {
        return true;  // All cards are trump
    }
    if (gameState.contractType === 'no-trumps') {
        return false;  // No cards are trump
    }
    if (gameState.contractType === 'color-trump') {
        return card.suit === gameState.trump;
    }
    return false;
}

// Update trump/contract display (label under "Contract:")
function updateTrumpDisplay() {
    const trumpElement = document.getElementById('trump-suit');
    if (!trumpElement) return;
    
    let trumpText = '';
    let bidderName = '';
    
    // Get bidder name if we have a highest bid
    if (gameState.highestBid && gameState.highestBid.player) {
        bidderName = PLAYER_NAMES[gameState.highestBid.player] || gameState.highestBid.player;
    }
    
    // During bidding, contractType is still null.
    // We want the label to reflect the current highest contract
    // (suit / No Trumps / All Trumps), but NOT "Pass".
    let effectiveContractType = gameState.contractType;
    let effectiveTrumpSuit = gameState.trump;
    
    if (!effectiveContractType && gameState.highestBid && gameState.highestBid.contract) {
        // Use the highest non-pass contract while bidding
        effectiveContractType = gameState.highestBid.contract;
        effectiveTrumpSuit = gameState.highestBid.suit || null;
    }
    
    const suitNames = { '♠': 'Spades', '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs' };
    
    if (effectiveContractType === 'all-trumps') {
        trumpText = 'All Trumps';
    } else if (effectiveContractType === 'no-trumps') {
        trumpText = 'No Trumps';
    } else if (effectiveContractType === 'color-trump') {
        if (effectiveTrumpSuit) {
            const suitName = suitNames[effectiveTrumpSuit] || '';
            trumpText = suitName ? `${effectiveTrumpSuit} ${suitName}` : effectiveTrumpSuit;
        } else {
            trumpText = '';
        }
    } else {
        trumpText = '-';
    }
    
    // Add bidder name if available
    if (bidderName && trumpText !== '-') {
        trumpText += ` (${bidderName})`;
    }
    
    // Show multiplier if doubled/redoubled
    if (gameState.contractMultiplier > 1 && trumpText !== '-') {
        const multiplierText = gameState.contractMultiplier === 2 ? ' - Double' : ' - Redouble';
        trumpText += multiplierText;
    }
    
    trumpElement.textContent = trumpText;
}

// Update hands display
function updateHands() {
    for (let player of PLAYERS) {
        const handArea = document.getElementById(`hand-${player}`);
        handArea.innerHTML = '';
        
        // Dynamically sort the visible hand so that within each suit
        // cards go from weakest (left) to strongest (right) for the current contract.
        if (gameState.hands[player] && gameState.hands[player].length > 0) {
            sortHandForDisplay(gameState.hands[player]);
        }
        
        if (player === 'bottom') {
            // Show human player's cards
            gameState.hands[player].forEach((card, index) => {
                const cardElement = createCardElement(card, player, index);
                handArea.appendChild(cardElement);
            });
        } else {
            if (debugMode) {
                // Show actual cards for bots in debug mode
                gameState.hands[player].forEach((card, index) => {
                    const cardElement = createCardElement(card, player, index);
                    handArea.appendChild(cardElement);
                });
            } else {
                // Show back of cards for bots
                gameState.hands[player].forEach(() => {
                    const cardElement = document.createElement('div');
                    cardElement.className = 'card card-back';
                    handArea.appendChild(cardElement);
                });
            }
        }
    }
    
    // Highlight legal moves for human player
    if (gameState.currentPlayer === 'bottom' && gameState.trick.length < 4 && !gameState.gameOver) {
        highlightLegalMoves();
    }
}

// Create card element - corner indices like real playing cards
function createCardElement(card, player, index) {
    const cardElement = document.createElement('div');
    cardElement.className = 'card';
    cardElement.dataset.cardId = card.id;
    cardElement.dataset.player = player;
    cardElement.dataset.index = index;
    
    const isRed = card.suit === '♥' || card.suit === '♦';
    cardElement.classList.add(isRed ? 'red' : 'black');
    
    // Corner indices (top-left and bottom-right) - easier to read
    const topCorner = document.createElement('div');
    topCorner.className = 'card-corner card-corner-top';
    topCorner.innerHTML = `<span class="card-rank">${card.rank}</span><span class="card-suit">${card.suit}</span>`;
    
    const centerSuit = document.createElement('div');
    centerSuit.className = 'card-suit-center';
    centerSuit.textContent = card.suit;
    
    const bottomCorner = document.createElement('div');
    bottomCorner.className = 'card-corner card-corner-bottom';
    bottomCorner.innerHTML = `<span class="card-rank">${card.rank}</span><span class="card-suit">${card.suit}</span>`;
    
    cardElement.appendChild(topCorner);
    cardElement.appendChild(centerSuit);
    cardElement.appendChild(bottomCorner);
    
    if (player === 'bottom') {
        // Use card ID instead of index to avoid issues with sorted hands
        cardElement.addEventListener('click', () => {
            // Prevent clicking if not your turn or card is already played
            if (gameState.currentPlayer !== player || gameState.gameOver) return;
            if (gameState.trick.length >= 4) return;
            if (gameState.isProcessing) return; // Prevent double-clicks
            
            const actualCard = gameState.hands[player].find(c => c.id === card.id);
            if (actualCard) {
                playCard(actualCard, player, -1); // Index will be found in playCard
            }
        });
    }
    
    return cardElement;
}

// Highlight legal moves
function highlightLegalMoves() {
    const legalCards = getLegalMoves('bottom');
    const handArea = document.getElementById('hand-bottom');
    const cardElements = handArea.querySelectorAll('.card');
    
    cardElements.forEach((cardEl, index) => {
        const card = gameState.hands['bottom'][index];
        if (legalCards.some(c => c.id === card.id)) {
            cardEl.classList.add('legal');
        } else {
            cardEl.classList.remove('legal');
        }
    });
}

// Get legal moves for a player
function getLegalMoves(player) {
    const hand = gameState.hands[player];
    const trick = gameState.trick;
    
    if (trick.length === 0) {
        // First card - can play anything
        return hand;
    }
    
    const firstCard = trick[0].card;
    const ledSuit = firstCard.suit;
    const hasLedSuit = hand.some(c => c.suit === ledSuit);
    
    // Handle different contract types
    if (gameState.contractType === 'no-trumps') {
        // No trumps: must follow suit if possible
        if (hasLedSuit) {
            return hand.filter(c => c.suit === ledSuit);
        } else {
            return hand;  // Can play any card if don't have led suit
        }
    }
    
    if (gameState.contractType === 'all-trumps') {
        // All trumps: must follow suit AND raise (play higher) if possible
        if (hasLedSuit) {
            const ledSuitCards = hand.filter(c => c.suit === ledSuit);
            // Find current highest card of led suit in trick
            const ledSuitCardsInTrick = trick
                .filter(t => t.card.suit === ledSuit)
                .map(t => t.card);
            
            if (ledSuitCardsInTrick.length > 0) {
                const highestLedSuit = ledSuitCardsInTrick.reduce((highest, card) => {
                    return compareCards(card, highest, true) > 0 ? card : highest;
                });
                
                // Must play higher if possible
                const higherCards = ledSuitCards.filter(c => 
                    compareCards(c, highestLedSuit, true) > 0
                );
                
                // If can raise, must do so; otherwise can play any card of led suit
                return higherCards.length > 0 ? higherCards : ledSuitCards;
            } else {
                // No cards of led suit in trick yet, can play any card of led suit
                return ledSuitCards;
            }
        } else {
            return hand;  // Can play any card if don't have led suit
        }
    }
    
    // Color trump contract
    const hasTrump = hand.some(c => isCardTrump(c));
    const trumpPlayed = trick.some(t => isCardTrump(t.card));
    const highestTrump = getHighestTrumpInTrick();

    if (hasLedSuit) {
        // Step 1: Must follow suit if possible.
        const ledSuitCards = hand.filter(c => c.suit === ledSuit);

        // If trump suit was led, apply the standard “raise if possible” trump rule.
        if (isCardTrump(firstCard) && highestTrump) {
            const higherTrumps = ledSuitCards.filter(c => compareCards(c, highestTrump, true) > 0);
            return higherTrumps.length > 0 ? higherTrumps : ledSuitCards;
        }

        return ledSuitCards;
    }

    // From here: player is void in led suit.

    // Step 2: If a trump has already been played in the trick...
    if (trumpPlayed && highestTrump) {
        // Step 3:
        // - If can overtrump, must overtrump.
        // - Else if has any trump, must play trump.
        // - Else can discard anything.
        if (hasTrump) {
            const trumpsInHand = hand.filter(c => isCardTrump(c));
            const overtrumps = trumpsInHand.filter(c => compareCards(c, highestTrump, true) > 0);
            return overtrumps.length > 0 ? overtrumps : trumpsInHand;
        }
        return hand;
    }

    // Step 4: No trump has been played yet in the trick.
    const currentWinner = getCurrentTrickWinner();
    const partnerWinning = currentWinner ? isPartner(currentWinner.player, player) : false;

    if (partnerWinning) {
        // Partner winning: may discard any card.
        return hand;
    }

    // Partner NOT winning: must trump if possible.
    if (hasTrump) {
        return hand.filter(c => isCardTrump(c));
    }

    // Step 5: Only discard if no led suit and no trumps.
    return hand;
}

// Get highest trump in current trick
function getHighestTrumpInTrick() {
    const trumps = gameState.trick
        .filter(t => isCardTrump(t.card))
        .map(t => t.card);
    
    if (trumps.length === 0) return null;
    
    return trumps.reduce((highest, card) => {
        return compareCards(card, highest, true) > 0 ? card : highest;
    });
}

// Find all combinations in a hand
function findCombinations(hand) {
    const combinations = [];
    
    // Find sequences (Tierce, Quarte, Quint)
    const sequences = findSequences(hand);
    combinations.push(...sequences);
    
    // Find squares (four of a kind)
    const squares = findSquares(hand);
    combinations.push(...squares);
    
    // Find Belot (Q and K of trump suit; in All Trumps, any K+Q of same suit, can have multiple)
    const belots = findBelot(hand);
    combinations.push(...belots);
    
    // Remove duplicates where same cards are in multiple combinations
    // Player chooses which to announce
    return combinations;
}

// Find Belot (Q and K of trump suit; in All Trumps, any K+Q of same suit - can have multiple)
// Returns array of belots. If checkCard is provided, only returns Belotes that contain that card.
function findBelot(hand, checkCard = null) {
    const result = [];
    if (gameState.contractType === 'no-trumps') {
        return result; // No Belot in No Trumps
    }
    
    // Determine which suits are trump
    let trumpSuits = [];
    if (gameState.contractType === 'all-trumps') {
        trumpSuits = SUITS; // All suits - player can have multiple Belotes
    } else if (gameState.contractType === 'color-trump' && gameState.trump) {
        trumpSuits = [gameState.trump];
    } else {
        return result;
    }
    
    for (let suit of trumpSuits) {
        const queen = hand.find(c => c.suit === suit && c.rank === 'Q');
        const king = hand.find(c => c.suit === suit && c.rank === 'K');
        
        if (queen && king) {
            const belot = {
                type: 'belot',
                cards: [queen, king],
                points: 20,
                suit: suit
            };
            if (!checkCard || queen.id === checkCard.id || king.id === checkCard.id) {
                result.push(belot);
                if (checkCard) return result; // For checkCard, return first match
            }
        }
    }
    return result;
}

// Find sequences (3, 4, or 5 consecutive cards of same suit)
function findSequences(hand) {
    const sequences = [];
    const sequenceOrder = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    
    // Group cards by suit
    const cardsBySuit = {};
    hand.forEach(card => {
        if (!cardsBySuit[card.suit]) {
            cardsBySuit[card.suit] = [];
        }
        cardsBySuit[card.suit].push(card);
    });
    
    // Check each suit for sequences
    for (let suit in cardsBySuit) {
        // Sort cards by rank order and remove duplicates (shouldn't happen, but safety check)
        const suitCards = cardsBySuit[suit]
            .filter((card, index, self) => 
                index === self.findIndex(c => c.id === card.id)
            )
            .sort((a, b) => {
                const aIndex = sequenceOrder.indexOf(a.rank);
                const bIndex = sequenceOrder.indexOf(b.rank);
                return aIndex - bIndex;
            });
        
        // Need at least 3 cards of the same suit to form a sequence
        if (suitCards.length < 3) continue;
        
        // Find all possible sequences (of any length)
        const allSequences = [];
        for (let len = 5; len >= 3; len--) {
            for (let i = 0; i <= suitCards.length - len; i++) {
                const sequence = suitCards.slice(i, i + len);
                if (isConsecutiveSequence(sequence, sequenceOrder)) {
                    const type = len === 3 ? 'tierce' : len === 4 ? 'quarte' : 'quint';
                    const points = len === 3 ? 20 : len === 4 ? 50 : 100;
                    allSequences.push({
                        type: type,
                        cards: sequence,
                        points: points,
                        suit: suit
                    });
                }
            }
        }
        
        // Filter: if you have a quinte, remove quarte and tierce that are subsets
        // If you have a quarte, remove tierce that is a subset
        const filteredSequences = [];
        const usedCardIds = new Set();
        
        // Sort by length (longest first) and points (highest first)
        allSequences.sort((a, b) => {
            if (b.cards.length !== a.cards.length) {
                return b.cards.length - a.cards.length;
            }
            return b.points - a.points;
        });
        
        for (let seq of allSequences) {
            // Check if any cards in this sequence are already used by a longer sequence
            const seqCardIds = seq.cards.map(c => c.id);
            const hasOverlap = seqCardIds.some(id => usedCardIds.has(id));
            
            if (!hasOverlap) {
                filteredSequences.push(seq);
                // Mark these cards as used
                seqCardIds.forEach(id => usedCardIds.add(id));
            }
        }
        
        sequences.push(...filteredSequences);
    }
    
    return sequences;
}

// Check if cards form a consecutive sequence
function isConsecutiveSequence(cards, order) {
    if (cards.length < 3) return false;
    
    for (let i = 0; i < cards.length - 1; i++) {
        const currentIndex = order.indexOf(cards[i].rank);
        const nextIndex = order.indexOf(cards[i + 1].rank);
        if (nextIndex !== currentIndex + 1) {
            return false;
        }
    }
    return true;
}

// Find squares (four of a kind)
function findSquares(hand) {
    const squares = [];
    
    // Group cards by rank
    const cardsByRank = {};
    hand.forEach(card => {
        if (!cardsByRank[card.rank]) {
            cardsByRank[card.rank] = [];
        }
        cardsByRank[card.rank].push(card);
    });
    
    // Four of a Kind: Jacks=200, Nines=150, all others (A,10,K,Q,7,8)=100
    for (let rank in cardsByRank) {
        if (cardsByRank[rank].length === 4) {
            let points = 100; // Default for A, 10, K, Q, 7, 8
            if (rank === 'J') points = 200;
            else if (rank === '9') points = 150;
            
            if (points > 0) {
                squares.push({
                    type: 'square',
                    cards: cardsByRank[rank],
                    points: points,
                    rank: rank
                });
            }
        }
    }
    
    return squares;
}

// Pre-compute all combinations for each player once at the start of a round
function preComputePlayerCombinations() {
    for (let player of PLAYERS) {
        gameState.playerCombinations[player] = findCombinations(gameState.hands[player]);
    }
}

// Show announcement modal for human player
function showAnnouncementModal(combinations, card, player) {
    const modal = document.getElementById('announcement-modal');
    const optionsEl = document.getElementById('announcement-options');
    const messageEl = document.getElementById('announcement-message');
    
    optionsEl.innerHTML = '';
    
    // Filter out combinations that share cards (player must choose)
    const uniqueCombinations = filterOverlappingCombinations(combinations);
    
    if (uniqueCombinations.length === 0) {
        // No valid combinations after filtering
        playCard(card, player, -1, null);
        return;
    }
    
    messageEl.textContent = 'You have combinations in your hand. Choose one to announce (or skip):';
    
    uniqueCombinations.forEach(combo => {
        const btn = document.createElement('button');
        btn.className = 'announcement-btn';
        btn.type = 'button'; // Prevent form submission
        
        let name = combo.type.charAt(0).toUpperCase() + combo.type.slice(1);
        let details = '';
        if (combo.type === 'square') {
            const rankNames = {
                'J': 'Jacks', '9': 'Nines', 'A': 'Aces', '10': 'Tens',
                'K': 'Kings', 'Q': 'Queens', '7': 'Sevens', '8': 'Eights'
            };
            name = `Square (Four ${rankNames[combo.rank] || combo.rank + 's'})`;
            details = `Four ${combo.rank}s`;
        } else if (combo.type === 'belot') {
            name = 'Belot';
            const suitNames = { '♠': 'Spades', '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs' };
            details = `Q and K of ${suitNames[combo.suit]}`;
        } else if (combo.type === 'tierce') {
            name = 'Tierce';
            const suitNames = { '♠': 'Spades', '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs' };
            details = `3 consecutive cards of ${suitNames[combo.suit]}`;
        } else if (combo.type === 'quarte') {
            name = 'Quarte';
            const suitNames = { '♠': 'Spades', '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs' };
            details = `4 consecutive cards of ${suitNames[combo.suit]}`;
        } else if (combo.type === 'quint') {
            name = 'Quinte';
            const suitNames = { '♠': 'Spades', '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs' };
            details = `5 consecutive cards of ${suitNames[combo.suit]}`;
        } else {
            const suitNames = { '♠': 'Spades', '♥': 'Hearts', '♦': 'Diamonds', '♣': 'Clubs' };
            details = `${combo.cards.length} cards of ${suitNames[combo.suit]}`;
        }
        
        btn.innerHTML = `
            <span class="announcement-name">${name}</span>
            <span class="announcement-points">+${combo.points} pts</span>
            <div class="announcement-details">${details}</div>
        `;
        
        // Use addEventListener instead of onclick to ensure it works
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            // Close modal immediately
            const modalEl = document.getElementById('announcement-modal');
            if (modalEl) {
                modalEl.classList.remove('show');
            }
            // Store card and combo for use in setTimeout
            const cardToPlay = card;
            const comboToAnnounce = combo;
            // Use setTimeout to ensure modal closes before playCard is called
            setTimeout(() => {
                playCard(cardToPlay, player, -1, comboToAnnounce, true);
            }, 50);
        });
        
        optionsEl.appendChild(btn);
    });
    
    // Skip button - remove all existing handlers first
    const skipBtn = document.getElementById('skip-announcement-btn');
    const newSkipBtn = skipBtn.cloneNode(true);
    skipBtn.parentNode.replaceChild(newSkipBtn, skipBtn);
    const skipBtnNew = document.getElementById('skip-announcement-btn');
    
    skipBtnNew.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        // Close modal immediately
        const modalEl = document.getElementById('announcement-modal');
        if (modalEl) {
            modalEl.classList.remove('show');
        }
        // Store card for use in setTimeout
        const cardToPlay = card;
        // Use setTimeout to ensure modal closes before playCard is called
        setTimeout(() => {
            playCard(cardToPlay, player, -1, null, true);
        }, 50);
    });
    
    // Close modal when clicking outside (on the modal overlay)
    modal.onclick = (e) => {
        if (e.target === modal) {
            modal.classList.remove('show');
            setTimeout(() => {
                playCard(card, player, -1, null, true);
            }, 10);
        }
    };
    
    // Prevent clicks inside modal-content from closing the modal
    // But allow button clicks to work normally
    const modalContent = modal.querySelector('.modal-content');
    if (modalContent) {
        // Remove any existing handlers first
        const newHandler = (e) => {
            // Only stop propagation if NOT clicking on a button
            if (e.target.tagName !== 'BUTTON' && !e.target.closest('button')) {
                e.stopPropagation();
            }
        };
        modalContent.onclick = null;
        modalContent.removeEventListener('click', modalContent._announcementHandler);
        modalContent._announcementHandler = newHandler;
        modalContent.addEventListener('click', newHandler);
    }
    
    modal.classList.add('show');
}

// Filter overlapping combinations (player must choose)
function filterOverlappingCombinations(combinations) {
    if (combinations.length === 0) return [];
    
    // Sort by points (highest first)
    combinations.sort((a, b) => b.points - a.points);
    
    const filtered = [];
    const usedCards = new Set();
    
    for (let combo of combinations) {
        const comboCardIds = combo.cards.map(c => c.id);
        const hasOverlap = comboCardIds.some(id => usedCards.has(id));
        
        if (!hasOverlap) {
            filtered.push(combo);
            comboCardIds.forEach(id => usedCards.add(id));
        }
    }
    
    return filtered;
}

// Process announcement
function processAnnouncement(announcement, player) {
    if (!announcement) return;
    
    // Remove this combination from the player's pre-computed list so it cannot be re-declared
    const announcedCardIds = new Set(announcement.cards.map(c => c.id));
    gameState.playerCombinations[player] = (gameState.playerCombinations[player] || []).filter(combo => {
        return !combo.cards.some(c => announcedCardIds.has(c.id));
    });
    
    const playerTeam = (player === 'bottom' || player === 'top') ? 1 : 2;
    const teamKey = playerTeam === 1 ? 'team1' : 'team2';
    
    // Check for conflicts with opponent's announcement
    const opponentTeam = playerTeam === 1 ? 2 : 1;
    const opponentKey = opponentTeam === 1 ? 'team1' : 'team2';
    const opponentAnnouncement = gameState.announcements[opponentKey];
    
    if (opponentAnnouncement) {
        // Resolve conflict
        if (announcement.type === 'square' && opponentAnnouncement.type === 'square') {
            // Both announced squares - higher points wins
            if (announcement.points > opponentAnnouncement.points) {
                // This square is higher - remove opponent's and add this one
                gameState.premiums[opponentKey] -= opponentAnnouncement.points;
                gameState.announcements[opponentKey] = null;
                gameState.announcements[teamKey] = announcement;
                gameState.premiums[teamKey] += announcement.points;
            } else {
                // Opponent's square is higher or equal - don't add this one
                return;
            }
        } else if (['tierce', 'quarte', 'quint'].includes(announcement.type) && 
                   ['tierce', 'quarte', 'quint'].includes(opponentAnnouncement.type)) {
            // Both announced sequences - higher sequence wins
            const sequenceRank = { 'tierce': 1, 'quarte': 2, 'quint': 3 };
            if (sequenceRank[announcement.type] > sequenceRank[opponentAnnouncement.type]) {
                // This sequence is longer - remove opponent's and add this one
                gameState.premiums[opponentKey] -= opponentAnnouncement.points;
                gameState.announcements[opponentKey] = null;
                gameState.announcements[teamKey] = announcement;
                gameState.premiums[teamKey] += announcement.points;
            } else if (sequenceRank[announcement.type] < sequenceRank[opponentAnnouncement.type]) {
                // Opponent's sequence is longer - don't add this one
                return;
            } else {
                // Same length - compare highest card
                const thisHighest = getHighestCardInSequence(announcement.cards);
                const opponentHighest = getHighestCardInSequence(opponentAnnouncement.cards);
                const comparison = compareCards(thisHighest, opponentHighest, false);
                if (comparison > 0) {
                    // This sequence is higher - remove opponent's and add this one
                    gameState.premiums[opponentKey] -= opponentAnnouncement.points;
                    gameState.announcements[opponentKey] = null;
                    gameState.announcements[teamKey] = announcement;
                    gameState.premiums[teamKey] += announcement.points;
                } else if (comparison < 0) {
                    // Opponent's is higher - don't add this one
                    return;
                } else {
                    // Both sequences are equal - remove both (neither gets premiums)
                    gameState.premiums[opponentKey] -= opponentAnnouncement.points;
                    gameState.announcements[opponentKey] = null;
                    // Don't add this announcement
                    return;
                }
            }
        } else {
            // Different types - both can exist (square vs sequence, or Belot)
            gameState.announcements[teamKey] = announcement;
            gameState.premiums[teamKey] += announcement.points;
        }
    } else {
        // No opponent announcement, add this one
        gameState.announcements[teamKey] = announcement;
        gameState.premiums[teamKey] += announcement.points;
    }
}

// Get highest card in a sequence
function getHighestCardInSequence(cards) {
    return cards.reduce((highest, card) => {
        return compareCards(card, highest, false) > 0 ? card : highest;
    });
}

// Compare two cards (returns positive if card1 > card2, negative if card1 < card2, 0 if equal)
function compareCards(card1, card2, isTrump) {
    const card1IsTrump = isCardTrump(card1);
    const card2IsTrump = isCardTrump(card2);
    
    // Handle different contract types
    if (gameState.contractType === 'all-trumps') {
        // All cards are trump, compare by trump order
        if (card1.suit !== card2.suit) {
            // Different suits - can't compare (all equal in all-trumps)
            return 0;
        }
        return TRUMP_ORDER[card1.rank] - TRUMP_ORDER[card2.rank];
    }
    
    if (gameState.contractType === 'no-trumps') {
        // No trumps - all suits equal, compare by no-trump order
        if (card1.suit !== card2.suit) {
            // Different suits - can't compare (all equal in no-trumps)
            return 0;
        }
        return CARD_ORDER[card1.rank] - CARD_ORDER[card2.rank];
    }
    
    // Color trump contract
    if (card1.suit !== card2.suit) {
        // Different suits - trump always wins
        if (card1IsTrump) return 1;
        if (card2IsTrump) return -1;
        // Neither is trump and different suits - can't compare directly
        return 0;
    }
    
    // Same suit - compare ranks
    const order = card1IsTrump ? TRUMP_ORDER : CARD_ORDER;
    return order[card1.rank] - order[card2.rank];
}

// Play a card
function playCard(card, player, index, announcement = null, skipAnnouncementCheck = false) {
    // Prevent concurrent moves
    if (gameState.isProcessing) return;
    
    // Prevent playing if not your turn
    if (gameState.currentPlayer !== player) return;
    if (gameState.gameOver) return;
    
    // Prevent playing if trick is already complete
    if (gameState.trick.length >= 4) return;
    
    // Validate card is in player's hand
    const cardInHand = gameState.hands[player].find(c => c.id === card.id);
    if (!cardInHand) {
        console.error('Card not in hand:', card);
        return;
    }
    
    // Check if move is legal
    const legalMoves = getLegalMoves(player);
    if (!legalMoves.some(c => c.id === card.id)) {
        return; // Illegal move
    }
    
    // Check for announcements only during the first trick
    // Only show modal for human player; bots handle announcements in botPlay()
    // Skip this check if we're coming from the announcement modal
    // NOTE: In "No Trumps" game mode, announcements are NOT allowed.
    const isFirstTrick = (gameState.tricksWon.team1 + gameState.tricksWon.team2) === 0;
    if (!skipAnnouncementCheck && player === 'bottom' && gameState.contractType !== 'no-trumps' && isFirstTrick) {
        let combinations = [];
        
        // Check for Belot - can be announced when:
        // 1. First card of trick
        // 2. Replying to color (following suit)
        // 3. Playing trump color
        const canAnnounceBelot = 
            gameState.trick.length === 0 || // First card
            (gameState.trick.length > 0 && card.suit === gameState.trick[0].card.suit) || // Replying to color
            isCardTrump(card); // Playing trump
        
        // Belote only valid in suit contracts and All Trumps, not No Trumps
        if (canAnnounceBelot && gameState.contractType !== 'no-trumps') {
            // Check if this card is part of Belot (include card in hand for check)
            const belots = findBelot([...gameState.hands[player], card], card);
            if (belots.length > 0) {
                combinations.push(...belots);
            }
        }
        
        // Use pre-computed combinations (sequences/squares) — never re-detect from shrinking hand
        const preComputed = gameState.playerCombinations[player] || [];
        combinations.push(...preComputed.filter(c => c.type !== 'belot'));
        
        if (combinations.length > 0) {
            // Show announcement modal
            showAnnouncementModal(combinations, card, player);
            return; // Will continue after announcement
        }
    }
    
    // Process announcement if provided
    if (announcement) {
        processAnnouncement(announcement, player);
    }
    
    // Set processing flag
    gameState.isProcessing = true;
    
    // Capture source position BEFORE removing card from DOM
    let sourcePosition = null;
    if (player === 'bottom') {
        const handArea = document.getElementById('hand-bottom');
        const sourceCardElement = handArea.querySelector(`[data-card-id="${card.id}"]`);
        if (sourceCardElement) {
            const sourceRect = sourceCardElement.getBoundingClientRect();
            sourcePosition = {
                x: sourceRect.left + sourceRect.width / 2,
                y: sourceRect.top + sourceRect.height / 2
            };
        }
    }
    
    // Remove card from hand (find by ID to be safe, in case index is wrong)
    const cardIndex = gameState.hands[player].findIndex(c => c.id === card.id);
    if (cardIndex === -1) {
        console.error('Card not found in hand:', card);
        gameState.isProcessing = false;
        return;
    }
    gameState.hands[player].splice(cardIndex, 1);
    
    // Add to trick
    gameState.trick.push({ card, player });

    // Rule 5: Track discards from all players to identify weak suits
    trackDiscard(card, player);
    
    // Update display (this will remove the card from hand, but don't update played cards yet)
    updateTrumpDisplay();
    updateHands();
    updateScores();
    updateTurnIndicator();
    updateCardCounts();
    
    // Animate card from hand to table (this will display it after animation)
    animateCardToTable(card, player, sourcePosition);
    
    // Check if trick is complete
    if (gameState.trick.length === 4) {
        setTimeout(() => {
            resolveTrick();
        }, 1000);
    } else {
        // Move to next player
        setTimeout(() => {
            gameState.isProcessing = false;
            nextPlayer();
        }, 500);
    }
}

// Animate card from hand to table
function animateCardToTable(card, player, sourcePosition) {
    const slotId = `slot-${player}`;
    const slot = document.getElementById(slotId);
    if (!slot) {
        console.error('Slot not found:', slotId);
        return;
    }
    
    // Get target position (table slot) - use getBoundingClientRect for viewport coordinates
    const slotRect = slot.getBoundingClientRect();
    const targetX = slotRect.left + slotRect.width / 2;
    const targetY = slotRect.top + slotRect.height / 2;
    
    // Create flying card element
    const flyingCard = createCardElement(card, player, -1);
    flyingCard.classList.add('flying-card');
    flyingCard.style.position = 'fixed';
    flyingCard.style.zIndex = '1000';
    flyingCard.style.pointerEvents = 'none';
    flyingCard.style.cursor = 'default';
    flyingCard.style.margin = '0';
    
    // Get source position
    let sourceX, sourceY;
    if (sourcePosition) {
        // Use captured position from before card was removed
        sourceX = sourcePosition.x;
        sourceY = sourcePosition.y;
    } else {
        // For bots, estimate position based on player area
        const playerArea = document.getElementById(`player-${player}`);
        if (playerArea) {
            const playerRect = playerArea.getBoundingClientRect();
            sourceX = playerRect.left + playerRect.width / 2;
            sourceY = playerRect.top + playerRect.height / 2;
        } else {
            // Fallback to center of screen
            sourceX = window.innerWidth / 2;
            sourceY = window.innerHeight / 2;
        }
    }
    
    // Set initial position
    flyingCard.style.left = sourceX + 'px';
    flyingCard.style.top = sourceY + 'px';
    flyingCard.style.transform = 'translate(-50%, -50%) scale(1)';
    flyingCard.style.opacity = '1';
    
    document.body.appendChild(flyingCard);
    
    // Force reflow to ensure initial position is set
    void flyingCard.offsetHeight;
    
    // Animate to target
    requestAnimationFrame(() => {
        flyingCard.style.transition = 'all 0.6s cubic-bezier(0.4, 0, 0.2, 1)';
        flyingCard.style.left = targetX + 'px';
        flyingCard.style.top = targetY + 'px';
        flyingCard.style.transform = 'translate(-50%, -50%) scale(1.6)';
    });
    
    // After animation, place card in slot
    setTimeout(() => {
        flyingCard.remove();
        displayPlayedCard(card, player);
    }, 600);
}

// Display played card on table
function displayPlayedCard(card, player) {
    const slotId = `slot-${player}`;
    const slot = document.getElementById(slotId);
    if (!slot) {
        console.error('Slot not found:', slotId);
        return;
    }
    
    slot.innerHTML = '';
    
    const cardElement = createCardElement(card, player, -1);
    cardElement.classList.add('played');
    cardElement.style.cursor = 'default';
    cardElement.style.pointerEvents = 'none';
    cardElement.style.position = 'relative';
    cardElement.style.transform = 'scale(1.3)';
    slot.appendChild(cardElement);
}

// Next player's turn (counterclockwise)
function nextPlayer() {
    const currentIndex = PLAYERS.indexOf(gameState.currentPlayer);
    const nextIndex = (currentIndex - 1 + PLAYERS.length) % PLAYERS.length; // Counterclockwise
    gameState.currentPlayer = PLAYERS[nextIndex];
    
    updateDisplay();
    
    // Bot's turn
    if (gameState.currentPlayer !== 'bottom') {
        setTimeout(() => botPlay(), 800);
    }
}

// Helper: Get partner player
function getPartner(player) {
    if (player === 'bottom') return 'top';
    if (player === 'top') return 'bottom';
    if (player === 'left') return 'right';
    if (player === 'right') return 'left';
    return null;
}

// Helper: Get player's team
function getPlayerTeam(player) {
    return (player === 'bottom' || player === 'top') ? 1 : 2;
}

// Helper: Check if player is partner
function isPartner(player1, player2) {
    return getPlayerTeam(player1) === getPlayerTeam(player2);
}

// Helper: Get trick position (0 = lead, 1-3 = follow)
function getTrickPosition(player) {
    const trickLeader = gameState.trickLeader;
    if (!trickLeader) return 0;
    
    const leaderIndex = PLAYERS.indexOf(trickLeader);
    const playerIndex = PLAYERS.indexOf(player);
    return (playerIndex - leaderIndex + 4) % 4;
}

// Helper: Calculate trick points value
function calculateTrickPointsValue(trick) {
    let points = 0;
    for (let entry of trick) {
        const card = entry.card;
        const isTrump = isCardTrump(card);
        const pointValues = isTrump ? TRUMP_POINTS : POINTS;
        points += pointValues[card.rank] || 0;
    }
    // Add last 10 if this is the last trick
    const totalTricksPlayed = gameState.tricksWon.team1 + gameState.tricksWon.team2;
    if (totalTricksPlayed === 7) {
        points += 10;
    }
    return points;
}

// Helper: Check if card is top trump (J or 9)
function isTopTrump(card) {
    if (!isCardTrump(card)) return false;
    return card.rank === 'J' || card.rank === '9';
}

// Helper: Count remaining trumps in hand
function countRemainingTrumps(hand) {
    return hand.filter(c => isCardTrump(c)).length;
}

// Trump tracking ──────────────────────────────────────────────────────────────
// Trump order in Belote (strongest first): J > 9 > A > 10 > K > Q > 8 > 7
const TRUMP_RANK_ORDER = ['J', '9', 'A', '10', 'K', 'Q', '8', '7'];

// Returns true if the card with suit+rank has already been played this round
function isTrumpCardPlayed(suit, rank) {
    const id = `${rank}${suit}`;
    return gameState.botMemory.playedCards.includes(id);
}

// Returns the highest trump card that has NOT yet been played (null if none remain)
function getHighestRemainingTrump() {
    if (gameState.contractType !== 'color-trump') return null;
    const suit = gameState.trump;
    if (!suit) return null;
    for (let rank of TRUMP_RANK_ORDER) {
        if (!isTrumpCardPlayed(suit, rank)) {
            return { rank, suit, id: `${rank}${suit}` };
        }
    }
    return null;
}

// Returns true if the bot's hand contains the highest remaining trump
function botControlsHighestTrump(hand) {
    const highest = getHighestRemainingTrump();
    if (!highest) return false;
    return hand.some(c => c.suit === highest.suit && c.rank === highest.rank);
}

// Returns estimated total trumps still held by opponents of the given player
function getEstimatedOpponentTrumps(player) {
    const opponents = PLAYERS.filter(p => !isPartner(p, player) && p !== player);
    return opponents.reduce((sum, p) =>
        sum + (gameState.botMemory.estimatedTrumps[p] || 0), 0
    );
}

// Returns true if the bot should attempt to draw trumps this turn
function shouldDrawTrumps(player, hand, legalMoves) {
    if (gameState.contractType !== 'color-trump') return false;

    const myTrumps = hand.filter(c => isCardTrump(c));
    if (myTrumps.length < 2) return false; // Not enough trumps to draw effectively

    // Must hold J or 9 to control the draw
    const hasTopTrump = myTrumps.some(c => c.rank === 'J' || c.rank === '9');
    if (!hasTopTrump) return false;

    // No point drawing if opponents are already trump-void
    const opponentTrumps = getEstimatedOpponentTrumps(player);
    if (opponentTrumps === 0) return false;

    // Bot must currently hold the highest remaining trump
    if (!botControlsHighestTrump(hand)) return false;

    // Draw trumps if bot declared trump, or has 3+ trumps (strong trump holding)
    const isDeclarer = gameState.highestBid &&
        (gameState.highestBid.player === player || isPartner(gameState.highestBid.player, player));

    return isDeclarer || myTrumps.length >= 3;
}

// Selects the best trump to lead for drawing opponents' trumps
function selectTrumpDrawCard(hand, legalMoves) {
    const trumpMoves = legalMoves.filter(c => isCardTrump(c));
    if (trumpMoves.length === 0) return null;
    // Lead the highest trump to force out opponents
    return trumpMoves.reduce((highest, card) => {
        if (!highest) return card;
        return compareCards(card, highest, true) > 0 ? card : highest;
    });
}

// Helper: Get long suits (3+ cards)
function getLongSuits(hand, excludeTrump = false) {
    const suitCounts = {};
    for (let card of hand) {
        if (excludeTrump && isCardTrump(card)) continue;
        suitCounts[card.suit] = (suitCounts[card.suit] || 0) + 1;
    }
    return Object.entries(suitCounts)
        .filter(([suit, count]) => count >= 3)
        .map(([suit]) => suit);
}

// PART IV-VIII: Intelligent Trick Playing AI
function botPlay() {
    // Safety check
    if (gameState.gameOver) {
        return;
    }
    
    // Double check it's actually a bot's turn
    if (gameState.currentPlayer === 'bottom') {
        return;
    }
    
    // Don't play if already processing
    if (gameState.isProcessing) {
        setTimeout(() => botPlay(), 200);
        return;
    }
    
    const player = gameState.currentPlayer;
    
    // Check if player has cards
    if (gameState.hands[player].length === 0) {
        return;
    }
    
    // PART III: Intelligent Announcement Logic — only during the first trick
    // In "No Trumps" game mode, bots are also not allowed to announce.
    let botAnnouncement = null;
    const isFirstTrick = (gameState.tricksWon.team1 + gameState.tricksWon.team2) === 0;
    if (gameState.contractType !== 'no-trumps' && isFirstTrick) {
        // Use pre-computed combinations — never re-detect from shrinking hand
        const allCombinations = gameState.playerCombinations[player] || [];
        const uniqueCombinations = filterOverlappingCombinations([...allCombinations]);
        
        if (uniqueCombinations.length > 0) {
            const sortedCombinations = uniqueCombinations
                .filter(c => c.type !== 'belot')
                .sort((a, b) => {
                    const typeOrder = { 'square': 4, 'quint': 3, 'quarte': 2, 'tierce': 1 };
                    const aOrder = typeOrder[a.type] || 0;
                    const bOrder = typeOrder[b.type] || 0;
                    if (aOrder !== bOrder) return bOrder - aOrder;
                    return b.points - a.points;
                });
            if (sortedCombinations.length > 0) {
                botAnnouncement = sortedCombinations[0];
            }
        }
        // Belot is announced when playing the K or Q of trump (checked after card selection)
    }
    
    const legalMoves = getLegalMoves(player);
    
    if (legalMoves.length === 0) {
        // Should never happen, but fallback - play any card
        console.warn('No legal moves found, playing any card');
        if (gameState.hands[player].length > 0) {
            legalMoves.push(...gameState.hands[player]);
        } else {
            return; // No cards left
        }
    }
    
    let selectedCard;
    const trick = gameState.trick;
    const hand = gameState.hands[player];
    const position = getTrickPosition(player);
    const partner = getPartner(player);
    const playerTeam = getPlayerTeam(player);
    
    // PART IV & VIII: Position-Aware Trick Playing + Endgame Logic
    const tricksWon = playerTeam === 1 ? gameState.tricksWon.team1 : gameState.tricksWon.team2;
    const opponentTricks = playerTeam === 1 ? gameState.tricksWon.team2 : gameState.tricksWon.team1;
    const totalTricksPlayed = tricksWon + opponentTricks;
    const cardsRemaining = hand.length;
    
    // PART VIII: Endgame Logic - Valat hunting/avoidance
    const canHuntValat = tricksWon >= 6 && totalTricksPlayed < 7;
    const mustAvoidOpponentValat = opponentTricks >= 6 && totalTricksPlayed < 7;
    
    if (trick.length === 0) {
        // Leading (Position 0)
        // Strategy: Pull trumps if have top trump, lead long suits, or play for points
        
        // PART VIII: Endgame - Force valat or avoid opponent valat
        if (canHuntValat) {
            // Force valat - play strong trumps, win all tricks
            const winningTrumps = legalMoves.filter(c => isCardTrump(c) && isTopTrump(c));
            if (winningTrumps.length > 0) {
                selectedCard = winningTrumps.reduce((highest, card) => {
                    if (!highest) return card;
                    return compareCards(card, highest, true) > 0 ? card : highest;
                });
            } else {
                // Play strongest legal card
                const sortedMoves = [...legalMoves].sort((a, b) => {
                    const aTrump = isCardTrump(a);
                    const bTrump = isCardTrump(b);
                    if (aTrump && !bTrump) return -1;
                    if (!aTrump && bTrump) return 1;
                    return compareCards(b, a, aTrump);
                });
                selectedCard = sortedMoves[0];
            }
        } else if (mustAvoidOpponentValat) {
            // Avoid opponent valat - try to win at least one trick
            const strongCards = legalMoves.filter(c => {
                const isTrump = isCardTrump(c);
                if (isTrump) return isTopTrump(c);
                return c.rank === 'A' || c.rank === '10';
            });
            if (strongCards.length > 0) {
                selectedCard = strongCards[0];
            } else {
                selectedCard = legalMoves[0];
            }
        } else {
            // Normal play - Check for top trump (J or 9)

            // Case 2 (Rule 6): Losing badly — play Ace/Ten early to recover points aggressively
            if (!selectedCard && isTeamLosingBadly(player)) {
                const aggressiveCards = legalMoves.filter(c => !isCardTrump(c) && (c.rank === 'A' || c.rank === '10'));
                if (aggressiveCards.length > 0) {
                    selectedCard = aggressiveCards[0];
                }
            }

            const topTrumps = legalMoves.filter(c => isTopTrump(c));

            // Trump drawing strategy (replaces the old basic pull-trumps block)
            if (!selectedCard && shouldDrawTrumps(player, hand, legalMoves)) {
                const drawCard = selectTrumpDrawCard(hand, legalMoves);
                if (drawCard) selectedCard = drawCard;
            } else if (!selectedCard && topTrumps.length > 0 && countRemainingTrumps(hand) >= 3
                       && getEstimatedOpponentTrumps(player) > 0) {
                // Fallback basic pull: still have J/9 but full shouldDrawTrumps failed (e.g. no-trumps path)
                if (cardsRemaining > 4) {
                    const nines = topTrumps.filter(c => c.rank === '9');
                    selectedCard = nines.length > 0 ? nines[0] : topTrumps[0];
                } else {
                    selectedCard = topTrumps.reduce((highest, card) => {
                        if (!highest) return card;
                        return compareCards(card, highest, true) > 0 ? card : highest;
                    });
                }
            }

            if (!selectedCard) {
                // Lead long non-trump suit
                // Rule 5: First check if we can attack a known weak opponent suit
                const weakOppSuits = getWeakOpponentSuits(player);
                if (weakOppSuits.length > 0) {
                    const attackCards = legalMoves.filter(c =>
                        !isCardTrump(c) && weakOppSuits.includes(c.suit)
                    );
                    if (attackCards.length > 0) {
                        // Lead Ace or 10 to maximise pressure; otherwise lead any attack card
                        const highAttack = attackCards.filter(c => c.rank === 'A' || c.rank === '10');
                        selectedCard = highAttack.length > 0 ? highAttack[0] : attackCards[0];
                    }
                }

                if (!selectedCard) {
                // Case 3 (Rule 6): Avoid leading suits the partner has signaled as weak
                const partnerWeak = getPartnerWeakSuits(player);
                const longSuits = getLongSuits(hand, true).filter(s => !partnerWeak.includes(s));
                if (longSuits.length > 0) {
                    const longSuitCards = legalMoves.filter(c => longSuits.includes(c.suit) && !isCardTrump(c));
                    if (longSuitCards.length > 0) {
                        // Play A or 10 from long suit if possible
                        const highCards = longSuitCards.filter(c => c.rank === 'A' || c.rank === '10');
                        if (highCards.length > 0) {
                            selectedCard = highCards[0];
                        } else {
                            selectedCard = longSuitCards[0];
                        }
                    } else {
                        selectedCard = legalMoves[0];
                    }
                } else {
                    // No long suits - play lowest non-trump or low trump
                    const nonTrumps = legalMoves.filter(c => !isCardTrump(c));
                    if (nonTrumps.length > 0) {
                        selectedCard = nonTrumps.reduce((lowest, card) => {
                            if (!lowest) return card;
                            return compareCards(card, lowest, false) < 0 ? card : lowest;
                        });
                    } else {
                        // Only trumps - play lowest
                        selectedCard = legalMoves.reduce((lowest, card) => {
                            if (!lowest) return card;
                            return compareCards(card, lowest, true) < 0 ? card : lowest;
                        });
                    }
                } // end !selectedCard (Rule 5 attack check)
            }
        }
    } // end trick.length === 0
    } else if (trick.length === 1) {
        // Second to Play (Position 1)
        const currentWinner = getCurrentTrickWinner();
        const trickPoints = calculateTrickPointsValue(trick);
        
        if (currentWinner && isPartner(currentWinner.player, player)) {
            // Partner leading — gift points (Rule 3)
            selectedCard = choosePointGiftCard(legalMoves, hand);
        } else {
            // Opponent leading — try to win if worthwhile, otherwise defensive discard
            const winningCard = findWinningCard(legalMoves);
            if (winningCard && trickPoints > 10) {
                selectedCard = winningCard;
            } else {
                selectedCard = chooseDefensiveDiscard(legalMoves, hand);
            }
        }
    } else if (trick.length === 2) {
        // Third to Play (Position 2) - Most important seat
        const currentWinner = getCurrentTrickWinner();
        const trickPoints = calculateTrickPointsValue(trick);
        const firstCard = trick[0].card;
        
        if (currentWinner && isPartner(currentWinner.player, player)) {
            // Partner winning — gift points (Rule 3)
            selectedCard = choosePointGiftCard(legalMoves, hand);
        } else {
            // Partner losing or no winner yet - try to win if have strong trump
            if (gameState.contractType !== 'no-trumps' && firstCard && !isCardTrump(firstCard)) {
                // Opponent led non-trump - overtrump if partner losing and points valuable
                const trumps = legalMoves.filter(c => isCardTrump(c));
                if (trumps.length > 0 && trickPoints > 10) {
                    const overtrumps = trumps.filter(c => {
                        const highestTrump = trick
                            .filter(t => isCardTrump(t.card))
                            .map(t => t.card)
                            .reduce((highest, card) => {
                                return highest && compareCards(card, highest, true) > 0 ? card : highest;
                            }, null);
                        return !highestTrump || compareCards(c, highestTrump, true) > 0;
                    });
                    if (overtrumps.length > 0) {
                        // Save J unless critical
                        const nonJ = overtrumps.filter(c => c.rank !== 'J');
                        selectedCard = nonJ.length > 0 ? nonJ[0] : overtrumps[0];
                    }
                }
            }
            
            // If didn't select yet, try to win or defensive discard
            if (!selectedCard) {
                const winningCard = findWinningCard(legalMoves);
                if (winningCard && trickPoints > 15) {
                    selectedCard = winningCard;
                } else {
                    selectedCard = chooseDefensiveDiscard(legalMoves, hand);
                }
            }
        }
    } else if (trick.length === 3) {
        // Fourth to Play (Position 3) - Last card
        const currentWinner = getCurrentTrickWinner();
        const trickPoints = calculateTrickPointsValue(trick);
        
        if (currentWinner && isPartner(currentWinner.player, player)) {
            // Partner winning — gift points (Rule 3)
            selectedCard = choosePointGiftCard(legalMoves, hand);
        } else {
            // Can secure trick? - win if valuable, otherwise defensive discard
            const winningCard = findWinningCard(legalMoves);
            if (winningCard && trickPoints > 10) {
                selectedCard = winningCard;
            } else {
                selectedCard = chooseDefensiveDiscard(legalMoves, hand);
            }
        }
    }
    
    // Fallback if no card selected
    if (!selectedCard) {
        selectedCard = legalMoves[0];
    }
    
    if (!selectedCard) {
        console.error('No card selected by bot');
        return;
    }
    
    // Verify card is still in hand
    const cardInHand = gameState.hands[player].find(c => c.id === selectedCard.id);
    if (!cardInHand) {
        console.error('Selected card not in hand');
        return;
    }
    
    // Re-check Belot for the actually selected card
    let finalAnnouncement = botAnnouncement;
    if (gameState.contractType !== 'no-trumps') {
        const canAnnounceBelot = 
            gameState.trick.length === 0 || // First card
            (gameState.trick.length > 0 && selectedCard.suit === gameState.trick[0].card.suit) || // Replying to color
            isCardTrump(selectedCard); // Playing trump
        
        if (canAnnounceBelot) {
            const belots = findBelot([...gameState.hands[player], selectedCard], selectedCard);
            if (belots.length > 0) {
                const belot = belots[0];
                if (!finalAnnouncement || belot.points > finalAnnouncement.points) {
                    finalAnnouncement = belot;
                }
            }
        }
    }
    
    playCard(selectedCard, player, -1, finalAnnouncement);
}

// Rule 5: Record when a player discards a non-trump, off-suit card
function trackDiscard(card, player) {
    if (gameState.contractType === 'all-trumps') return;

    const ledSuit = gameState.trick[0].card.suit;
    if (card.suit === ledSuit) return; // Following suit — not a discard
    if (isCardTrump(card)) return;    // Trumping — not a discard

    const mem = gameState.botMemory;
    if (!mem.opponentDiscards[player]) mem.opponentDiscards[player] = {};
    const suitMap = mem.opponentDiscards[player];
    suitMap[card.suit] = (suitMap[card.suit] || 0) + 1;

    // Mark suit as weak after 2+ discards from the same player in the same suit
    if (!mem.weakOpponentSuits[player]) mem.weakOpponentSuits[player] = {};
    if (suitMap[card.suit] >= 2) {
        mem.weakOpponentSuits[player][card.suit] = true;
    }

    // If the led card was trump and this player played a non-trump, they are trump-void
    if (gameState.trick.length > 1 && isCardTrump(gameState.trick[0].card)) {
        mem.trumpsVoid[player] = true;
        mem.estimatedTrumps[player] = 0;
    }
}

// Rule 5: Get suits that are weak for opponents of the given bot player
function getWeakOpponentSuits(player) {
    const opponents = PLAYERS.filter(p => !isPartner(p, player) && p !== player);
    const weakSuits = new Set();
    for (let opp of opponents) {
        const suits = gameState.botMemory.weakOpponentSuits[opp] || {};
        for (let suit of Object.keys(suits)) {
            weakSuits.add(suit);
        }
    }
    return [...weakSuits];
}

// Rule 6 helpers ─────────────────────────────────────────────────────────────

// Return the partner player id for a given player
function getPartnerOf(player) {
    return { bottom: 'top', top: 'bottom', left: 'right', right: 'left' }[player];
}

// Case 2: True if the bot's team is 50+ points behind in overall score
function isTeamLosingBadly(player) {
    const team = (player === 'bottom' || player === 'top') ? 1 : 2;
    const myScore  = team === 1 ? gameState.scores.team1 : gameState.scores.team2;
    const oppScore = team === 1 ? gameState.scores.team2 : gameState.scores.team1;
    return (oppScore - myScore) >= 50;
}

// Case 3: Suits the partner has repeatedly discarded (partner is signaling weakness)
function getPartnerWeakSuits(player) {
    const partner = getPartnerOf(player);
    if (!partner) return [];
    const discards = gameState.botMemory.opponentDiscards[partner] || {};
    return Object.keys(discards).filter(suit => discards[suit] >= 2);
}

// Rule 4: Remove Belote cards (trump K and Q) from discard candidates when bot holds both
function removeBeloteCards(candidates, hand) {
    if (gameState.contractType === 'no-trumps') return candidates;

    const suitsToProtect = [];

    if (gameState.contractType === 'all-trumps') {
        // In all-trumps every suit is trump — protect K+Q of any suit where bot has both
        for (let suit of SUITS) {
            const hasK = hand.some(c => c.suit === suit && c.rank === 'K');
            const hasQ = hand.some(c => c.suit === suit && c.rank === 'Q');
            if (hasK && hasQ) suitsToProtect.push(suit);
        }
    } else if (gameState.contractType === 'color-trump' && gameState.trump) {
        const suit = gameState.trump;
        const hasK = hand.some(c => c.suit === suit && c.rank === 'K');
        const hasQ = hand.some(c => c.suit === suit && c.rank === 'Q');
        if (hasK && hasQ) suitsToProtect.push(suit);
    }

    if (suitsToProtect.length === 0) return candidates;

    const filtered = candidates.filter(c =>
        !(suitsToProtect.includes(c.suit) && (c.rank === 'K' || c.rank === 'Q'))
    );
    return filtered.length > 0 ? filtered : candidates;
}

// Rule 1: Choose best discard — prefer single-card non-trump suits to signal weakness to partner
function chooseBestDiscard(legalMoves, hand, player) {
    const POINT_VALUE = { 'A': 11, '10': 10, 'K': 4, 'Q': 3, 'J': 2, '9': 0, '8': 0, '7': 0 };
    legalMoves = removeBeloteCards(legalMoves, hand);

    // Count how many cards the player holds per non-trump suit
    const suitCounts = {};
    for (let card of hand) {
        if (!isCardTrump(card)) {
            suitCounts[card.suit] = (suitCounts[card.suit] || 0) + 1;
        }
    }

    // Single-card non-trump suits = weakness signal
    const singleCardSuits = Object.keys(suitCounts).filter(suit => suitCounts[suit] === 1);

    // Record weak suits in bot memory so partner can read the signal
    if (player && gameState.botMemory) {
        if (!gameState.botMemory.weakSuits) gameState.botMemory.weakSuits = {};
        for (let suit of singleCardSuits) {
            gameState.botMemory.weakSuits[player] = gameState.botMemory.weakSuits[player] || {};
            gameState.botMemory.weakSuits[player][suit] = true;
        }
    }

    // Priority 1: single-card non-trump discard (skip Aces — too valuable to throw away)
    const singleSuitCandidates = legalMoves.filter(c =>
        !isCardTrump(c) && singleCardSuits.includes(c.suit) && c.rank !== 'A'
    );
    if (singleSuitCandidates.length > 0) {
        return singleSuitCandidates.reduce((best, card) =>
            POINT_VALUE[card.rank] < POINT_VALUE[best.rank] ? card : best
        );
    }

    // Priority 2: weak non-trump cards (7 or 8)
    const weakCards = legalMoves.filter(c => !isCardTrump(c) && (c.rank === '7' || c.rank === '8'));
    if (weakCards.length > 0) {
        return weakCards[0];
    }

    // Case 1 (Rule 6): long-suit discard — if a non-trump suit has 5+ cards, low cards from it
    // are acceptable discards since not all of them can be played effectively
    const longSuitCounts = {};
    for (let card of hand) {
        if (!isCardTrump(card)) {
            longSuitCounts[card.suit] = (longSuitCounts[card.suit] || 0) + 1;
        }
    }
    const longSuits = Object.keys(longSuitCounts).filter(s => longSuitCounts[s] >= 5);
    if (longSuits.length > 0) {
        const longSuitCandidates = legalMoves.filter(c =>
            !isCardTrump(c) && longSuits.includes(c.suit) && c.rank !== 'A' && c.rank !== '10'
        );
        if (longSuitCandidates.length > 0) {
            return longSuitCandidates.reduce((best, card) =>
                POINT_VALUE[card.rank] < POINT_VALUE[best.rank] ? card : best
            );
        }
    }

    // Priority 3: lowest non-trump
    const nonTrumps = legalMoves.filter(c => !isCardTrump(c));
    if (nonTrumps.length > 0) {
        return nonTrumps.reduce((lowest, card) =>
            compareCards(card, lowest, false) < 0 ? card : lowest
        );
    }

    // Fallback: lowest trump
    return legalMoves.reduce((lowest, card) => {
        if (!lowest) return card;
        return compareCards(card, lowest, true) < 0 ? card : lowest;
    });
}

// Rule 3: Gift points to partner when they are winning the trick
function choosePointGiftCard(legalMoves, hand) {
    const POINT_VALUE = { 'A': 11, '10': 10, 'K': 4, 'Q': 3, 'J': 2, '9': 0, '8': 0, '7': 0 };
    legalMoves = removeBeloteCards(legalMoves, hand);

    const nonTrumps = legalMoves.filter(c => !isCardTrump(c));

    if (nonTrumps.length > 0) {
        // Determine which non-trump suits in the full hand have an Ace (bot can win later)
        const suitHasAce = {};
        for (let card of hand) {
            if (!isCardTrump(card) && card.rank === 'A') {
                suitHasAce[card.suit] = true;
            }
        }

        // "Losing suits" = suits where bot holds no Ace (can't guarantee a future win)
        const losingNonTrumps = nonTrumps.filter(c => !suitHasAce[c.suit]);

        if (losingNonTrumps.length > 0) {
            const best = losingNonTrumps.reduce((top, card) =>
                POINT_VALUE[card.rank] > POINT_VALUE[top.rank] ? card : top
            );
            if (POINT_VALUE[best.rank] > 0) return best;
        }

        // If all non-trump suits have an Ace, gift the Ace if it's the last card of that suit
        const loneAces = nonTrumps.filter(c => {
            if (c.rank !== 'A') return false;
            return hand.filter(h => h.suit === c.suit && !isCardTrump(h)).length === 1;
        });
        if (loneAces.length > 0) return loneAces[0];

        // Fallback: highest-point non-trump card available
        const best = nonTrumps.reduce((top, card) =>
            POINT_VALUE[card.rank] > POINT_VALUE[top.rank] ? card : top
        );
        if (POINT_VALUE[best.rank] > 0) return best;
    }

    // No useful non-trump to give — fall back to Rule 1 signal discard
    return chooseBestDiscard(legalMoves, hand, null);
}

// Rule 2: Defensive discard when opponent is winning — preserve strong cards for later
function chooseDefensiveDiscard(legalMoves, hand) {
    const POINT_VALUE = { 'A': 11, '10': 10, 'K': 4, 'Q': 3, 'J': 2, '9': 0, '8': 0, '7': 0 };
    legalMoves = removeBeloteCards(legalMoves, hand);

    const nonTrumps = legalMoves.filter(c => !isCardTrump(c));

    if (nonTrumps.length > 0) {
        // Priority 1: non-trump 7
        const sevens = nonTrumps.filter(c => c.rank === '7');
        if (sevens.length > 0) return sevens[0];

        // Priority 2: non-trump 8
        const eights = nonTrumps.filter(c => c.rank === '8');
        if (eights.length > 0) return eights[0];

        // Priority 3: any zero-point non-trump (e.g. 9 when not trump)
        const zeroPoint = nonTrumps.filter(c => POINT_VALUE[c.rank] === 0);
        if (zeroPoint.length > 0) return zeroPoint[0];

        // Case 1 (Rule 6): long-suit discard — suits with 5+ cards, prefer low-point cards
        const defSuitCounts = {};
        for (let card of hand) {
            if (!isCardTrump(card)) {
                defSuitCounts[card.suit] = (defSuitCounts[card.suit] || 0) + 1;
            }
        }
        const defLongSuits = Object.keys(defSuitCounts).filter(s => defSuitCounts[s] >= 5);
        if (defLongSuits.length > 0) {
            const longCandidates = nonTrumps.filter(c =>
                defLongSuits.includes(c.suit) && c.rank !== 'A' && c.rank !== '10'
            );
            if (longCandidates.length > 0) {
                return longCandidates.reduce((best, card) =>
                    POINT_VALUE[card.rank] < POINT_VALUE[best.rank] ? card : best
                );
            }
        }

        // Priority 4: cards from short suits (1–2 cards), lowest-point first
        const suitCounts = {};
        for (let card of hand) {
            if (!isCardTrump(card)) {
                suitCounts[card.suit] = (suitCounts[card.suit] || 0) + 1;
            }
        }
        const shortSuitCards = nonTrumps.filter(c => (suitCounts[c.suit] || 0) <= 2);
        if (shortSuitCards.length > 0) {
            return shortSuitCards.reduce((best, card) =>
                POINT_VALUE[card.rank] < POINT_VALUE[best.rank] ? card : best
            );
        }

        // Fallback: lowest-point non-trump
        return nonTrumps.reduce((best, card) =>
            POINT_VALUE[card.rank] < POINT_VALUE[best.rank] ? card : best
        );
    }

    // Only trumps left — discard lowest non-critical trump (protect J, 9, A)
    const safeDiscards = legalMoves.filter(c =>
        isCardTrump(c) && c.rank !== 'J' && c.rank !== '9' && c.rank !== 'A'
    );
    if (safeDiscards.length > 0) {
        return safeDiscards.reduce((lowest, card) =>
            compareCards(card, lowest, true) < 0 ? card : lowest
        );
    }

    // Last resort: lowest trump regardless
    return legalMoves.reduce((lowest, card) => {
        if (!lowest) return card;
        return compareCards(card, lowest, true) < 0 ? card : lowest;
    });
}

// Find a card that can win the trick
function findWinningCard(legalMoves) {
    
    const currentWinner = getCurrentTrickWinner();
    if (!currentWinner) return null;
    
    const winnerCard = currentWinner.card;
    const isWinnerTrump = isCardTrump(winnerCard);
    
    return legalMoves.find(card => {
        const cardIsTrump = isCardTrump(card);
        
        // If our card is trump and winner is not, we win
        if (cardIsTrump && !isWinnerTrump) return true;
        
        // If winner is trump and we're not, we lose
        if (!cardIsTrump && isWinnerTrump) return false;
        
        // Both same type (both trump or both non-trump)
        // Only compare if same suit
        if (card.suit === winnerCard.suit) {
            return compareCards(card, winnerCard, cardIsTrump) > 0;
        }
        
        // Different suits, both non-trump - can't win (shouldn't happen if rules are followed)
        return false;
    });
}

// Get current trick winner
function getCurrentTrickWinner() {
    if (gameState.trick.length === 0) return null;
    
    const ledSuit = gameState.trick[0].card.suit;
    let winner = gameState.trick[0];
    
    for (let i = 1; i < gameState.trick.length; i++) {
        const current = gameState.trick[i];
        const isCurrentTrump = isCardTrump(current.card);
        const isWinnerTrump = isCardTrump(winner.card);
        
        if (isCurrentTrump && !isWinnerTrump) {
            // Trump beats non-trump
            winner = current;
        } else if (isCurrentTrump && isWinnerTrump) {
            // Both trumps - compare trump order
            if (compareCards(current.card, winner.card, true) > 0) {
                winner = current;
            }
        } else if (!isCurrentTrump && !isWinnerTrump) {
            // Both non-trump - only compare if same suit as led suit
            if (current.card.suit === ledSuit && winner.card.suit === ledSuit) {
                if (compareCards(current.card, winner.card, false) > 0) {
                    winner = current;
                }
            } else if (current.card.suit === ledSuit && winner.card.suit !== ledSuit) {
                // Current follows suit, winner doesn't
                winner = current;
            }
        }
    }
    
    return winner;
}

// Resolve trick
function resolveTrick() {
    gameState.isProcessing = false;
    const winner = getCurrentTrickWinner();
    const trickPoints = calculateTrickPoints();
    
    // PART IX: Update Memory - Track played cards
    for (let entry of gameState.trick) {
        const card = entry.card;
        if (!gameState.botMemory.playedCards.includes(card.id)) {
            gameState.botMemory.playedCards.push(card.id);
        }
        
        if (isCardTrump(card) && !gameState.botMemory.playedTrumps.includes(card.id)) {
            gameState.botMemory.playedTrumps.push(card.id);
            // Decrement per-player trump estimate
            if (gameState.botMemory.estimatedTrumps[entry.player] > 0) {
                gameState.botMemory.estimatedTrumps[entry.player]--;
            }
        }
        if (card.rank === 'A' && !gameState.botMemory.playedAces.includes(card.id)) {
            gameState.botMemory.playedAces.push(card.id);
        }
        if (card.rank === '10' && !gameState.botMemory.playedTens.includes(card.id)) {
            gameState.botMemory.playedTens.push(card.id);
        }
    }
    
    // Determine team
    const isTeam1 = winner.player === 'bottom' || winner.player === 'top';
    
    // Check if this is the last trick (8th trick)
    // Count total tricks won so far (before adding this one)
    const totalTricksPlayed = gameState.tricksWon.team1 + gameState.tricksWon.team2;
    const isLastTrick = (totalTricksPlayed === 7); // This will be the 8th and final trick
    
    // Add points (including last 10 if last trick)
    let pointsToAdd = trickPoints;
    if (isLastTrick) {
        pointsToAdd += 10;  // Last 10 points bonus
    }
    
    // Add points
    if (isTeam1) {
        gameState.roundScore.team1 += pointsToAdd;
        gameState.tricksWon.team1++;
    } else {
        gameState.roundScore.team2 += pointsToAdd;
        gameState.tricksWon.team2++;
    }
    
    // Highlight winning card
    const winnerSlot = document.getElementById(`slot-${winner.player}`);
    const winnerCard = winnerSlot ? winnerSlot.querySelector('.card') : null;
    if (winnerCard) {
        winnerCard.classList.add('trick-winner');
    }
    
    // Trick info display removed
    
    // Clear played cards
    setTimeout(() => {
        clearPlayedCards();
        gameState.trick = [];
        gameState.trickLeader = winner.player;
        gameState.currentPlayer = winner.player;
        
        // Check if round is over (all 8 tricks completed)
        const allHandsEmpty = PLAYERS.every(p => gameState.hands[p].length === 0);
        if (allHandsEmpty || isLastTrick) {
            // Round over
            setTimeout(() => endRound(), 1500);
        } else {
            updateDisplay();
            if (gameState.currentPlayer !== 'bottom') {
                setTimeout(() => botPlay(), 1000);
            }
        }
    }, 2000);
}

// Calculate trick points (raw card points, no multipliers)
function calculateTrickPoints() {
    let points = 0;
    
    gameState.trick.forEach(({ card }) => {
        const isTrump = isCardTrump(card);
        const pointValues = isTrump ? TRUMP_POINTS : POINTS;
        points += pointValues[card.rank] || 0;
    });
    
    return points;
}

// Check if this is the last trick
function isLastTrick() {
    // All cards have been played (8 cards per player = 32 cards total)
    const totalCardsPlayed = PLAYERS.reduce((sum, p) => 
        sum + (8 - gameState.hands[p].length), 0);
    return totalCardsPlayed === 32;
}

// Clear played cards
function clearPlayedCards() {
    for (let player of PLAYERS) {
        const slot = document.getElementById(`slot-${player}`);
        slot.innerHTML = '';
    }
    // Trick info clearing removed
}

// Calculate final round score according to Belot rules
function calculateRoundScore() {
    let team1Points = gameState.roundScore.team1;
    let team2Points = gameState.roundScore.team2;
    
    // Get base premiums (before doubling/quadrupling)
    let team1Premiums = gameState.premiums.team1;
    let team2Premiums = gameState.premiums.team2;
    let team1Valat = 0;
    let team2Valat = 0;
    
    // Check for valat (winning all 8 tricks)
    const totalTricks = gameState.tricksWon.team1 + gameState.tricksWon.team2;
    if (gameState.tricksWon.team1 === 8) {
        team1Valat = 90;
    } else if (gameState.tricksWon.team2 === 8) {
        team2Valat = 90;
    }
    
    // Determine declaring team
    const declaringTeam = gameState.declaringTeam; // 1 or 2
    const hasDoubleOrRedouble = gameState.contractMultiplier > 1;
    
    // Add base premiums and valat (not yet multiplied)
    team1Points += team1Premiums;
    team2Points += team2Premiums;
    team1Points += team1Valat;
    team2Points += team2Valat;
    
    // Apply "No trumps" doubling FIRST (before double/redouble)
    // In No Trumps, all points are doubled (except this is separate from double/redouble)
    let finalTeam1Points = team1Points;
    let finalTeam2Points = team2Points;
    
    if (gameState.contractType === 'no-trumps') {
        // Double all points (this is a contract rule, not related to double/redouble)
        finalTeam1Points = team1Points * 2;
        finalTeam2Points = team2Points * 2;
    }
    
    // Now apply Double/Redouble multiplier to ALL points if announced
    // Rules: "All points are DOUBLED (double) or QUADRUPLED (redouble)"
    // This applies to base points + premiums + valat
    if (hasDoubleOrRedouble) {
        finalTeam1Points *= gameState.contractMultiplier;
        finalTeam2Points *= gameState.contractMultiplier;
    }
    
    // Special rounding function for All trumps game
    function roundBelot(points, contractType, teamWithLess) {
        let rounded = Math.round(points / 10);
        
        // In All trumps game, scores ending with 4 are rounded up by team with less points
        if (contractType === 'all-trumps') {
            const unrounded = points / 10;
            const decimalPart = unrounded - Math.floor(unrounded);
            
            // If decimal part is close to 0.4 (between 0.35 and 0.45), and this is the team with less points
            if (decimalPart >= 0.35 && decimalPart <= 0.45 && teamWithLess) {
                rounded = Math.ceil(unrounded);
            }
        }
        
        return rounded;
    }
    
    // ========================================
    // DOUBLE & REDOUBLE MECHANICS - CORRECTED
    // ========================================
    // When Double/Redouble exists: Winner takes ALL points (doubled/quadrupled)
    // Inside/Outside rules don't matter - it's winner-takes-all
    // All points (base + premiums + valat) are multiplied
    
    // Calculate final declaring/opponent points (used for breakdown and hanging points distribution)
    const finalDeclaringPoints = declaringTeam === 1 ? finalTeam1Points : finalTeam2Points;
    const finalOpponentPoints = declaringTeam === 1 ? finalTeam2Points : finalTeam1Points;
    
    let team1Score = 0;
    let team2Score = 0;
    let newHangingPoints = 0;
    
    if (hasDoubleOrRedouble) {
        // ========================================
        // DOUBLE/REDOUBLE GAME MECHANICS
        // ========================================
        // Rules: "Only ONE team scores - Winner takes ALL points (doubled/quadrupled)"
        // "Inside/Outside doesn't matter - it's winner-takes-all"
        // Points are already multiplied above
        
        // Determine which team won (has more points after multiplication)
        const winnerTeam = finalTeam1Points > finalTeam2Points ? 1 : 
                          (finalTeam2Points > finalTeam1Points ? 2 : 0);
        
        if (winnerTeam === 0) {
            // HANGING with Double/Redouble
            // Rules: "All doubled/quadrupled points hang and go to next winner"
            newHangingPoints = finalTeam1Points + finalTeam2Points;
            // Opponent gets their points scored (but hanging points carry to next round)
            const loserPoints = declaringTeam === 1 ? finalTeam2Points : finalTeam1Points;
            const loserTeamWithLess = (declaringTeam === 1) ? (finalTeam2Points < finalTeam1Points) : (finalTeam1Points < finalTeam2Points);
            
            if (declaringTeam === 1) {
                team2Score = roundBelot(loserPoints, gameState.contractType, loserTeamWithLess);
                team1Score = 0;
            } else {
                team1Score = roundBelot(loserPoints, gameState.contractType, loserTeamWithLess);
                team2Score = 0;
            }
        } else {
            // Winner takes ALL points (already multiplied)
            const totalAllPoints = finalTeam1Points + finalTeam2Points;
            const winnerScore = roundBelot(totalAllPoints, gameState.contractType, false);
            
            if (winnerTeam === 1) {
                team1Score = winnerScore;
                team2Score = 0;
            } else {
                team2Score = winnerScore;
                team1Score = 0;
            }
        }
    } else {
        // NORMAL GAME (no double/redouble) - standard Inside/Outside/Hanging rules
        // Determine which team has less points for special rounding
        const teamWithLessPoints1 = finalTeam1Points < finalTeam2Points;
        const teamWithLessPoints2 = finalTeam2Points < finalTeam1Points;
        
        if (finalDeclaringPoints > finalOpponentPoints) {
            // "Outside" - each team gets their points divided by 10 and rounded
            team1Score = roundBelot(finalTeam1Points, gameState.contractType, teamWithLessPoints1);
            team2Score = roundBelot(finalTeam2Points, gameState.contractType, teamWithLessPoints2);
        } else if (finalDeclaringPoints < finalOpponentPoints) {
            // "Inside" - opponents get all points divided by 10 and rounded
            const totalPoints = finalTeam1Points + finalTeam2Points;
            const insideScore = roundBelot(totalPoints, gameState.contractType, false);
            
            if (declaringTeam === 1) {
                team2Score = insideScore;
                team1Score = 0;
            } else {
                team1Score = insideScore;
                team2Score = 0;
            }
        } else {
            // "Hanging" - declaring team gets 0, opponents get their points, points hang
            const winnerPoints = declaringTeam === 1 ? finalTeam2Points : finalTeam1Points;
            const winnerTeamWithLess = (declaringTeam === 1) ? teamWithLessPoints2 : teamWithLessPoints1;
            
            if (declaringTeam === 1) {
                team2Score = roundBelot(winnerPoints, gameState.contractType, winnerTeamWithLess);
                team1Score = 0;
            } else {
                team1Score = roundBelot(winnerPoints, gameState.contractType, winnerTeamWithLess);
                team2Score = 0;
            }
            
            // Hanging points: total points
            const totalHangingPoints = finalTeam1Points + finalTeam2Points;
            newHangingPoints = totalHangingPoints;
        }
    }
    
    // Add hanging points from previous rounds if not hanging this round
    if (newHangingPoints === 0 && gameState.hangingPoints > 0) {
        // Previous hanging points go to the winner (they're already in raw point form, need to round)
        const hangingScore = roundBelot(gameState.hangingPoints, gameState.contractType, false);
        
        if (finalDeclaringPoints > finalOpponentPoints) {
            if (declaringTeam === 1) {
                team1Score += hangingScore;
            } else {
                team2Score += hangingScore;
            }
        } else {
            if (declaringTeam === 1) {
                team2Score += hangingScore;
            } else {
                team1Score += hangingScore;
            }
        }
    }
    
    // Determine result type (finalDeclaringPoints and finalOpponentPoints already calculated above)
    let resultType;
    if (hasDoubleOrRedouble) {
        resultType = (finalTeam1Points === finalTeam2Points) ? 'hanging' : 'outside';
    } else {
        if (finalDeclaringPoints > finalOpponentPoints) {
            resultType = 'outside';
        } else if (finalDeclaringPoints < finalOpponentPoints) {
            resultType = 'inside';
        } else {
            resultType = 'hanging';
        }
    }
    
    // Calculate premiums after multipliers for display
    // Note: Premiums are multiplied as part of final points, so we calculate them separately for display
    const baseTeam1Premiums = gameState.premiums.team1;
    const baseTeam2Premiums = gameState.premiums.team2;
    const baseTeam1Valat = gameState.tricksWon.team1 === 8 ? 90 : 0;
    const baseTeam2Valat = gameState.tricksWon.team2 === 8 ? 90 : 0;
    
    // Calculate what premiums would be after multipliers
    let team1PremiumsAfterMultiplier = baseTeam1Premiums;
    let team2PremiumsAfterMultiplier = baseTeam2Premiums;
    let team1ValatAfterMultiplier = baseTeam1Valat;
    let team2ValatAfterMultiplier = baseTeam2Valat;
    
    if (gameState.contractType === 'no-trumps') {
        // No Trumps doubles everything
        team1PremiumsAfterMultiplier *= 2;
        team2PremiumsAfterMultiplier *= 2;
        team1ValatAfterMultiplier *= 2;
        team2ValatAfterMultiplier *= 2;
    }
    
    if (hasDoubleOrRedouble) {
        // Double/Redouble multiplies everything (including No Trumps doubling if applicable)
        team1PremiumsAfterMultiplier *= gameState.contractMultiplier;
        team2PremiumsAfterMultiplier *= gameState.contractMultiplier;
        team1ValatAfterMultiplier *= gameState.contractMultiplier;
        team2ValatAfterMultiplier *= gameState.contractMultiplier;
    }
    
    // Build detailed breakdown (using original values before multiplier for display)
    const breakdown = {
        team1Base: gameState.roundScore.team1,
        team2Base: gameState.roundScore.team2,
        team1Premiums: baseTeam1Premiums, // Original, before multiplier
        team2Premiums: baseTeam2Premiums, // Original, before multiplier
        team1Valat: baseTeam1Valat, // Original
        team2Valat: baseTeam2Valat, // Original
        team1PremiumsAfterMultiplier: team1PremiumsAfterMultiplier, // After all multipliers
        team2PremiumsAfterMultiplier: team2PremiumsAfterMultiplier, // After all multipliers
        team1ValatAfterMultiplier: team1ValatAfterMultiplier, // After all multipliers
        team2ValatAfterMultiplier: team2ValatAfterMultiplier, // After all multipliers
        team1AfterPremiums: team1Points,
        team2AfterPremiums: team2Points,
        isNoTrumps: gameState.contractType === 'no-trumps',
        contractMultiplier: gameState.contractMultiplier,
        hasDoubleOrRedouble: hasDoubleOrRedouble,
        finalTeam1Points: finalTeam1Points,
        finalTeam2Points: finalTeam2Points,
        declaringTeam: declaringTeam,
        finalDeclaringPoints: finalDeclaringPoints,
        finalOpponentPoints: finalOpponentPoints,
        result: resultType,
        team1Score: team1Score,
        team2Score: team2Score,
        hangingPoints: newHangingPoints,
        previousHanging: gameState.hangingPoints,
        team1Tricks: gameState.tricksWon.team1,
        team2Tricks: gameState.tricksWon.team2
    };
    
    return {
        team1: team1Score,
        team2: team2Score,
        hangingPoints: newHangingPoints,
        breakdown: breakdown
    };
}

// End round
function endRound() {
    // Calculate final scores
    const finalScores = calculateRoundScore();
    const breakdown = finalScores.breakdown;
    
    // Add to total scores
    gameState.scores.team1 += finalScores.team1;
    gameState.scores.team2 += finalScores.team2;
    gameState.hangingPoints = finalScores.hangingPoints;
    
    // Show detailed round summary
    showRoundSummary(breakdown);
    
    // Show round summary in trick info
    const trickInfo = document.getElementById('trick-info');
    const summary = `Round ${gameState.roundNumber} complete! ` +
        `Team 1: ${finalScores.team1} points, Team 2: ${finalScores.team2} points. ` +
        `Total: Team 1: ${gameState.scores.team1}, Team 2: ${gameState.scores.team2}`;
    if (trickInfo) {
        trickInfo.textContent = summary;
    }
    
    // Check for victory (game cannot be won with valat)
    const wonWithValat = (gameState.tricksWon.team1 === 8 || gameState.tricksWon.team2 === 8);
    if ((gameState.scores.team1 >= 151 || gameState.scores.team2 >= 151) && !wonWithValat) {
        setTimeout(() => endGame(), 2000);
        return;
    }
    
    // Start new round
    setTimeout(() => {
        // Hide round summary
        const summaryEl = document.getElementById('round-summary');
        if (summaryEl) {
            summaryEl.style.display = 'none';
        }
        
        gameState.roundNumber++;
        gameState.roundScore = { team1: 0, team2: 0 };
        gameState.tricksWon = { team1: 0, team2: 0 };
        gameState.premiums = { team1: 0, team2: 0 };
        gameState.announcements = { team1: null, team2: null };
        gameState.playerCombinations = { bottom: [], left: [], top: [], right: [] };
        gameState.biddingHistory = [];
        gameState.highestBid = null;
        gameState.currentBidder = null;
        gameState.currentPlayer = null;
        gameState.trickLeader = null;
        gameState.trick = [];
        gameState.isProcessing = false;
        gameState.biddingPhase = true;
        gameState.declaringTeam = null;
        gameState.contractType = null;
        gameState.contractSuit = null;
        gameState.trump = null;
        gameState.contractMultiplier = 1;
        gameState.hands = { bottom: [], left: [], top: [], right: [] };
        gameState.botMemory = {
            playedCards: [],
            playedTrumps: [],
            playedAces: [],
            playedTens: [],
            suitCounts: {
                '♠': 8,
                '♥': 8,
                '♦': 8,
                '♣': 8
            },
            opponentDiscards: {},
            weakOpponentSuits: {},
            trumpsVoid: {},
            estimatedTrumps: {
                bottom: 2, left: 2, top: 2, right: 2
            }
        };

        selectDealer();
        createDeck();
        shuffleDeck();
        // Deal 3 cards first, then 2 more = 5 cards total
        dealCards(3);
        dealCards(2);
        updateDisplay();
        
        // Start bidding phase for new round
        startBidding();
    }, 5000); // Increased timeout to allow time to read summary
}

// Show detailed round summary
function showRoundSummary(breakdown) {
    const summaryEl = document.getElementById('round-summary');
    const roundNumberEl = document.getElementById('summary-round-number');
    const contractEl = document.getElementById('summary-contract');
    const team1El = document.getElementById('summary-team1');
    const team2El = document.getElementById('summary-team2');
    const finalEl = document.getElementById('summary-final');
    
    if (!summaryEl) return;
    
    // Round number
    roundNumberEl.textContent = gameState.roundNumber;
    
    // Contract info
    let contractText = '';
    if (gameState.contractType === 'color-trump') {
        contractText = `Trump Color: ${gameState.trump}`;
    } else if (gameState.contractType === 'no-trumps') {
        contractText = 'No Trumps';
    } else if (gameState.contractType === 'all-trumps') {
        contractText = 'All Trumps';
    }
    if (breakdown.contractMultiplier > 1) {
        contractText += ` (${breakdown.contractMultiplier === 2 ? 'Doubled' : 'Redoubled'})`;
    }
    contractEl.innerHTML = `<div class="summary-line">${contractText}</div>`;
    contractEl.innerHTML += `<div class="summary-line">Declaring Team: ${breakdown.declaringTeam === 1 ? 'Team 1' : 'Team 2'}</div>`;
    
    // Team 1 breakdown
    let team1HTML = '';
    team1HTML += `<div class="summary-line">Tricks Won: ${breakdown.team1Tricks}</div>`;
    team1HTML += `<div class="summary-line">Base Points: ${breakdown.team1Base}</div>`;
    if (breakdown.team1Premiums > 0) {
        let premiumText = `Premiums: +${breakdown.team1Premiums}`;
        if (breakdown.contractMultiplier > 1) {
            premiumText += ` × ${breakdown.contractMultiplier} = ${breakdown.team1PremiumsAfterMultiplier}`;
        }
        team1HTML += `<div class="summary-line premium">${premiumText}</div>`;
    }
    if (breakdown.team1Valat > 0) {
        let valatText = `Valat: +${breakdown.team1Valat}`;
        if (breakdown.contractMultiplier > 1) {
            valatText += ` × ${breakdown.contractMultiplier} = ${breakdown.team1ValatAfterMultiplier}`;
        }
        team1HTML += `<div class="summary-line valat">${valatText}</div>`;
    }
    team1HTML += `<div class="summary-line">After Premiums: ${breakdown.team1AfterPremiums}</div>`;
    if (breakdown.isNoTrumps) {
        const base = breakdown.team1AfterPremiums - breakdown.team1ValatAfterMultiplier;
        team1HTML += `<div class="summary-line">No Trumps Doubling: ${base} × 2 = ${base * 2}${breakdown.team1ValatAfterMultiplier > 0 ? ` + ${breakdown.team1ValatAfterMultiplier} (valat)` : ''}</div>`;
    }
    team1HTML += `<div class="summary-line">Final Points: ${breakdown.finalTeam1Points}</div>`;
    team1El.innerHTML = team1HTML;
    
    // Team 2 breakdown
    let team2HTML = '';
    team2HTML += `<div class="summary-line">Tricks Won: ${breakdown.team2Tricks}</div>`;
    team2HTML += `<div class="summary-line">Base Points: ${breakdown.team2Base}</div>`;
    if (breakdown.team2Premiums > 0) {
        let premiumText = `Premiums: +${breakdown.team2Premiums}`;
        if (breakdown.contractMultiplier > 1) {
            premiumText += ` × ${breakdown.contractMultiplier} = ${breakdown.team2PremiumsAfterMultiplier}`;
        }
        team2HTML += `<div class="summary-line premium">${premiumText}</div>`;
    }
    if (breakdown.team2Valat > 0) {
        let valatText = `Valat: +${breakdown.team2Valat}`;
        if (breakdown.contractMultiplier > 1) {
            valatText += ` × ${breakdown.contractMultiplier} = ${breakdown.team2ValatAfterMultiplier}`;
        }
        team2HTML += `<div class="summary-line valat">${valatText}</div>`;
    }
    team2HTML += `<div class="summary-line">After Premiums: ${breakdown.team2AfterPremiums}</div>`;
    if (breakdown.isNoTrumps) {
        const base = breakdown.team2AfterPremiums - breakdown.team2ValatAfterMultiplier;
        team2HTML += `<div class="summary-line">No Trumps Doubling: ${base} × 2 = ${base * 2}${breakdown.team2ValatAfterMultiplier > 0 ? ` + ${breakdown.team2ValatAfterMultiplier} (valat)` : ''}</div>`;
    }
    team2HTML += `<div class="summary-line">Final Points: ${breakdown.finalTeam2Points}</div>`;
    team2El.innerHTML = team2HTML;
    
    // Final scores
    let finalHTML = '';
    const resultText = breakdown.result === 'outside' ? 'Outside' : 
                      breakdown.result === 'inside' ? 'Inside' : 'Hanging';
    finalHTML += `<div class="summary-line result-${breakdown.result}">Result: ${resultText}</div>`;
    
    if (breakdown.result === 'outside') {
        finalHTML += `<div class="summary-line">Team 1: ${breakdown.finalTeam1Points} ÷ 10 = ${breakdown.team1Score} points</div>`;
        finalHTML += `<div class="summary-line">Team 2: ${breakdown.finalTeam2Points} ÷ 10 = ${breakdown.team2Score} points</div>`;
    } else if (breakdown.result === 'inside') {
        const total = breakdown.finalTeam1Points + breakdown.finalTeam2Points;
        const winner = breakdown.declaringTeam === 1 ? 'Team 2' : 'Team 1';
        const score = breakdown.declaringTeam === 1 ? breakdown.team2Score : breakdown.team1Score;
        finalHTML += `<div class="summary-line">${winner} wins: (${breakdown.finalTeam1Points} + ${breakdown.finalTeam2Points}) ÷ 10`;
        if (breakdown.contractMultiplier > 1) {
            finalHTML += ` × ${breakdown.contractMultiplier}`;
        }
        finalHTML += ` = ${score} points</div>`;
    } else {
        const loser = breakdown.declaringTeam === 1 ? 'Team 1' : 'Team 2';
        const winner = breakdown.declaringTeam === 1 ? 'Team 2' : 'Team 1';
        const winnerScore = breakdown.declaringTeam === 1 ? breakdown.team2Score : breakdown.team1Score;
        finalHTML += `<div class="summary-line">${loser}: 0 points (hanging)</div>`;
        finalHTML += `<div class="summary-line">${winner}: ${breakdown.finalTeam1Points + breakdown.finalTeam2Points} ÷ 10 = ${winnerScore} points</div>`;
        finalHTML += `<div class="summary-line hanging">Hanging Points: ${breakdown.hangingPoints}</div>`;
    }
    
    if (breakdown.previousHanging > 0 && breakdown.hangingPoints === 0) {
        const receiver = breakdown.finalDeclaringPoints > breakdown.finalOpponentPoints ? 
                        (breakdown.declaringTeam === 1 ? 'Team 1' : 'Team 2') :
                        (breakdown.declaringTeam === 1 ? 'Team 2' : 'Team 1');
        finalHTML += `<div class="summary-line hanging">Previous Hanging Points (${breakdown.previousHanging}) added to ${receiver}</div>`;
    }
    
    finalHTML += `<div class="summary-line total">Total Scores: Team 1: ${gameState.scores.team1}, Team 2: ${gameState.scores.team2}</div>`;
    finalEl.innerHTML = finalHTML;
    
    // Show the summary
    summaryEl.style.display = 'block';
    
    // Scroll to summary
    setTimeout(() => {
        summaryEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);
}

// End game
function endGame() {
    gameState.gameOver = true;
    const winner = gameState.scores.team1 >= 151 ? 'Your Team' : 'Opponents';
    const message = gameState.scores.team1 >= 151 
        ? '🎉 You Win! 🎉' 
        : '😞 You Lose! 😞';
    
    const victoryMessageEl = document.getElementById('victory-message');
    if (victoryMessageEl) {
        victoryMessageEl.textContent = message;
    }
    const victoryModalEl = document.getElementById('victory-modal');
    if (victoryModalEl) {
        victoryModalEl.classList.add('show');
    }
}

// Update scores display
function updateScores() {
    const team1Score = document.getElementById('team1-score');
    const team2Score = document.getElementById('team2-score');
    
    team1Score.textContent = gameState.scores.team1;
    team2Score.textContent = gameState.scores.team2;
    
    // Update announcement displays
    updateAnnouncementDisplay('team1', 'team1-announcement');
    updateAnnouncementDisplay('team2', 'team2-announcement');
    
    // Add animation class for visual feedback
    team1Score.classList.add('score-update');
    team2Score.classList.add('score-update');
    
    setTimeout(() => {
        team1Score.classList.remove('score-update');
        team2Score.classList.remove('score-update');
    }, 500);
}

// Update announcement display
function updateAnnouncementDisplay(teamKey, elementId) {
    const element = document.getElementById(elementId);
    if (!element) return;
    
    const announcement = gameState.announcements[teamKey];
    
    if (announcement) {
        const name = announcement.type.charAt(0).toUpperCase() + announcement.type.slice(1);
        element.textContent = `${name} (+${announcement.points})`;
        element.style.display = 'block';
    } else {
        element.textContent = '';
        element.style.display = 'none';
    }
}

// Update turn indicator
function updateTurnIndicator() {
    const indicator = document.getElementById('turn-indicator');
    if (!indicator) return;
    
    // Remove active class from all players
    for (let player of PLAYERS) {
        const playerArea = document.getElementById(`player-${player}`);
        if (playerArea) {
            playerArea.classList.remove('active-turn');
        }
    }
    
    if (gameState.gameOver) {
        indicator.textContent = '';
        return;
    }
    
    // Don't show turn indicator during bidding phase
    if (gameState.biddingPhase) {
        indicator.textContent = '';
        return;
    }
    
    if (gameState.trick.length < 4) {
        if (!gameState.currentPlayer) {
            indicator.textContent = '';
            return;
        }
        const playerName = PLAYER_NAMES[gameState.currentPlayer];
        if (!playerName) {
            console.error('Player name not found for currentPlayer:', gameState.currentPlayer);
            indicator.textContent = '';
        } else {
            indicator.textContent = `${playerName}'s turn`;
        }
        
        // Highlight active player
        const activePlayerArea = document.getElementById(`player-${gameState.currentPlayer}`);
        if (activePlayerArea) {
            activePlayerArea.classList.add('active-turn');
        }
    } else {
        indicator.textContent = '';
    }
}

// Update card counts
function updateCardCounts() {
    for (let player of PLAYERS) {
        const countElement = document.getElementById(`cards-${player}`);
        if (countElement) {
            countElement.textContent = gameState.hands[player].length;
        }
    }
}

// Setup event listeners
function setupEventListeners() {
    // Debug checkbox event listener
    const debugCheckbox = document.getElementById('debug-checkbox');
    if (debugCheckbox) {
        debugCheckbox.addEventListener('change', (e) => {
            debugMode = e.target.checked;
            updateDisplay(); // Refresh the display to show/hide cards
        });
    }
    
    const playAgainBtn = document.getElementById('play-again-btn');
    if (playAgainBtn) {
        playAgainBtn.addEventListener('click', () => {
            const victoryModal = document.getElementById('victory-modal');
            if (victoryModal) {
                victoryModal.classList.remove('show');
            }
            resetGame();
            initGame();
        });
    }
}

// Reset game
function resetGame() {
    // Hide round summary
    const summaryEl = document.getElementById('round-summary');
    if (summaryEl) {
        summaryEl.style.display = 'none';
    }
    
    gameState = {
        deck: [],
        hands: {
            bottom: [],
            left: [],
            top: [],
            right: []
        },
        trump: null,
        contractType: null,
        contractSuit: null,
        contractMultiplier: 1,
        dealer: null,
        currentBidder: null,
        biddingHistory: [],
        highestBid: null,
        currentPlayer: null,
        trick: [],
        trickLeader: null,
        scores: {
            team1: 0,
            team2: 0
        },
        roundScore: {
            team1: 0,
            team2: 0
        },
        tricksWon: {
            team1: 0,
            team2: 0
        },
        gameOver: false,
        roundNumber: 1,
        isProcessing: false,
        biddingPhase: true,
        declaringTeam: null,
        premiums: {
            team1: 0,
            team2: 0
        },
        hangingPoints: 0,
        announcements: {
            team1: null,
            team2: null
        }
    };
    
    clearPlayedCards();
    const trickInfo = document.getElementById('trick-info');
    if (trickInfo) {
        trickInfo.textContent = '';
    }
    
    // Hide bidding panel
    const biddingPanel = document.getElementById('bidding-panel');
    if (biddingPanel) {
        biddingPanel.style.display = 'none';
    }
    const victoryModal = document.getElementById('victory-modal');
    if (victoryModal) {
        victoryModal.classList.remove('show');
    }
}

// Initialize on load
window.addEventListener('DOMContentLoaded', () => {
    initGame();
});

