import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, symlink, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createExecutor, validateEndpoint } from "../scripts/run-worker.mjs";
test("worker dedicated workspace and disabled shell", async () => {
  const tmp=await mkdtemp(join(tmpdir(),"neot-worker-test-"));
  try {
    const w=await createExecutor(join(tmp,"workspace"));
    const dir=await w.execute({action:"ensure_workspace",slug:"sample"});
    assert.equal(dir.ok,true);
    const cwd=dir.data.workspacePath;
    assert.equal((await w.execute({action:"write_file",cwd,path:"hello.txt",content:"hello"})).ok,true);
    assert.equal((await w.execute({action:"read_file",cwd,path:"hello.txt"})).stdout,"hello");
    assert.equal((await w.execute({action:"read_file",cwd,path:"../../outside.txt"})).ok,false);
    await writeFile(join(tmp,"outside.txt"),"private fixture");
    await symlink(join(tmp,"outside.txt"),join(cwd,"link"));
    assert.equal((await w.execute({action:"read_file",cwd,path:"link"})).ok,false);
    assert.equal((await w.execute({action:"shell",cwd,command:"echo should-not-run"})).ok,false);
  } finally { await rm(tmp,{recursive:true,force:true}); }
});
test("only TLS or loopback HTTP worker endpoints",()=>{
  assert.equal(validateEndpoint("https://example.org/ai/"),"https://example.org/ai");
  assert.equal(validateEndpoint("http://127.0.0.1:3080"),"http://127.0.0.1:3080");
  assert.throws(()=>validateEndpoint("http://example.org/"));
  assert.throws(()=>validateEndpoint("https://example.org/?token=fixture"));
});
