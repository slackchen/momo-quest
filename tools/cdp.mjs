// Minimal Chrome DevTools Protocol driver (no npm deps). Node >= 22 (global fetch/WebSocket).
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync, mkdirSync, readdirSync, statSync, openSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:net';

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];

export function fileUrl(p) { return pathToFileURL(p).href; }
/** 让系统分一个当前空闲的端口。纯随机端口偶尔会撞车：并行跑的两个测试连到同一个浏览器上，一个退出另一个就断了 */
const freePort = () => new Promise((res, rej) => { const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** 等一件事发生，最多等 ms 毫秒（到点返回 false）。先发生了就把定时器清掉——留着它会把进程的自然退出拖慢几秒 */
const within = (p, ms) => new Promise(res => { const t = setTimeout(() => res(false), ms); p.then(v => { clearTimeout(t); res(v); }); });

/** MOMO_CDP_DEBUG=1：把关闭浏览器各步骤的耗时打到 stderr（排查"工具退出慢 / 临时目录删不掉"用） */
const DEBUG = !!process.env.MOMO_CDP_DEBUG;

/** 关掉浏览器，并等它*真正*退出：先请它自己体面地退（调试协议的 Browser.close），迟迟不退再直接结束主进程；
 *  主进程退出后，再等它的子进程也退完。返回花掉的毫秒数；主进程到最后还没退返回 -1。
 *  为什么非要等、而且不急着强杀：主进程独占着临时目录里的 lockfile。被强行结束的进程在高负载下要过好一阵（实测到过 40 秒）才松手，
 *  直接结束主进程还会留下几个子进程活上十来分钟——攥着目录里的文件（删不掉），还在后台空转。
 *  而且就算是体面退出，也不是一下子就完：子进程先陆陆续续退，主进程最后还要再收一会儿尾。
 *  在开发这套工具的机器上（装着实时防护软件），空闲时量到 0.5–20 秒不等，同时跑四个浏览器时 35–58 秒；
 *  早先只等 30 秒就强杀，正好把还在收尾的浏览器掐断，系统临时文件夹里就剩下删不掉的半截目录。
 *  所以关之前先把子进程的进程号记下来，关完耐心等到它们都没了 */
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };   // 还在，只是没权限看
async function shutdown(child, port) {
  const t0 = Date.now(), debug = how => { if (DEBUG) console.error(`[cdp] ${how} after ${Date.now() - t0} ms`); };
  // 退出码可能是 0（体面退出就是 0），所以解析成一个对象——别让 0 被当成"还没退出"
  const exited = new Promise(res => child.once('exit', (code, signal) => { debug(`browser exited (code ${code}${signal ? ', ' + signal : ''})`); res({ code, signal }); }));
  if (child.exitCode !== null) { debug('browser had already exited'); return 0; }
  let ws = null, kids = [];
  try {
    const v = await (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(2000) })).json();
    ws = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    ws.onerror = () => {};                     // 浏览器退出时这条连接会断，不算错误
    // 先问清楚它有哪些子进程（这个方法只有浏览器这一层的连接能答，页面那个会话不行）
    kids = await new Promise(res => {
      const t = setTimeout(() => res([]), 1000);
      ws.onmessage = ev => { clearTimeout(t); let info = []; try { info = (JSON.parse(ev.data).result || {}).processInfo || []; } catch {} res(info.map(p => p.id).filter(id => id !== child.pid)); };
      ws.send(JSON.stringify({ id: 1, method: 'SystemInfo.getProcessInfo' }));
    });
    ws.onmessage = null;
    ws.send(JSON.stringify({ id: 2, method: 'Browser.close' }));
    debug(`Browser.close sent (${kids.length} child processes noted)`);
  } catch (e) { debug('could not be asked to close (' + (e && e.message) + ')'); }
  // MOMO_CDP_DEBUG=1 时每 2 秒报一次进度：主进程还在不在、子进程还剩几个
  const ticker = DEBUG ? setInterval(() => debug(`waiting: browser ${child.exitCode === null ? 'alive' : 'gone'}, ${kids.filter(alive).length} of ${kids.length} child processes alive`), 2000) : null;
  let how = 'closed gracefully';
  if (!await within(exited, 90000)) {
    try { child.kill(); } catch {}
    how = 'had to be killed';
    if (!await within(exited, 15000)) how = 'is still running';
  }
  try { ws && ws.close(); } catch {}           // 浏览器没退的话连接还开着，会把本进程的自然退出拖住
  if (ticker) clearInterval(ticker);
  debug('browser ' + how);
  // 连强杀都没能马上结束它（卡在收尾的内核调用里）：再等它一会儿，通常自己会走
  if (how === 'is still running') how = await within(exited, 60000) ? 'exited late' : how;
  // 等子进程也退了再回去删目录。只等不杀：光凭进程号去结束进程，万一号已经被别的新进程接着用了就误伤了
  const t1 = Date.now();
  const left = () => kids.filter(alive).length;
  while (left() && Date.now() - t1 < 60000) await sleep(100);
  debug(`child processes: ${kids.length - left()} of ${kids.length} gone (waited ${Date.now() - t1} ms)`);
  return how === 'is still running' ? -1 : Date.now() - t0;
}
/** 删掉临时目录。刚退出的那一瞬间可能还有谁攥着里面的文件——Windows 上被占用的文件删不掉，
 *  删除走到它那儿就中断了，排在后面的也跟着删不成。所以间隔着多试几回。
 *  一开始的窗口只有 1.7 秒，全量回归里出过：浏览器早就体面退了，窗口过了还有文件删不掉，
 *  系统临时文件夹里就剩下了半个目录。现在是先等子进程退完（见 shutdown），再试这 10 秒，
 *  还不行就留给下次启动时的 sweepProfiles */
