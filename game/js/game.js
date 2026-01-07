// ====================================
// Vampire Survival Browser - Game Logic
// ====================================

// ========== Constants ==========
// ========== Constants ==========
// CANVAS_WIDTH/HEIGHT removed - using canvas.width/height dynamically
const GAME_DURATION = 20 * 60; // 20 minutes in seconds

// Player constants
const PLAYER_SIZE = 64;
const PLAYER_HITBOX_RADIUS = 28;
const PLAYER_SPEED = 200;
const PLAYER_MAX_HP = 100;

// Enemy constants
const ENEMY_SIZE = 48;
const ENEMY_HITBOX_RADIUS = 16;
const ENEMY_HP = 20;
const ENEMY_SPEED_RATIO = 0.8;
const ENEMY_DAMAGE = 10;
const ENEMY_DAMAGE_COOLDOWN = 1.0; // seconds

// Strong Enemy constants
const STRONG_ENEMY_HP = 100;
const STRONG_ENEMY_DAMAGE = 25;
const STRONG_ENEMY_SPEED_RATIO = 0.6;
const STRONG_ENEMY_SIZE = 80;
const STRONG_ENEMY_INTERVAL = 180; // 3 minutes in seconds

// Fast Enemy constants
const FAST_ENEMY_HP = 50;
const FAST_ENEMY_DAMAGE = 20;
const FAST_ENEMY_SPEED_RATIO = 1.5;
const FAST_ENEMY_INTERVAL = 60; // 1 minute in seconds

// Weapon constants (Katana)
const WEAPON_DAMAGE = 10;
const WEAPON_INTERVAL = 0.6;
const WEAPON_RADIUS = 80;
const WEAPON_ANGLE = Math.PI * 2; // 360 degrees (full circle)
const WEAPON_PIERCE = 999; // Hit all enemies in range

// Experience constants
const EXP_ORB_SIZE = 12;
const EXP_ORB_VALUE = 10;
const EXP_PICKUP_RADIUS = 30;

// Spawn constants
const INITIAL_SPAWN_INTERVAL = 2.0;
const MIN_SPAWN_INTERVAL = 0.3;
const SPAWN_INTERVAL_DECREASE = 0.05;

// ========== Game State ==========
let gameState = 'title'; // title, playing, levelup, result
let canvas, ctx;
let lastTime = 0;
let gameTime = 0;
let score = 0;
let killCount = 0;

// Assets
let playerImage = new Image();
let enemyImage = new Image();
let strongEnemyImage = new Image();
let fastEnemyImage = new Image();
let assetsLoaded = 0;
let backgroundImage = new Image();
let bgmPlayer = null;

// Player state
let player = {
    x: 0, // Will be set in init
    y: 0, // Will be set in init
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    speed: PLAYER_SPEED,
    direction: 0, // radians, 0 = right
    level: 1,
    exp: 0,
    expToLevel: 100,
    damageCooldown: 0
};

// Weapon state
let weapon = {
    damage: WEAPON_DAMAGE,
    interval: WEAPON_INTERVAL,
    radius: WEAPON_RADIUS,
    angle: WEAPON_ANGLE,
    pierce: WEAPON_PIERCE,
    count: 1,
    cooldown: 0,
    attackEffects: []
};

// Game objects
let enemies = [];
let expOrbs = [];

// Input state
let keys = {
    up: false,
    down: false,
    left: false,
    right: false
};

// Spawn state
let spawnTimer = 0;
let spawnInterval = INITIAL_SPAWN_INTERVAL;
let nextStrongSpawnTime = STRONG_ENEMY_INTERVAL;
let nextFastSpawnTime = FAST_ENEMY_INTERVAL;

// Camera state (follows player)
let camera = {
    x: 0,
    y: 0
};

// Background tile size (will be set after image loads)
let bgTileWidth = 512;
let bgTileHeight = 384;

// Level up options
const LEVELUP_OPTIONS = [
    { id: 'attack', name: '攻撃力UP', desc: '攻撃力 +50%', apply: () => { weapon.damage *= 1.5; } },
    { id: 'speed', name: '攻撃速度UP', desc: '攻撃間隔 -25%', apply: () => { weapon.interval *= 0.75; } },
    { id: 'range', name: '攻撃範囲UP', desc: '攻撃範囲 +25%', apply: () => { weapon.radius *= 1.25; } },
    { id: 'heal', name: 'HP回復', desc: '最大HPの30%回復', apply: () => { player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.3); } },
    { id: 'maxhp', name: '最大HP増加', desc: '最大HP +20', apply: () => { player.maxHp += 20; player.hp += 20; } }
];

