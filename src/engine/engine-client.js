import { parseInfo, parseBestmove } from './uci-parse.js';

/**
 * Web Worker로 돌아가는 UCI 엔진과의 통신.
 * - 한 번에 한 작업만 실행하고 나머지는 큐에서 기다린다
 * - cancel()은 진행 중 작업에 stop을 보내고, 그 작업의 늦은 출력은 버린다
 */
export class EngineClient {
  /** @param {() => Worker} createWorker */
  constructor(createWorker) {
    this._multipv = 1; // 엔진에 지금 걸려 있는 MultiPV
    this._worker = createWorker();
    this._worker.onmessage = (e) => {
      for (const line of String(e.data).split('\n')) if (line) this._onLine(line);
    };
    this._worker.onerror = (e) => this._fail(new Error(e?.message || '엔진을 불러오지 못했어요'));

    this._ready = false;
    this._error = null;
    this._waiters = []; // { token, resolve } — uciok / readyok 대기
    this._queue = [];
    this._current = null;
  }

  /** uci 핸드셰이크 + 옵션 설정. @param {Record<string, string|number|boolean>} options */
  async init(options = {}) {
    this._send('uci');
    await this._waitFor('uciok');
    for (const [name, value] of Object.entries(options)) this._send(`setoption name ${name} value ${value}`);
    this._send('isready');
    await this._waitFor('readyok');
    this._ready = true;
    this._pump();
  }

  /**
   * @param {{ fen: string, depth?: number, movetime?: number, multipv?: number, onInfo?: (line) => void }} opts
   *   multipv: 볼 후보 수 개수(기본 1). lines[0]이 최선, lines[1]이 두 번째 후보
   * @returns {Promise<{ bestmove: string|null, lines: Array } | null>} 취소되면 null
   */
  analyze(opts) {
    return this._enqueue({ ...opts, kind: 'search', cancelled: false, lines: [] });
  }

  /**
   * 옵션 변경. 탐색 중에 보내지 않도록 큐에 넣고, readyok까지 기다린다.
   * @param {Record<string, string|number|boolean>} options
   */
  setOptions(options) {
    const lines = Object.entries(options).map(([name, value]) => `setoption name ${name} value ${value}`);
    return this._enqueue({ kind: 'command', lines });
  }

  /** 새 게임 알림 (해시 비우기). readyok까지 기다린다. */
  newGame() {
    return this._enqueue({ kind: 'command', lines: ['ucinewgame'] });
  }

  /** 진행 중·대기 중 탐색을 모두 취소한다. 옵션 변경 같은 명령은 그대로 둔다. */
  cancel() {
    this._queue = this._queue.filter((job) => {
      if (job.kind !== 'search') return true;
      job.resolve(null);
      return false;
    });
    if (this._current?.kind === 'search' && !this._current.cancelled) {
      this._current.cancelled = true;
      this._send('stop');
    }
  }

  _enqueue(job) {
    if (this._error) return Promise.reject(this._error);
    return new Promise((resolve, reject) => {
      this._queue.push({ ...job, resolve, reject });
      this._pump();
    });
  }

  terminate() {
    this.cancel();
    this._worker.terminate();
  }

  _pump() {
    if (!this._ready || this._current || !this._queue.length) return;
    const job = (this._current = this._queue.shift());
    if (job.kind === 'command') {
      for (const line of job.lines) this._send(line);
      this._send('isready');
      return;
    }
    job.turn = job.fen.split(' ')[1] === 'b' ? 'black' : 'white';
    // 탐색 사이(엔진이 쉬는 동안)에만 옵션을 바꾼다
    const multipv = job.multipv ?? 1;
    if (multipv !== this._multipv) {
      this._send(`setoption name MultiPV value ${multipv}`);
      this._multipv = multipv;
    }
    this._send(`position fen ${job.fen}`);
    this._send(job.movetime ? `go movetime ${job.movetime}` : `go depth ${job.depth ?? 16}`);
  }

  _onLine(line) {
    const w = this._waiters[0];
    if (w && line.startsWith(w.token)) {
      this._waiters.shift();
      w.resolve();
      return;
    }
    const job = this._current;
    if (!job) return;

    if (job.kind === 'command') {
      if (line.startsWith('readyok')) {
        this._current = null;
        job.resolve();
        this._pump();
      }
      return;
    }

    const best = parseBestmove(line);
    if (best !== undefined) {
      this._current = null;
      job.resolve(job.cancelled ? null : { bestmove: best, lines: job.lines.filter(Boolean) });
      this._pump();
      return;
    }
    if (job.cancelled) return;
    const info = parseInfo(line, job.turn);
    if (!info) return;
    job.lines[info.multipv - 1] = info;
    job.onInfo?.(info);
  }

  _waitFor(token) {
    if (this._error) return Promise.reject(this._error);
    return new Promise((resolve, reject) => this._waiters.push({ token, resolve, reject }));
  }

  _fail(err) {
    this._error = err;
    for (const w of this._waiters.splice(0)) w.reject(err);
    for (const job of this._queue.splice(0)) job.reject(err);
    if (this._current) {
      this._current.reject(err);
      this._current = null;
    }
  }

  _send(cmd) {
    this._worker.postMessage(cmd);
  }
}