const tryRemove = dir => { try { rmSync(dir, { recursive: true, force: true }); } catch {} return !existsSync(dir); };
/** 同步版：只给进程退出前的兜底用（exit 事件里等不了异步的事） */
function removeDir(dir, waits = [0, 200, 500, 1000]) {
  for (const w of waits) {
    if (w) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, w);
    if (tryRemove(dir)) return true;
  }
  return false;
}
/** 异步版：第一次立刻试，之后越隔越久，总共约 10 秒。等的时候不挡着事件循环 */
async function removeDirLater(dir, waits = [0, 250, 500, 1000, 2000, 2000, 4000]) {
  for (const w of waits) {
    if (w) await sleep(w);
    if (tryRemove(dir)) return true;
  }
  return false;
}
/** 目录安静了多久才算没人用。浏览器收尾时先删掉 lockfile、进程还要再退一会儿，目录顶层这时还在变；
 *  主人刚放弃删除的目录也一样。这 15 秒里一概不碰 */
const QUIET_MS = 15000;
/** 是不是以前剩下的临时目录。下面几样都满足才算：
 *  建好超过 minAgeMs（刚建好的那座浏览器可能还没来得及给 lockfile 上锁）；顶层最近 QUIET_MS 毫秒没人动过；
 *  而且 lockfile 没被占着——浏览器活着的时候从头到尾独占它 */
function isStale(dir, minAgeMs) {
  let st; try { st = statSync(dir); } catch { return false; }
  const now = Date.now();
  if (!st.isDirectory() || now - st.birthtimeMs < minAgeMs || now - st.mtimeMs < QUIET_MS) return false;
  const lock = join(dir, 'lockfile');
  if (!existsSync(lock)) return true;
  let fd; try { fd = openSync(lock, 'r+'); } catch { return false; }   // 占用中：浏览器还活着
  try { closeSync(fd); } catch {}
  return true;
}
/** 收尾时没删掉的临时目录（文件还被别的程序占着，等了也没等到），下次启动时顺手再清一遍。
 *  删不掉的留着，下回再试。返回删掉了几个、还剩几个 */
export function sweepProfiles(minAgeMs = 60000) {
  const tmp = tmpdir();
  let names; try { names = readdirSync(tmp); } catch { return { removed: 0, left: 0 }; }
  const res = { removed: 0, left: 0 };
  // 并行跑着的几个进程各清各的：同时删同一个目录时，后到的那个什么也删不着，不要紧
  for (const name of names) {
    const dir = join(tmp, name);
    if (!name.startsWith('momo-prof-') || !isStale(dir, minAgeMs)) continue;
    try { rmSync(dir, { recursive: true, force: true }); } catch {}
    existsSync(dir) ? res.left++ : res.removed++;
  }
  return res;
}
const warnLeft = profile => console.error(`warning: could not remove the browser profile dir ${profile} (still in use) — the next tool run will try again; it is safe to delete by hand`);