// ========== Initialization ==========
function init() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');

    // Set initial size
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Initialize player position to center
    player.x = canvas.width / 2;
    player.y = canvas.height / 2;

    // Load assets
    playerImage.onload = onAssetLoad;
    enemyImage.onload = onAssetLoad;
    strongEnemyImage.onload = onAssetLoad;
    fastEnemyImage.onload = onAssetLoad;
    backgroundImage.onload = onAssetLoad;
    playerImage.src = 'assets/player.png';
    enemyImage.src = 'assets/enemy.png';
    strongEnemyImage.src = 'assets/enemy_boss.png';
    fastEnemyImage.src = 'assets/enemy_fast.png';
    backgroundImage.src = 'assets/background.png';

    // Setup event listeners
    setupEventListeners();
}

function onAssetLoad() {
    assetsLoaded++;
    if (assetsLoaded >= 5) {
        console.log('All assets loaded');
        // Set background tile size from actual image
        if (backgroundImage.naturalWidth > 0) {
            bgTileWidth = backgroundImage.naturalWidth;
            bgTileHeight = backgroundImage.naturalHeight;
        }
    }
}

function setupEventListeners() {
    // Keyboard input
    document.addEventListener('keydown', (e) => {
        handleKeyInput(e.code, true);
    });
    document.addEventListener('keyup', (e) => {
        handleKeyInput(e.code, false);
    });

    // Button clicks
    document.getElementById('start-btn').addEventListener('click', startGame);
    document.getElementById('retry-btn').addEventListener('click', startGame);
    document.getElementById('title-btn').addEventListener('click', showTitleScreen);

    // Mobile D-Pad controls
    setupDPadControls();
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    // Update camera immediately if game is running to prevent glitches
    if (gameState === 'playing') {
        camera.x = player.x - canvas.width / 2;
        camera.y = player.y - canvas.height / 2;
    }
}

function setupDPadControls() {
    const dpadButtons = {
        'dpad-up': 'up',
        'dpad-down': 'down',
        'dpad-left': 'left',
        'dpad-right': 'right'
    };

    Object.entries(dpadButtons).forEach(([buttonId, direction]) => {
        const button = document.getElementById(buttonId);
        if (!button) return;

        // Touch events
        button.addEventListener('touchstart', (e) => {
            e.preventDefault();
            keys[direction] = true;
            button.classList.add('pressed');
        }, { passive: false });

        button.addEventListener('touchend', (e) => {
            e.preventDefault();
            keys[direction] = false;
            button.classList.remove('pressed');
        }, { passive: false });

        button.addEventListener('touchcancel', (e) => {
            e.preventDefault();
            keys[direction] = false;
            button.classList.remove('pressed');
        }, { passive: false });

        // Mouse events (for testing on desktop)
        button.addEventListener('mousedown', (e) => {
            e.preventDefault();
            keys[direction] = true;
            button.classList.add('pressed');
        });

        button.addEventListener('mouseup', (e) => {
            e.preventDefault();
            keys[direction] = false;
            button.classList.remove('pressed');
        });

        button.addEventListener('mouseleave', (e) => {
            keys[direction] = false;
            button.classList.remove('pressed');
        });
    });

    // Prevent context menu on long press
    document.getElementById('dpad')?.addEventListener('contextmenu', (e) => {
        e.preventDefault();
    });
}

function handleKeyInput(code, pressed) {
    switch (code) {
        case 'KeyW':
        case 'ArrowUp':
            keys.up = pressed;
            break;
        case 'KeyS':
        case 'ArrowDown':
            keys.down = pressed;
            break;
        case 'KeyA':
        case 'ArrowLeft':
            keys.left = pressed;
            break;
        case 'KeyD':
        case 'ArrowRight':
            keys.right = pressed;
            break;
    }
}

// ========== Screen Management ==========
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    document.getElementById(screenId).classList.remove('hidden');
}

function showTitleScreen() {
    gameState = 'title';
    showScreen('title-screen');
}

function showLevelUpScreen() {
    gameState = 'levelup';
    showScreen('levelup-screen');
    generateLevelUpOptions();
}

