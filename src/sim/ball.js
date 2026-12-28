import { Math } from '../core/mat.js';
import { BALL } from '../config.js';

export class Ball {
  constructor() {
    this.x = 0; this.y = BALL.radius; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.spinY = 0; // efeito lateral (rad/s)
    this.topSpin = 0; // para a frente (+) ou para trás (-)
    this.decel = BALL.rollDecel; // a partida aumenta durante a condução
    this.px = 0; this.py = BALL.radius; this.pz = 0;
  }

  savePrev() { this.px = this.x; this.py = this.y; this.pz = this.z; }

  place(x, z) {
    this.x = x; this.y = BALL.radius; this.z = z;
    this.vx = this.vy = this.vz = 0;
    this.spinY = 0;
    this.savePrev();
  }

  get speed() { return Math.hypot(this.vx, this.vy, this.vz); }

  step(dt) {
    const r = BALL.radius;
    const airborne = this.y > r + 0.005 || this.vy > 0.01;
    const sp = this.speed;

    if (sp > 0.001) {
      const k = BALL.airDrag * sp * dt;
      this.vx -= this.vx * k; this.vy -= this.vy * k; this.vz -= this.vz * k;
      if (this.spinY !== 0) {
        const m = (airborne ? BALL.magnus : BALL.curl) * this.spinY * dt;
        const vx = this.vx, vz = this.vz;
        this.vx += -vz * m;
        this.vz += vx * m;
      }
    }
    if (airborne) this.vy -= BALL.gravity * dt;

    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;

    if (this.y < r) {
      this.y = r;
      if (this.vy < 0) {
        if (-this.vy > BALL.minBounce) {
          const k = Math.max(BALL.bounceFriction, 1 + BALL.graze * this.vy / (Math.hypot(this.vx, this.vz) || 1));
          this.vy = -this.vy * BALL.restitution;
          this.vx *= k; this.vz *= k;
        } else {
          this.vy = 0;
        }
      }
    }

    if (this.y <= r + 0.005 && this.vy === 0) {
      const hs = Math.hypot(this.vx, this.vz);
      if (hs > 0) {
        const n = Math.max(0, hs - this.decel * dt) / hs;
        this.vx *= n; this.vz *= n;
      }
    }
    this.spinY *= Math.exp(-BALL.spinDecay * dt);
  }
}
