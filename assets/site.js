const NAV = [
  ["home", "index.html", "Home"],
  ["projects", "projects.html", "Projects"],
  ["jobs", "resume.html", "Resume & Jobs"],
  ["thoughts", "thoughts.html", "Random Thoughts"],
  ["charts", "charts.html", "Interesting Charts"],
];

const SITE_NAME = "Matteo";
const TAGLINE = "";   

const SIZES = [1, 1.15, 1.3, 1.5, 1.75, 2];

(function () {
  const body = document.body;
  const root = body.dataset.root || "";
  const page = body.dataset.page || "";

  const win = document.querySelector(".window");
  let size = 0;
  try { size = Math.max(0, SIZES.indexOf(+localStorage.getItem("mf-size"))); } catch (e) {}
  const applySize = () => {
    if (win) win.style.zoom = SIZES[size] === 1 ? "" : SIZES[size];
    document.querySelectorAll(".textsize .lvl").forEach(el => el.textContent = Math.round(SIZES[size] * 100) + "%");
    try { localStorage.setItem("mf-size", SIZES[size]); } catch (e) {}
  };
  applySize();
  if (win) {
    const bar = document.createElement("div");
    bar.className = "titlebar";
    bar.innerHTML = `<span>${document.title}</span><span class="btns"><span class="min" aria-hidden="true">_</span><span aria-hidden="true">□</span><span class="x" role="button" tabindex="0" aria-label="Close">×</span></span>`;
    win.prepend(bar);
    const x = bar.querySelector(".x");
    const go = () => { if (window.enterVoid) window.enterVoid(); };
    x.addEventListener("click", go);
    x.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    const v = document.createElement("script");
    v.src = `${root}assets/void.js`;
    document.body.appendChild(v);
  }

  const head = document.getElementById("site-header");
  if (head) {
    const links = NAV.map(([key, href, label]) =>
      key === page
        ? `<a class="here" href="${root}${href}" aria-current="page">${label}</a>`
        : `<a href="${root}${href}">${label}</a>`
    ).join('<span class="sep">|</span>');
    head.className = "site";
    head.innerHTML = `
      <span class="textsize" role="group" aria-label="Text size"><button type="button" data-d="-1" aria-label="Smaller text">A&minus;</button><span class="lvl"></span><button type="button" data-d="1" aria-label="Bigger text">A+</button></span>
      <nav class="top">[ ${links} ]</nav>
      <h1><a href="${root}index.html" style="color:inherit;text-decoration:none">${SITE_NAME}</a></h1>
      ${TAGLINE ? `<p class="tagline">${TAGLINE}</p>` : ""}`;
    head.querySelector(".textsize").addEventListener("click", e => {
      const b = e.target.closest("[data-d]"); if (!b) return;
      size = Math.max(0, Math.min(SIZES.length - 1, size + +b.dataset.d));
      applySize();
      window.dispatchEvent(new Event("textsize"));
    });
    applySize();
  }

  const foot = document.getElementById("site-footer");
  if (foot) {
    foot.className = "site";
    foot.innerHTML = `
      <p>
        <a href="https://github.com/pogue242">GitHub</a> ·
        <a href="https://www.linkedin.com/in/matteo-ferrantelli-6b215b278/">LinkedIn</a>
      </p>`;
  }
})();