function showResultScreen(victory) {
    gameState = 'result';
    showScreen('result-screen');

    // Stop BGM
    stopBGM();

    const title = document.getElementById('result-title');
    title.textContent = victory ? 'クリア！' : 'ゲームオーバー';
    title.className = victory ? 'victory' : 'defeat';

    document.getElementById('result-time').textContent = formatTime(gameTime);
    document.getElementById('result-kills').textContent = killCount;
    document.getElementById('result-score').textContent = score;
}

function generateLevelUpOptions() {
    const container = document.getElementById('levelup-options');
    container.innerHTML = '';

    // Shuffle and pick 3 options
    const shuffled = [...LEVELUP_OPTIONS].sort(() => Math.random() - 0.5);
    const options = shuffled.slice(0, 3);

    options.forEach(opt => {
        const div = document.createElement('div');
        div.className = 'levelup-option';
        div.innerHTML = `<h3>${opt.name}</h3><p>${opt.desc}</p>`;
        div.addEventListener('click', () => selectLevelUpOption(opt));
        container.appendChild(div);
    });
}

function selectLevelUpOption(option) {
    option.apply();
    gameState = 'playing';
    showScreen('game-screen');
}

// ========== Game Control ==========
function startGame() {
    // Reset game state
    gameState = 'playing';
    gameTime = 0;
    score = 0;
    killCount = 0;

    // Reset player
    player.x = canvas.width / 2;
    player.y = canvas.height / 2;
    player.hp = PLAYER_MAX_HP;
    player.maxHp = PLAYER_MAX_HP;
    player.speed = PLAYER_SPEED;
    player.direction = 0;
    player.level = 1;
    player.exp = 0;
    player.expToLevel = 100;
    player.damageCooldown = 0;

    // Reset weapon
    weapon.damage = WEAPON_DAMAGE;
    weapon.interval = WEAPON_INTERVAL;
    weapon.radius = WEAPON_RADIUS;
    weapon.angle = WEAPON_ANGLE;
    weapon.pierce = WEAPON_PIERCE;
    weapon.count = 1;
    weapon.cooldown = 0;
    weapon.attackEffects = [];

    // Reset spawn
    spawnTimer = 0;
    spawnInterval = INITIAL_SPAWN_INTERVAL;

    // Clear enemies and orbs
    enemies = [];
    expOrbs = [];

    // Show game screen
    showScreen('game-screen');

    // Start BGM
    startBGM();

    // Start game loop
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

function startBGM() {
    // Stop existing BGM if any
    stopBGM();

    // Create Audio element with local BGM
    bgmPlayer = new Audio('assets/bgm.mp3');
    bgmPlayer.loop = true;
    bgmPlayer.volume = 0.5;
    bgmPlayer.play().catch(e => console.log('BGM autoplay blocked:', e));
}

function stopBGM() {
    if (bgmPlayer) {
        bgmPlayer.pause();
        bgmPlayer = null;
    }
}

// ========== Game Loop ==========
function gameLoop(currentTime) {
    if (gameState !== 'playing') {
        if (gameState === 'levelup') {
            requestAnimationFrame(gameLoop);
        }
        return;
    }

    const deltaTime = (currentTime - lastTime) / 1000;
    lastTime = currentTime;

    update(deltaTime);
    render();

    requestAnimationFrame(gameLoop);
}

// ========== Update Logic ==========
function update(dt) {
    gameTime += dt;

    // Check win condition
    if (gameTime >= GAME_DURATION) {
        calculateScore();
        showResultScreen(true);
        return;
    }

    // Update player
    updatePlayer(dt);

    // Update weapon
    updateWeapon(dt);

    // Update enemies
    updateEnemies(dt);

    // Update exp orbs
    updateExpOrbs(dt);

    // Spawn enemies
    updateSpawning(dt);

    // Check collisions
    checkCollisions(dt);

    // Update UI
    updateHUD();

    // Check lose condition
    if (player.hp <= 0) {
        calculateScore();
        showResultScreen(false);
    }
}

function updatePlayer(dt) {
    // Handle movement
    let dx = 0, dy = 0;
    if (keys.up) dy -= 1;
    if (keys.down) dy += 1;
    if (keys.left) dx -= 1;
    if (keys.right) dx += 1;

    // Normalize diagonal movement
    if (dx !== 0 || dy !== 0) {
        const len = Math.sqrt(dx * dx + dy * dy);
        dx /= len;
        dy /= len;

        // Update direction
        player.direction = Math.atan2(dy, dx);

        // Move player in world coordinates (no bounds - infinite world)
        player.x += dx * player.speed * dt;
        player.y += dy * player.speed * dt;
    }

    // Update camera to follow player (center player on screen)
    camera.x = player.x - canvas.width / 2;
    camera.y = player.y - canvas.height / 2;

    // Update damage cooldown
    if (player.damageCooldown > 0) {
        player.damageCooldown -= dt;
    }
}

function updateWeapon(dt) {
    // Update attack cooldown
    weapon.cooldown -= dt;

    if (weapon.cooldown <= 0) {
        performAttack();
        weapon.cooldown = weapon.interval;
    }

    // Update attack effects
    weapon.attackEffects = weapon.attackEffects.filter(effect => {
        effect.time -= dt;
        return effect.time > 0;
    });
}

function performAttack() {
    // Create attack effect for visual
    weapon.attackEffects.push({
        x: player.x,
        y: player.y,
        direction: player.direction,
        radius: weapon.radius,
        angle: weapon.angle,
        time: 0.2
    });

    // Find enemies in attack range
    let hitCount = 0;
    enemies.forEach(enemy => {
        if (hitCount >= weapon.pierce * weapon.count) return;

        // Check if enemy is in attack range
        const dx = enemy.x - player.x;
        const dy = enemy.y - player.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance <= weapon.radius) {
            // Check angle
            const enemyAngle = Math.atan2(dy, dx);
            let angleDiff = enemyAngle - player.direction;

            // Normalize angle difference
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

            if (Math.abs(angleDiff) <= weapon.angle / 2) {
                // Hit enemy
                enemy.hp -= weapon.damage;
                hitCount++;

                // Create hit effect
                enemy.hitFlash = 0.1;
            }
        }
    });
}

