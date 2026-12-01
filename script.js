// ===== PetNet - comportamento do site =====
// Login de teste (sem banco de dados por enquanto)
const USUARIO = "cosmos";
const SENHA = "12312344";

const pagina = document.body.dataset.pagina;
const logado = sessionStorage.getItem("petnet_logado") === "sim";
// Dados de quem está logado (nome, telefone e e-mail), guardados ao entrar
const usuario = (() => { try { return JSON.parse(sessionStorage.getItem("petnet_usuario")) || {}; } catch (e) { return {}; } })();
// Dono dos dados: cada pet, pet shop e pedido guarda de qual conta ele é
const DONO = usuario.id || usuario.email || usuario.nome || USUARIO;
if (pagina !== "login" && !logado) location.href = "index.html";
if (pagina === "login" && logado) location.href = "home.html";

// ---------- Ferramentas ----------
// Sem banco de dados, guardamos tudo no navegador (localStorage).
const ler = (chave) => { try { return JSON.parse(localStorage.getItem(chave)) || []; } catch (e) { return []; } };
const salvar = (chave, valor) => localStorage.setItem(chave, JSON.stringify(valor));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const dataBR = (d) => d.split("-").reverse().join("/");
const TIPOS = { banho: "Banho e Tosa", vet: "Veterinário", hosp: "Hospedagem", sitter: "Pet Sitter", creche: "Creche", passeio: "Passeio" };

// Pedidos salvos na versão anterior tinham outro formato: descartamos
salvar("petnet_pedidos", ler("petnet_pedidos").filter((p) => Array.isArray(p.aceites)));
// Dados salvos antes de existir "dono" passam a ser de quem está logado agora
if (logado) ["petnet_pets", "petnet_petshops", "petnet_pedidos"].forEach((k) => salvar(k, ler(k).map((x) => ({ ...x, dono: x.dono || DONO }))));
// Só os itens da conta atual, guardando a posição original (para poder remover)
const doDono = (chave) => ler(chave).map((x, i) => ({ x, i })).filter(({ x }) => x.dono === DONO);

// Máscara de telefone: formata enquanto a pessoa digita
function mascaraTel(campo) {
  campo.oninput = () => {
    campo.value = campo.value.replace(/\D/g, "").slice(0, 11).replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4,5})(\d{4})$/, "$1-$2");
  };
}
// Máscara de CPF: 000.000.000-00
function mascaraCpf(campo) {
  campo.oninput = () => {
    campo.value = campo.value.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  };
}
// Clique em "Remover": apaga o item da posição data-i
function ligarRemover(el, chave, depois) {
  el.addEventListener("click", (e) => {
    const b = e.target.closest(".rem");
    if (!b) return;
    const v = ler(chave);
    v.splice(+b.dataset.i, 1);
    salvar(chave, v);
    depois();
  });
}
// Parte do cartão de pedido que aparece para o cliente e para o pet shop
function corpoPedido(p, tipos) {
  return `<p>📅 ${dataBR(p.data)} às ${esc(p.hora)}</p>` +
    p.itens.map((it) => `<div class="linha-pet"><strong>${esc(it.nome)}</strong> <small>${esc(it.especie)} · ${esc(it.raca)} · ${esc(it.peso)} kg</small>
      <div class="chips">${it.servicos.map((t) => `<span class="chip${tipos && tipos.includes(t) ? " meu" : ""}">${TIPOS[t]}</span>`).join("")}</div>
      ${it.medico ? `<p>🩺 ${esc(it.medico)}</p>` : ""}</div>`).join("") +
    (p.obs ? `<p class="linha-pet">💬 ${esc(p.obs)}</p>` : "");
}
// Link do WhatsApp com mensagem pronta (55 = código do Brasil)
function linkZap(p, c) {
  const resumo = p.itens.map((it) => it.nome + ": " + it.servicos.map((t) => TIPOS[t]).join(", ")).join("; ");
  const texto = `Olá, ${p.nome}! Aqui é do ${c.nome}, pela PetNet. Vimos o seu pedido ${p.protocolo} (${resumo}) e podemos atender. Vamos combinar os detalhes?`;
  return "https://wa.me/55" + p.whatsapp.replace(/\D/g, "") + "?text=" + encodeURIComponent(texto);
}

