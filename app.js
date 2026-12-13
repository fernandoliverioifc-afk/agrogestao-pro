const SUPABASE_URL = "https://xmhbxnsedmtsodsfyxpj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_FNHoRTGNwEc3jopFV-yd8g_bC-2yJ9f";

var estadoApp = {
  usuario: null,
  modoAuth: "login",
  produtos: [],
  manejos: [],
  cliente: null
};

function obterClienteSupabase() {
  if (estadoApp.cliente) return estadoApp.cliente;

  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    throw new Error("Biblioteca do Supabase não carregou. Verifique a conexão com a internet.");
  }

  var urlLimpa = String(SUPABASE_URL || "").trim();
  var chaveLimpa = String(SUPABASE_ANON_KEY || "").trim();

  if (!/^https?:\/\//i.test(urlLimpa) || urlLimpa.indexOf("SEU-PROJETO") !== -1) {
    throw new Error("Configure uma SUPABASE_URL válida começando com https:// no arquivo app.js.");
  }

  if (!chaveLimpa || chaveLimpa.indexOf("SUA-CHAVE") !== -1) {
    throw new Error("Configure a SUPABASE_ANON_KEY no arquivo app.js.");
  }

  estadoApp.cliente = window.supabase.createClient(urlLimpa, chaveLimpa);
  return estadoApp.cliente;
}

function mostrarMensagemAuth(texto, isErro) {
  var el = document.getElementById("auth-message");
  if (!el) return;
  el.textContent = texto || "";
  el.style.color = isErro ? "#dc2626" : "#1b5e20";
}

function switchAuthTab(modo) {
  estadoApp.modoAuth = modo === "register" ? "register" : "login";
  var tabLogin = document.getElementById("tab-login");
  var tabRegister = document.getElementById("tab-register");
  var termsBox = document.getElementById("terms-box");
  var submitBtn = document.getElementById("auth-submit-btn");

  if (tabLogin) tabLogin.classList.toggle("active", estadoApp.modoAuth === "login");
  if (tabRegister) tabRegister.classList.toggle("active", estadoApp.modoAuth === "register");
  if (termsBox) termsBox.classList.toggle("hidden", estadoApp.modoAuth === "login");
  if (submitBtn) {
    submitBtn.textContent = estadoApp.modoAuth === "login" ? "Entrar no Sistema" : "Criar Conta Gratuita";
  }
  mostrarMensagemAuth("", false);
}

async function handleAuth(event) {
  event.preventDefault();
  var emailEl = document.getElementById("auth-email");
  var passEl = document.getElementById("auth-password");
  var email = emailEl ? emailEl.value.trim() : "";
  var password = passEl ? passEl.value : "";

  try {
    var sb = obterClienteSupabase();
    mostrarMensagemAuth("Conectando...", false);

    if (estadoApp.modoAuth === "register") {
      var aceitou = document.getElementById("accept-terms");
      if (!aceitou || !aceitou.checked) {
        mostrarMensagemAuth("Aceite os Termos de Uso e a Política de Privacidade para criar a conta.", true);
        return;
      }

      var cadastro = await sb.auth.signUp({ email: email, password: password });
      if (cadastro.error) {
        mostrarMensagemAuth("Erro ao cadastrar: " + cadastro.error.message, true);
        return;
      }

      if (cadastro.data && cadastro.data.session && cadastro.data.user) {
        await iniciarSessao(cadastro.data.user);
      } else {
        mostrarMensagemAuth("Conta criada! Se a confirmação de e-mail estiver ativa no Supabase, confirme seu e-mail antes de entrar.", false);
      }
    } else {
      var login = await sb.auth.signInWithPassword({ email: email, password: password });
      if (login.error) {
        mostrarMensagemAuth("Falha no login: " + login.error.message, true);
        return;
      }
      if (login.data && login.data.user) {
        await iniciarSessao(login.data.user);
      }
    }
  } catch (err) {
    mostrarMensagemAuth(err.message || "Erro inesperado ao autenticar.", true);
  }
}

