import http.server
import json
import socketserver
import sys
import threading
import time
from dataclasses import dataclass


WIDTH = 500
HEIGHT = 600
BALL_RADIUS = 15
SLIDER_WIDTH = 100
SLIDER_HEIGHT = 20
BALL_START_X = WIDTH // 2
BALL_START_Y = 80
GRAVITY = 0.25
BALL_SPEED_Y = -6.5
BALL_SPEED_X = 2.5


@dataclass
class GameState:
    ball_x: float
    ball_y: float
    ball_vx: float
    ball_vy: float
    slider_x: float
    score: int
    game_over: bool


def init_state() -> GameState:
    return GameState(
        ball_x=BALL_START_X,
        ball_y=BALL_START_Y,
        ball_vx=BALL_SPEED_X,
        ball_vy=BALL_SPEED_Y,
        slider_x=WIDTH // 2 - SLIDER_WIDTH // 2,
        score=0,
        game_over=False,
    )


def update_state(state: GameState, width=WIDTH, height=HEIGHT, gravity=GRAVITY, dt=1 / 60):
    if state.game_over:
        return state

    # Physics
    state.ball_vy += gravity
    state.ball_x += state.ball_vx
    state.ball_y += state.ball_vy

    # Walls
    if state.ball_x - BALL_RADIUS <= 0 or state.ball_x + BALL_RADIUS >= width:
        state.ball_vx *= -1
        state.ball_x = max(BALL_RADIUS, min(width - BALL_RADIUS, state.ball_x))

    # Slider collision
    slider_y = HEIGHT - 60
    slider_h = SLIDER_HEIGHT
    slider_w = SLIDER_WIDTH
    slider_x = state.slider_x

    if (
        state.ball_y + BALL_RADIUS >= slider_y
        and state.ball_y - BALL_RADIUS <= slider_y + slider_h
        and state.ball_x >= slider_x
        and state.ball_x <= slider_x + slider_w
        and state.ball_vy > 0
    ):
        state.ball_y = slider_y - BALL_RADIUS
        state.ball_vy = -abs(state.ball_vy) * 0.97
        state.ball_vx += (state.ball_x - (slider_x + slider_w / 2)) * 0.004
        state.score += 1

    # Floor
    if state.ball_y - BALL_RADIUS >= height:
        state.game_over = True

    return state


