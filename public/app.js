const $ = (id) => document.getElementById(id);

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng) {
  const u = Math.max(rng(), Number.EPSILON);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

function quantile(sorted, p) {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

function mean(values) { return values.reduce((a, b) => a + b, 0) / values.length; }
function sd(values) { const m = mean(values); return Math.sqrt(values.reduce((s, x) => s + (x - m) ** 2, 0) / (values.length - 1)); }

function updateParameterFields() {
  const dist = $("distribution").value;
  const fields = {
    "正态分布": '<label>均值 μ<input id="p1" type="number" value="10" step="0.1"></label><label>标准差 σ<input id="p2" type="number" value="2" min="0.01" step="0.1"></label>',
    "指数分布": '<label>尺度参数 θ<input id="p1" type="number" value="2" min="0.01" step="0.1"></label>',
    "均匀分布": '<label>下界 a<input id="p1" type="number" value="0" step="0.1"></label><label>上界 b<input id="p2" type="number" value="10" step="0.1"></label>',
    "伯努利分布": '<label>成功概率 p<input id="p1" type="number" value="0.3" min="0.01" max="0.99" step="0.01"></label>'
  };
  $("parameter-fields").innerHTML = fields[dist];
}

function population(dist, p1, p2) {
  if (dist === "正态分布") {
    if (!(p2 > 0)) throw Error("正态分布的标准差必须大于 0。");
    return { mean: p1, variance: p2 ** 2, draw: (rng) => p1 + p2 * normal(rng) };
  }
  if (dist === "指数分布") {
    if (!(p1 > 0)) throw Error("指数分布的尺度参数必须大于 0。");
    return { mean: p1, variance: p1 ** 2, draw: (rng) => -p1 * Math.log(Math.max(rng(), Number.EPSILON)) };
  }
  if (dist === "均匀分布") {
    if (!(p1 < p2)) throw Error("均匀分布必须满足下界小于上界。");
    return { mean: (p1 + p2) / 2, variance: (p2 - p1) ** 2 / 12, draw: (rng) => p1 + (p2 - p1) * rng() };
  }
  if (!(p1 > 0 && p1 < 1)) throw Error("伯努利分布的成功概率必须介于 0 和 1 之间。");
  return { mean: p1, variance: p1 * (1 - p1), draw: (rng) => (rng() < p1 ? 1 : 0) };
}

function histogram(values, bins = 32) {
  const min = Math.min(...values), max = Math.max(...values);
  const width = Math.max((max - min) / bins, 1e-9);
  const counts = Array(bins).fill(0);
  values.forEach((value) => counts[Math.min(bins - 1, Math.floor((value - min) / width))]++);
  return { x: counts.map((_, i) => min + width * (i + 0.5)), y: counts.map((c) => c / (values.length * width)), width };
}

function runExperiment() {
  const error = $("error"); error.hidden = true;
  try {
    const dist = $("distribution").value;
    const p1 = Number($("p1").value), p2 = $("p2") ? Number($("p2").value) : undefined;
    const n = Number($("sample-size").value), repetitions = Number($("repetitions").value), confidence = Number($("confidence").value) / 100;
    const pop = population(dist, p1, p2), rng = mulberry32(Number($("seed").value) >>> 0);
    const means = [], intervals = [];
    const z = confidence >= 0.99 ? 2.576 : confidence >= 0.98 ? 2.326 : confidence >= 0.97 ? 2.17 : confidence >= 0.96 ? 2.054 : confidence >= 0.95 ? 1.96 : confidence >= 0.9 ? 1.645 : 1.282;
    for (let i = 0; i < repetitions; i++) {
      const sample = Array.from({ length: n }, () => pop.draw(rng));
      const m = mean(sample), s = sd(sample), margin = z * s / Math.sqrt(n);
      means.push(m); intervals.push({ lower: m - margin, upper: m + margin, covered: m - margin <= pop.mean && pop.mean <= m + margin });
    }
    const average = mean(means), empiricalSe = sd(means), theoreticalSe = Math.sqrt(pop.variance / n);
    const coverage = intervals.filter((x) => x.covered).length / repetitions;
    $("population-mean").textContent = pop.mean.toFixed(4);
    $("means-average").textContent = average.toFixed(4);
    $("bias").textContent = `偏差 ${average - pop.mean >= 0 ? "+" : ""}${(average - pop.mean).toFixed(4)}`;
    $("empirical-se").textContent = empiricalSe.toFixed(4);
    $("theoretical-se").textContent = `理论值 ${theoreticalSe.toFixed(4)}`;
    $("coverage").textContent = `${(coverage * 100).toFixed(1)}%`;
    $("target-coverage").textContent = `目标 ${(confidence * 100).toFixed(0)}%`;
    $("explanation-text").textContent = `本次从${dist}中重复抽样 ${repetitions} 次，每组 ${n} 个观测值。样本均值的经验标准误为 ${empiricalSe.toFixed(4)}，理论值为 σ/√n = ${theoreticalSe.toFixed(4)}。标称 ${(confidence * 100).toFixed(0)}% 的区间在本次模拟中有 ${(coverage * 100).toFixed(1)}% 覆盖真实均值；重复次数更多时，该比例通常会更接近标称置信水平。`;
    const hist = histogram(means), xMin = Math.min(...means) - theoreticalSe, xMax = Math.max(...means) + theoreticalSe;
    const curveX = Array.from({ length: 180 }, (_, i) => xMin + (xMax - xMin) * i / 179);
    const curveY = curveX.map((x) => Math.exp(-0.5 * ((x - pop.mean) / theoreticalSe) ** 2) / (theoreticalSe * Math.sqrt(2 * Math.PI)));
    Plotly.react("sampling-chart", [
      { x: hist.x, y: hist.y, type: "bar", name: "模拟样本均值", marker: { color: "#4f8bf9" }, width: hist.width * .92 },
      { x: curveX, y: curveY, type: "scatter", mode: "lines", name: "CLT 正态近似", line: { color: "#e85d75", width: 3 } }
    ], { title: "样本均值的抽样分布", xaxis: { title: "样本均值" }, yaxis: { title: "密度" }, shapes: [{ type: "line", x0: pop.mean, x1: pop.mean, y0: 0, y1: Math.max(...hist.y, ...curveY), line: { dash: "dash", color: "#172033" } }], margin: { l: 58, r: 20, t: 55, b: 55 }, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)", legend: { orientation: "h" } }, { responsive: true });
    const shown = intervals.slice(0, 60), traces = shown.map((item, i) => ({ x: [item.lower, item.upper], y: [i + 1, i + 1], type: "scatter", mode: "lines+markers", showlegend: false, line: { color: item.covered ? "#2a9d8f" : "#e76f51", width: 2 }, marker: { size: 5 } }));
    Plotly.react("interval-chart", traces, { title: `前 ${shown.length} 组样本的置信区间（绿：覆盖；红：未覆盖）`, xaxis: { title: "均值" }, yaxis: { title: "重复抽样编号", autorange: "reversed" }, shapes: [{ type: "line", x0: pop.mean, x1: pop.mean, y0: 0, y1: shown.length + 1, line: { dash: "dash", color: "#172033" } }], margin: { l: 65, r: 20, t: 55, b: 55 }, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)" }, { responsive: true });
  } catch (e) { error.textContent = `参数设置有误：${e.message}`; error.hidden = false; }
}

function syncOutputs() {
  $("sample-size-value").textContent = $("sample-size").value;
  $("repetitions-value").textContent = $("repetitions").value;
  $("confidence-value").textContent = `${$("confidence").value}%`;
}

$("distribution").addEventListener("change", () => { updateParameterFields(); runExperiment(); });
["sample-size", "repetitions", "confidence"].forEach((id) => $(id).addEventListener("input", syncOutputs));
$("run").addEventListener("click", runExperiment);
updateParameterFields(); syncOutputs(); runExperiment();