function updateEnemies(dt) {
    enemies.forEach(enemy => {
        // Move towards player
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > 0) {
            enemy.x += (dx / distance) * enemy.speed * dt;
            enemy.y += (dy / distance) * enemy.speed * dt;
        }

        // Update hit flash
        if (enemy.hitFlash > 0) {
            enemy.hitFlash -= dt;
        }
    });

    // Remove dead enemies
    enemies = enemies.filter(enemy => {
        if (enemy.hp <= 0) {
            // Spawn exp orb
            expOrbs.push({
                x: enemy.x,
                y: enemy.y,
                value: EXP_ORB_VALUE
            });
            killCount++;
            return false;
        }
        return true;
    });
}

function updateExpOrbs(dt) {
    expOrbs.forEach(orb => {
        // Move towards player if close
        const dx = player.x - orb.x;
        const dy = player.y - orb.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < 100) {
            const speed = 300 * (1 - distance / 100);
            orb.x += (dx / distance) * speed * dt;
            orb.y += (dy / distance) * speed * dt;
        }
    });
}

function updateSpawning(dt) {
    spawnTimer -= dt;

    if (spawnTimer <= 0) {
        spawnEnemy();
        spawnTimer = spawnInterval;

        // Decrease spawn interval over time
        spawnInterval = Math.max(MIN_SPAWN_INTERVAL, spawnInterval - SPAWN_INTERVAL_DECREASE);
    }

    // Check for strong enemy spawn
    if (gameTime >= nextStrongSpawnTime) {
        for (let i = 0; i < 3; i++) {
            spawnEnemy('strong');
        }
        nextStrongSpawnTime += STRONG_ENEMY_INTERVAL;
    }

    // Check for fast enemy spawn
    if (gameTime >= nextFastSpawnTime) {
        for (let i = 0; i < 5; i++) {
            spawnEnemy('fast');
        }
        nextFastSpawnTime += FAST_ENEMY_INTERVAL;
    }
}

function spawnEnemy(type = 'normal') {
    // Spawn from random edge of the visible area (camera view)
    const edge = Math.floor(Math.random() * 4);
    let x, y;
    const spawnMargin = 100; // Spawn slightly outside visible area

    switch (edge) {
        case 0: // Top
            x = camera.x + Math.random() * canvas.width;
            y = camera.y - spawnMargin;
            break;
        case 1: // Right
            x = camera.x + canvas.width + spawnMargin;
            y = camera.y + Math.random() * canvas.height;
            break;
        case 2: // Bottom
            x = camera.x + Math.random() * canvas.width;
            y = camera.y + canvas.height + spawnMargin;
            break;
        case 3: // Left
            x = camera.x - spawnMargin;
            y = camera.y + Math.random() * canvas.height;
            break;
    }

    const isStrong = type === 'strong';
    const isFast = type === 'fast';

    enemies.push({
        x: x,
        y: y,
        hp: isStrong ? STRONG_ENEMY_HP : isFast ? FAST_ENEMY_HP : ENEMY_HP,
        maxHp: isStrong ? STRONG_ENEMY_HP : isFast ? FAST_ENEMY_HP : ENEMY_HP,
        damage: isStrong ? STRONG_ENEMY_DAMAGE : isFast ? FAST_ENEMY_DAMAGE : ENEMY_DAMAGE,
        speed: PLAYER_SPEED * (isStrong ? STRONG_ENEMY_SPEED_RATIO : isFast ? FAST_ENEMY_SPEED_RATIO : ENEMY_SPEED_RATIO),
        size: isStrong ? STRONG_ENEMY_SIZE : ENEMY_SIZE,
        img: isStrong ? strongEnemyImage : isFast ? fastEnemyImage : enemyImage,
        type: type,
        hitFlash: 0
    });
}

