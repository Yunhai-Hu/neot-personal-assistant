#!/usr/bin/env node
// Optional, explicitly launched worker for an owner-controlled Neot host.
// Local file operations are confined to a dedicated directory. Shell access
// is opt-in and is NOT sandboxed by this directory restriction.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, readdir, stat, readFile } from "node:fs/promises";
import { arch, hostname, platform } from "node:os";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
const exec = promisify(execFile);
const delay = ms => new Promise(r => setTimeout(r, ms));
const MAX_BYTES = 64000;

export function validateEndpoint(value) {
  const u = new URL(value);
  if (u.username || u.password || u.search || u.hash) throw new Error("URL must not contain credentials or query");
  if (u.protocol !== "https:" && !(u.protocol === "http:" && ["127.0.0.1","localhost","[::1]"].includes(u.hostname))) {
    throw new Error("Use HTTPS or a localhost SSH tunnel; never send authentication over cleartext LAN HTTP");
  }
  return u.href.replace(/\/+$/, "");
}
export async function createExecutor(workspaceRoot, allowShell = false) {
  await mkdir(workspaceRoot, { recursive: true, mode: 0o700 });
  const root = await realpath(workspaceRoot);
  async function checkedPath(base, input = "") {
    const path = resolve(base, input);
    const rel = relative(root, path);
    if (isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep)) throw new Error("Workspace boundary");
    let cur = root;
    for (const part of rel.split(sep).filter(Boolean)) {
      cur = resolve(cur, part);
      try { if ((await lstat(cur)).isSymbolicLink()) throw new Error("Symlink traversal rejected"); }
      catch (e) { if (e.code !== "ENOENT") throw e; }
    }
    return path;
  }
  return { root, async execute(cmd) {
    const started = Date.now();
    try {
      const action = String(cmd.action || "");
      const cwd = await checkedPath(root, cmd.cwd || root);
      let result = {};
      if (action === "sysinfo") result = { data: { hostname: hostname(), platform: platform(), arch: arch(), workspaceRoot: root } };
      else if (action === "ensure_workspace") {
        const slug = String(cmd.slug || cmd.dossierId || "task").replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,64) || "task";
        const path = await checkedPath(root, slug);
        await mkdir(path,{ recursive:true, mode:0o700 });
        result = { stdout:path, data:{workspacePath:path} };
      } else if (action === "read_file") {
        const path = await checkedPath(cwd, cmd.path);
        const f = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
        try {
          if (!(await f.stat()).isFile()) throw new Error("Not a regular file");
          const buf=Buffer.alloc(MAX_BYTES);
          const {bytesRead}=await f.read(buf,0,buf.length,0);
          result={stdout:buf.subarray(0,bytesRead).toString("utf8")};
        } finally { await f.close(); }
      } else if (action === "write_file") {
        const path = await checkedPath(cwd, cmd.path);
        const content = String(cmd.content ?? "");
        if (Buffer.byteLength(content)>512*1024) throw new Error("Write exceeds 512 KiB");
        await mkdir(dirname(path), {recursive:true,mode:0o700});
        const f=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_TRUNC|(constants.O_NOFOLLOW||0),0o600);
        try { await f.writeFile(content,"utf8"); } finally { await f.close(); }
        result={stdout:`Wrote ${path}`};
      } else if (action === "list_dir") {
        const path=await checkedPath(cwd,cmd.path||".");
        result={stdout:(await readdir(path,{withFileTypes:true})).slice(0,200).map(e=>`${e.isDirectory()?"dir":"file"} ${e.name}`).join("\n")};
      } else if (action === "shell" && allowShell) {
        if (!["darwin","linux"].includes(platform())) throw new Error("Shell mode requires macOS or Linux");
        const timeout=Math.max(1000,Math.min(120000,Number(cmd.timeoutMs)||30000));
        const {stdout,stderr}=await exec("/bin/bash",["-lc",String(cmd.command||"")],{cwd,timeout,maxBuffer:1024*1024});
        result={stdout:stdout.slice(0,MAX_BYTES),stderr:stderr.slice(0,16000)};
      } else throw new Error(`Unsupported or disabled action: ${action}`);
      return {ok:true,exitCode:0,stdout:"",stderr:"",...result,durationMs:Date.now()-started};
    } catch (e) {
      return {ok:false,exitCode:typeof e.code==="number"?e.code:1,stdout:String(e.stdout||"").slice(0,MAX_BYTES),stderr:String(e.stderr||"").slice(0,16000),error:String(e.message).slice(0,500),durationMs:Date.now()-started};
    }
  }};
}

