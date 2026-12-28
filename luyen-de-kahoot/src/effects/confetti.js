(function (QP) {
  'use strict';

  QP.Confetti = {
    particles: [],
    running: false,
    launch(count = 95) {
      const canvas = document.getElementById('confetti-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const colors = ['#FF7EB3', '#F43F85', '#FFA8C5', '#7DD3FC', '#6EE7B7', '#FDE047', '#C4B5FD', '#FDBA74'];

      this.particles = Array.from({ length: count }, (_, i) => ({
        x: canvas.width * (0.15 + Math.random() * 0.7),
        y: -15 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 7,
        vy: 2.8 + Math.random() * 4.5,
        size: 6 + Math.random() * 7,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.22,
        shape: i % 3
      }));

      if (!this.running) {
        this.running = true;
        const step = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          this.particles = this.particles.filter(p => p.y < canvas.height + 40);
          for (const p of this.particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.09;
            p.rot += p.vrot;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            if (p.shape === 0) {
              ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
            } else if (p.shape === 1) {
              ctx.beginPath();
              ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.moveTo(0, -p.size / 2);
              ctx.lineTo(p.size / 2, p.size / 2);
              ctx.lineTo(-p.size / 2, p.size / 2);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }
          if (this.particles.length > 0) requestAnimationFrame(step);
          else {
            this.running = false;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
        };
        requestAnimationFrame(step);
      }
    }
  };
})((window.QuizPop = window.QuizPop || {}));
