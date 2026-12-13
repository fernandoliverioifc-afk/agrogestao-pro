// =========================================================
// CONFIGURAÇÃO DO SUPABASE (Substitua pelas suas chaves)
// =========================================================
const SUPABASE_URL = "sb_publishable_FNHoRTGNwEc3jopFV-yd8g_bC-2yJ9f";
const SUPABASE_ANON_KEY = "sb_secret_O5vRpDtHWvLoYPaEJ4cbOw_Hu2TNLRq";
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let authMode = 'login';
let listaProdutos = [];
let listaManejos = [];

// Inicialização
document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('manejo-data').valueAsDate = new Date();
  const { data: { session } } = await sb.auth.getSession();
  if (session) iniciarSessao(session.user);
});

// ================= AUTENTICAÇÃO =================
function switchAuthTab(mode) {
  authMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-register').classList.toggle('active', mode === 'register');
  document.getElementById('terms-box').classList.toggle('hidden', mode === 'login');
  document.getElementById('auth-submit-btn').textContent = mode === 'login' ? 'Entrar no Sistema' : 'Criar Conta Gratuita';
  document.getElementById('auth-message').textContent = '';
}

async function handleAuth(e) {
  e.preventDefault();
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const msg = document.getElementById('auth-message');

  if (authMode === 'register') {
    if (!document.getElementById('accept-terms').checked) {
      msg.textContent = 'Você precisa aceitar os Termos de Uso e Política de Privacidade.';
      return;
    }
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) { msg.textContent = 'Erro ao cadastrar: ' + error.message; return; }
    if (data.user) iniciarSessao(data.user);
  } else {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { msg.textContent = 'E-mail ou senha inválidos.'; return; }
    iniciarSessao(data.user);
  }
}

async function iniciarSessao(user) {
  currentUser = user;
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  document.getElementById('user-email-display').textContent = user.email;
  await carregarDados();
}

async function logout() {
  await sb.auth.signOut();
  location.reload();
}

async function atualizarSenha(e) {
  e.preventDefault();
  const newPassword = document.getElementById('nova-senha').value;
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) return alert('Erro ao atualizar senha: ' + error.message);
  alert('Senha atualizada com sucesso!');
  closeModal('modal-security');
}

// ================= CARREGAMENTO DE DADOS =================
async function carregarDados() {
  const { data: prods } = await sb.from('produtos').select('*').order('nome');
  const { data: mans } = await sb.from('manejos').select('*').order('data', { ascending: false });
  listaProdutos = prods || [];
  listaManejos = mans || [];
  renderizarEstoque();
  renderizarManejos();
}

// ================= ESTOQUE =================
function switchStockTab(tab) {
  document.getElementById('stock-tab-new').classList.toggle('active', tab === 'new');
  document.getElementById('stock-tab-restock').classList.toggle('active', tab === 'restock');
  document.getElementById('form-new-product').classList.toggle('hidden', tab !== 'new');
  document.getElementById('form-restock-product').classList.toggle('hidden', tab !== 'restock');
}

async function cadastrarProduto(e) {
  e.preventDefault();
  const nome = document.getElementById('prod-nome').value.trim();
  const unidade = document.getElementById('prod-unidade').value;
  const qtd = parseFloat(document.getElementById('prod-qtd').value);
  const tipoValor = document.getElementById('prod-tipo-valor').value;
  const valor = parseFloat(document.getElementById('prod-valor').value);

  const custoUnitario = tipoValor === 'total' ? (valor / qtd) : valor;

  const { error } = await sb.from('produtos').insert([{
    user_id: currentUser.id, nome, unidade, quantidade: qtd, custo_unitario: custoUnitario
  }]);

  if (error) return alert('Erro ao salvar produto: ' + error.message);
  e.target.reset();
  await carregarDados();
}

async function reabastecerProduto(e) {
  e.preventDefault();
  const prodId = document.getElementById('restock-prod-id').value;
  const qtdAdd = parseFloat(document.getElementById('restock-qtd').value);
  const tipoValor = document.getElementById('restock-tipo-valor').value;
  const valor = parseFloat(document.getElementById('restock-valor').value);

  const prod = listaProdutos.find(p => p.id === prodId);
  if (!prod) return;

  const valorTotalCompra = tipoValor === 'total' ? valor : (valor * qtdAdd);
  const valorAtualEstoque = Number(prod.quantidade) * Number(prod.custo_unitario);
  const novaQtd = Number(prod.quantidade) + qtdAdd;
  const novoCustoMedio = (valorAtualEstoque + valorTotalCompra) / novaQtd;

  const { error } = await sb.from('produtos')
    .update({ quantidade: novaQtd, custo_unitario: novoCustoMedio })
    .eq('id', prodId);

  if (error) return alert('Erro ao reabastecer: ' + error.message);
  e.target.reset();
  await carregarDados();
}

async function excluirProduto(id) {
  if (!confirm('Excluir este produto do estoque?')) return;
  await sb.from('produtos').delete().eq('id', id);
  await carregarDados();
}