async function main() {
  const base = validateEndpoint(process.env.NEOT_WORKER_URL || "");
  const cookiePath = process.env.NEOT_WORKER_COOKIE_FILE;
  if (!cookiePath) throw new Error("Set NEOT_WORKER_COOKIE_FILE to a private file with your DSH session Cookie header");
  const cookieStat = await stat(cookiePath);
  if (!cookieStat.isFile() || (platform()!=="win32" && (cookieStat.mode & 0o077)!==0)) throw new Error("Cookie must be a private regular file (chmod 600)");
  const cookie = (await readFile(cookiePath,"utf8")).trim();
  if (!cookie || /[\r\n]/.test(cookie)) throw new Error("Invalid cookie file");
  const workerId = process.env.NEOT_WORKER_ID;
  if (!workerId || !/^[a-zA-Z0-9._-]{1,64}$/.test(workerId) || workerId === "local-host") throw new Error("Set a unique NEOT_WORKER_ID, different from host ID");
  const root=process.env.NEOT_WORKER_ROOT;
  if (!root) throw new Error("Set NEOT_WORKER_ROOT to a dedicated working directory");
  const allowShell=process.argv.includes("--allow-shell");
  if (process.argv.slice(2).some(x=>x!=="--allow-shell")) throw new Error("Only --allow-shell is supported");
  const executor=await createExecutor(root,allowShell);
  const headers = {Cookie:cookie,Origin:new URL(base).origin,"Content-Type":"application/json"};
  const path="/api/dossiers/control";
  let stopping=false;
  process.once("SIGINT",()=>{stopping=true;});
  process.once("SIGTERM",()=>{stopping=true;});
  async function request(method,suffix,body) {
    const r=await fetch(base+path+suffix,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(30000)});
    if (!r.ok) {
      const e=new Error(`DSH HTTP ${r.status}`);
      e.status=r.status;
      throw e;
    }
    return r.json();
  }
  let registered=false;
  console.log(`Worker ${workerId} | shell=${allowShell?"ON (not sandboxed)":"off"}`);
  while(!stopping) {
    try {
      if(!registered) {
        const r=await request("POST","/machines/register",{machineId:workerId,displayName:workerId,hostname:hostname(),platform:platform(),arch:arch(),role:"worker",clientTier:"desktop",capabilities:["files",...(allowShell?["shell","long-running"]:[])],workspaceRoot:executor.root});
        if(!r.ok||r.machine?.local) throw new Error("Registration rejected or ID conflicts with host");
        registered=true;
        console.log("Registered");
      }
      const r=await request("GET",`/machines/${encodeURIComponent(workerId)}/poll?waitMs=20000`);
      for(const command of r.commands||[]) {
        if(stopping) break;
        const result=await executor.execute(command);
        await request("POST",`/machines/${encodeURIComponent(workerId)}/result`,{commandId:command.commandId,...result});
      }
      if(!(r.commands||[]).length) await delay(500);
    } catch(e) {
      // A rejected authentication needs owner action; never retry with different credentials.
      if([401,403].includes(e.status)) throw new Error("Authentication rejected; refresh the local session cookie and restart");
      console.error("Connection/command delivery failed; reconnecting in 3 seconds");
      registered=false;
      if(!stopping) await delay(3000);
    }
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