// ---------- Cabeçalho (igual em todas as páginas) ----------
// Quantos pedidos novos o(s) seu(s) pet shop(s) ainda não aceitaram nem recusaram
function contarNovos() {
  const bolha = document.getElementById("novos");
  if (!bolha) return;
  const casas = doDono("petnet_petshops").map(({ x }) => x);
  const recusas = ler("petnet_recusas");
  const novos = casas.length ? ler("petnet_pedidos").filter((p) =>
    casas.some((c) => !p.aceites.some((a) => a.petshop === c.id) && !recusas.some((r) => r.pedido === p.id && r.petshop === c.id))).length : 0;
  bolha.textContent = novos > 9 ? "9+" : novos;
  bolha.hidden = novos === 0;
}

const ICONE_CAIXA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/></svg>';
const ICONE_PERFIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';

const topo = document.getElementById("topo");
if (topo) {
  const l = (arq, txt, p) => `<a href="${arq}"${pagina === p ? ' class="ativo"' : ""}>${txt}</a>`;
  topo.innerHTML = `<a class="logo" href="home.html"><span class="avatar"><img src="imagens/mascote.jpeg" alt=""></span><span>Pet<b>Net</b></span></a>
   <nav>${l("pedido.html", "Novo pedido", "pedido")}${l("cadastrar-pet.html", "Meus pets", "pet")}${l("cadastrar-petshop.html", "Cadastrar pet shop", "petshop")}<a href="#">Contato</a></nav>
   <div class="acoes-topo">
    <a class="bolinha${pagina === "recebidos" ? " ativo" : ""}" href="pedidos-recebidos.html" title="Pedidos recebidos" aria-label="Pedidos recebidos">${ICONE_CAIXA}<span class="contador" id="novos" hidden></span></a>
    <div class="perfil">
     <button class="bolinha${pagina === "meus" || pagina === "meusservicos" ? " ativo" : ""}" id="btn-perfil" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Perfil">${ICONE_PERFIL}</button>
     <div class="menu-perfil" id="menu-perfil" role="menu" hidden>
      <p class="menu-nome">${esc(usuario.nome || USUARIO)}</p>
      <a href="meus-pedidos.html" role="menuitem">Meus pedidos</a>
      <a href="meus-servicos.html" role="menuitem">Meus serviços</a>
      <button class="sair" type="button" role="menuitem">Sair</button>
     </div>
    </div>
   </div>`;
  contarNovos();

  // abre e fecha o menu do perfil
  const btn = document.getElementById("btn-perfil");
  const menu = document.getElementById("menu-perfil");
  const fechar = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.onclick = (e) => {
    e.stopPropagation();
    const abrir = menu.hidden;
    menu.hidden = !abrir;
    btn.setAttribute("aria-expanded", String(abrir));
  };
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) fechar(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { fechar(); btn.focus(); } });
}
document.querySelectorAll(".sair").forEach((b) => {
  b.onclick = () => { sessionStorage.removeItem("petnet_logado"); location.href = "index.html"; };
});

