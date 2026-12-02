/* ============================================================
   DROOG.SIGNAL — console.js (v3)
   Хакерская командная консоль прямо в 3D-сцене.
   Открывается клавишей ` (или ё) / плавающей кнопкой «>_».
   Команды передаются через onCommand(input) -> строка ответа.
   ============================================================ */

const STYLE = `
.scon{position:fixed;inset:0;z-index:900;display:none;align-items:center;justify-content:center;
  background:radial-gradient(ellipse at 50% 40%, rgba(3,4,12,.55), rgba(1,2,6,.92));
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);}
.scon.is-open{display:flex;}
.scon__box{width:min(860px,94vw);max-height:86vh;display:flex;flex-direction:column;
  border:1px solid rgba(0,229,255,.35);border-radius:14px;overflow:hidden;
  background:linear-gradient(180deg,rgba(6,10,18,.96),rgba(3,5,10,.98));
  box-shadow:0 0 60px rgba(0,229,255,.18), inset 0 0 40px rgba(0,0,0,.6);
  font-family:'JetBrains Mono',ui-monospace,monospace;}
.scon__head{display:flex;align-items:center;gap:8px;padding:10px 14px;
  border-bottom:1px solid rgba(0,229,255,.22);
  background:linear-gradient(90deg,rgba(0,229,255,.12),rgba(0,255,157,.06));
  color:#9ff;font-size:12px;letter-spacing:.12em;text-transform:uppercase;}
.scon__dot{width:9px;height:9px;border-radius:50%;background:#00ff9d;box-shadow:0 0 10px #00ff9d;animation:sconPulse 1.4s infinite;}
.scon__title{flex:1;}
.scon__close{border:1px solid rgba(0,229,255,.4);background:transparent;color:#9ff;cursor:pointer;
  font-family:inherit;font-size:11px;padding:2px 8px;border-radius:6px;letter-spacing:.08em;}
.scon__close:hover{background:rgba(0,229,255,.15);}
.scon__out{flex:1;overflow-y:auto;padding:14px 16px;font-size:13px;line-height:1.55;color:#b7ffe6;
  text-shadow:0 0 6px rgba(0,255,157,.25);min-height:40vh;max-height:56vh;}
.scon__out::-webkit-scrollbar{width:8px;}
.scon__out::-webkit-scrollbar-thumb{background:rgba(0,229,255,.3);border-radius:4px;}
.scon__line{margin:0 0 2px;white-space:pre-wrap;word-break:break-word;}
.scon__line--dim{color:#4f7a6b;}
.scon__line--ok{color:#39ff88;}
.scon__line--err{color:#ff5f7a;text-shadow:0 0 8px rgba(255,46,196,.4);}
.scon__line--info{color:#7fdfff;}
.scon__line--gold{color:#ffd27a;}
.scon__line--pink{color:#ff2ec4;}
.scon__in{display:flex;align-items:center;gap:8px;padding:10px 14px;
  border-top:1px solid rgba(0,229,255,.22);background:rgba(0,0,0,.35);}
.scon__ps{color:#00ff9d;font-weight:700;text-shadow:0 0 8px #00ff9d;}
.scon__input{flex:1;background:transparent;border:0;outline:none;color:#d9fff0;
  font-family:inherit;font-size:13px;caret-color:#00ff9d;}
.scon__fab{position:fixed;right:18px;bottom:18px;z-index:860;width:46px;height:46px;border-radius:12px;
  border:1px solid rgba(0,229,255,.4);background:rgba(5,8,16,.7);backdrop-filter:blur(8px);
  color:#00ff9d;font-family:'JetBrains Mono',monospace;font-size:15px;font-weight:700;cursor:pointer;
  box-shadow:0 0 20px rgba(0,229,255,.25);transition:transform .15s,box-shadow .15s;}
.scon__fab:hover{transform:translateY(-2px);box-shadow:0 0 30px rgba(0,255,157,.45);}
@keyframes sconPulse{0%,100%{opacity:1}50%{opacity:.3}}
`;