async function iniciarSessao(user) {
  estadoApp.usuario = user;
  var authScreen = document.getElementById("auth-screen");
  var appScreen = document.getElementById("app-screen");
  var emailDisplay = document.getElementById("user-email-display");

  if (authScreen) authScreen.classList.add("hidden");
  if (appScreen) appScreen.classList.remove("hidden");
  if (emailDisplay) emailDisplay.textContent = user.email || "";

  await carregarDados();
}

async function logout() {
  try {
    var sb = obterClienteSupabase();
    await sb.auth.signOut();
  } catch (err) {
    console.warn(err);
  }
  window.location.reload();
}

async function atualizarSenha(event) {
  event.preventDefault();
  var novaSenha = document.getElementById("nova-senha").value;
  try {
    var sb = obterClienteSupabase();
    var res = await sb.auth.updateUser({ password: novaSenha });
    if (res.error) {
      alert("Erro ao atualizar senha: " + res.error.message);
      return;
    }
    alert("Senha atualizada com sucesso!");
    document.getElementById("nova-senha").value = "";
    closeModal("modal-security");
  } catch (err) {
    alert(err.message);
  }
}

async function carregarDados() {
  var sb = obterClienteSupabase();
  var resProds = await sb.from("produtos").select("*").order("nome");
  var resMans = await sb.from("manejos").select("*").order("data", { ascending: false });

  if (resProds.error) {
    alert("Erro ao carregar estoque: " + resProds.error.message);
  }
  if (resMans.error) {
    alert("Erro ao carregar manejos: " + resMans.error.message);
  }

  estadoApp.produtos = resProds.data || [];
  estadoApp.manejos = resMans.data || [];
  renderizarEstoque();
  renderizarManejos();
}

function switchStockTab(tab) {
  var isNew = tab !== "restock";
  document.getElementById("stock-tab-new").classList.toggle("active", isNew);
  document.getElementById("stock-tab-restock").classList.toggle("active", !isNew);
  document.getElementById("form-new-product").classList.toggle("hidden", !isNew);
  document.getElementById("form-restock-product").classList.toggle("hidden", isNew);
}

async function cadastrarProduto(event) {
  event.preventDefault();
  var nome = document.getElementById("prod-nome").value.trim();
  var unidade = document.getElementById("prod-unidade").value;
  var qtd = parseFloat(document.getElementById("prod-qtd").value);
  var tipoValor = document.getElementById("prod-tipo-valor").value;
  var valor = parseFloat(document.getElementById("prod-valor").value);

  if (!nome || isNaN(qtd) || qtd <= 0 || isNaN(valor) || valor < 0) {
    return alert("Preencha todos os campos do produto corretamente.");
  }

  var custoUnitario = tipoValor === "total" ? valor / qtd : valor;

  try {
    var sb = obterClienteSupabase();
    var res = await sb.from("produtos").insert([{
      user_id: estadoApp.usuario.id,
      nome: nome,
      unidade: unidade,
      quantidade: qtd,
      custo_unitario: custoUnitario
    }]);

    if (res.error) return alert("Erro ao salvar produto: " + res.error.message);
    event.target.reset();
    await carregarDados();
  } catch (err) {
    alert(err.message);
  }
}

async function reabastecerProduto(event) {
  event.preventDefault();
  var prodId = document.getElementById("restock-prod-id").value;
  var qtdAdd = parseFloat(document.getElementById("restock-qtd").value);
  var tipoValor = document.getElementById("restock-tipo-valor").value;
  var valor = parseFloat(document.getElementById("restock-valor").value);

  var prod = estadoApp.produtos.find(function(item) { return String(item.id) === String(prodId); });
  if (!prod || isNaN(qtdAdd) || qtdAdd <= 0 || isNaN(valor) || valor < 0) {
    return alert("Dados inválidos para reabastecimento.");
  }

  var valorTotalCompra = tipoValor === "total" ? valor : valor * qtdAdd;
  var valorAtualEstoque = Number(prod.quantidade) * Number(prod.custo_unitario);
  var novaQtd = Number(prod.quantidade) + qtdAdd;
  var novoCustoMedio = (valorAtualEstoque + valorTotalCompra) / novaQtd;

  try {
    var sb = obterClienteSupabase();
    var res = await sb.from("produtos")
      .update({ quantidade: novaQtd, custo_unitario: novoCustoMedio })
      .eq("id", prod.id);

    if (res.error) return alert("Erro ao reabastecer: " + res.error.message);
    event.target.reset();
    await carregarDados();
  } catch (err) {
    alert(err.message);
  }
}