// ---------- Login e criar conta ----------
if (pagina === "login") {
  const formLogin = document.getElementById("form-login");
  const formCriar = document.getElementById("form-criar");
  const msg = document.getElementById("mensagem");
  const abaEntrar = document.getElementById("aba-entrar");
  const abaCriar = document.getElementById("aba-criar");
  mascaraCpf(document.getElementById("c-cpf"));
  mascaraTel(document.getElementById("c-tel"));

  function mostrar(criar) {
    formLogin.hidden = criar;
    formCriar.hidden = !criar;
    abaEntrar.classList.toggle("ativa", !criar);
    abaCriar.classList.toggle("ativa", criar);
    msg.textContent = "";
  }
  abaEntrar.onclick = () => mostrar(false);
  abaCriar.onclick = () => mostrar(true);

  // guarda quem entrou e vai para a Home
  function entrar(u) {
    sessionStorage.setItem("petnet_logado", "sim");
    sessionStorage.setItem("petnet_usuario", JSON.stringify(u));
    location.href = "home.html";
  }
  // confere os 2 dígitos verificadores do CPF
  function cpfValido(c) {
    const d = c.replace(/\D/g, "");
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (let t = 9; t < 11; t++) {
      let soma = 0;
      for (let i = 0; i < t; i++) soma += d[i] * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== +d[t]) return false;
    }
    return true;
  }

  formLogin.onsubmit = (e) => {
    e.preventDefault();
    const id = document.getElementById("usuario").value.trim();
    const senha = document.getElementById("senha").value;
    const soNumeros = id.replace(/\D/g, "");
    // 1) login de teste
    if (id === USUARIO && senha === SENHA) return entrar({ id: USUARIO, nome: USUARIO });
    // 2) conta criada no site: entra com e-mail ou CPF
    const conta = ler("petnet_contas").find((c) => (c.email === id.toLowerCase() || (soNumeros && c.cpf.replace(/\D/g, "") === soNumeros)) && c.senha === senha);
    if (conta) return entrar({ id: conta.email, nome: conta.nome, telefone: conta.telefone, email: conta.email });
    msg.className = "msg erro";
    msg.textContent = "Dados incorretos. Confira e tente de novo.";
  };

  formCriar.onsubmit = (e) => {
    e.preventDefault();
    msg.className = "msg erro";
    const nome = document.getElementById("c-nome").value.trim().replace(/\s+/g, " ");
    const cpf = document.getElementById("c-cpf").value;
    const telefone = document.getElementById("c-tel").value;
    const email = document.getElementById("c-email").value.trim().toLowerCase();
    const senha = document.getElementById("c-senha").value;
    if (nome.split(" ").length < 2) { msg.textContent = "Digite o nome completo (nome e sobrenome)."; return; }
    if (!cpfValido(cpf)) { msg.textContent = "CPF inválido. Confira os números."; return; }
    if (telefone.replace(/\D/g, "").length < 10) { msg.textContent = "Digite o telefone com DDD."; return; }
    const contas = ler("petnet_contas");
    if (contas.some((c) => c.cpf === cpf || c.email === email)) { msg.textContent = "Já existe uma conta com esse CPF ou e-mail."; return; }
    contas.push({ nome, cpf, telefone, email, senha });
    salvar("petnet_contas", contas);
    entrar({ id: email, nome, telefone, email });
  };
}