function renderizarEstoque() {
  const tbody = document.getElementById('tabela-estoque');
  const selRestock = document.getElementById('restock-prod-id');
  const selManejo = document.getElementById('manejo-prod-id');

  tbody.innerHTML = '';
  selRestock.innerHTML = '<option value="">Selecione o produto...</option>';
  selManejo.innerHTML = '<option value="">Selecione o produto...</option>';

  listaProdutos.forEach(p => {
    const qtd = Number(p.quantidade);
    const custoUnit = Number(p.custo_unitario);
    const totalVal = qtd * custoUnit;

    tbody.innerHTML += `
      <tr>
        <td><strong>${p.nome}</strong></td>
        <td>${qtd.toFixed(2)} ${p.unidade}</td>
        <td>R$ ${custoUnit.toFixed(2)} / ${p.unidade}</td>
        <td>R$ ${totalVal.toFixed(2)}</td>
        <td><button class="btn-del" onclick="excluirProduto('${p.id}')">Excluir</button></td>
      </tr>
    `;

    const opt = `<option value="${p.id}">${p.nome} (${qtd.toFixed(2)} ${p.unidade})</option>`;
    selRestock.innerHTML += opt;
    if (qtd > 0) selManejo.innerHTML += opt;
  });
}

// ================= MANEJO / APLICAÇÃO =================
async function lancarManejo(e) {
  e.preventDefault();
  const prodId = document.getElementById('manejo-prod-id').value;
  const talhao = document.getElementById('manejo-talhao').value.trim();
  const qtdUsada = parseFloat(document.getElementById('manejo-qtd').value);
  const data = document.getElementById('manejo-data').value;

  const prod = listaProdutos.find(p => p.id === prodId);
  if (!prod) return alert('Selecione um produto válido.');
  if (qtdUsada > Number(prod.quantidade)) {
    return alert(`Estoque insuficiente! Disponível: ${Number(prod.quantidade).toFixed(2)} ${prod.unidade}`);
  }

  const custoTotal = qtdUsada * Number(prod.custo_unitario);
  const novaQtdEstoque = Number(prod.quantidade) - qtdUsada;

  const { error: errManejo } = await sb.from('manejos').insert([{
    user_id: currentUser.id,
    data,
    talhao,
    produto_id: prod.id,
    produto_nome: prod.nome,
    unidade: prod.unidade,
    qtd_usada: qtdUsada,
    custo_total: custoTotal
  }]);

  if (errManejo) return alert('Erro ao lançar manejo: ' + errManejo.message);

  await sb.from('produtos').update({ quantidade: novaQtdEstoque }).eq('id', prod.id);
  e.target.reset();
  document.getElementById('manejo-data').valueAsDate = new Date();
  await carregarDados();
}

async function excluirManejo(id) {
  if (!confirm('Remover este registro de manejo?')) return;
  await sb.from('manejos').delete().eq('id', id);
  await carregarDados();
}

function renderizarManejos() {
  const filtroSelect = document.getElementById('filtro-talhao');
  const talhaoSelecionado = filtroSelect.value;

  // Atualizar lista única de talhões no filtro
  const talhoesUnicos = [...new Set(listaManejos.map(m => m.talhao))];
  filtroSelect.innerHTML = '<option value="">Todos os Talhões</option>';
  talhoesUnicos.forEach(t => {
    filtroSelect.innerHTML += `<option value="${t}" ${t === talhaoSelecionado ? 'selected' : ''}>${t}</option>`;
  });

  const tbody = document.getElementById('tabela-manejos');
  tbody.innerHTML = '';
  let somaTotal = 0;

  const filtrados = talhaoSelecionado
    ? listaManejos.filter(m => m.talhao === talhaoSelecionado)
    : listaManejos;

  filtrados.forEach(m => {
    somaTotal += Number(m.custo_total);
    tbody.innerHTML += `
      <tr>
        <td>${m.data.split('-').reverse().join('/')}</td>
        <td><strong>${m.talhao}</strong></td>
        <td>${m.produto_nome}</td>
        <td>${Number(m.qtd_usada).toFixed(2)} ${m.unidade}</td>
        <td>R$ ${Number(m.custo_total).toFixed(2)}</td>
        <td><button class="btn-del" onclick="excluirManejo('${m.id}')">Excluir</button></td>
      </tr>
    `;
  });

  document.getElementById('total-gasto').textContent = somaTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// ================= EXCEL E MODAIS =================
function exportarExcel() {
  if (listaManejos.length === 0) return alert('Não há lançamentos para exportar.');
  const dadosExport = listaManejos.map(m => ({
    Data: m.data.split('-').reverse().join('/'),
    Talhao: m.talhao,
    Produto: m.produto_nome,
    Quantidade: Number(m.qtd_usada),
    Unidade: m.unidade,
    'Custo Total (R$)': Number(m.custo_total).toFixed(2)
  }));
  const ws = XLSX.utils.json_to_sheet(dadosExport);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Gastos_Agricolas');
  XLSX.writeFile(wb, 'Relatorio_AgroGestao_Pro.xlsx');
}

function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }