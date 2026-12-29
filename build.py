"""Inline styles.css, data/*.js, ui.js and app.js into dist/study-app.html (one self-contained file)."""
import base64, re
from pathlib import Path
root = Path(__file__).parent
html = (root / "index.html").read_text(encoding="utf-8")
html = re.sub(r'\?v=[\w.]+"', '"', html)  # the version marks only keep browsers from mixing old and new files
css = (root / "styles.css").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="styles.css">', f"<style>\n{css}</style>")
for src in ["data/log.js", "data/tests.js", "ui.js", "app.js"]:
    js = (root / src).read_text(encoding="utf-8")
    html = html.replace(f'<script src="{src}"></script>', f"<script>\n{js}</script>")
# the icons go in as data, and a single file has no manifest
for icon in ["icons/icon-180.png", "icons/icon-192.png"]:
    html = html.replace(f'href="{icon}"', f'href="data:image/png;base64,{base64.b64encode((root / icon).read_bytes()).decode()}"')
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "")
out = root / "dist" / "study-app.html"
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding="utf-8")
print(f"Wrote {out} ({out.stat().st_size // 1024} KB)")
