import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Target, Trophy, Users, Volume2, VolumeX, Wind } from 'lucide-react';
import { auth, db } from '../firebase';
import { collection, addDoc, onSnapshot, query, orderBy, limit, setDoc, doc, updateDoc, serverTimestamp, increment } from 'firebase/firestore';
import confetti from 'canvas-confetti';

export default function ArcheryArena({ onClose }: { onClose: () => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<any>(null);
  const [scores, setScores] = useState<Array<{ id: string; score: number; name: string; color: string }>>([]);
  const [currentScore, setCurrentScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lastHit, setLastHit] = useState<{ points: number; position: string } | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [wind, setWind] = useState({ x: 0, y: 0 });
  const [gameLoaded, setGameLoaded] = useState(false);
  const [liveAvailable, setLiveAvailable] = useState(true); // true => listeners/writes appear allowed
  const [arrowsLeft, setArrowsLeft] = useState(5); // limit to 5 arrows per player

  const playerColors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

  useEffect(() => {
    let mounted = true;
    let unsubShots: any, unsubScores: any;

    (async () => {
      const Phaser = (await import('phaser')).default;
      if (!mounted || !containerRef.current) return;

      class ArcheryScene extends Phaser.Scene {
        private bow: any;
        private string: any;
        private trajectoryGraphics: any;
        private isPulling = false;
        private startPoint = { x: 0, y: 0 };
        private pullLimit = 220;
        private powerBar: any;
        private powerValue = 0;

        private windForce = { x: 0, y: 0 };
        private pullSound: any;
        private releaseSound: any;
        private hitSound: any;

        constructor() { super('ArcheryScene'); }

        preload() {
          // Add loader error handlers so 403s don't abort execution
          this.load.on('fileloaderror', (file: any) => {
            console.warn('Asset failed to load:', file && file.key ? file.key : file);
          });
          this.load.on('loaderror', (err: any) => {
            console.warn('Loader error', err);
          });

          this.load.audio('pull', 'https://assets.mixkit.co/sfx/preview/mixkit-arrow-stretching-919.mp3');
          this.load.audio('release', 'https://assets.mixkit.co/sfx/preview/mixkit-arrow-release-919.mp3');
          this.load.audio('hit', 'https://assets.mixkit.co/sfx/preview/mixkit-archery-target-hit-1087.mp3');
        }

        create() {
          const { width: W, height: H } = this.scale;
          
          // Environment
          const gradient = this.add.graphics();
          gradient.fillGradientStyle(0x0f172a, 0x0f172a, 0x1e293b, 0x1e293b, 1);
          gradient.fillRect(0, 0, W, H);
          
          this.createParallaxBackground();
          
          // Target Setup
          const targetX = W * 0.85;
          const targetY = H / 2;
          this.matter.add.circle(targetX, targetY, 60, { isStatic: true, isSensor: true, label: 'target' });
          this.drawEnhancedTarget(targetX, targetY);
          
          // UI & Bow
          this.string = this.add.graphics();
          this.trajectoryGraphics = this.add.graphics();
          this.bow = this.add.container(W * 0.1, H / 2);
          this.createBowVisuals();
          this.createPowerBar();

          // Track arrows locally for this scene (limit = 5)
          (this as any).remainingArrows = 5;
          this.events.emit('arrowsChanged', 5);
          this.events.on('resetArrows', () => {
            (this as any).remainingArrows = 5;
            this.events.emit('arrowsChanged', 5);
          });

          this.setupInput();
          this.matter.world.on('collisionstart', this.handleCollision.bind(this));
          
          // Guarded audio initialization — if audio not loaded, use no-op fallbacks
          try {
            if ((this.cache as any).audio && (this.cache as any).audio.exists('pull')) {
              this.pullSound = this.sound.add('pull', { volume: 0.4 });
            } else {
              this.pullSound = { play: () => {} } as any;
            }
          } catch (e) {
            this.pullSound = { play: () => {} } as any;
          }

          try {
            if ((this.cache as any).audio && (this.cache as any).audio.exists('release')) {
              this.releaseSound = this.sound.add('release', { volume: 0.6 });
            } else {
              this.releaseSound = { play: () => {} } as any;
            }
          } catch (e) {
            this.releaseSound = { play: () => {} } as any;
          }

          try {
            if ((this.cache as any).audio && (this.cache as any).audio.exists('hit')) {
              this.hitSound = this.sound.add('hit', { volume: 0.7 });
            } else {
              this.hitSound = { play: () => {} } as any;
            }
          } catch (e) {
            this.hitSound = { play: () => {} } as any;
          }

          this.changeWind();
          this.time.addEvent({ delay: 8000, callback: this.changeWind, callbackScope: this, loop: true });
        }

        createParallaxBackground() {
          const { width: W, height: H } = this.scale;
          const bg = this.add.graphics();
          bg.fillStyle(0x1e293b, 0.2);
          for(let i=0; i<20; i++) {
            bg.fillCircle(Math.random()*W, Math.random()*H, Math.random()*2);
          }
        }

        createBowVisuals() {
          const bowBody = this.add.graphics();
          bowBody.lineStyle(6, 0x92400e, 1);
          bowBody.arc(0, 0, 60, Phaser.Math.DegToRad(-100), Phaser.Math.DegToRad(100), false);
          bowBody.strokePath();
          this.bow.add([bowBody, this.string]);
        }

        createPowerBar() {
          this.powerBar = this.add.graphics().setPosition(40, this.scale.height - 180);
        }

        updatePowerBar() {
          this.powerBar.clear();
          const h = 120;
          this.powerBar.fillStyle(0x1e293b, 0.8).fillRoundedRect(0, 0, 12, h, 6);
          const p = (this.powerValue / this.pullLimit) * h;
          this.powerBar.fillStyle(0x10b981, 1).fillRoundedRect(0, h - p, 12, p, 6);
        }

        setupInput() {
          this.input.on('pointerdown', (p: any) => {
            if (p.x < this.scale.width / 2) {
              this.isPulling = true;
              this.startPoint = { x: p.x, y: p.y };
              if (!isMuted) this.pullSound.play();
            }
          });

          this.input.on('pointermove', (p: any) => {
            if (this.isPulling) {
              this.powerValue = Math.min(Phaser.Math.Distance.Between(this.startPoint.x, this.startPoint.y, p.x, p.y), this.pullLimit);
              this.drawBowState(p);
              this.updatePowerBar();
            }
          });

          this.input.on('pointerup', (p: any) => {
            if (this.isPulling) {
              this.releaseArrow(p);
              if (!isMuted) this.releaseSound.play();
            }
            this.isPulling = false;
            this.string.clear();
            this.trajectoryGraphics.clear();
            this.powerValue = 0;
            this.updatePowerBar();
          });
        }

        drawBowState(p: any) {
          this.string.clear();
          const angle = Phaser.Math.Angle.Between(p.x, p.y, this.startPoint.x, this.startPoint.y);
          this.string.lineStyle(2, 0xffffff, 0.5);
          this.string.moveTo(-40, -45).lineTo(Math.cos(angle + Math.PI) * (this.powerValue/2), Math.sin(angle + Math.PI) * (this.powerValue/2)).lineTo(-40, 45).strokePath();
          this.drawTrajectory(angle, this.powerValue);
        }

        drawTrajectory(angle: number, power: number) {
          this.trajectoryGraphics.clear().lineStyle(2, 0x10b981, 0.4);
          let x = this.bow.x, y = this.bow.y;
          let vx = Math.cos(angle) * power * 0.22, vy = Math.sin(angle) * power * 0.22;
          this.trajectoryGraphics.beginPath().moveTo(x, y);
          for (let i = 0; i < 40; i++) {
            vx += this.windForce.x * 0.08; vy += 0.15; // gravity
            x += vx; y += vy;
            this.trajectoryGraphics.lineTo(x, y);
            if (y > this.scale.height || x > this.scale.width) break;
          }
          this.trajectoryGraphics.strokePath();
        }

        async releaseArrow(p: any, isRemote = false, remoteData?: any) {
          // Enforce local arrow limit (players get 5 arrows)
          if (!isRemote) {
            if (typeof (this as any).remainingArrows === 'undefined') (this as any).remainingArrows = 5;
            if ((this as any).remainingArrows <= 0) {
              const warn = this.add.text(this.bow.x, this.bow.y - 80, 'No arrows left', { fontSize: '18px', color: '#ff6b6b', fontFamily: 'Arial' }).setOrigin(0.5);
              this.tweens.add({ targets: warn, y: warn.y - 30, alpha: 0, duration: 900, onComplete: () => warn.destroy() });
              return;
            }
            (this as any).remainingArrows -= 1;
            this.events.emit('arrowsChanged', (this as any).remainingArrows);
          }

          const angle = isRemote ? remoteData.angle : Phaser.Math.Angle.Between(p.x, p.y, this.startPoint.x, this.startPoint.y);
          const power = isRemote ? remoteData.power : this.powerValue;
          const vx = Math.cos(angle) * power * 0.22;
          const vy = Math.sin(angle) * power * 0.22;
          const playerId = isRemote ? remoteData.playerId : (auth.currentUser?.uid || 'anon');
          const color = remoteData?.color || playerColors[0];

          const arrow = this.matter.add.rectangle(this.bow.x, this.bow.y, 40, 4, { 
            frictionAir: 0.001, label: 'arrow', chamfer: { radius: 2 } 
          });
          
          (arrow as any).owner = playerId;
          (arrow as any).color = color;
          this.matter.body.setVelocity(arrow, { x: vx, y: vy });

          const visual = this.add.graphics();
          const update = () => {
            if (!arrow) return;
            this.matter.body.applyForce(arrow, arrow.position, { x: this.windForce.x * 0.0001, y: this.windForce.y * 0.00005 });
            // Align arrow to velocity
            const velAngle = Math.atan2(arrow.velocity.y, arrow.velocity.x);
            this.matter.body.setAngle(arrow, velAngle);
            
            visual.clear().fillStyle(Phaser.Display.Color.HexStringToColor(color).color, 1)
              .fillRoundedRect(-20, -2, 40, 4, 2)
              .setPosition(arrow.position.x, arrow.position.y)
              .setRotation(arrow.angle);
          };

          this.events.on('update', update);
          if (!isRemote) {
            try {
              // Include numeric fields required by Firestore rules (vx, vy, x, y)
              await addDoc(collection(db, 'archery_shots'), {
                playerId,
                angle,
                power,
                color,
                vx,
                vy,
                x: this.bow.x,
                y: this.bow.y,
                ts: serverTimestamp()
              });
            } catch (err) {
              console.warn('Failed to publish shot (permission or network):', err);
              // mark live as unavailable for UI
              try { setLiveAvailable(false); } catch (e) {}
            }
          }
        }

        handleCollision(event: any) {
          event.pairs.forEach((pair: any) => {
            const arrow = pair.bodyA.label === 'arrow' ? pair.bodyA : pair.bodyB.label === 'arrow' ? pair.bodyB : null;
            if (arrow && (pair.bodyA.label === 'target' || pair.bodyB.label === 'target') && !(arrow as any).hasHit) {
              (arrow as any).hasHit = true;
              this.processHit(arrow);
            }
          });
        }

        async processHit(arrow: any) {
          const targetY = this.scale.height / 2;
          const dist = Math.abs(arrow.position.y - targetY);
          let pts = 10;
          if (dist < 8) pts = 100;
          else if (dist < 20) pts = 50;
          else if (dist < 40) pts = 20;

          if (pts === 100 && !isMuted) {
            confetti({ particleCount: 40, spread: 50, origin: { y: 0.5 } });
            this.cameras.main.shake(200, 0.005);
          }
          
          if (!isMuted) this.hitSound.play();
          
          if (arrow.owner === auth.currentUser?.uid) {
            setCurrentScore(prev => prev + pts);
            if (pts === 100) {
              setStreak(prev => {
                const next = prev + 1;
                if (next >= 3) this.showStreakEffect(next);
                return next;
              });
            } else {
              setStreak(0);
            }
            setLastHit({ points: pts, position: pts === 100 ? 'BULLSEYE' : 'HIT' });
            // Score updates are handled server-side (Cloud Function). Clients publish shot events to `archery_shots` and the server verifies and updates `archery_scores`.
            // This avoids client-side cheating and prevents permission-denied errors when rules restrict direct writes to `archery_scores`.
          }
        }

        showStreakEffect(count: number) {
          const txt = this.add.text(this.scale.width / 2, 100, `${count} HIT STREAK!`, { fontSize: '32px', color: '#fbbf24', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5);
          txt.setScale(0.6);
          this.tweens.add({ targets: txt, scale: 1.2, alpha: 0, y: txt.y - 50, duration: 1400, onComplete: () => txt.destroy() });
        }

        drawEnhancedTarget(x: number, y: number) {
          const colors = [0xffffff, 0x3b82f6, 0xef4444, 0xfacc15];
          [60, 40, 20, 8].forEach((r, i) => {
            this.add.circle(x, y, r, colors[i]).setStrokeStyle(1, 0x000000, 0.2);
          });
        }

        changeWind = () => {
          const newWind = { x: (Math.random() - 0.5) * 0.4, y: (Math.random() - 0.5) * 0.1 };
          this.windForce = newWind;
          setWind(newWind);
        }
      }

      const config = {
        type: Phaser.AUTO,
        parent: containerRef.current,
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight,
        transparent: true,
        physics: { default: 'matter', matter: { gravity: { x: 0, y: 0.8 }, debug: false } },
        scene: ArcheryScene,
      };

      const game = new Phaser.Game(config);
      gameRef.current = game;
      setGameLoaded(true);

      // Wire scene events to React state (arrows left)
      try {
        const archeryScene = (game.scene.keys['ArcheryScene'] as any);
        if (archeryScene && archeryScene.events) {
          archeryScene.events.on('arrowsChanged', (n: number) => setArrowsLeft(n));
          if (typeof archeryScene.remainingArrows !== 'undefined') setArrowsLeft(archeryScene.remainingArrows);
        }
      } catch (e) {}

      // Handle Resize
      const resizeObserver = new ResizeObserver(() => {
        if (containerRef.current && gameRef.current) {
          game.scale.resize(containerRef.current.clientWidth, containerRef.current.clientHeight);
        }
      });
      resizeObserver.observe(containerRef.current);

      unsubShots = onSnapshot(query(collection(db, 'archery_shots'), orderBy('ts', 'desc'), limit(5)), (snap) => {
        // listener working — mark live available
        try { setLiveAvailable(true); } catch (e) {}
        snap.docChanges().forEach(change => {
          if (change.type === 'added' && change.doc.data().playerId !== auth.currentUser?.uid) {
            (game.scene.keys['ArcheryScene'] as any).releaseArrow(null, true, change.doc.data());
          }
        });
      }, (err) => {
        console.warn('archery_shots listener error:', err);
        try { setLiveAvailable(false); } catch (e) {}
      });

      unsubScores = onSnapshot(query(collection(db, 'archery_scores'), orderBy('score', 'desc'), limit(8)), (snap) => {
        try { setLiveAvailable(true); } catch (e) {}
        setScores(snap.docs.map(d => ({ id: d.id, ...d.data() } as any)));
      }, (err) => {
        console.warn('archery_scores listener error:', err);
        try { setLiveAvailable(false); } catch (e) {}
      });

      return () => {
        mounted = false;
        resizeObserver.disconnect();
        game.destroy(true);
        if (unsubShots) unsubShots();
        if (unsubScores) unsubScores();
      };
    })();
  }, [isMuted]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4 md:p-8">
      <motion.div 
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-7xl h-full max-h-[900px] bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/50">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Target className="text-white" size={24} />
            </div>
            <div>
              <h2 className="text-white font-bold text-xl tracking-tight">Archery Arena</h2>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-slate-400 flex items-center gap-1"><Users size={12}/> {scores.length} Active</span>
                <span className="text-amber-400 font-bold uppercase tracking-wider">Score: {currentScore}</span>
                {streak > 0 && (
                  <span className="text-red-400 font-bold ml-3">🔥 {streak} Streak</span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-xs text-slate-300 mr-2">Arrows: <span className="font-bold text-white">{arrowsLeft}</span></div>
            <button onClick={() => {
              try { const sc = gameRef.current?.scene?.keys['ArcheryScene'] as any; sc?.events?.emit('resetArrows'); } catch (e) {}
            }} className="text-xs px-2 py-1 bg-slate-800/40 rounded text-slate-200 hover:bg-slate-800/60">Reload</button>
            <button onClick={() => setIsMuted(!isMuted)} className="p-2.5 text-slate-400 hover:bg-slate-800 rounded-xl transition-colors">
              {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
            <button onClick={onClose} className="p-2.5 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-xl transition-all">
              <X size={20} />
            </button>
          </div>
        </div>

        {!liveAvailable && (
          <div className="absolute top-20 right-8 bg-rose-900/80 text-rose-100 border border-rose-700 px-3 py-2 rounded-md text-xs z-20">
            Live features unavailable — check Firestore rules / auth
          </div>
        )}

        <div className="flex-1 flex overflow-hidden relative">
          {/* Game Canvas - Now spans the majority of the area */}
          <div className="flex-1 relative bg-slate-950/20">
            {!gameLoaded && <div className="absolute inset-0 flex items-center justify-center text-slate-500 animate-pulse">Initializing Arena...</div>}
            <div ref={containerRef} className="w-full h-full touch-none" />
            
            {/* Wind Overlay */}
            <div className="absolute top-6 right-6 pointer-events-none">
              <div className="bg-slate-900/80 backdrop-blur border border-slate-700 p-3 rounded-2xl flex items-center gap-3">
                <Wind size={18} className={wind.x > 0 ? "text-blue-400" : "text-cyan-400"} />
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-bold">Wind Force</div>
                  <div className="text-sm font-mono text-white">{(wind.x * 100).toFixed(0)}% Intensity</div>
                </div>
              </div>
            </div>

            {/* Hit Notification */}
            <AnimatePresence>
              {lastHit && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.8, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="absolute bottom-10 left-1/2 -translate-x-1/2 px-6 py-2 bg-emerald-500 text-white rounded-full font-bold shadow-xl shadow-emerald-500/20"
                >
                  {lastHit.position} +{lastHit.points}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sidebar - Compact and sleek */}
          <div className="w-72 border-l border-slate-800 bg-slate-900/50 p-6 flex flex-col gap-6">
            <div>
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Trophy size={14} className="text-amber-500" /> Leaderboard
              </h3>
              <div className="space-y-2">
                {scores.map((player, i) => (
                  <div key={player.id} className={`flex items-center justify-between p-2.5 rounded-xl ${player.id === auth.currentUser?.uid ? 'bg-emerald-500/10 border border-emerald-500/20' : 'bg-slate-800/30'}`}>
                    <div className="flex items-center gap-3 overflow-hidden">
                      <span className="text-xs font-bold text-slate-500 w-4">{i + 1}</span>
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: player.color }} />
                      <span className="text-sm text-slate-200 truncate">{player.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-white">{player.score}</span>
                      { (player as any).streak > 0 && (
                        <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded">🔥 {(player as any).streak}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-auto p-4 bg-slate-800/40 rounded-2xl border border-slate-700/50">
              <h4 className="text-[10px] font-bold text-blue-400 uppercase mb-2">Pro Tip</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Watch the <span className="text-emerald-400">green line</span>. It accounts for current wind and gravity!
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}