export async function launch({ width = 960, height = 540, port = 0, scale = 1 } = {}) {
  const exe = CHROME_CANDIDATES.find(existsSync);
  if (!exe) throw new Error('No Chrome/Edge found');
  // 以前没删干净的临时目录，启动时顺手清一遍。清不掉的不算警告：要么是并行的另一个工具此刻正在收拾自己的目录，
  // 要么它的主人当初已经警告过了——下回再试就是
  const swept = sweepProfiles();
  if (swept.removed || swept.left) console.error(`note: removed ${swept.removed} stale browser profile dir(s) left behind by earlier runs` + (swept.left ? `; ${swept.left} more could not be removed yet (in use), will try again next time` : ''));
  const profile = mkdtempSync(join(tmpdir(), 'momo-prof-'));
  const p = port || await freePort();
  const child = spawn(exe, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    // 少下载一些组件更新（每新建一个配置目录它都会自己联网拉）。别用"封掉域名解析"的办法让它彻底断网：
    // 试过，域名瞬间解析失败后它的后台服务会不停重试，退出反而慢了好几倍
    '--disable-component-update', '--disable-background-networking',
    `--remote-debugging-port=${p}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, 'about:blank',
  ], { stdio: 'ignore' });
  // 兜底：工具崩溃退出、或者没走到 close() 就 process.exit() 的时候，finally 里的 close() 轮不到执行。
  // 进程退出前把浏览器结束掉、临时目录删掉（只做同步的事：exit 事件里的异步操作会被直接丢掉）
  const cleanup = () => {
    try { child.kill(); } catch {}
    // 这里只能同步地等：主进程被强行结束，lockfile 要过一会儿才松手（高负载下更久）
    if (!removeDir(profile, [300, 500, 500, 500, 500, 500, 500, 500, 500, 1000, 1000])) warnLeft(profile);
  };
  process.once('exit', cleanup);
  let targets = null;
  for (let i = 0; i < 100; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${p}/json/list`)).json(); if (targets.length) break; } catch {}
    await sleep(100);
  }
  if (!targets) { child.kill(); throw new Error('Chrome did not start'); }
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map(); const listeners = new Map();
  const errors = []; const logs = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id); pending.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    } else if (m.method) {
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        errors.push((d.exception && d.exception.description) || d.text);
      } else if (m.method === 'Runtime.consoleAPICalled') {
        const txt = m.params.args.map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ');
        (m.params.type === 'error' ? errors : logs).push(`[${m.params.type}] ${txt}`);
      } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
        errors.push(`[log] ${m.params.entry.text} ${m.params.entry.url || ''}`);
      }
      (listeners.get(m.method) || []).forEach(f => f(m.params));
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
  });
  const once = (method, timeout = 15000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout waiting ' + method)), timeout);
    const f = (p) => { clearTimeout(t); listeners.set(method, (listeners.get(method) || []).filter(x => x !== f)); res(p); };
    listeners.set(method, [...(listeners.get(method) || []), f]);
  });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  const session = {
    errors, logs, send, profile, port: p,
    async goto(url) {
      const loaded = once('Page.loadEventFired');
      await send('Page.navigate', { url });
      await loaded;
    },
    async eval(expression) {
      // 注意：表达式里不能直接写顶层 await，需要时请自己包 (async () => { ... })()
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error('Eval failed: ' + ((d.exception && d.exception.description) || d.text));
      }
      return r.result.value;
    },
    async shot(path, clip) {
      const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      mkdirSync(dirname(path), { recursive: true });   // tools/out 是输出目录，刚解压出来的工程里可能还没有它
      writeFileSync(path, Buffer.from(r.data, 'base64'));
      return path;
    },
    async key(type, code, key) {
      const vk = KEYMAP[code] || 0;
      await send('Input.dispatchKeyEvent', { type, code, key: key || code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    },
    async close() {
      try { ws.close(); } catch {}
      const gone = await shutdown(child, p) >= 0;   // -1：主进程到这一步还没退，目录肯定删不掉，犯不着再等那 10 秒
      if (!(gone ? await removeDirLater(profile) : removeDir(profile))) warnLeft(profile);
      process.removeListener('exit', cleanup);
    },
  };
  return session;
}

const KEYMAP = {
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32, Enter: 13, Escape: 27,
  KeyA: 65, KeyB: 66, KeyC: 67, KeyD: 68, KeyF: 70, KeyJ: 74, KeyK: 75, KeyL: 76, KeyM: 77,
  KeyP: 80, KeyR: 82, KeyS: 83, KeyW: 87, KeyX: 88, KeyZ: 90, ShiftLeft: 16, ShiftRight: 16,
};