async function excluirProduto(id) {
  if (!confirm("Excluir este produto do estoque?")) return;
  try {
    var sb = obterClienteSupabase();
    var res = await sb.from("produtos").delete().eq("id", id);
    if (res.error) return alert("Erro ao excluir produto: " + res.error.message);
    await carregarDados();
  } catch (err) {
    alert(err.message);
  }
}

function renderizarEstoque() {
  var tbody = document.getElementById("tabela-estoque");
  var selRestock = document.getElementById("restock-prod-id");
  var selManejo = document.getElementById("manejo-prod-id");

  tbody.innerHTML = "";
  selRestock.innerHTML = '<option value="">Selecione o produto...</option>';
  selManejo.innerHTML = '<option value="">Selecione o produto...</option>';

  estadoApp.produtos.forEach(function(p) {
    var qtd = Number(p.quantidade) || 0;
    var custoUnit = Number(p.custo_unitario) || 0;
    var totalVal = qtd * custoUnit;

    tbody.innerHTML +=
      "<tr>" +
        "<td><strong>" + p.nome + "</strong></td>" +
        "<td>" + qtd.toFixed(2) + " " + p.unidade + "</td>" +
        "<td>R$ " + custoUnit.toFixed(2) + " / " + p.unidade + "</td>" +
        "<td>R$ " + totalVal.toFixed(2) + "</td>" +
        '<td><button type="button" class="btn-del" onclick="excluirProduto(\'' + p.id + '\')">Excluir</button></td>' +
      "</tr>";

    var opt = '<option value="' + p.id + '">' + p.nome + " (" + qtd.toFixed(2) + " " + p.unidade + ")</option>";
    selRestock.innerHTML += opt;
    if (qtd > 0) selManejo.innerHTML += opt;
  });
}

async function lancarManejo(event) {
  event.preventDefault();
  var prodId = document.getElementById("manejo-prod-id").value;
  var talhao = document.getElementById("manejo-talhao").value.trim();
  var qtdUsada = parseFloat(document.getElementById("manejo-qtd").value);
  var data = document.getElementById("manejo-data").value;

  var prod = estadoApp.produtos.find(function(item) { return String(item.id) === String(prodId); });
  if (!prod) return alert("Selecione um produto válido.");
  if (isNaN(qtdUsada) || qtdUsada <= 0) return alert("Informe uma quantidade válida.");
  if (qtdUsada > Number(prod.quantidade)) {
    return alert("Estoque insuficiente! Disponível: " + Number(prod.quantidade).toFixed(2) + " " + prod.unidade);
  }

  var custoTotal = qtdUsada * Number(prod.custo_unitario);
  var novaQtdEstoque = Number(prod.quantidade) - qtdUsada;

  try {
    var sb = obterClienteSupabase();
    var resManejo = await sb.from("manejos").insert([{
      user_id: estadoApp.usuario.id,
      data: data,
      talhao: talhao,
      produto_id: prod.id,
      produto_nome: prod.nome,
      unidade: prod.unidade,
      qtd_usada: qtdUsada,
      custo_total: custoTotal
    }]);

    if (resManejo.error) return alert("Erro ao lançar manejo: " + resManejo.error.message);

    var resUpdate = await sb.from("produtos").update({ quantidade: novaQtdEstoque }).eq("id", prod.id);
    if (resUpdate.error) return alert("Manejo salvo, mas houve erro ao atualizar estoque: " + resUpdate.error.message);

    event.target.reset();
    document.getElementById("manejo-data").valueAsDate = new Date();
    await carregarDados();
  } catch (err) {
    alert(err.message);
  }
}

