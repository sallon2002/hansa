// 한국사 기본: work/basic/<시대>.json → data/basic/concept/<시대>.js (window.BANK) · data/basic/exam/<시대>.js (window.EXAM)
//   node tools/basic-merge.js check [파일 ...]     형식 검사
//   node tools/basic-merge.js build [--force]     data/basic 만들기 (올린 뒤엔 줄 순서가 오답 노트 id — 덧붙이기만)
// 쓰는 법은 tools/BASIC-WRITING.md
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const WORK = path.join(ROOT, "work", "basic");
const OUT = path.join(ROOT, "data", "basic");
global.window = {};
require(path.join(ROOT, "data", "basic", "eras.js"));
const ERAS = window.ERAS;
const ERA_IDS = ERAS.map((e) => e.id);
const KINDS = ["사료", "대화", "안내문", "신문", "일기", "연표", "검색", "묶음"];

function checkFile(file) {
  const errs = [], warns = [];
  const d = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
  const tag = path.basename(file);
  if (!ERA_IDS.includes(d.era)) errs.push(`${tag}: era '${d.era}'`);
  (d.concept || []).forEach((r, i) => {
    const t = `${tag} 개념 #${i}`;
    if (!Array.isArray(r) || r.length !== 9 || r.some((x) => typeof x !== "string" || !x.trim())) return errs.push(`${t}: 9칸 문자열`);
    if (new Set(r.slice(1, 5).map((x) => x.trim())).size !== 4) errs.push(`${t}: 보기 중복`);
    for (let k = 0; k < 3; k++) if (!r[6 + k].startsWith(r[2 + k] + " — ")) errs.push(`${t}: 오답${k + 1} 풀이는 「${r[2 + k]} — …」`);
    if (r[0].includes(r[1].replace(/\s*(시대|정부|왕|대왕)$/, "")) && r[1].length >= 2) warns.push(`${t}: 문제에 정답이 보임?`);
  });
  const ans = [0, 0, 0, 0], pts = { 1: 0, 2: 0, 3: 0 };
  (d.exam || []).forEach((q, i) => {
    const t = `${tag} 실전 #${i}`;
    if (q.era !== d.era) errs.push(`${t}: era`);
    if (![1, 2, 3].includes(q.points)) errs.push(`${t}: points 1·2·3`);
    else pts[q.points]++;
    const s = q.source || {};
    if (!KINDS.includes(s.kind)) errs.push(`${t}: kind '${s.kind}'`);
    const text = typeof s.text === "string" ? s.text.trim() : "";
    if (!text) errs.push(`${t}: source.text 비어 있음`);
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (s.kind === "대화" && (lines.length < 2 || lines.some((l) => !/^[^:：]{1,12}[:：]/.test(l)))) errs.push(`${t}: 대화는 「이름: 말」 2줄 이상`);
    if (s.kind === "묶음" && (lines.length < 2 || lines.some((l) => !/^\([가-힣]\)/.test(l)))) errs.push(`${t}: 묶음은 「(가) …」 2줄 이상`);
    if (s.kind === "연표" && (lines.length < 3 || lines.length > 7)) errs.push(`${t}: 연표 3~7줄`);
    if (s.kind === "연표" && lines.some((l) => /\([가-힣]\)/.test(l))) errs.push(`${t}: 연표 글에 (가)를 쓰지 말 것`);
    if (!q.stem) errs.push(`${t}: stem 없음`);
    if (!Array.isArray(q.choices) || q.choices.length !== 4 || q.choices.some((c) => !String(c).trim())) errs.push(`${t}: choices 4개`);
    else if (new Set(q.choices).size !== 4) errs.push(`${t}: 보기 중복`);
    if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3)) errs.push(`${t}: answer 0~3`);
    else ans[q.answer]++;
    if (!Array.isArray(q.notes) || q.notes.length !== 4 || q.notes.some((c) => !String(c).trim())) errs.push(`${t}: notes 4개`);
    if ((q.choices || []).some((c) => /^[①②③④⑤]|^\d[.)]/.test(c))) errs.push(`${t}: 보기에 번호 붙이지 말 것`);
  });
  console.log(`${tag}: 개념 ${(d.concept || []).length} · 실전 ${(d.exam || []).length} | 배점 ${pts[1]}/${pts[2]}/${pts[3]} | 정답 위치 ${ans.join("/")}`);
  warns.forEach((w) => console.log("  ! " + w));
  errs.forEach((e) => console.log("  ✗ " + e));
  if (!errs.length) console.log("  ✓ 형식 이상 없음");
  return { d, bad: errs.length };
}

const [cmd, ...rest] = process.argv.slice(2);
const all = () => (fs.existsSync(WORK) ? fs.readdirSync(WORK).filter((f) => /\.json$/.test(f)).map((f) => path.join(WORK, f)) : []);
if (cmd === "check") {
  let bad = 0;
  for (const f of rest.length ? rest : all()) bad += checkFile(f).bad;
  process.exit(bad ? 1 : 0);
} else if (cmd === "build") {
  if (fs.existsSync(path.join(OUT, "concept")) && !rest.includes("--force")) {
    console.log("data/basic/concept 가 이미 있다 — 올린 뒤라면 줄을 빼거나 순서를 바꾸지 말 것. 다시 만들려면 --force");
    process.exit(1);
  }
  const byEra = {};
  let bad = 0;
  for (const f of all()) { const r = checkFile(f); bad += r.bad; byEra[r.d.era] = r.d; }
  if (bad) { console.log("형식 오류가 있어 만들지 않음"); process.exit(1); }
  fs.mkdirSync(path.join(OUT, "concept"), { recursive: true });
  fs.mkdirSync(path.join(OUT, "exam"), { recursive: true });
  let nc = 0, ne = 0;
  for (const e of ERAS) {
    const d = byEra[e.id] || { concept: [], exam: [] };
    nc += d.concept.length; ne += d.exam.length;
    fs.writeFileSync(path.join(OUT, "concept", e.id + ".js"),
      `// 한국사 기본 개념 · ${e.label} (${e.range}). 한 줄 = [문제, 정답, 오답×3, 해설, 오답 풀이×3]. 새 문제는 맨 아래에 (줄 번호가 오답 노트 id)\n` +
      `window.BANK = window.BANK || {};\nwindow.BANK.${e.id} = [\n` + d.concept.map((r) => "  " + JSON.stringify(r)).join(",\n") + "\n];\n");
    fs.writeFileSync(path.join(OUT, "exam", e.id + ".js"),
      `// 한국사 기본 실전 · ${e.label} (${e.range}). 한 줄 = 문제 하나 {era, points, source, stem, choices[4], answer, notes[4]}. 새 문제는 맨 아래에\n` +
      `window.EXAM = window.EXAM || {};\nwindow.EXAM.${e.id} = [\n` + d.exam.map((q) => "  " + JSON.stringify(q)).join(",\n") + "\n];\n");
  }
  console.log(`data/basic: 개념 ${nc} · 실전 ${ne}`);
} else {
  console.log("node tools/basic-merge.js check [파일...] | build [--force]");
  process.exit(1);
}
