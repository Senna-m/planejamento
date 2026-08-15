(function(){
  const DIA_NOMES = {0:'Dom',1:'Seg',2:'Ter',3:'Qua',4:'Qui',5:'Sex',6:'Sáb'};
  const CORES = ['#3F7A5C','#20304D','#B34A4A','#C77D2E','#6B5B95','#2F86A6'];

  let turmas = [];
  let planejamentos = [];
  let atividades = [];
  let currentWeekStart = mondayOf(new Date());
  let editingTurmaColor = CORES[0];

  // ---------- storage helpers ----------
  async function load(key){
    try{
      if (window.storage && typeof window.storage.get === 'function') {
        const r = await window.storage.get(key, false);
        if (r && r.value !== undefined && r.value !== null) return JSON.parse(r.value);
        return [];
      }

      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    }catch(e){ return []; }
  }

  async function save(key, value){
    try{
      if (window.storage && typeof window.storage.set === 'function') {
        const r = await window.storage.set(key, JSON.stringify(value), false);
        if(!r) toast('Não foi possível salvar. Tente novamente.');
        return;
      }

      localStorage.setItem(key, JSON.stringify(value));
    }catch(e){ toast('Erro ao salvar dados.'); }
  }

  function toast(msg){
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(()=>t.classList.remove('show'), 2200);
  }

  function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }

  // ---------- date helpers ----------
  function mondayOf(date){
    const d = new Date(date);
    const day = d.getDay(); // 0=Dom
    const diff = (day === 0) ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(0,0,0,0);
    return d;
  }
  function fmtISO(d){
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  function fmtBR(d){
    return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0');
  }
  function addDays(d, n){
    const nd = new Date(d);
    nd.setDate(nd.getDate()+n);
    return nd;
  }
  function isSameDay(a,b){ return fmtISO(a)===fmtISO(b); }

  // ---------- tabs ----------
  document.querySelectorAll('.tab-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-'+btn.dataset.tab).classList.add('active');
    });
  });
  function goToTab(name){
    document.querySelector('.tab-btn[data-tab="'+name+'"]').click();
  }

  // ---------- TURMAS ----------
  const turmaColorWrap = document.getElementById('turmaCores');
  CORES.forEach(c=>{
    const sw = document.createElement('div');
    sw.className = 'swatch';
    sw.style.background = c;
    sw.addEventListener('click', ()=>{
      editingTurmaColor = c;
      document.querySelectorAll('#turmaCores .swatch').forEach(s=>s.classList.remove('selected'));
      sw.classList.add('selected');
    });
    turmaColorWrap.appendChild(sw);
  });
  document.querySelectorAll('#turmaCores .swatch')[0].classList.add('selected');

  document.getElementById('formTurma').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const id = document.getElementById('turmaId').value || uid();
    const nome = document.getElementById('turmaNome').value.trim();
    const dias = Array.from(document.querySelectorAll('#turmaDias input:checked')).map(i=>parseInt(i.value));
    if(!nome){ toast('Dê um nome para a turma.'); return; }
    if(dias.length===0){ toast('Marque ao menos um dia de aula.'); return; }
    const existingIdx = turmas.findIndex(t=>t.id===id);
    const turma = { id, nome, dias, cor: editingTurmaColor };
    if(existingIdx>=0) turmas[existingIdx] = turma; else turmas.push(turma);
    await save('turmas', turmas);
    resetTurmaForm();
    renderAll();
    toast('Turma salva.');
  });

  document.getElementById('cancelTurmaEdit').addEventListener('click', resetTurmaForm);
  function resetTurmaForm(){
    document.getElementById('turmaId').value = '';
    document.getElementById('turmaNome').value = '';
    document.querySelectorAll('#turmaDias input').forEach(i=>i.checked=false);
    editingTurmaColor = CORES[0];
    document.querySelectorAll('#turmaCores .swatch').forEach((s,i)=>s.classList.toggle('selected', i===0));
    document.getElementById('cancelTurmaEdit').style.display='none';
  }

  function editTurma(id){
    const t = turmas.find(x=>x.id===id);
    if(!t) return;
    document.getElementById('turmaId').value = t.id;
    document.getElementById('turmaNome').value = t.nome;
    document.querySelectorAll('#turmaDias input').forEach(i=> i.checked = t.dias.includes(parseInt(i.value)));
    editingTurmaColor = t.cor;
    document.querySelectorAll('#turmaCores .swatch').forEach(s=>s.classList.toggle('selected', s.style.background===hexToRgbLoose(t.cor)));
    document.getElementById('cancelTurmaEdit').style.display='inline-block';
    goToTab('turmas');
    window.scrollTo({top:0, behavior:'smooth'});
  }
  function hexToRgbLoose(hex){
    // browsers normalize inline style.background to rgb(); build matching string
    const c = hex.replace('#','');
    const r = parseInt(c.substring(0,2),16), g = parseInt(c.substring(2,4),16), b = parseInt(c.substring(4,6),16);
    return 'rgb('+r+', '+g+', '+b+')';
  }

  async function deleteTurma(id){
    if(!confirm('Excluir esta turma? Planejamentos e atividades ligados a ela não serão excluídos, mas ficarão sem turma associada.')) return;
    turmas = turmas.filter(t=>t.id!==id);
    await save('turmas', turmas);
    renderAll();
    toast('Turma excluída.');
  }

  function renderTurmasList(){
    const wrap = document.getElementById('listaTurmas');
    if(turmas.length===0){
      wrap.innerHTML = '<div class="empty-state"><div class="big">Nenhuma turma cadastrada</div>Adicione sua primeira turma acima para começar.</div>';
      return;
    }
    wrap.innerHTML = turmas.map(t=>`
      <div class="list-item" style="--turma-color:${t.cor}">
        <div class="li-head">
          <div>
            <p class="li-title">${escapeHtml(t.nome)}</p>
            <div class="li-meta">${t.dias.slice().sort().map(d=>DIA_NOMES[d]).join(' · ')}</div>
          </div>
          <div class="li-actions">
            <button onclick="app.editTurma('${t.id}')">Editar</button>
            <button onclick="app.deleteTurma('${t.id}')">Excluir</button>
          </div>
        </div>
      </div>
    `).join('');
  }

  // ---------- selects de turma (planejamento / atividade / filtros) ----------
  function fillTurmaSelects(){
    const opts = turmas.map(t=>`<option value="${t.id}">${escapeHtml(t.nome)}</option>`).join('');
    document.getElementById('planTurma').innerHTML = opts || '<option value="">Cadastre uma turma primeiro</option>';
    document.getElementById('atvTurma').innerHTML = opts || '<option value="">Cadastre uma turma primeiro</option>';
    document.getElementById('filterPlanTurma').innerHTML = '<option value="">Todas as turmas</option>' + opts;
    document.getElementById('filterAtvTurma').innerHTML = '<option value="">Todas as turmas</option>' + opts;
  }

  // ---------- PLANEJAMENTOS ----------
  document.getElementById('formPlanejamento').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const id = document.getElementById('planId').value || uid();
    const turmaId = document.getElementById('planTurma').value;
    const dataRef = document.getElementById('planSemana').value;
    const titulo = document.getElementById('planTitulo').value.trim();
    const conteudo = document.getElementById('planConteudo').value.trim();
    if(!turmaId){ toast('Cadastre e selecione uma turma.'); return; }
    if(!dataRef || !titulo){ toast('Preencha semana e título.'); return; }
    const semanaInicio = fmtISO(mondayOf(new Date(dataRef+'T00:00:00')));
    const idx = planejamentos.findIndex(p=>p.id===id);
    const plano = { id, turmaId, semanaInicio, titulo, conteudo };
    if(idx>=0) planejamentos[idx]=plano; else planejamentos.push(plano);
    await save('planejamentos', planejamentos);
    resetPlanForm();
    renderAll();
    toast('Planejamento salvo.');
  });
  document.getElementById('cancelPlanEdit').addEventListener('click', resetPlanForm);
  function resetPlanForm(){
    document.getElementById('planId').value='';
    document.getElementById('planTitulo').value='';
    document.getElementById('planConteudo').value='';
    document.getElementById('planSemana').value='';
    document.getElementById('cancelPlanEdit').style.display='none';
  }
  function editPlano(id){
    const p = planejamentos.find(x=>x.id===id);
    if(!p) return;
    document.getElementById('planId').value = p.id;
    document.getElementById('planTurma').value = p.turmaId;
    document.getElementById('planSemana').value = p.semanaInicio;
    document.getElementById('planTitulo').value = p.titulo;
    document.getElementById('planConteudo').value = p.conteudo;
    document.getElementById('cancelPlanEdit').style.display='inline-block';
    goToTab('planejamentos');
    window.scrollTo({top:0, behavior:'smooth'});
  }
  async function deletePlano(id){
    if(!confirm('Excluir este planejamento?')) return;
    planejamentos = planejamentos.filter(p=>p.id!==id);
    await save('planejamentos', planejamentos);
    renderAll();
    toast('Planejamento excluído.');
  }
  function quickAddPlano(turmaId, semanaInicioISO){
    resetPlanForm();
    document.getElementById('planTurma').value = turmaId;
    document.getElementById('planSemana').value = semanaInicioISO;
    goToTab('planejamentos');
    document.getElementById('planTitulo').focus();
    window.scrollTo({top:0, behavior:'smooth'});
  }

  document.getElementById('filterPlanTurma').addEventListener('change', renderPlanejamentosList);

  function renderPlanejamentosList(){
    const filtro = document.getElementById('filterPlanTurma').value;
    let list = planejamentos.slice().sort((a,b)=> b.semanaInicio.localeCompare(a.semanaInicio));
    if(filtro) list = list.filter(p=>p.turmaId===filtro);
    const wrap = document.getElementById('listaPlanejamentos');
    if(list.length===0){
      wrap.innerHTML = '<div class="empty-state"><div class="big">Nenhum planejamento aqui</div>Use o formulário acima para adicionar o que será ensinado em cada semana.</div>';
      return;
    }
    wrap.innerHTML = list.map(p=>{
      const t = turmas.find(x=>x.id===p.turmaId);
      const cor = t ? t.cor : '#999';
      const nome = t ? t.nome : 'Turma removida';
      const inicio = new Date(p.semanaInicio+'T00:00:00');
      const fim = addDays(inicio,5);
      return `
      <div class="list-item" style="--turma-color:${cor}">
        <div class="li-head">
          <div>
            <p class="li-title">${escapeHtml(p.titulo)}</p>
            <div class="li-meta">${escapeHtml(nome)} · semana de ${fmtBR(inicio)} a ${fmtBR(fim)}</div>
          </div>
          <div class="li-actions">
            <button onclick="app.editPlano('${p.id}')">Editar</button>
            <button onclick="app.deletePlano('${p.id}')">Excluir</button>
          </div>
        </div>
        ${p.conteudo ? `<div class="li-body">${escapeHtml(p.conteudo)}</div>` : ''}
      </div>`;
    }).join('');
  }

  // ---------- ATIVIDADES ----------
  document.getElementById('formAtividade').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const id = document.getElementById('atvId').value || uid();
    const turmaId = document.getElementById('atvTurma').value;
    const tipo = document.getElementById('atvTipo').value;
    const data = document.getElementById('atvData').value;
    const titulo = document.getElementById('atvTitulo').value.trim();
    const valor = document.getElementById('atvValor').value.trim();
    const descricao = document.getElementById('atvDescricao').value.trim();
    if(!turmaId){ toast('Cadastre e selecione uma turma.'); return; }
    if(!data || !titulo){ toast('Preencha data e título.'); return; }
    const idx = atividades.findIndex(a=>a.id===id);
    const atv = { id, turmaId, tipo, data, titulo, valor, descricao };
    if(idx>=0) atividades[idx]=atv; else atividades.push(atv);
    await save('atividades', atividades);
    resetAtvForm();
    renderAll();
    toast('Salvo.');
  });
  document.getElementById('cancelAtvEdit').addEventListener('click', resetAtvForm);
  function resetAtvForm(){
    document.getElementById('atvId').value='';
    document.getElementById('atvTitulo').value='';
    document.getElementById('atvValor').value='';
    document.getElementById('atvDescricao').value='';
    document.getElementById('atvData').value='';
    document.getElementById('atvTipo').value='atividade';
    document.getElementById('cancelAtvEdit').style.display='none';
  }
  function editAtv(id){
    const a = atividades.find(x=>x.id===id);
    if(!a) return;
    document.getElementById('atvId').value=a.id;
    document.getElementById('atvTurma').value=a.turmaId;
    document.getElementById('atvTipo').value=a.tipo;
    document.getElementById('atvData').value=a.data;
    document.getElementById('atvTitulo').value=a.titulo;
    document.getElementById('atvValor').value=a.valor||'';
    document.getElementById('atvDescricao').value=a.descricao||'';
    document.getElementById('cancelAtvEdit').style.display='inline-block';
    goToTab('atividades');
    window.scrollTo({top:0, behavior:'smooth'});
  }
  async function deleteAtv(id){
    if(!confirm('Excluir este item?')) return;
    atividades = atividades.filter(a=>a.id!==id);
    await save('atividades', atividades);
    renderAll();
    toast('Excluído.');
  }
  document.getElementById('filterAtvTurma').addEventListener('change', renderAtividadesList);
  document.getElementById('filterAtvTipo').addEventListener('change', renderAtividadesList);

  function renderAtividadesList(){
    const fT = document.getElementById('filterAtvTurma').value;
    const fTipo = document.getElementById('filterAtvTipo').value;
    let list = atividades.slice().sort((a,b)=> a.data.localeCompare(b.data));
    if(fT) list = list.filter(a=>a.turmaId===fT);
    if(fTipo) list = list.filter(a=>a.tipo===fTipo);
    const wrap = document.getElementById('listaAtividades');
    if(list.length===0){
      wrap.innerHTML = '<div class="empty-state"><div class="big">Nada por aqui ainda</div>Adicione atividades e avaliações usando o formulário acima.</div>';
      return;
    }
    wrap.innerHTML = list.map(a=>{
      const t = turmas.find(x=>x.id===a.turmaId);
      const cor = t? t.cor : '#999';
      const nome = t? t.nome : 'Turma removida';
      const d = new Date(a.data+'T00:00:00');
      return `
      <div class="list-item" style="--turma-color:${cor}">
        <div class="li-head">
          <div>
            <span class="tag-pill ${a.tipo==='avaliacao'?'tipo-avaliacao':''}">${a.tipo==='avaliacao'?'Avaliação':'Atividade'}</span>
            <p class="li-title" style="display:inline; margin-left:6px;">${escapeHtml(a.titulo)}</p>
            <div class="li-meta">${escapeHtml(nome)} · ${fmtBR(d)}${a.valor? ' · '+escapeHtml(a.valor):''}</div>
          </div>
          <div class="li-actions">
            <button onclick="app.editAtv('${a.id}')">Editar</button>
            <button onclick="app.deleteAtv('${a.id}')">Excluir</button>
          </div>
        </div>
        ${a.descricao? `<div class="li-body">${escapeHtml(a.descricao)}</div>`:''}
      </div>`;
    }).join('');
  }

  // ---------- SEMANA ----------
  document.getElementById('prevWeek').addEventListener('click', ()=>{ currentWeekStart = addDays(currentWeekStart,-7); renderWeek(); });
  document.getElementById('nextWeek').addEventListener('click', ()=>{ currentWeekStart = addDays(currentWeekStart,7); renderWeek(); });
  document.getElementById('todayWeek').addEventListener('click', ()=>{ currentWeekStart = mondayOf(new Date()); renderWeek(); });

  function renderWeek(){
    const fim = addDays(currentWeekStart,5);
    document.getElementById('weekRange').textContent = fmtBR(currentWeekStart)+' – '+fmtBR(fim);
    const semanaInicioISO = fmtISO(currentWeekStart);
    const grid = document.getElementById('weekGrid');

    if(turmas.length===0){
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><div class="big">Cadastre suas turmas primeiro</div>Vá até a aba "Turmas" para adicionar as turmas e os dias em que dão aula.</div>';
      return;
    }

    let html = '';
    for(let i=0;i<6;i++){ // Seg..Sáb
      const dayDate = addDays(currentWeekStart, i);
      const weekday = dayDate.getDay();
      const turmasDoDia = turmas.filter(t=>t.dias.includes(weekday));
      const atividadesDoDia = atividades.filter(a=>a.data===fmtISO(dayDate));
      const isToday = isSameDay(dayDate, new Date());

      let dayContent = '';
      if(turmasDoDia.length===0){
        dayContent = '<div class="empty-day">Sem aula</div>';
      } else {
        dayContent = turmasDoDia.map(t=>{
          const temPlano = planejamentos.some(p=>p.turmaId===t.id && p.semanaInicio===semanaInicioISO);
          const statusHtml = temPlano
            ? `<span class="status-chip status-ok">✓ Planejado</span>`
            : `<span class="status-chip status-pending" onclick="app.quickAddPlano('${t.id}','${semanaInicioISO}')">Falta planejar →</span>`;
          return `<div class="turma-card" style="--turma-color:${t.cor}">
              <div class="tname">${escapeHtml(t.nome)}</div>
              ${statusHtml}
            </div>`;
        }).join('');
      }
      const atvHtml = atividadesDoDia.map(a=>`<span class="act-chip">${a.tipo==='avaliacao'?'Avaliação':'Atividade'}: ${escapeHtml(a.titulo)}</span>`).join('');

      html += `<div class="day-col ${isToday?'is-today':''}">
          <h3>${DIA_NOMES[weekday]} <span class="date">${fmtBR(dayDate)}</span></h3>
          ${dayContent}
          ${atvHtml}
        </div>`;
    }
    grid.innerHTML = html;
  }

  // ---------- reset ----------
  document.getElementById('resetAll').addEventListener('click', async ()=>{
    if(!confirm('Isso vai apagar TODAS as turmas, planejamentos e atividades salvos. Continuar?')) return;
    turmas = []; planejamentos = []; atividades = [];
    await save('turmas', turmas);
    await save('planejamentos', planejamentos);
    await save('atividades', atividades);
    renderAll();
    toast('Todos os dados foram apagados.');
  });

  function escapeHtml(s){
    return (s||'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function renderAll(){
    fillTurmaSelects();
    renderTurmasList();
    renderPlanejamentosList();
    renderAtividadesList();
    renderWeek();
  }

  window.app = { editTurma, deleteTurma, editPlano, deletePlano, quickAddPlano, editAtv, deleteAtv };

  async function init(){
    turmas = await load('turmas');
    planejamentos = await load('planejamentos');
    atividades = await load('atividades');
    renderAll();
  }
  init();
})();