const BANNER = [
  ['dim', ' '],
  ['ok', '   ██████╗ ██████╗  ██████╗  ██████╗  ██████╗ '],
  ['ok', '   ██╔══██╗██╔══██╗██╔═══██╗██╔═══██╗██╔════╝ '],
  ['ok', '   ██║  ██║██████╔╝██║   ██║██║   ██║██║  ███╗'],
  ['ok', '   ██║  ██║██╔══██╗██║   ██║██║   ██║██║   ██║'],
  ['ok', '   ██████╔╝██║  ██║╚██████╔╝╚██████╔╝╚██████╔╝'],
  ['ok', '   ╚═════╝ ╚═╝  ╚═╝ ╚═════╝  ╚═════╝  ╚═════╝ '],
  ['pink', '   ███████╗██╗ ██████╗ ███╗   ██╗ █████╗ ██╗     '],
  ['pink', '   ██╔════╝██║██╔════╝ ████╗  ██║██╔══██╗██║     '],
  ['pink', '   ███████╗██║██║  ███╗██╔██╗ ██║███████║██║     '],
  ['pink', '   ╚════██║██║██║   ██║██║╚██╗██║██╔══██║██║     '],
  ['pink', '   ███████║██║╚██████╔╝██║ ╚████║██║  ██║███████╗'],
  ['pink', '   ╚══════╝╚═╝ ╚═════╝ ╚═╝  ╚═══╝╚═╝  ╚═╝╚══════╝'],
  ['dim', ' '],
  ['info', '   SECURE SHELL v3.0 // доступ уровня ROOT получен'],
  ['dim', '   Введите help для списка команд · Esc — закрыть'],
  ['dim', ' '],
];

export class SignalConsole {
  constructor({ onCommand }) {
    this.onCommand = onCommand;
    this.history = [];
    this.histIdx = -1;

    const styleEl = document.createElement('style');
    styleEl.textContent = STYLE;
    document.head.appendChild(styleEl);

    this.root = document.createElement('div');
    this.root.className = 'scon';
    this.root.innerHTML = `
      <div class="scon__box">
        <div class="scon__head">
          <span class="scon__dot"></span>
          <span class="scon__title">DROOG.SIGNAL // COMMAND LINE</span>
          <button class="scon__close" data-act="close">ESC · ЗАКРЫТЬ</button>
        </div>
        <div class="scon__out" data-role="out"></div>
        <div class="scon__in">
          <span class="scon__ps">root@droog:~$</span>
          <input class="scon__input" data-role="in" type="text" autocomplete="off" spellcheck="false" autofocus>
        </div>
      </div>`;
    document.body.appendChild(this.root);

    this.out = this.root.querySelector('[data-role="out"]');
    this.input = this.root.querySelector('[data-role="in"]');
    this.root.querySelector('[data-act="close"]').addEventListener('click', () => this.close());

    // FAB
    this.fab = document.createElement('button');
    this.fab.className = 'scon__fab';
    this.fab.textContent = '>_';
    this.fab.title = 'Командная консоль (`)';
    this.fab.addEventListener('click', () => this.open());
    document.body.appendChild(this.fab);

    this.input.addEventListener('keydown', (e) => this._onKey(e));

    // Глобальная клавиша: ` или ё
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key || '';
      if (k === '`' || k === 'ё' || k === 'Ё') {
        e.preventDefault();
        this.isOpen ? this.close() : this.open();
      }
    });
  }

  get isOpen() { return this.root.classList.contains('is-open'); }

  open() {
    this.root.classList.add('is-open');
    if (this._booted) {
      this.input.focus();
      return;
    }
    this._booted = true;
    this._typeSequence(BANNER, () => {
      this.input.focus();
    });
  }

  close() { this.root.classList.remove('is-open'); }

  print(text, cls) {
    const line = document.createElement('div');
    line.className = 'scon__line' + (cls ? ' scon__line--' + cls : '');
    line.textContent = text;
    this.out.appendChild(line);
    this.out.scrollTop = this.out.scrollHeight;
  }

  _typeSequence(seq, done) {
    let i = 0;
    const step = () => {
      if (i >= seq.length) { done && done(); return; }
      const [cls, txt] = seq[i++];
      this.print(txt, cls);
      setTimeout(step, 28);
    };
    step();
  }

  _onKey(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const raw = this.input.value.trim();
      this.input.value = '';
      if (!raw) return;
      this.history.push(raw);
      this.histIdx = this.history.length;
      this.print('root@droog:~$ ' + raw, 'dim');
      try {
        const res = this.onCommand ? this.onCommand(raw) : 'нет обработчика';
        this.print(String(res), 'ok');
      } catch (err) {
        this.print('ERR: ' + (err && err.message ? err.message : err), 'err');
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.history.length) return;
      this.histIdx = Math.max(0, this.histIdx - 1);
      this.input.value = this.history[this.histIdx] || '';
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (this.histIdx >= this.history.length - 1) { this.input.value = ''; return; }
      this.histIdx += 1;
      this.input.value = this.history[this.histIdx] || '';
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  }
}
