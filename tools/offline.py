"""Build a local file with the worker, Wasm modules, styles and scripts inlined."""
import base64
import json
from pathlib import Path

web = Path("docs")
def read(name):
    return (web / name).read_text(encoding="utf-8")

def encoded(name):
    return base64.b64encode((web / name).read_bytes()).decode("ascii")

modules = {k: encoded(k + ".wasm") for k in ("scalar", "simd")}
worker = read("worker.js").replace("importScripts('physics.js');", read("physics.js"))
worker = worker.replace("await fetch(name + '.wasm')",
    "new Response(Uint8Array.from(atob(" + json.dumps(modules) + "[name]),c=>c.charCodeAt(0)))")
app = read("app.js").replace("new Worker('worker.js')",
    "new Worker(URL.createObjectURL(new Blob([" + json.dumps(worker) + "],{type:'text/javascript'})))")
page = read("index.html").replace('logo.svg', 'data:image/svg+xml;base64,' + encoded('logo.svg'))
page = page.replace('<link rel="stylesheet" href="style.css">', '<style>' + read("style.css") + '</style>')
for path, code in [('render.js',read('render.js')), ('app.js',app)]:
    page = page.replace('<script src="' + path + '"></script>', '<script>' + code + '</script>')
if any(token in page for token in ['fetch(', 'importScripts(', 'script src=', "Worker('worker.js')"]):
    raise RuntimeError("Unbundled dependencies remain")
Path('build').mkdir(exist_ok=True)
Path('build/PhysicsForge.html').write_text(page, encoding='utf-8')
