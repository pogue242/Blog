window.enterVoid = function () {
  const html = document.documentElement;
  html.innerHTML = "<head><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'><title>​</title></head><body></body>";
  html.removeAttribute("data-theme");
  const css = document.createElement("style");
  css.textContent = `
    html, body { margin: 0; height: 100%; overflow: hidden; background: #000; }
    canvas { position: fixed; inset: 0; touch-action: none; cursor: crosshair; }
    .v-text { position: fixed; min-width: 2px; color: #f4f4f4; font: 20px/1.3 "Times New Roman", serif;
      outline: none; white-space: pre; caret-color: #f4f4f4; }`;
  document.head.appendChild(css);

  const canvas = document.createElement("canvas");
  document.body.appendChild(canvas);
  const g = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;

  function size() {
    const old = document.createElement("canvas");
    old.width = canvas.width; old.height = canvas.height;
    if (canvas.width) old.getContext("2d").drawImage(canvas, 0, 0);
    canvas.width = Math.max(canvas.width, innerWidth * dpr);
    canvas.height = Math.max(canvas.height, innerHeight * dpr);
    canvas.style.width = canvas.width / dpr + "px";
    canvas.style.height = canvas.height / dpr + "px";
    g.drawImage(old, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.strokeStyle = "#f4f4f4"; g.lineWidth = 2; g.lineCap = g.lineJoin = "round";
  }
  size();
  addEventListener("resize", size);

  let down = null, moved = false;
  canvas.addEventListener("pointerdown", e => {
    down = { x: e.clientX, y: e.clientY };
    moved = false;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!down) return;
    if (!moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) return;
    if (!moved) { g.beginPath(); g.moveTo(down.x, down.y); moved = true; }
    g.lineTo(e.clientX, e.clientY);
    g.stroke();
  });
  canvas.addEventListener("pointerup", e => {
    if (down && !moved) write(e.clientX, e.clientY);
    down = null;
  });

  function write(x, y) {
    const t = document.createElement("div");
    t.className = "v-text";
    t.contentEditable = "true";
    t.style.left = x + "px";
    t.style.top = (y - 13) + "px";
    t.addEventListener("blur", () => { if (!t.textContent.trim()) t.remove(); });
    document.body.appendChild(t);
    t.focus();
  }
};