function checkCollisions(dt) {
    // Player-Enemy collisions
    if (player.damageCooldown <= 0) {
        enemies.forEach(enemy => {
            const dx = player.x - enemy.x;
            const dy = player.y - enemy.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < PLAYER_HITBOX_RADIUS + ENEMY_HITBOX_RADIUS) {
                player.hp -= enemy.damage;
                player.damageCooldown = ENEMY_DAMAGE_COOLDOWN;
            }
        });
    }

    // Player-ExpOrb collisions
    expOrbs = expOrbs.filter(orb => {
        const dx = player.x - orb.x;
        const dy = player.y - orb.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < EXP_PICKUP_RADIUS) {
            player.exp += orb.value;
            // Heal 3 HP on pickup
            player.hp = Math.min(player.maxHp, player.hp + 3);
            checkLevelUp();
            return false;
        }
        return true;
    });
}

function checkLevelUp() {
    if (player.exp >= player.expToLevel) {
        player.exp -= player.expToLevel;
        player.level++;
        player.expToLevel = Math.floor(player.expToLevel * 1.5);
        showLevelUpScreen();
    }
}

function calculateScore() {
    score = Math.floor(gameTime) + killCount * 10;
}

function updateHUD() {
    // HP bar
    const hpPercent = (player.hp / player.maxHp) * 100;
    const hpBar = document.getElementById('hp-bar');
    hpBar.style.width = `${hpPercent}%`;
    hpBar.className = hpPercent <= 25 ? 'danger' : hpPercent <= 50 ? 'warning' : '';
    document.getElementById('hp-text').textContent = `HP: ${Math.ceil(player.hp)}/${player.maxHp}`;

    // Timer
    const remainingTime = GAME_DURATION - gameTime;
    document.getElementById('timer').textContent = `TIME: ${formatTime(remainingTime)}`;

    // Score
    document.getElementById('score').textContent = `SCORE: ${Math.floor(gameTime) + killCount * 10}`;

    // Level
    document.getElementById('level').textContent = `LV: ${player.level}`;

    // Exp bar
    const expPercent = (player.exp / player.expToLevel) * 100;
    document.getElementById('exp-bar').style.width = `${expPercent}%`;
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// ========== Render Logic ==========
function render() {
    // Clear canvas
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw background effects
    drawBackground();

    // Draw exp orbs
    drawExpOrbs();

    // Draw enemies
    drawEnemies();

    // Draw attack effects
    drawAttackEffects();

    // Draw player
    drawPlayer();
}

function drawBackground() {
    // Draw tiled background
    if (backgroundImage.complete && backgroundImage.naturalWidth > 0) {
        // Calculate which tiles are visible
        const startTileX = Math.floor(camera.x / bgTileWidth);
        const startTileY = Math.floor(camera.y / bgTileHeight);
        const endTileX = Math.ceil((camera.x + canvas.width) / bgTileWidth);
        const endTileY = Math.ceil((camera.y + canvas.height) / bgTileHeight);

        // Draw visible tiles
        for (let ty = startTileY; ty <= endTileY; ty++) {
            for (let tx = startTileX; tx <= endTileX; tx++) {
                const screenX = tx * bgTileWidth - camera.x;
                const screenY = ty * bgTileHeight - camera.y;
                ctx.drawImage(backgroundImage, screenX, screenY, bgTileWidth, bgTileHeight);
            }
        }

        // Dark overlay for better visibility
        ctx.fillStyle = 'rgba(10, 10, 18, 0.5)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Ambient glow around player (now at screen center)
    const playerScreenX = player.x - camera.x;
    const playerScreenY = player.y - camera.y;
    const gradient = ctx.createRadialGradient(
        playerScreenX, playerScreenY, 0,
        playerScreenX, playerScreenY, 200
    );
    gradient.addColorStop(0, 'rgba(139, 92, 246, 0.15)');
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawPlayer() {
    // Convert world position to screen position
    const screenX = player.x - camera.x;
    const screenY = player.y - camera.y;

    ctx.save();
    ctx.translate(screenX, screenY);

    // Damage flash effect
    if (player.damageCooldown > 0 && Math.floor(player.damageCooldown * 10) % 2 === 0) {
        ctx.globalAlpha = 0.5;
    }

    // Draw player image
    ctx.drawImage(
        playerImage,
        -PLAYER_SIZE / 2,
        -PLAYER_SIZE / 2,
        PLAYER_SIZE,
        PLAYER_SIZE
    );

    ctx.restore();
}

function drawEnemies() {
    enemies.forEach(enemy => {
        // Convert world position to screen position
        const screenX = enemy.x - camera.x;
        const screenY = enemy.y - camera.y;

        // Skip drawing if off-screen
        const size = enemy.size || ENEMY_SIZE;
        if (screenX < -size || screenX > canvas.width + size ||
            screenY < -size || screenY > canvas.height + size) {
            return;
        }

        ctx.save();
        ctx.translate(screenX, screenY);

        // Hit flash effect
        if (enemy.hitFlash > 0) {
            ctx.filter = 'brightness(2)';
        }

        // Draw enemy image
        ctx.drawImage(
            enemy.img || enemyImage,
            -size / 2,
            -size / 2,
            size,
            size
        );

        ctx.restore();

        // Draw HP bar
        const hpPercent = enemy.hp / enemy.maxHp;
        const barWidth = size * 0.8;
        const barHeight = 4;
        const barX = screenX - barWidth / 2;
        const barY = screenY - size / 2 - 8;

        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(barX, barY, barWidth, barHeight);
        ctx.fillStyle = hpPercent > 0.5 ? '#22c55e' : hpPercent > 0.25 ? '#eab308' : '#ef4444';
        ctx.fillRect(barX, barY, barWidth * hpPercent, barHeight);
    });
}

function drawAttackEffects() {
    weapon.attackEffects.forEach(effect => {
        // Convert world position to screen position
        const screenX = effect.x - camera.x;
        const screenY = effect.y - camera.y;

        ctx.save();
        ctx.translate(screenX, screenY);
        ctx.rotate(effect.direction);

        // Draw arc
        const alpha = effect.time / 0.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, effect.radius, -effect.angle / 2, effect.angle / 2);
        ctx.closePath();

        // Gradient fill
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, effect.radius);
        gradient.addColorStop(0, `rgba(245, 158, 11, ${0.6 * alpha})`);
        gradient.addColorStop(0.7, `rgba(220, 38, 38, ${0.4 * alpha})`);
        gradient.addColorStop(1, `rgba(220, 38, 38, 0)`);
        ctx.fillStyle = gradient;
        ctx.fill();

        // Edge glow
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * alpha})`;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    });
}

function drawExpOrbs() {
    expOrbs.forEach(orb => {
        // Convert world position to screen position
        const screenX = orb.x - camera.x;
        const screenY = orb.y - camera.y;

        // Skip drawing if off-screen
        if (screenX < -EXP_ORB_SIZE * 2 || screenX > canvas.width + EXP_ORB_SIZE * 2 ||
            screenY < -EXP_ORB_SIZE * 2 || screenY > canvas.height + EXP_ORB_SIZE * 2) {
            return;
        }

        // Glow effect
        const gradient = ctx.createRadialGradient(
            screenX, screenY, 0,
            screenX, screenY, EXP_ORB_SIZE * 2
        );
        gradient.addColorStop(0, 'rgba(59, 130, 246, 0.8)');
        gradient.addColorStop(0.5, 'rgba(59, 130, 246, 0.3)');
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.fillRect(
            screenX - EXP_ORB_SIZE * 2,
            screenY - EXP_ORB_SIZE * 2,
            EXP_ORB_SIZE * 4,
            EXP_ORB_SIZE * 4
        );

        // Core
        ctx.beginPath();
        ctx.arc(screenX, screenY, EXP_ORB_SIZE / 2, 0, Math.PI * 2);
        ctx.fillStyle = '#60a5fa';
        ctx.fill();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2;
        ctx.stroke();
    });
}

// ========== Start ==========
window.addEventListener('load', init);