HTML_PAGE = f"""<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Dont Drop</title>
    <style>
      body {{ margin: 0; background: #0a0f1f; color: #fff; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial; }}
      .wrap {{ display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 16px; }}
      canvas {{ background: #0a0f1f; border: 1px solid rgba(255,255,255,0.15); border-radius: 10px; }}
      .row {{ display: flex; gap: 12px; align-items: center; }}
      .pill {{ padding: 6px 10px; border-radius: 999px; background: rgba(255,255,255,0.08); }}
      button {{ cursor: pointer; padding: 8px 12px; border-radius: 10px; border: 0; background: #2b7cff; color: #fff; font-weight: 600; }}
      button:disabled {{ opacity: 0.6; cursor: not-allowed; }}
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="row">
        <div class="pill" id="score">Score: 0</div>
        <div class="pill" id="status">Running</div>
        <button id="restart" disabled>Restart</button>
      </div>
      <canvas id="c" width="{WIDTH}" height="{HEIGHT}"></canvas>
    </div>

    <script>
      const WIDTH = {WIDTH};
      const HEIGHT = {HEIGHT};
      const BALL_RADIUS = {BALL_RADIUS};
      const SLIDER_WIDTH = {SLIDER_WIDTH};
      const SLIDER_HEIGHT = {SLIDER_HEIGHT};
      const SLIDER_Y = HEIGHT - 60;

      const canvas = document.getElementById('c');
      const ctx = canvas.getContext('2d');
      const scoreEl = document.getElementById('score');
      const statusEl = document.getElementById('status');
      const restartBtn = document.getElementById('restart');

      let state = null;

      function clamp(v, a, b) {{ return Math.max(a, Math.min(b, v)); }}

      canvas.addEventListener('mousemove', (e) => {{
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const sliderX = clamp(x - SLIDER_WIDTH/2, 0, WIDTH - SLIDER_WIDTH);
        fetch('/slider', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ slider_x: sliderX }})
        }}).catch(()=>{{}});
      }});

      restartBtn.addEventListener('click', () => {{
        fetch('/restart', {{ method: 'POST' }}).catch(()=>{{}});
      }});

      function draw() {{
        if (!state) return;
        // background
        ctx.fillStyle = '#0a0f1f';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        // ball
        ctx.beginPath();
        ctx.arc(state.ball_x, state.ball_y, BALL_RADIUS, 0, Math.PI*2);
        ctx.fillStyle = '#ff7828';
        ctx.fill();

        // slider
        ctx.fillStyle = '#50c8ff';
        ctx.fillRect(state.slider_x, SLIDER_Y, SLIDER_WIDTH, SLIDER_HEIGHT);

        // score
        scoreEl.textContent = `Score: ${{state.score}}`;

        if (state.game_over) {{
          statusEl.textContent = 'Game Over';
          restartBtn.disabled = false;
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(0, 0, WIDTH, HEIGHT);
          ctx.fillStyle = '#fff';
          ctx.font = '28px system-ui';
          ctx.fillText('Game Over', WIDTH/2 - 80, HEIGHT/2 - 10);
          ctx.font = '16px system-ui';
          ctx.fillText('Click Restart', WIDTH/2 - 70, HEIGHT/2 + 20);
        }} else {{
          statusEl.textContent = 'Running';
          restartBtn.disabled = true;
        }}
      }}

      async function tick() {{
        try {{
          const res = await fetch('/state');
          state = await res.json();
          draw();
        }} catch (e) {{}}
        requestAnimationFrame(tick);
      }}

      tick();
    </script>
  </body>
</html>
"""


def run_web_gui(host: str = "0.0.0.0", port: int = 8000):
    state = init_state()
    lock = threading.Lock()

    def game_loop():
        nonlocal state
        last = time.time()
        while True:
            now = time.time()
            dt = now - last
            last = now
            with lock:
                state = update_state(state, dt=dt)
            time.sleep(1 / 60)

    t = threading.Thread(target=game_loop, daemon=True)
    t.start()

    class Handler(http.server.BaseHTTPRequestHandler):
        def _send(self, code: int, body: bytes, content_type: str = "text/html"):
            self.send_response(code)
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path in ("/", "/index.html"):
                self._send(200, HTML_PAGE.encode("utf-8"), "text/html; charset=utf-8")
                return
            if self.path == "/state":
                with lock:
                    s = state
                    payload = {
                        "ball_x": s.ball_x,
                        "ball_y": s.ball_y,
                        "slider_x": s.slider_x,
                        "score": s.score,
                        "game_over": s.game_over,
                    }
                self._send(200, json.dumps(payload).encode("utf-8"), "application/json")
                return
            self._send(404, b"Not found", "text/plain")

        def do_POST(self):
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length else b"{}"
            try:
                data = json.loads(raw.decode("utf-8")) if raw else {}
            except Exception:
                data = {}

            if self.path == "/slider":
                slider_x = float(data.get("slider_x", 0))
                slider_x = max(0, min(WIDTH - SLIDER_WIDTH, slider_x))
                with lock:
                state.slider_x = slider_x
                self._send(200, b"ok", "text/plain")
                return

            if self.path == "/restart":
                with lock:
                state = init_state()
                self._send(200, b"ok", "text/plain")
                return

            self._send(404, b"Not found", "text/plain")

        def log_message(self, format, *args):
            # keep output quiet
            return

    with socketserver.TCPServer((host, port), Handler) as httpd:
        print(f"Open http://localhost:{port} in your browser")
        httpd.serve_forever()


def main():
    # Browser-based GUI (works in Codespaces / VS Code in browser)
    run_web_gui()


if __name__ == "__main__":
    main()