window.MF = {
  esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  },
  md(text) {
    const esc = MF.esc;
    const safeUrl = u => /^(https?:|mailto:|\/|\.|#|[\w-]+\/|[\w-]+\.\w+)/i.test(u) && !/^\s*javascript:/i.test(u) ? u : "#";
    const notes = [], noteIds = {};
    const noteRef = id => {
      if (!(id in noteIds)) { noteIds[id] = notes.length + 1; notes.push({ id, text: "" }); }
      const n = noteIds[id];
      return `<sup class="fn"><a href="#fn-${n}" id="fnref-${n}">${n}</a></sup>`;
    };
    const img = (a, u, t) => `<img src="${safeUrl(u)}" alt="${a}"${t ? ` title="${t}"` : ""} loading="lazy">`;
    const inline = s => {
      const codes = [];
      s = esc(s).replace(/`([^`]+)`/g, (m, c) => `\u0000${codes.push(c) - 1}\u0000`);
      s = s
        .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;(.*?)&quot;)?\)/g, (m, a, u, t) => img(a, u, t))
        .replace(/\[\^([^\]\s]+)\]/g, (m, id) => noteRef(id))
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => `<a href="${safeUrl(u)}">${t}</a>`)
        .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
        .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
        .replace(/~~([^~]+)~~/g, "<s>$1</s>");
      return s.replace(/\u0000(\d+)\u0000/g, (m, i) => `<code>${codes[i]}</code>`);
    };
    const cells = row => row.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
    const out = [];
    const lines = text.replace(/\r/g, "").split("\n");
    let para = [], list = null, quote = null;
    const flush = () => {
      if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
      para = [];
      if (list) {
        out.push(`<${list.tag}${list.tasks ? ' class="tasks"' : ""}>${list.items.map(i => {
          const t = i.match(/^\[([ xX])\]\s+(.*)/);
          return t ? `<li><input type="checkbox" disabled${t[1] !== " " ? " checked" : ""}> ${inline(t[2])}</li>` : `<li>${inline(i)}</li>`;
        }).join("")}</${list.tag}>`);
        list = null;
      }
      if (quote) { out.push(`<blockquote>${quote.filter(Boolean).map(q => `<p>${inline(q)}</p>`).join("")}</blockquote>`); quote = null; }
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m;
      if (/^```/.test(line)) {
        flush();
        const code = [];
        while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
        out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
      } else if (!line.trim()) flush();
      else if ((m = line.match(/^\[\^([^\]\s]+)\]:\s*(.*)/))) {          
        flush();
        let body = m[2];
        while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1])) body += " " + lines[++i].trim();
        if (!(m[1] in noteIds)) { noteIds[m[1]] = notes.length + 1; notes.push({ id: m[1], text: "" }); }
        notes[noteIds[m[1]] - 1].text = body;
      }
      else if ((m = line.match(/^(#{1,4})\s+(.*)/))) { flush(); const n = Math.min(m[1].length + 1, 5); out.push(`<h${n}>${inline(m[2])}</h${n}>`); }
      else if (/^(-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push("<hr>"); }
      else if ((m = line.match(/^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"(.*?)")?\)\s*$/))) {     
        flush();
        const cap = m[3] || "";
        out.push(`<figure>${img(esc(m[1]), esc(m[2]), esc(cap))}${cap ? `<figcaption>${inline(cap)}</figcaption>` : ""}</figure>`);
      }
      else if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {   
        flush();
        const head = cells(line), align = cells(lines[++i]).map(c => /^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : "");
        const rows = [];
        while (i + 1 < lines.length && /^\s*\|.*\|\s*$/.test(lines[i + 1])) rows.push(cells(lines[++i]));
        const td = (tag, c, k) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ""}>${inline(c)}</${tag}>`;
        out.push(`<table class="md"><thead><tr>${head.map((c, k) => td("th", c, k)).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((x, k) => td("td", r[k] || "", k)).join("")}</tr>`).join("")}</tbody></table>`);
      }
      else if ((m = line.match(/^>\s?(.*)/))) {
        if (para.length || list) flush();
        if (!quote) quote = [""];
        const last = quote.length - 1;                 
        if (!m[1].trim()) { if (quote[last]) quote.push(""); }
        else quote[last] = quote[last] ? quote[last] + " " + m[1] : m[1];
      }
      else if ((m = line.match(/^\s*([-*]|\d+\.)\s+(.*)/))) {
        const tag = /\d/.test(m[1]) ? "ol" : "ul";
        if (para.length || quote || (list && list.tag !== tag)) flush();
        if (!list) list = { tag, items: [] };
        if (/^\[[ xX]\]\s/.test(m[2])) list.tasks = true;
        list.items.push(m[2]);
      } else if (list && /^\s+\S/.test(line)) list.items[list.items.length - 1] += " " + line.trim();
      else { if (list || quote) flush(); para.push(line.trim()); }
    }
    flush();
    if (notes.length) {
      out.push(`<section class="footnotes"><hr><ol>${notes.map((n, k) => `<li id="fn-${k + 1}">${inline(n.text)} <a href="#fnref-${k + 1}" aria-label="Back to the text">&#8617;</a></li>`).join("")}</ol></section>`);
    }
    return out.join("\n");
  },
  frontMatter(text) {
    const m = text.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
    if (!m) return { meta: {}, body: text };
    const meta = {};
    m[1].split("\n").forEach(line => {
      const i = line.indexOf(":");
      if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    });
    return { meta, body: m[2] };
  },
};
