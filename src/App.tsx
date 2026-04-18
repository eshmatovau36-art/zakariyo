import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Users, Zap, Skull, Play } from 'lucide-react';
import { cn } from './lib/utils';

const GRID_SIZE = 100;
const CELL_SIZE = 20;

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
}

interface GameState {
  players: Record<string, Player>;
  food: Point[];
}

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [playerName, setPlayerName] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('update', (state: GameState) => {
      setGameState(state);
    });

    newSocket.on('gameOver', (score: number) => {
      setIsGameOver(true);
      setFinalScore(score);
      setIsJoined(false);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!socket || !isJoined) return;

      let dir = { x: 0, y: 0 };
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          dir = { x: 0, y: -1 };
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          dir = { x: 0, y: 1 };
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          dir = { x: -1, y: 0 };
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          dir = { x: 1, y: 0 };
          break;
        default:
          return;
      }
      socket.emit('direction', dir);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [socket, isJoined]);

  useEffect(() => {
    if (!canvasRef.current || !gameState || !socket) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size to window size
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const me = gameState.players[socket.id || ''];
    const cameraX = me && !me.isDead ? me.segments[0].x * CELL_SIZE - canvas.width / 2 : (GRID_SIZE * CELL_SIZE) / 2 - canvas.width / 2;
    const cameraY = me && !me.isDead ? me.segments[0].y * CELL_SIZE - canvas.height / 2 : (GRID_SIZE * CELL_SIZE) / 2 - canvas.height / 2;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= GRID_SIZE; x++) {
      const px = x * CELL_SIZE - cameraX;
      if (px >= 0 && px <= canvas.width) {
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, canvas.height);
        ctx.stroke();
      }
    }
    for (let y = 0; y <= GRID_SIZE; y++) {
      const py = y * CELL_SIZE - cameraY;
      if (py >= 0 && py <= canvas.height) {
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(canvas.width, py);
        ctx.stroke();
      }
    }

    // Draw food
    gameState.food.forEach(f => {
      const px = f.x * CELL_SIZE - cameraX;
      const py = f.y * CELL_SIZE - cameraY;
      
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px + CELL_SIZE / 2, py + CELL_SIZE / 2, CELL_SIZE / 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw players
    (Object.values(gameState.players) as Player[]).forEach(player => {
      if (player.isDead) return;

      ctx.shadowBlur = 15;
      ctx.shadowColor = player.color;
      ctx.fillStyle = player.color;

      player.segments.forEach((segment, index) => {
        const px = segment.x * CELL_SIZE - cameraX;
        const py = segment.y * CELL_SIZE - cameraY;

        // Simple wrap-around drawing logic for segments that cross the boundary
        // (In a real large field we might need to draw multiple times if near edge)
        
        if (index === 0) {
          // Head
          ctx.fillRect(px + 2, py + 2, CELL_SIZE - 4, CELL_SIZE - 4);
          // Eyes
          ctx.fillStyle = '#000';
          ctx.shadowBlur = 0;
          const eyeSize = 3;
          if (player.direction.x === 1) {
            ctx.fillRect(px + CELL_SIZE - 8, py + 5, eyeSize, eyeSize);
            ctx.fillRect(px + CELL_SIZE - 8, py + CELL_SIZE - 8, eyeSize, eyeSize);
          } else if (player.direction.x === -1) {
            ctx.fillRect(px + 5, py + 5, eyeSize, eyeSize);
            ctx.fillRect(px + 5, py + CELL_SIZE - 8, eyeSize, eyeSize);
          } else if (player.direction.y === 1) {
            ctx.fillRect(px + 5, py + CELL_SIZE - 8, eyeSize, eyeSize);
            ctx.fillRect(px + CELL_SIZE - 8, py + CELL_SIZE - 8, eyeSize, eyeSize);
          } else if (player.direction.y === -1) {
            ctx.fillRect(px + 5, py + 5, eyeSize, eyeSize);
            ctx.fillRect(px + CELL_SIZE - 8, py + 5, eyeSize, eyeSize);
          }
          ctx.fillStyle = player.color;
          ctx.shadowBlur = 15;
        } else {
          // Body
          ctx.globalAlpha = 0.8;
          ctx.fillRect(px + 3, py + 3, CELL_SIZE - 6, CELL_SIZE - 6);
          ctx.globalAlpha = 1.0;
        }
      });

      // Draw name above head
      const head = player.segments[0];
      ctx.font = '12px Space Grotesk';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.shadowBlur = 5;
      ctx.fillText(player.name, head.x * CELL_SIZE - cameraX + CELL_SIZE / 2, head.y * CELL_SIZE - cameraY - 10);
    });

    ctx.shadowBlur = 0;
  }, [gameState, socket]);

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (socket && playerName.trim()) {
      socket.emit('start', playerName);
      setIsJoined(true);
      setIsGameOver(false);
    }
  };

  const leaderboard = gameState 
    ? (Object.values(gameState.players) as Player[])
        .filter(p => !p.isDead)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
    : [];

  const myRank = gameState && socket
    ? (Object.values(gameState.players) as Player[])
        .filter(p => !p.isDead)
        .sort((a, b) => b.score - a.score)
        .findIndex(p => p.id === socket.id) + 1
    : 0;

  return (
    <div ref={containerRef} className="relative w-screen h-screen bg-[#050505] font-sans overflow-hidden">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 cursor-crosshair"
      />

      {/* HUD */}
      {isJoined && gameState && (
        <>
          <div className="absolute top-6 left-6 flex flex-col gap-4">
            <div className="glass-panel px-4 py-2 rounded-xl flex items-center gap-3 border-l-4 border-l-[#00f2ff]">
              <Zap className="w-5 h-5 text-[#00f2ff]" />
              <div>
                <p className="text-[10px] uppercase tracking-widest text-white/50 font-display font-bold">Score</p>
                <p className="text-xl font-display font-bold text-white neon-glow-cyan">
                  {gameState.players[socket?.id || '']?.score || 0}
                </p>
              </div>
            </div>

            {myRank > 0 && (
              <motion.div 
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                className="glass-panel px-4 py-2 rounded-xl flex items-center gap-3 border-l-4 border-l-[#ffea00]"
              >
                <Trophy className="w-5 h-5 text-[#ffea00]" />
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-white/50 font-display font-bold">Rank</p>
                  <p className="text-xl font-display font-bold text-white">
                    #{myRank}
                  </p>
                </div>
              </motion.div>
            )}
          </div>

          <div className="absolute top-6 right-6 flex flex-col gap-4">
            <div className="glass-panel p-4 rounded-xl min-w-[240px]">
              <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#ffea00]" />
                  <h3 className="text-xs uppercase tracking-widest font-display font-bold">Top Pilots</h3>
                </div>
                <Users className="w-4 h-4 text-white/30" />
              </div>
              <div className="flex flex-col gap-1.5">
                {leaderboard.map((player, i) => (
                  <div 
                    key={player.id} 
                    className={cn(
                      "flex items-center justify-between text-sm py-1 px-2 rounded-lg transition-colors",
                      player.id === socket?.id ? "bg-white/10 border border-white/10" : ""
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span className={cn(
                        "font-mono text-[10px] w-5 h-5 flex items-center justify-center rounded-full border",
                        i === 0 ? "border-[#ffea00] text-[#ffea00] bg-[#ffea00]/10" : 
                        i === 1 ? "border-white/50 text-white/50" :
                        i === 2 ? "border-[#ff5e00] text-[#ff5e00]" : "border-white/10 text-white/20"
                      )}>
                        {i + 1}
                      </span>
                      <span style={{ color: player.color }} className="font-medium truncate max-w-[110px]">
                        {player.name}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-white/70">{player.score}</span>
                  </div>
                ))}
                {leaderboard.length === 0 && (
                  <p className="text-xs text-white/30 italic text-center py-4">No active players</p>
                )}
              </div>
            </div>

            <div className="glass-panel px-4 py-2 rounded-xl flex items-center gap-3 self-end">
              <div className="w-2 h-2 rounded-full bg-[#00ff44] animate-pulse" />
              <span className="text-xs font-mono text-white/70 uppercase tracking-widest">
                {Object.keys(gameState.players).length} Active
              </span>
            </div>
          </div>
        </>
      )}

      {/* Overlay Screens */}
      <AnimatePresence>
        {!isJoined && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="glass-panel p-10 rounded-3xl max-w-md w-full mx-4 border-t-4 border-t-[#ff00c8]"
            >
              <div className="text-center mb-8">
                <h1 className="text-5xl font-display font-black mb-2 tracking-tighter italic uppercase">
                  NEON <span className="text-[#ff00c8] neon-glow-pink">SNAKE</span>
                </h1>
                <p className="text-white/50 text-sm tracking-wide">MULTIPLAYER ARENA</p>
              </div>

              {isGameOver && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mb-8 p-4 rounded-2xl bg-[#ff00c8]/10 border border-[#ff00c8]/20 text-center"
                >
                  <Skull className="w-10 h-10 text-[#ff00c8] mx-auto mb-2" />
                  <h2 className="text-xl font-display font-bold text-white mb-1">GAME OVER</h2>
                  <p className="text-white/60 text-sm">You scored {finalScore} points</p>
                </motion.div>
              )}

              <form onSubmit={handleStart} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-[0.2em] font-bold text-white/40 ml-1">
                    Enter Pilot Name
                  </label>
                  <input
                    autoFocus
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="CYBER_STRIKER"
                    maxLength={15}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-4 text-white placeholder:text-white/20 focus:outline-none focus:border-[#ff00c8] focus:ring-1 focus:ring-[#ff00c8] transition-all font-display text-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!playerName.trim()}
                  className={cn(
                    "w-full group relative overflow-hidden rounded-xl py-4 font-display font-black text-lg uppercase tracking-widest transition-all",
                    playerName.trim() 
                      ? "bg-[#ff00c8] text-white hover:shadow-[0_0_30px_rgba(255,0,200,0.5)] active:scale-95" 
                      : "bg-white/5 text-white/20 cursor-not-allowed"
                  )}
                >
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    {isGameOver ? 'Respawn' : 'Enter Arena'}
                    <Play className="w-5 h-5 fill-current" />
                  </span>
                </button>
              </form>

              <div className="mt-8 grid grid-cols-2 gap-4 text-[10px] uppercase tracking-widest font-bold text-white/30">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[#00f2ff]" />
                  WASD to Move
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[#ffea00]" />
                  Collect Orbs
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[#00ff44]" />
                  Don't Hit Walls
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[#ff00c8]" />
                  Avoid Snakes
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Background Ambience */}
      <div className="absolute inset-0 pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-[#7000ff] rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-[#ff00c8] rounded-full blur-[120px]" />
      </div>
    </div>
  );
}