// ---------- Novo pedido (cliente) ----------
if (pagina === "pedido") {
  const pets = doDono("petnet_pets").map(({ x }) => x);
  const form = document.getElementById("form-pedido");
  const blocos = document.getElementById("blocos");
  const msg = document.getElementById("mensagem");
  const zap = document.getElementById("p-zap");
  mascaraTel(zap);

  if (!pets.length) {
    form.hidden = true;
    document.getElementById("sem-pets").hidden = false;
  } else {
    // um bloco por pet: marcou o pet, aparecem os serviços dele
    blocos.innerHTML = pets.map((p) => `<div class="card pet-bloco">
      <label class="pet-op"><input type="checkbox" class="usar" data-id="${p.id}"> <strong>${esc(p.nome)}</strong> <small>${esc(p.especie)} · ${esc(p.raca)}</small></label>
      <div class="opcoes" hidden>${Object.entries(TIPOS).map(([k, v]) => `<label class="pet-op"><input type="checkbox" value="${k}"> ${v}</label>`).join("")}</div></div>`).join("");
    blocos.addEventListener("change", (e) => {
      const u = e.target.closest(".usar");
      if (u) u.closest(".pet-bloco").querySelector(".opcoes").hidden = !u.checked;
    });
    // nome e WhatsApp vêm da conta; só perguntamos se faltar (ex.: login de teste)
    const nomeCampo = document.getElementById("p-nome");
    if (usuario.nome && usuario.telefone) {
      nomeCampo.value = usuario.nome;
      zap.value = usuario.telefone;
      document.getElementById("dados-contato").hidden = true;
      const r = document.getElementById("resumo-contato");
      r.hidden = false;
      r.textContent = "Pedido em nome de " + usuario.nome + " · WhatsApp " + usuario.telefone;
    } else {
      try {
        const c = JSON.parse(localStorage.getItem("petnet_contato_" + DONO)) || {};
        nomeCampo.value = c.nome || "";
        zap.value = c.whatsapp || "";
      } catch (e) {}
    }

    form.onsubmit = (e) => {
      e.preventDefault();
      msg.className = "msg erro";
      const itens = [];
      for (const b of blocos.querySelectorAll(".pet-bloco")) {
        const usar = b.querySelector(".usar");
        if (!usar.checked) continue;
        const pet = pets.find((p) => p.id === usar.dataset.id);
        const servicos = [...b.querySelectorAll(".opcoes input:checked")].map((c) => c.value);
        if (!servicos.length) { msg.textContent = "Escolha pelo menos um serviço para " + pet.nome + "."; return; }
        itens.push({ nome: pet.nome, especie: pet.especie, raca: pet.raca, peso: pet.peso, medico: pet.medico, servicos });
      }
      if (!itens.length) { msg.textContent = "Marque pelo menos um pet."; return; }
      if (zap.value.replace(/\D/g, "").length < 10) { msg.textContent = "Digite o WhatsApp com DDD."; return; }
      const nome = document.getElementById("p-nome").value.trim();
      const protocolo = "#PN-" + Math.floor(1000 + Math.random() * 9000);
      const pedidos = ler("petnet_pedidos");
      pedidos.push({ id: novoId(), protocolo, nome, whatsapp: zap.value, data: document.getElementById("data").value, hora: document.getElementById("hora").value, obs: document.getElementById("obs").value.trim(), itens, aceites: [], dono: DONO });
      salvar("petnet_pedidos", pedidos);
      localStorage.setItem("petnet_contato_" + DONO, JSON.stringify({ nome, whatsapp: zap.value }));
      form.hidden = true;
      document.getElementById("sucesso").innerHTML = `<div class="card"><h2 style="margin-top:0">Pedido enviado!</h2>
        <p>Protocolo <strong>${protocolo}</strong>. Ele já aparece para os pet shops cadastrados.</p>
        <div class="acoes"><a class="btn btn-ouro" href="meus-pedidos.html">Ver meus pedidos</a><a class="btn btn-borda" href="pedido.html">Fazer outro pedido</a></div></div>`;
    };
  }
}

// ---------- Meus pedidos (cliente) ----------
if (pagina === "meus") {
  const lista = document.getElementById("lista");
  function desenhar() {
    const todos = ler("petnet_pedidos").map((p, i) => ({ p, i })).filter(({ p }) => p.dono === DONO).reverse();
    lista.innerHTML = todos.map(({ p, i }) => `<article class="card ped">
      <div class="topo-item"><h3>Pedido ${esc(p.protocolo)}</h3>
       ${p.aceites.length ? `<span class="selo verde">${p.aceites.some((a) => a.concluido) ? "Concluído" : p.aceites.length + " pet shop(s) aceitou"}</span>` : '<span class="selo laranja">Aguardando pet shops</span>'}</div>
      ${corpoPedido(p)}
      ${p.aceites.length ? `<p class="linha-pet">✅ Aceito por: ${p.aceites.map((a) => esc(a.nome) + (a.concluido ? " (concluído)" : "")).join(", ")}.${p.aceites.every((a) => a.concluido) ? "" : " Eles vão chamar você no WhatsApp."}</p>` : ""}
      <div class="acoes"><button class="btn btn-borda rem" type="button" data-i="${i}">Cancelar pedido</button></div></article>`).join("")
      || '<p class="sub">Você ainda não fez nenhum pedido. <a href="pedido.html"><u>Fazer um pedido</u></a></p>';
    contarNovos();
  }
  ligarRemover(lista, "petnet_pedidos", desenhar);
  desenhar();
}

