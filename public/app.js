const $ = (id) => document.getElementById(id);

function logGamma(z) {
  const cof = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
  let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) { y += 1; ser += cof[j] / y; }
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function logBeta(a, b) { return logGamma(a) + logGamma(b) - logGamma(a + b); }
function betaPdf(x, a, b) { if (x <= 0 || x >= 1) return 0; return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - logBeta(a, b)); }
function betaCdf(x, a, b) {
  const steps = 800, end = Math.min(Math.max(x, 0), 1); if (end === 0) return 0;
  const h = end / steps; let sum = 0;
  for (let i = 0; i <= steps; i++) { const weight = i === 0 || i === steps ? 1 : i % 2 === 0 ? 2 : 4; sum += weight * betaPdf(Math.min(0.999999, Math.max(0.000001, i * h)), a, b); }
  return Math.min(1, sum * h / 3);
}
function betaQuantile(p, a, b) { let lo = 0, hi = 1; for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (betaCdf(mid, a, b) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; }
function chooseLog(n, k) { return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1); }
function predictivePmf(k, m, a, b) { return Math.exp(chooseLog(m, k) + logBeta(a + k, b + m - k) - logBeta(a, b)); }
function syncOutputs() { [["alpha","alpha-value"],["beta","beta-value"],["success","success-value"],["failure","failure-value"],["credible","credible-value"],["future","future-value"]].forEach(([a,b]) => { $(b).textContent = a === "credible" ? `${$(a).value}%` : $(a).value; }); }
function run() {
  const a = Number($("alpha").value), b = Number($("beta").value), s = Number($("success").value), f = Number($("failure").value), level = Number($("credible").value) / 100, m = Number($("future").value);
  const pa = a + s, pb = b + f, priorMean = a / (a + b), postMean = pa / (pa + pb), tail = (1 - level) / 2, lower = betaQuantile(tail, pa, pb), upper = betaQuantile(1 - tail, pa, pb);
  const x = Array.from({length:301},(_,i)=>0.001 + i * 0.998 / 300), prior = x.map(v=>betaPdf(v,a,b)), posterior=x.map(v=>betaPdf(v,pa,pb));
  const y = Array.from({length:m+1},(_,i)=>i), pmf=y.map(k=>predictivePmf(k,m,pa,pb)), mode=y[pmf.indexOf(Math.max(...pmf))], probabilityMoreHalf=pmf.filter((_,k)=>k>m/2).reduce((sum,v)=>sum+v,0);
  $("prior-mean").textContent=priorMean.toFixed(3); $("prior-strength").textContent=`先验等价样本量 α+β = ${(a+b).toFixed(1)}`;
  $("posterior-mean").textContent=postMean.toFixed(3); $("posterior-strength").textContent=`后验参数 Beta(${pa.toFixed(1)}, ${pb.toFixed(1)})`;
  $("credible-interval").textContent=`[${lower.toFixed(3)}, ${upper.toFixed(3)}]`; $("credible-label").textContent=`${(level*100).toFixed(0)}% 等尾可信区间`;
  $("predictive-mean").textContent=`${(m*postMean).toFixed(1)} / ${m}`; $("predictive-probability").textContent=`未来成功超过一半的概率 ${(probabilityMoreHalf*100).toFixed(1)}%`;
  $("explanation").textContent=`更新前，你对成功概率 θ 的平均判断为 ${priorMean.toFixed(3)}。获得 ${s} 次成功和 ${f} 次失败后，后验均值变为 ${postMean.toFixed(3)}。${(a+b)>s+f ? "当前先验强度高于观测量，因此后验仍明显受到先验影响。" : "当前观测量不小于先验强度，因此数据对后验的影响更明显。"} 对未来 ${m} 次试验，最可能出现 ${mode} 次成功。`;
  Plotly.react("density-chart",[{x,y:prior,type:"scatter",mode:"lines",name:`先验 Beta(${a}, ${b})`,line:{color:"#7b8ab3",width:2,dash:"dot"}},{x,y:posterior,type:"scatter",mode:"lines",name:`后验 Beta(${pa}, ${pb})`,line:{color:"#176bce",width:3}}],{title:"先验分布与后验分布",xaxis:{title:"成功概率 θ",range:[0,1]},yaxis:{title:"概率密度"},shapes:[{type:"rect",x0:lower,x1:upper,y0:0,y1:Math.max(...posterior),fillcolor:"rgba(22,139,138,.14)",line:{width:0}}],annotations:[{x:postMean,y:Math.max(...posterior)*.9,text:`后验均值 ${postMean.toFixed(3)}`,showarrow:true,arrowhead:2}],margin:{l:60,r:20,t:55,b:55},paper_bgcolor:"rgba(0,0,0,0)",plot_bgcolor:"rgba(0,0,0,0)",legend:{orientation:"h"}},{responsive:true});
  Plotly.react("predictive-chart",[{x:y,y:pmf,type:"bar",name:"Beta-Binomial 预测概率",marker:{color:"#168b8a"}}],{title:`未来 ${m} 次试验中的成功次数预测分布`,xaxis:{title:"未来成功次数"},yaxis:{title:"预测概率"},shapes:[{type:"line",x0:m*postMean,x1:m*postMean,y0:0,y1:Math.max(...pmf),line:{dash:"dash",color:"#172033"}}],margin:{l:60,r:20,t:55,b:55},paper_bgcolor:"rgba(0,0,0,0)",plot_bgcolor:"rgba(0,0,0,0)"},{responsive:true});
}
[["alpha","input"],["beta","input"],["success","input"],["failure","input"],["credible","input"],["future","input"]].forEach(([id,event])=>$(id).addEventListener(event,syncOutputs)); $("run").addEventListener("click",run); syncOutputs(); run();