async function excluirManejo(id) {
  if (!confirm("Remover este registro de manejo?")) return;
  try {
    var sb = obterClienteSupabase();
    var res = await sb.from("manejos").delete().eq("id", id);
    if (res.error) return alert("Erro ao excluir manejo: " + res.error.message);
    await carregarDados();
  } catch (err) {
    alert(err.message);
  }
}

function renderizarManejos() {
  var filtroSelect = document.getElementById("filtro-talhao");
  var talhaoSelecionado = filtroSelect.value;

  var talhoesUnicos = [];
  estadoApp.manejos.forEach(function(m) {
    if (m.talhao && talhoesUnicos.indexOf(m.talhao) === -1) {
      talhoesUnicos.push(m.talhao);
    }
  });

  filtroSelect.innerHTML = '<option value="">Todos os Talhões</option>';
  talhoesUnicos.forEach(function(t) {
    var sel = t === talhaoSelecionado ? " selected" : "";
    filtroSelect.innerHTML += '<option value="' + t + '"' + sel + ">" + t + "</option>";
  });

  var tbody = document.getElementById("tabela-manejos");
  tbody.innerHTML = "";
  var somaTotal = 0;

  var filtrados = talhaoSelecionado
    ? estadoApp.manejos.filter(function(m) { return m.talhao === talhaoSelecionado; })
    : estadoApp.manejos;

  filtrados.forEach(function(m) {
    var custo = Number(m.custo_total) || 0;
    somaTotal += custo;
    var dataFormatada = m.data ? String(m.data).split("-").reverse().join("/") : "";

    tbody.innerHTML +=
      "<tr>" +
        "<td>" + dataFormatada + "</td>" +
        "<td><strong>" + m.talhao + "</strong></td>" +
        "<td>" + m.produto_nome + "</td>" +
        "<td>" + Number(m.qtd_usada).toFixed(2) + " " + m.unidade + "</td>" +
        "<td>R$ " + custo.toFixed(2) + "</td>" +
        '<td><button type="button" class="btn-del" onclick="excluirManejo(\'' + m.id + '\')">Excluir</button></td>' +
      "</tr>";
  });

  document.getElementById("total-gasto").textContent = somaTotal.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function exportarExcel() {
  if (!estadoApp.manejos || estadoApp.manejos.length === 0) {
    return alert("Não há lançamentos para exportar.");
  }
  if (!window.XLSX) {
    return alert("Biblioteca de Excel não carregou.");
  }

  var dadosExport = estadoApp.manejos.map(function(m) {
    return {
      Data: m.data ? String(m.data).split("-").reverse().join("/") : "",
      Talhao: m.talhao,
      Produto: m.produto_nome,
      Quantidade: Number(m.qtd_usada),
      Unidade: m.unidade,
      "Custo Total (R$)": Number(m.custo_total).toFixed(2)
    };
  });

  var ws = window.XLSX.utils.json_to_sheet(dadosExport);
  var wb = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb, ws, "Gastos_Agricolas");
  window.XLSX.writeFile(wb, "Relatorio_AgroGestao_Pro.xlsx");
}

function openModal(id) {
  var el = document.getElementById(id);
  if (el) el.classList.remove("hidden");
}

function closeModal(id) {
  var el = document.getElementById(id);
  if (el) el.classList.add("hidden");
}

document.addEventListener("DOMContentLoaded", async function() {
  var dataInput = document.getElementById("manejo-data");
  if (dataInput) dataInput.valueAsDate = new Date();

  try {
    var sb = obterClienteSupabase();
    var res = await sb.auth.getSession();
    if (res.data && res.data.session && res.data.session.user) {
      await iniciarSessao(res.data.session.user);
    }
  } catch (err) {
    mostrarMensagemAuth(err.message, true);
  }
});