// ---------- Pedidos recebidos (pet shop) ----------
if (pagina === "recebidos") {
  const casas = doDono("petnet_petshops").map(({ x }) => x);
  const sel = document.getElementById("qual");
  const lista = document.getElementById("lista");
  if (!casas.length) {
    document.getElementById("area").hidden = true;
    document.getElementById("sem-petshop").hidden = false;
  } else {
    sel.innerHTML = casas.map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("");
    const atual = () => casas.find((c) => c.id === sel.value);
    function desenhar() {
      const c = atual();
      const recusas = ler("petnet_recusas");
      const vistos = ler("petnet_pedidos").filter((p) => !recusas.some((r) => r.pedido === p.id && r.petshop === c.id)).reverse();
      lista.innerHTML = vistos.map((p) => {
        const aceitei = p.aceites.some((a) => a.petshop === c.id);
        return `<article class="card ped">
          <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p></div>
           ${aceitei ? `<span class="selo verde">${p.aceites.some((a) => a.petshop === c.id && a.concluido) ? "Concluído" : "Você aceitou"}</span>` : '<span class="selo laranja">Novo</span>'}</div>
          ${corpoPedido(p, c.tipos)}
          <div class="acoes"><button class="btn btn-ouro acao" type="button" data-a="aceitar" data-id="${p.id}">${aceitei ? "Abrir WhatsApp de novo" : "Aceitar e chamar no WhatsApp"}</button>
           ${aceitei ? "" : `<button class="btn btn-borda acao" type="button" data-a="recusar" data-id="${p.id}">Recusar</button>`}</div></article>`;
      }).join("") || '<p class="sub">Nenhum pedido por enquanto.</p>';
      contarNovos();
    }
    sel.onchange = desenhar;
    lista.addEventListener("click", (e) => {
      const b = e.target.closest(".acao");
      if (!b) return;
      const c = atual();
      const pedidos = ler("petnet_pedidos");
      const p = pedidos.find((x) => x.id === b.dataset.id);
      if (b.dataset.a === "recusar") {
        const r = ler("petnet_recusas");
        r.push({ pedido: p.id, petshop: c.id });
        salvar("petnet_recusas", r);
      } else {
        if (!p.aceites.some((a) => a.petshop === c.id)) {
          p.aceites.push({ petshop: c.id, nome: c.nome, concluido: false });
          salvar("petnet_pedidos", pedidos);
        }
        window.open(linkZap(p, c), "_blank", "noopener");
      }
      desenhar();
    });
    desenhar();
  }
}

