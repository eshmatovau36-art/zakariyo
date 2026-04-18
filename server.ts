import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GRID_SIZE = 100;
const TICK_RATE = 100;
const INITIAL_LENGTH = 5;
const FOOD_COUNT = 50;
const BOT_COUNT = 5;

interface Point {
  x: number;
  y: number;
}

interface Player {
  id: string;
  name: string;
  color: string;
  segments: Point[];
  direction: Point;
  score: number;
  isDead: boolean;
  isBot?: boolean;
}

interface GameState {
  players: Record<string, Player>;
  food: Point[];
}

const state: GameState = {
  players: {},
  food: [],
};

// Initialize food
for (let i = 0; i < FOOD_COUNT; i++) {
  state.food.push({
    x: Math.floor(Math.random() * GRID_SIZE),
    y: Math.floor(Math.random() * GRID_SIZE),
  });
}

function createBot(id: string) {
  const colors = ['#00f2ff', '#7000ff', '#ff00c8', '#00ff44', '#ffea00', '#ff5e00'];
  const randomColor = colors[Math.floor(Math.random() * colors.length)];
  const startX = Math.floor(Math.random() * (GRID_SIZE - 20)) + 10;
  const startY = Math.floor(Math.random() * (GRID_SIZE - 20)) + 10;
  
  const segments = [];
  for (let i = 0; i < INITIAL_LENGTH; i++) {
    segments.push({ x: startX - i, y: startY });
  }

  return {
    id,
    name: `BOT_${id.slice(0, 4)}`,
    color: randomColor,
    segments,
    direction: { x: 1, y: 0 },
    score: 0,
    isDead: false,
    isBot: true,
  };
}

// Initialize bots
for (let i = 0; i < BOT_COUNT; i++) {
  const botId = `bot_${i}`;
  state.players[botId] = createBot(botId);
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  io.on('connection', (socket) => {
    console.log('Player connected:', socket.id);

    const colors = ['#00f2ff', '#7000ff', '#ff00c8', '#00ff44', '#ffea00', '#ff5e00'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    state.players[socket.id] = {
      id: socket.id,
      name: `Player ${socket.id.slice(0, 4)}`,
      color: randomColor,
      segments: [],
      direction: { x: 1, y: 0 },
      score: 0,
      isDead: true,
    };

    socket.on('start', (name: string) => {
      const player = state.players[socket.id];
      if (player) {
        player.name = name || player.name;
        player.isDead = false;
        player.score = 0;
        const startX = Math.floor(Math.random() * (GRID_SIZE - 20)) + 10;
        const startY = Math.floor(Math.random() * (GRID_SIZE - 20)) + 10;
        player.segments = [];
        for (let i = 0; i < INITIAL_LENGTH; i++) {
          player.segments.push({ x: startX - i, y: startY });
        }
        player.direction = { x: 1, y: 0 };
      }
    });

    socket.on('direction', (dir: Point) => {
      const player = state.players[socket.id];
      if (player && !player.isDead) {
        if (dir.x !== -player.direction.x || dir.y !== -player.direction.y) {
          player.direction = dir;
        }
      }
    });

    socket.on('disconnect', () => {
      console.log('Player disconnected:', socket.id);
      delete state.players[socket.id];
    });
  });

  // Game Loop
  setInterval(() => {
    const players = Object.values(state.players);
    
    // Bot AI
    players.forEach(player => {
      if (player.isDead || !player.isBot) return;

      const head = player.segments[0];
      
      // Simple AI: Find nearest food
      let nearestFood = state.food[0];
      let minDist = Infinity;
      state.food.forEach(f => {
        const d = Math.abs(f.x - head.x) + Math.abs(f.y - head.y);
        if (d < minDist) {
          minDist = d;
          nearestFood = f;
        }
      });

      // Move towards food
      let nextDir = { ...player.direction };
      if (nearestFood.x > head.x && player.direction.x !== -1) nextDir = { x: 1, y: 0 };
      else if (nearestFood.x < head.x && player.direction.x !== 1) nextDir = { x: -1, y: 0 };
      else if (nearestFood.y > head.y && player.direction.y !== -1) nextDir = { x: 0, y: 1 };
      else if (nearestFood.y < head.y && player.direction.y !== 1) nextDir = { x: 0, y: -1 };

      // Avoid collisions (basic)
      const testHead = {
        x: (head.x + nextDir.x + GRID_SIZE) % GRID_SIZE,
        y: (head.y + nextDir.y + GRID_SIZE) % GRID_SIZE,
      };

      let willCollide = false;
      players.forEach(other => {
        if (other.isDead) return;
        other.segments.forEach(seg => {
          if (seg.x === testHead.x && seg.y === testHead.y) willCollide = true;
        });
      });

      if (willCollide) {
        // Try other directions
        const possibleDirs = [{x:1,y:0}, {x:-1,y:0}, {x:0,y:1}, {x:0,y:-1}];
        for (const d of possibleDirs) {
          if (d.x === -player.direction.x && d.y === -player.direction.y) continue;
          const th = {
            x: (head.x + d.x + GRID_SIZE) % GRID_SIZE,
            y: (head.y + d.y + GRID_SIZE) % GRID_SIZE,
          };
          let wc = false;
          players.forEach(other => {
            if (other.isDead) return;
            other.segments.forEach(seg => {
              if (seg.x === th.x && seg.y === th.y) wc = true;
            });
          });
          if (!wc) {
            nextDir = d;
            break;
          }
        }
      }

      player.direction = nextDir;
    });

    players.forEach(player => {
      if (player.isDead) return;

      const head = player.segments[0];
      const nextHead = {
        x: (head.x + player.direction.x + GRID_SIZE) % GRID_SIZE,
        y: (head.y + player.direction.y + GRID_SIZE) % GRID_SIZE,
      };

      // Collision logic: if head hits ANY segment of ANY snake
      let collision = false;
      players.forEach(other => {
        if (other.isDead) return;
        other.segments.forEach((segment, index) => {
          // If it's self, skip head
          if (other.id === player.id && index === 0) return;
          if (segment.x === nextHead.x && segment.y === nextHead.y) {
            collision = true;
          }
        });
      });

      if (collision) {
        player.isDead = true;
        if (player.isBot) {
          // Respawn bot after delay
          setTimeout(() => {
            if (state.players[player.id]) {
              state.players[player.id] = createBot(player.id);
            }
          }, 2000);
        } else {
          io.to(player.id).emit('gameOver', player.score);
        }
        return;
      }

      // Move
      player.segments.unshift(nextHead);

      // Check food
      const foodIndex = state.food.findIndex(f => f.x === nextHead.x && f.y === nextHead.y);
      if (foodIndex !== -1) {
        player.score += 10;
        state.food[foodIndex] = {
          x: Math.floor(Math.random() * GRID_SIZE),
          y: Math.floor(Math.random() * GRID_SIZE),
        };
      } else {
        player.segments.pop();
      }
    });

    io.emit('update', state);
  }, TICK_RATE);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
