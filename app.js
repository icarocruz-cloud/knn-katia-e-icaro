
const regs = BASE.registros;
const treino = regs.filter(r => r.conjunto === "treino");
const teste = regs.filter(r => r.conjunto === "teste");


const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (v, c = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const $ = id => document.getElementById(id);
const tagClasse = c => `<span class="classe ${c}">${c}</span>`;

const media = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
function mediana(xs) {
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// desvio-padrão: amostral (n-1) por padrão; populacional (n) quando pop = true
function desvio(xs, pop = false) {
  const m = media(xs);
  const sq = xs.reduce((a, x) => a + (x - m) ** 2, 0);
  return Math.sqrt(sq / (xs.length - (pop ? 0 : 1)));
}
function pearson(xs, ys) {
  const mx = media(xs), my = media(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}


const qtdTr = treino.map(r => r.qtd), vlrTr = treino.map(r => r.vlrUnit);
const scaler = {
  mQtd: media(qtdTr), sQtd: desvio(qtdTr, true),   // StandardScaler usa desvio populacional
  mVlr: media(vlrTr), sVlr: desvio(vlrTr, true)
};
const padronizar = (qtd, vlr) => [(qtd - scaler.mQtd) / scaler.sQtd, (vlr - scaler.mVlr) / scaler.sVlr];

function knn(qtd, vlr, k) {
  const [zq, zv] = padronizar(qtd, vlr);
  const vizinhos = treino.map((r, ordem) => {
    const [rq, rv] = padronizar(r.qtd, r.vlrUnit);
    return { r, ordem, zq: rq, zv: rv, dist: Math.hypot(zq - rq, zv - rv) };
  }).sort((a, b) => a.dist - b.dist || a.ordem - b.ordem).slice(0, k);
  const votos = { A: 0, B: 0, C: 0 };
  vizinhos.forEach(v => votos[v.r.classe]++);
  // maior número de votos; empate -> primeira classe em ordem alfabética (mesmo critério do scikit-learn)
  const classe = ["A", "B", "C"].reduce((best, c) => votos[c] > votos[best] ? c : best, "A");
  return { classe, votos, vizinhos, z: [zq, zv] };
}


function lerNumero(texto, nome) {
  let t = (texto || "").trim().replace(/^R\$\s*/i, "");
  if (t === "") return { erro: `O campo ${nome} está vazio.` };
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");   // formato 1.800,50
  if (!/^\d+(\.\d+)?$/.test(t)) return { erro: `${nome} = "${texto.trim()}" não é um número válido. Use só algarismos (ex.: 220 ou 220,50).` };
  const v = Number(t);
  if (v <= 0) return { erro: `${nome} deve ser maior que zero.` };
  return { valor: v };
}


$("id-arquivo").innerHTML = `<code>${BASE.arquivo}</code> (aba <code>${BASE.aba}</code>), cópia original em <code>base/</code>`;
$("id-registros").textContent = `${regs.length} itens (${treino.length} de treino e ${teste.length} de teste no KNN)`;


(function indicadores() {
  const tot = regs.map(r => r.total);
  const m = media(tot), md = mediana(tot), dp = desvio(tot), dpPop = desvio(tot, true), cv = dp / m;
  const r = pearson(regs.map(x => x.qtd), regs.map(x => x.vlrUnit));
  const confere = (calc, ref, casas = 2) => Math.abs(calc - ref) < 0.5 * 10 ** -casas
    ? `<span class="ok">✔ confere</span>` : `<b>diferente</b>`;
  const rTexto = r === null ? "indefinido" : num(r, 4);
  const rForca = r === null ? "" : Math.abs(r) < 0.4 ? "fraca" : Math.abs(r) < 0.7 ? "moderada" : "forte";

  $("cards").innerHTML = `
    <div class="card"><h3>Média (tendência central)</h3>
      <div class="valor">${brl(m)}</div>
      <div class="meta">Variável: TOTAL (QTD × VLR_UNIT) · unidade: R$ por item · n = ${tot.length}</div>
      <div class="conf">Conferência: planilha (01_BASE_TRATADA, “Média por item”) = R$ 5.304,54 ${confere(m, 5304.54)}</div></div>
    <div class="card"><h3>Mediana (tendência central)</h3>
      <div class="valor">${brl(md)}</div>
      <div class="meta">Variável: TOTAL · unidade: R$ · metade dos itens custa menos que isso</div>
      <div class="conf">Conferência: relatório Base Geral × DATASET_03 = R$ 889,05 ${confere(md, 889.05)}</div></div>
    <div class="card"><h3>Desvio-padrão e CV (dispersão)</h3>
      <div class="valor">${brl(dp)}</div>
      <div class="meta">Variável: TOTAL · unidade: R$ · amostral (n−1) · CV = ${num(cv * 100, 1)}% (sem unidade)</div>
      <div class="conf">Conferência: relatório = R$ 10.556,08 e CV 199% ${confere(dp, 10556.08)}<br>
        Populacional (n) = ${brl(dpPop)}, planilha = R$ 10.378,66 ${confere(dpPop, 10378.66)}</div></div>
    <div class="card"><h3>Correlação de Pearson</h3>
      <div class="valor">r = ${rTexto}</div>
      <div class="meta">QTD (unidade do item) × VLR_UNIT (R$) · ${r === null ? "uma das variáveis é constante" : `correlação ${rForca} negativa: a quantidade quase não acompanha o preço unitário`}</div>
      <div class="conf">Conferência: relatório = −0,14 ${confere(r, -0.14)}</div></div>`;
})();


const selItem = $("sel-item");
regs.forEach(r => {
  const o = document.createElement("option");
  o.value = r.id;
  o.textContent = `#${r.id} [${r.conjunto}] ${r.descricao.slice(0, 45)}…`;
  selItem.appendChild(o);
});
selItem.addEventListener("change", () => {
  const r = regs.find(x => x.id == selItem.value);
  if (!r) return;
  $("in-qtd").value = String(r.qtd).replace(".", ",");
  $("in-vlr").value = num(r.vlrUnit);
});

function mostrarErro(msgs) {
  const div = $("resultado");
  div.className = "resultado erro";
  div.innerHTML = `<b>Entrada inválida — a consulta não foi executada.</b><ul>${msgs.map(m => `<li>${m}</li>`).join("")}</ul>`;
  $("interp-dinamica").textContent = "Sem consulta válida no momento.";
}

function consultar() {
  const q = lerNumero($("in-qtd").value, "QTD");
  const v = lerNumero($("in-vlr").value, "VLR_UNIT");
  $("in-qtd").classList.toggle("invalido", !!q.erro);
  $("in-vlr").classList.toggle("invalido", !!v.erro);
  const erros = [q.erro, v.erro].filter(Boolean);
  if (erros.length) return mostrarErro(erros);

  const k = Number($("sel-k").value);
  const res = knn(q.valor, v.valor, k);
  const item = regs.find(x => x.id == selItem.value && x.qtd === q.valor && x.vlrUnit === v.valor);

  let aviso = "";
  if (q.valor > Math.max(...qtdTr) || v.valor > Math.max(...vlrTr))
    aviso = `<p class="nota">⚠ Valor acima do maior valor do treino. O resultado é uma extrapolação e deve ser visto com cautela.</p>`;
  let real = "";
  if (item) real = `<p>Classe ABC real deste item na planilha: ${tagClasse(item.classe)} · conjunto: <b>${item.conjunto}</b>${item.conjunto === "treino" ? " (o próprio item está no treino, então aparece como vizinho com distância 0)" : ""} · ${item.classe === res.classe ? '<span class="ok">previsão igual à classe real</span>' : "<b>previsão diferente da classe real</b>"}</p>`;

  const linhas = res.vizinhos.map((n, i) => `<tr>
      <td>${i + 1}</td><td>#${n.r.id} ${n.r.descricao.slice(0, 55)}</td>
      <td class="num">${num(n.r.qtd, 0)} ${n.r.und}</td><td class="num">${brl(n.r.vlrUnit)}</td>
      <td class="num">${num(n.zq, 3)}</td><td class="num">${num(n.zv, 3)}</td>
      <td class="num"><b>${num(n.dist, 4)}</b></td><td>${tagClasse(n.r.classe)}</td></tr>`).join("");

  const div = $("resultado");
  div.className = "resultado sucesso";
  div.innerHTML = `
    <p class="grande">Classe prevista: ${tagClasse(res.classe)} &nbsp; <span class="nota">(votos: A=${res.votos.A}, B=${res.votos.B}, C=${res.votos.C})</span></p>
    <p>Item consultado: <b>QTD = ${num(q.valor, q.valor % 1 ? 2 : 0)}</b> · <b>VLR_UNIT = ${brl(v.valor)}</b> · <b>k = ${k}</b> ·
      padronizado: z<sub>QTD</sub> = ${num(res.z[0], 3)}, z<sub>VLR</sub> = ${num(res.z[1], 3)}</p>
    ${real}${aviso}
    <p><b>Evidência: os ${k} vizinhos mais próximos no treino</b></p>
    <table><tr><th>#</th><th>Item de treino</th><th class="num">QTD</th><th class="num">VLR_UNIT</th>
      <th class="num">z QTD</th><th class="num">z VLR</th><th class="num">Distância</th><th>Classe</th></tr>${linhas}</table>
    <p class="nota">Padronização (média/desvio do treino): QTD ${num(scaler.mQtd)} ± ${num(scaler.sQtd)}; VLR_UNIT ${brl(scaler.mVlr)} ± ${brl(scaler.sVlr)}.</p>`;

  const total = q.valor * v.valor;
  $("interp-dinamica").innerHTML = `Os ${k} itens históricos mais parecidos em quantidade e preço unitário são, na maioria, classe <b>${res.classe}</b>.
    Isso sugere que o item ${res.classe === "A" ? "merece atenção prioritária na análise do orçamento" : res.classe === "B" ? "tem importância intermediária no orçamento" : "provavelmente pesa pouco no orçamento"}.
    O valor total dele seria ${brl(total)}, ou ${num(total / regs.reduce((a, r) => a + r.total, 0) * 100, 2)}% do orçamento atual (${brl(regs.reduce((a, r) => a + r.total, 0))}).
    A classe ABC definitiva só sai recalculando a curva com o orçamento completo.`;
}

$("bt-consultar").addEventListener("click", consultar);
$("bt-desafio").addEventListener("click", () => {
  selItem.value = ""; $("in-qtd").value = "2"; $("in-vlr").value = "220,00"; $("sel-k").value = "3"; consultar();
});
$("bt-limpar").addEventListener("click", () => {
  selItem.value = ""; $("in-qtd").value = ""; $("in-vlr").value = "";
  $("in-qtd").classList.remove("invalido"); $("in-vlr").classList.remove("invalido");
  $("resultado").className = "resultado vazio";
  $("resultado").innerHTML = "Preencha QTD e VLR_UNIT e clique em <b>Classificar</b>.";
  $("interp-dinamica").textContent = "Faça uma consulta para ver a interpretação do resultado.";
});
["in-qtd", "in-vlr"].forEach(id => $(id).addEventListener("keydown", e => { if (e.key === "Enter") consultar(); }));
$("interp-dinamica").textContent = "Faça uma consulta para ver a interpretação do resultado.";


(function conferencia() {
  const lab = { 3: { acertos: 6, acc: "66,67%" }, 5: { acertos: 7, acc: "77,78%" } };
  let html = "";
  [3, 5].forEach(k => {
    const mat = { A: { A: 0, B: 0, C: 0 }, B: { A: 0, B: 0, C: 0 }, C: { A: 0, B: 0, C: 0 } };
    let acertos = 0;
    const det = teste.map(r => {
      const p = knn(r.qtd, r.vlrUnit, k).classe;
      mat[r.classe][p]++;
      if (p === r.classe) acertos++;
      return `#${r.id}: ${r.classe}→${p}`;
    });
    const ok = acertos === lab[k].acertos;
    html += `<h3>k = ${k}: ${acertos}/${teste.length} acertos (${num(acertos / teste.length * 100)}%) · laboratório: ${lab[k].acertos}/9 (${lab[k].acc}) ${ok ? '<span class="ok">✔ confere</span>' : "<b>não confere</b>"}</h3>
      <table style="width:auto"><tr><th>real \\ previsto</th><th>A</th><th>B</th><th>C</th></tr>
      ${["A", "B", "C"].map(c => `<tr><th>${c}</th><td class="num">${mat[c].A}</td><td class="num">${mat[c].B}</td><td class="num">${mat[c].C}</td></tr>`).join("")}</table>
      <p class="nota">Itens de teste (real→previsto): ${det.join(" · ")}</p>`;
  });
  $("conferencia").innerHTML = html;
})();

$("tab-base").innerHTML = `<tr><th>#</th><th>Item</th><th>Descrição</th><th class="num">QTD</th><th>UND</th>
  <th class="num">VLR_UNIT</th><th class="num">TOTAL</th><th>Classe</th><th>KNN</th></tr>` +
  regs.map(r => `<tr><td>${r.id}</td><td>${r.item}</td><td>${r.descricao}</td><td class="num">${num(r.qtd, 0)}</td>
  <td>${r.und}</td><td class="num">${brl(r.vlrUnit)}</td><td class="num">${brl(r.total)}</td>
  <td>${tagClasse(r.classe)}</td><td><span class="badge">${r.conjunto}</span></td></tr>`).join("");