// ---------- Meus serviços (pet shop: aceitos e concluídos) ----------
if (pagina === "meusservicos") {
  const casas = doDono("petnet_petshops").map(({ x }) => x);
  const area = document.getElementById("lista");
  const barra = document.getElementById("barra");
  if (!casas.length) {
    area.innerHTML = '<p class="sub">Esta área é para pet shops. <a href="cadastrar-petshop.html"><u>Cadastre o seu pet shop</u></a> para ver seus serviços.</p>';
  } else {
    const fechados = new Set(); // grupos que a pessoa recolheu (a seta)
    const filtros = new Set();  // tipos de serviço marcados

    const cartao = (p, c, a) => `<article class="card ped">
      <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p></div>
       ${a.concluido ? '<span class="selo verde">Concluído</span>' : '<span class="selo laranja">Aceito</span>'}</div>
      ${corpoPedido(p, c.tipos)}
      ${a.concluido ? `<p class="linha-pet">✔ Concluído em ${new Date(a.concluidoEm).toLocaleDateString("pt-BR")}</p>`
        : `<div class="acoes"><button class="btn btn-ouro acao" type="button" data-a="concluir" data-id="${p.id}" data-shop="${esc(c.id)}">Marcar como concluído</button>
           <button class="btn btn-borda acao" type="button" data-a="zap" data-id="${p.id}" data-shop="${esc(c.id)}">Abrir WhatsApp</button></div>`}</article>`;

    // grupo com seta: clicar no título esconde ou mostra os serviços
    const grupo = (chave, titulo, itens, vazio, c) => `<details class="grupo-det" data-chave="${chave}"${fechados.has(chave) ? "" : " open"}>
      <summary>${titulo} (${itens.length})</summary>
      ${itens.map((x) => cartao(x.p, c, x.a)).join("") || `<p class="sub">${filtros.size ? "Nenhum serviço com esse filtro." : vazio}</p>`}</details>`;

    // o pedido aparece se algum pet dele tiver um dos tipos marcados
    const passa = (p) => !filtros.size || p.itens.some((it) => it.servicos.some((t) => filtros.has(t)));

    function desenhar() {
      const pedidos = ler("petnet_pedidos");
      area.innerHTML = casas.map((c) => {
        const meus = pedidos.map((p) => ({ p, a: p.aceites.find((x) => x.petshop === c.id) })).filter((x) => x.a && passa(x.p)).reverse();
        return `<h2>${esc(c.nome)}</h2>` +
          grupo(c.id + "-aceitos", "Aceitos", meus.filter((x) => !x.a.concluido), "Nenhum serviço aceito no momento.", c) +
          grupo(c.id + "-concluidos", "Concluídos", meus.filter((x) => x.a.concluido), "Nenhum serviço concluído ainda.", c);
      }).join("");
    }

    // barra de filtros (desenhada uma vez só)
    barra.innerHTML = `<strong>Filtrar por serviço</strong>
      <div class="pills">${Object.entries(TIPOS).map(([k, v]) => `<label class="pill"><input type="checkbox" value="${k}"><span>${v}</span></label>`).join("")}</div>
      <button class="btn btn-borda limpar" type="button" hidden>Limpar filtros</button>`;
    const limpar = barra.querySelector(".limpar");
    barra.addEventListener("change", (e) => {
      const c = e.target.closest("input");
      if (!c) return;
      if (c.checked) filtros.add(c.value); else filtros.delete(c.value);
      limpar.hidden = !filtros.size;
      desenhar();
    });
    limpar.onclick = () => {
      filtros.clear();
      barra.querySelectorAll("input").forEach((i) => (i.checked = false));
      limpar.hidden = true;
      desenhar();
    };

    // lembra quais grupos estão recolhidos, mesmo depois de redesenhar
    area.addEventListener("toggle", (e) => {
      const d = e.target;
      if (!d.dataset || !d.dataset.chave) return;
      if (d.open) fechados.delete(d.dataset.chave); else fechados.add(d.dataset.chave);
    }, true);

    area.addEventListener("click", (e) => {
      const b = e.target.closest(".acao");
      if (!b) return;
      const pedidos = ler("petnet_pedidos");
      const p = pedidos.find((x) => x.id === b.dataset.id);
      const c = casas.find((x) => x.id === b.dataset.shop);
      if (b.dataset.a === "zap") { window.open(linkZap(p, c), "_blank", "noopener"); return; }
      if (!confirm("Marcar este serviço como concluído?")) return;
      const a = p.aceites.find((x) => x.petshop === c.id);
      a.concluido = true;
      a.concluidoEm = new Date().toISOString();
      salvar("petnet_pedidos", pedidos);
      desenhar();
    });
    desenhar();
  }
}

// ---------- Meus pets ----------
if (pagina === "pet") {
  const lista = document.getElementById("lista");
  const msg = document.getElementById("mensagem");
  function desenhar() {
    lista.innerHTML = doDono("petnet_pets").map(({ x: p, i }) => `<div class="card item">
      <div class="foto">${p.especie === "Cachorro" ? "🐶" : p.especie === "Gato" ? "🐱" : "🐾"}</div>
      <div class="info"><h3>${esc(p.nome)}</h3><p>${esc(p.especie)} · ${esc(p.raca)} · ${esc(p.peso)} kg</p><p>🩺 ${esc(p.medico || "Sem informações médicas")}</p></div>
      <button class="btn btn-borda rem" type="button" data-i="${i}">Remover</button></div>`).join("")
      || '<p class="sub">Você ainda não cadastrou nenhum pet.</p>';
  }
  ligarRemover(lista, "petnet_pets", desenhar);
  document.getElementById("form-pet").onsubmit = (e) => {
    e.preventDefault();
    const pets = ler("petnet_pets");
    pets.push({
      id: novoId(), dono: DONO, nome: document.getElementById("pet-nome").value.trim(), peso: document.getElementById("pet-peso").value,
      especie: document.getElementById("pet-especie").value, raca: document.getElementById("pet-raca").value.trim(),
      medico: document.getElementById("pet-medico").value.trim(),
    });
    salvar("petnet_pets", pets);
    e.target.reset();
    msg.className = "msg ok";
    msg.textContent = "Pet salvo!";
    desenhar();
  };
  desenhar();
}

// ---------- Cadastrar pet shop ----------
if (pagina === "petshop") {
  const lista = document.getElementById("lista");
  const msg = document.getElementById("mensagem");
  const cnpj = document.getElementById("ps-cnpj");
  const tel = document.getElementById("ps-tel");
  document.getElementById("tipos").innerHTML = Object.entries(TIPOS).map(([k, v]) => `<label class="pet-op"><input type="checkbox" value="${k}"> ${v}</label>`).join("");
  cnpj.oninput = () => {
    cnpj.value = cnpj.value.replace(/\D/g, "").slice(0, 14).replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
  };
  mascaraTel(tel);
  function desenhar() {
    lista.innerHTML = doDono("petnet_petshops").map(({ x: c, i }) => `<div class="card item">
      <div class="foto">🐾</div>
      <div class="info"><h3>${esc(c.nome)}</h3><p>${c.tipos.map((t) => TIPOS[t]).join(" · ")}</p><p>CNPJ ${esc(c.cnpj)} · 📞 ${esc(c.telefone)}</p></div>
      <button class="btn btn-borda rem" type="button" data-i="${i}">Remover</button></div>`).join("")
      || '<p class="sub">Nenhum pet shop cadastrado por você ainda.</p>';
  }
  ligarRemover(lista, "petnet_petshops", desenhar);
  document.getElementById("form-petshop").onsubmit = (e) => {
    e.preventDefault();
    const tipos = [...document.querySelectorAll("#tipos input:checked")].map((c) => c.value);
    msg.className = "msg erro";
    if (cnpj.value.replace(/\D/g, "").length !== 14) { msg.textContent = "O CNPJ precisa ter 14 números."; return; }
    if (!tipos.length) { msg.textContent = "Marque pelo menos um tipo de serviço."; return; }
    const casas = ler("petnet_petshops");
    casas.push({ id: "u" + novoId(), dono: DONO, nome: document.getElementById("ps-nome").value.trim(), cnpj: cnpj.value, telefone: tel.value, tipos });
    salvar("petnet_petshops", casas);
    e.target.reset();
    msg.className = "msg ok";
    msg.textContent = "Pet shop cadastrado! Os pedidos dos clientes aparecem em Pedidos recebidos.";
    desenhar();
  };
  desenhar();
}
