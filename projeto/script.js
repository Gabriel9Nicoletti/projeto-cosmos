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
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const dataBR = (d) => d.split("-").reverse().join("/");
const TIPOS = { banho: "Banho e Tosa", vet: "Veterinário", hosp: "Hospedagem", sitter: "Pet Sitter", creche: "Creche", passeio: "Passeio" };

// Valida o CPF conferindo os dois dígitos verificadores.
function cpfValido(c) {
  const d = String(c || "").replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(d[t])) return false;
  }
  return true;
}

// Recupera os dados mais recentes da conta, sem depender dos dados antigos da sessão.
// O login de teste também ganha um perfil editável, salvo separadamente no navegador.
function contaAtual() {
  if (DONO === USUARIO) {
    let teste;
    try { teste = JSON.parse(localStorage.getItem("petnet_conta_teste")) || null; } catch (e) { teste = null; }
    if (!teste) {
      teste = { id: USUARIO, nome: usuario.nome || USUARIO, cpf: usuario.cpf || "", telefone: usuario.telefone || "", email: usuario.email || "", senha: SENHA };
      localStorage.setItem("petnet_conta_teste", JSON.stringify(teste));
    }
    return { ...teste, id: USUARIO };
  }

  const contas = ler("petnet_contas");
  const conta = contas.find((c) => (c.id || c.email) === DONO)
    || contas.find((c) => !c.id && (c.email === usuario.email || c.email === usuario.id));
  return conta ? { ...conta, id: conta.id || conta.email || DONO } : { ...usuario, id: DONO, senha: "" };
}

// Atualiza o cadastro e a sessão sem trocar o identificador interno da conta.
// Assim, mudar o e-mail não desassocia pets, pet shops ou pedidos já cadastrados.
function salvarContaAtual(conta) {
  const atualizada = { ...conta, id: conta.id || DONO };
  if (DONO === USUARIO) {
    localStorage.setItem("petnet_conta_teste", JSON.stringify(atualizada));
  } else {
    const contas = ler("petnet_contas");
    const indice = contas.findIndex((c) => (c.id || c.email) === DONO || c.email === conta.emailAntigo);
    delete atualizada.emailAntigo;
    if (indice >= 0) contas[indice] = atualizada;
    else contas.push(atualizada);
    salvar("petnet_contas", contas);
  }
  sessionStorage.setItem("petnet_usuario", JSON.stringify({
    id: atualizada.id, nome: atualizada.nome, cpf: atualizada.cpf,
    telefone: atualizada.telefone, email: atualizada.email
  }));
  return atualizada;
}

// Regra de segurança: a conta que criou o pedido não pode atendê-lo usando
// nenhum pet shop da própria conta. Comparamos os IDs internos dos donos,
// e não nomes ou e-mails, porque esses dados podem ser alterados. A função
// também reconhece registros antigos que ainda guardavam o e-mail como dono.
const donoCanonico = (valor) => {
  const id = String(valor || "").trim();
  if (!id) return "";
  const atual = contaAtual();
  if ([DONO, usuario.id, usuario.email, atual.id, atual.email].filter(Boolean).includes(id)) return DONO;
  const conta = ler("petnet_contas").find((c) => c.id === id || String(c.email || "").toLowerCase() === id.toLowerCase());
  if (conta) return conta.id || conta.email || id;
  if (DONO === USUARIO) {
    const teste = atual;
    if ([USUARIO, teste.id, teste.email].filter(Boolean).includes(id)) return USUARIO;
  }
  return id;
};

// Dados antigos sem dono passam a pertencer à conta atual; registros que usavam e-mail
// como dono são normalizados para o ID interno correspondente, sem perder seus vínculos.
if (logado) ["petnet_pets", "petnet_petshops", "petnet_pedidos", "petnet_avaliacoes"].forEach((k) => {
  const itens = ler(k).map((x) => {
    const donoAtualizado = x.dono ? donoCanonico(x.dono) : DONO;
    return x.dono === donoAtualizado ? x : { ...x, dono: donoAtualizado };
  });
  salvar(k, itens);
});

// Converte os aceites antigos (um por pedido/pet shop) para um por pet/serviço.
// Pedidos antigos não são apagados: cada aceite antigo é desdobrado para os serviços do pedido.
function migrarPedidos() {
  const pedidos = ler("petnet_pedidos");
  let mudou = false;

  pedidos.forEach((p) => {
    if (!p.id) {
      p.id = novoId();
      mudou = true;
    }
    if (!Array.isArray(p.itens)) {
      p.itens = [];
      mudou = true;
    }
    if (!Array.isArray(p.solicitacoes)) {
      p.solicitacoes = [];
      mudou = true;
    }

    p.itens.forEach((it, indicePet) => {
      if (!it.petId) {
        it.petId = it.id || `${p.id}-pet-${indicePet + 1}`;
        mudou = true;
      }
      if (!Array.isArray(it.servicos)) {
        it.servicos = [];
        mudou = true;
      }
    });

    const antigos = Array.isArray(p.aceites) ? p.aceites : [];
    const convertidos = [];

    antigos.forEach((a) => {
      if (!a || typeof a !== "object") return;

      // O formato novo já identifica o pet e o serviço aceito.
      if (a.petId && a.servico) {
        const pet = p.itens.find((it) => it.petId === a.petId);
        convertidos.push({
          ...a,
          petNome: a.petNome || (pet && pet.nome) || "Pet",
          // Aceites gravados em versões anteriores já foram confirmados pelo fluxo antigo.
          confirmado: a.confirmado !== false,
          concluido: Boolean(a.concluido),
          concluidoEm: a.concluidoEm || null,
        });
        return;
      }

      // No formato antigo, aceitar significava aceitar todos os serviços do pedido.
      p.itens.forEach((it) => {
        it.servicos.forEach((servico) => {
          convertidos.push({
            petshop: a.petshop,
            nome: a.nome || "Pet shop",
            petId: it.petId,
            petNome: it.nome || "Pet",
            servico,
            confirmado: true,
            concluido: Boolean(a.concluido),
            concluidoEm: a.concluidoEm || null,
          });
        });
      });
      mudou = true;
    });

    // Evita duplicar o mesmo serviço caso os dados já tenham sido parcialmente migrados.
    const unicos = new Map();
    convertidos.forEach((a) => {
      const chave = `${a.petshop}::${a.petId}::${a.servico}`;
      const existente = unicos.get(chave);
      if (!existente) {
        unicos.set(chave, a);
      } else if (a.concluido && !existente.concluido) {
        existente.concluido = true;
        existente.concluidoEm = a.concluidoEm || existente.concluidoEm || null;
        mudou = true;
      }
    });

    const novosAceites = [...unicos.values()];
    if (!Array.isArray(p.aceites) || JSON.stringify(p.aceites) !== JSON.stringify(novosAceites)) {
      p.aceites = novosAceites;
      mudou = true;
    }
  });

  if (mudou) salvar("petnet_pedidos", pedidos);
}
migrarPedidos();

// Só os itens da conta atual, guardando a posição original (para poder remover).
const doDono = (chave) => ler(chave).map((x, i) => ({ x, i })).filter(({ x }) => x.dono === DONO);

// Consultas usadas nas telas de pedidos e serviços.
// O pet shop precisa oferecer TODOS os serviços de TODOS os pets para enviar uma proposta.
const todosServicosPedido = (p) => (p.itens || []).flatMap((it) => (it.servicos || []).map((servico) => ({
  petId: it.petId, petNome: it.nome || "Pet", servico
})));
const petshopOfereceTodos = (p, c) => {
  const solicitados = todosServicosPedido(p);
  const oferecidos = Array.isArray(c.tipos) ? c.tipos : [];
  return solicitados.length > 0 && solicitados.every((item) => oferecidos.includes(item.servico));
};
const solicitacoesDoPetShop = (p, petshopId) =>
  (Array.isArray(p.solicitacoes) ? p.solicitacoes : []).filter((s) => s.petshop === petshopId);
const solicitacaoDoPetShop = (p, petshopId) => {
  const lista = solicitacoesDoPetShop(p, petshopId);
  return lista.length ? lista[lista.length - 1] : null;
};
const aceitesDoPetShop = (p, petshopId) =>
  (Array.isArray(p.aceites) ? p.aceites : []).filter((a) => a.petshop === petshopId && a.confirmado !== false);
const aceitesDaSolicitacao = (p, solicitacaoId) =>
  (Array.isArray(p.aceites) ? p.aceites : []).filter((a) => a.solicitacaoId === solicitacaoId);
const aceiteDoServico = (p, petshopId, petId, servico) =>
  (Array.isArray(p.aceites) ? p.aceites : []).find((a) => a.petshop === petshopId && a.petId === petId && a.servico === servico);

const donoDoPetShop = (petshopId) => {
  const cadastro = ler("petnet_petshops").find((c) => c.id === petshopId);
  return cadastro && cadastro.dono ? cadastro.dono : null;
};
const pedidoDoMesmoDonoDoPetShop = (p, c) => Boolean(p && c && donoCanonico(p.dono) && donoCanonico(c.dono) && donoCanonico(p.dono) === donoCanonico(c.dono));
const propostaDoProprioDono = (p, solicitacao) => {
  if (!p || !solicitacao) return false;
  const donoShop = solicitacao.donoPetshop || donoDoPetShop(solicitacao.petshop);
  return Boolean(p.dono && donoShop && donoCanonico(p.dono) === donoCanonico(donoShop));
};
const aceiteDoProprioDono = (p, aceite) => {
  if (!p || !aceite) return false;
  const solicitacao = aceite.solicitacaoId
    ? (p.solicitacoes || []).find((s) => s.id === aceite.solicitacaoId)
    : null;
  const donoShop = aceite.donoPetshop || (solicitacao && solicitacao.donoPetshop) || donoDoPetShop(aceite.petshop);
  return Boolean(p.dono && donoShop && donoCanonico(p.dono) === donoCanonico(donoShop));
};

// Um pedido cancelado continua no histórico, mas não pode mais receber propostas.
const pedidoCancelado = (p) => Boolean(p && (p.cancelado === true || p.status === "cancelado" || p.canceladoEm));
// Só uma confirmação válida, feita por um pet shop de outra conta, bloqueia o cancelamento.
// Também reconhece aceites antigos, mas ignora registros da própria conta do cliente.
const pedidoJaConfirmado = (p) => Boolean(p && (
  (Array.isArray(p.solicitacoes) && p.solicitacoes.some((s) => s.status === "confirmada" && !propostaDoProprioDono(p, s))) ||
  (Array.isArray(p.aceites) && p.aceites.some((a) => a && a.confirmado !== false && !aceiteDoProprioDono(p, a)))
));
const temPropostaDoPetShop = (p, petshopId) => {
  const solicitacao = solicitacaoDoPetShop(p, petshopId);
  if (solicitacao && ["aguardando_cliente", "confirmada", "recusada_cliente", "nao_selecionada"].includes(solicitacao.status)) return true;
  // Registros de versões antigas já equivalem a uma proposta aceita.
  return aceitesDoPetShop(p, petshopId).length > 0;
};
function linkZapSolicitacao(p, c) {
  const resumo = todosServicosPedido(p).map((item) =>
    `${item.petNome}: ${TIPOS[item.servico] || item.servico}`).join("; ");
  const texto = `Olá, ${p.nome}! Aqui é do ${c.nome}, pela PetNet. Analisamos seu pedido ${p.protocolo} e oferecemos todos os serviços solicitados (${resumo}). Enviamos uma proposta para você. Para confirmar o atendimento, entre na PetNet e acesse Meus pedidos. Vamos combinar os detalhes por aqui!`;
  const telefone = String(p.whatsapp || "").replace(/\D/g, "");
  const telefoneComPais = telefone.startsWith("55") ? telefone : "55" + telefone;
  return "https://wa.me/" + telefoneComPais + "?text=" + encodeURIComponent(texto);
}

// Compara textos sem se importar com maiúsculas, acentos ou espaços repetidos (usado no login pelo nome)
const normalizar = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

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
function ligarRemover(el, chave, depois, pergunta) {
  el.addEventListener("click", (e) => {
    const b = e.target.closest(".rem");
    if (!b) return;
    if (pergunta && !confirm(pergunta)) return;
    const v = ler(chave);
    v.splice(+b.dataset.i, 1);
    salvar(chave, v);
    depois();
  });
}
// Detalhes de data e horário do pedido, compartilhados entre as telas.
function linhaDataPedido(p) {
  return `<p>📅 ${p.data ? dataBR(p.data) : "Data não informada"}${p.hora ? ` às ${esc(p.hora)}` : ""}</p>`;
}

// Link do WhatsApp com mensagem pronta e somente os serviços aceitos por este pet shop.
function linkZap(p, c, selecionados) {
  const registros = Array.isArray(selecionados) ? selecionados : aceitesDoPetShop(p, c.id);
  const resumo = registros.map((a) => {
    const pet = (p.itens || []).find((it) => it.petId === a.petId);
    const nomePet = (pet && pet.nome) || a.petNome || "Pet";
    return `${nomePet}: ${TIPOS[a.servico] || a.servico}`;
  }).join("; ");
  const texto = `Olá, ${p.nome}! Aqui é do ${c.nome}, pela PetNet. Vimos o seu pedido ${p.protocolo} (${resumo || "serviços do seu pedido"}) e podemos atender. Vamos combinar os detalhes?`;
  const telefone = String(p.whatsapp || "").replace(/\D/g, "");
  const telefoneComPais = telefone.startsWith("55") ? telefone : "55" + telefone;
  return "https://wa.me/" + telefoneComPais + "?text=" + encodeURIComponent(texto);
}

// Serviços exibidos ao pet shop. A proposta só pode ser enviada quando todos forem oferecidos.
function corpoPedidoRecebido(p, c) {
  const oferecidos = Array.isArray(c.tipos) ? c.tipos : [];
  const solicitacao = solicitacaoDoPetShop(p, c.id);
  return linhaDataPedido(p) + (p.itens || []).map((it) => {
    const servicos = (it.servicos || []).map((servico) => {
      const aceite = aceiteDoServico(p, c.id, it.petId, servico);
      let texto = "Disponível";
      let classe = "";
      if (!oferecidos.includes(servico)) {
        texto = "Não oferecido";
        classe = "indisponivel";
      } else if (aceite && aceite.confirmado !== false) {
        texto = aceite.concluido ? "Concluído" : "Confirmado pelo cliente";
        classe = aceite.concluido ? "concluido" : "aceito";
      } else if (solicitacao && solicitacao.status === "aguardando_cliente") {
        texto = "Aguardando cliente";
        classe = "aguardando";
      } else if (solicitacao && solicitacao.status === "recusada_cliente") {
        texto = "Proposta recusada";
        classe = "indisponivel";
      } else if (solicitacao && solicitacao.status === "nao_selecionada") {
        texto = "Outra proposta escolhida";
        classe = "indisponivel";
      }
      return `<span class="chip ${classe}">${esc(TIPOS[servico] || servico)} · ${texto}</span>`;
    }).join("");

    return `<div class="linha-pet">
      <strong>${esc(it.nome)}</strong> <small>${esc(it.especie)} · ${esc(it.raca)} · ${esc(it.peso)} kg</small>
      <div class="servicos-pedido">${servicos}</div>
      ${it.medico ? `<p>🩺 ${esc(it.medico)}</p>` : ""}
    </div>`;
  }).join("") + (p.obs ? `<p class="linha-pet">💬 ${esc(p.obs)}</p>` : "");
}

// Resumo por serviço para o cliente acompanhar propostas, confirmações e conclusões.
function corpoPedidoCliente(p) {
  return linhaDataPedido(p) + (p.itens || []).map((it) => {
    const servicos = (it.servicos || []).map((servico) => {
      const registros = (p.aceites || []).filter((a) => a.petId === it.petId && a.servico === servico);
      const situacao = pedidoCancelado(p)
        ? '<span class="status-texto pendente">Pedido cancelado</span>'
        : registros.length
          ? `<div class="aceites-cliente">${registros.map((a) => {
            const sol = (p.solicitacoes || []).find((s) => s.id === a.solicitacaoId);
            let texto;
            let classe;
            if (aceiteDoProprioDono(p, a) || (sol && propostaDoProprioDono(p, sol))) {
              texto = "Seu próprio pet shop não pode atender este pedido";
              classe = "pendente";
            } else if (a.confirmado !== false) {
              texto = a.concluido ? "Concluído" : "Confirmado por você";
              classe = a.concluido ? "feito" : "andamento";
            } else if (sol && sol.status === "nao_selecionada") {
              texto = "Outra proposta escolhida";
              classe = "pendente";
            } else if (sol && sol.status === "recusada_cliente") {
              texto = "Proposta recusada";
              classe = "pendente";
            } else if (sol && sol.status === "cancelada_cliente") {
              texto = "Pedido cancelado pelo cliente";
              classe = "pendente";
            } else {
              texto = "Aguardando sua confirmação";
              classe = "pendente";
            }
            return `<span class="status-texto ${classe}">${esc(a.nome || "Pet shop")} · ${texto}</span>`;
          }).join("")}</div>`
          : '<span class="status-texto pendente">Aguardando pet shop</span>';
      return `<div class="status-servico"><span class="chip">${esc(TIPOS[servico] || servico)}</span>${situacao}</div>`;
    }).join("");

    return `<div class="linha-pet">
      <strong>${esc(it.nome)}</strong> <small>${esc(it.especie)} · ${esc(it.raca)} · ${esc(it.peso)} kg</small>
      <div class="lista-status-servicos">${servicos}</div>
      ${it.medico ? `<p>🩺 ${esc(it.medico)}</p>` : ""}
    </div>`;
  }).join("") + (p.obs ? `<p class="linha-pet">💬 ${esc(p.obs)}</p>` : "");
}

function statusPedido(p) {
  if (pedidoCancelado(p)) return { texto: "Cancelado", classe: "laranja" };
  const solicitacaoConfirmada = (p.solicitacoes || []).find((s) => s.status === "confirmada" && !propostaDoProprioDono(p, s));
  if (solicitacaoConfirmada) {
    const registros = aceitesDaSolicitacao(p, solicitacaoConfirmada.id);
    if (registros.length && registros.every((a) => a.concluido)) return { texto: "Concluído", classe: "verde" };
    return { texto: "Confirmado", classe: "verde" };
  }

  // Compatibilidade com pedidos aceitos antes da etapa de propostas ao cliente.
  const antigosConfirmados = (p.aceites || []).filter((a) => a.confirmado !== false && !aceiteDoProprioDono(p, a));
  const totalServicos = todosServicosPedido(p).length;
  if (antigosConfirmados.length && antigosConfirmados.every((a) => a.concluido) && antigosConfirmados.length >= totalServicos) {
    return { texto: "Concluído", classe: "verde" };
  }
  if (antigosConfirmados.length >= totalServicos && totalServicos > 0) {
    return { texto: "Confirmado", classe: "verde" };
  }
  if (antigosConfirmados.length) {
    return { texto: "Parcialmente confirmado", classe: "laranja" };
  }
  if ((p.solicitacoes || []).some((s) => s.status === "aguardando_cliente" && !propostaDoProprioDono(p, s))) {
    return { texto: "Aguardando sua confirmação", classe: "laranja" };
  }
  return { texto: "Pendente", classe: "laranja" };
}

// ---------- Cabeçalho (igual em todas as páginas) ----------
// Conta pedidos completos e compatíveis que ainda não receberam proposta daquele pet shop.
function calcularNovos() {
  const casas = doDono("petnet_petshops").map(({ x }) => x);
  const recusas = ler("petnet_recusas");
  const pedidos = ler("petnet_pedidos");
  const novos = casas.length ? pedidos.filter((p) => !pedidoCancelado(p) && casas.some((c) => {
    const recusado = recusas.some((r) => r.pedido === p.id && r.petshop === c.id);
    return !pedidoDoMesmoDonoDoPetShop(p, c) && !recusado && petshopOfereceTodos(p, c) && !temPropostaDoPetShop(p, c.id);
  })).length : 0;
  return novos;
}
function contarNovos() {
  const bolha = document.getElementById("novos");
  if (!bolha) return;
  const novos = calcularNovos();
  bolha.textContent = novos > 9 ? "9+" : novos;
  bolha.hidden = novos === 0;
}

const ICONE_CAIXA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/></svg>';
const ICONE_PERFIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';

const topo = document.getElementById("topo");
if (topo) {
  const l = (arq, txt, p) => `<a href="${arq}"${pagina === p ? ' class="ativo"' : ""}>${txt}</a>`;
  topo.innerHTML = `<a class="logo" href="home.html"><span class="avatar"><img src="img/mascote.png" alt=""></span><span>Pet<b>Net</b></span></a>
   <nav>${l("pedido.html", "Novo pedido", "pedido")}${l("cadastrar-pet.html", "Cadastrar pet", "pet")}${l("cadastrar-petshop.html", "Cadastrar pet shop", "petshop")}${l("contato.html", "Contato", "contato")}</nav>
   <div class="acoes-topo">
    <a class="bolinha${pagina === "recebidos" ? " ativo" : ""}" href="pedidos-recebidos.html" title="Pedidos recebidos" aria-label="Pedidos recebidos">${ICONE_CAIXA}<span class="contador" id="novos" hidden></span></a>
    <div class="perfil">
     <button class="bolinha${pagina === "perfil" || pagina === "meus" || pagina === "meuspets" || pagina === "meusservicos" || pagina === "meuspetshops" ? " ativo" : ""}" id="btn-perfil" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Perfil">${ICONE_PERFIL}</button>
     <div class="menu-perfil" id="menu-perfil" role="menu">
      <p class="menu-nome">${esc(contaAtual().nome || usuario.nome || USUARIO)}</p>
      <a href="perfil.html" role="menuitem"${pagina === "perfil" ? ' class="ativo"' : ""}>Perfil</a>
      <a href="meus-pets.html" role="menuitem"${pagina === "meuspets" ? ' class="ativo"' : ""}>Meus pets</a>
      <a href="meus-petshops.html" role="menuitem"${pagina === "meuspetshops" ? ' class="ativo"' : ""}>Meus petshops</a>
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
  const fechar = () => { menu.classList.remove("aberto"); btn.setAttribute("aria-expanded", "false"); };
  btn.onclick = (e) => {
    e.stopPropagation();
    const abrir = !menu.classList.contains("aberto");
    menu.classList.toggle("aberto", abrir);
    btn.setAttribute("aria-expanded", String(abrir));
  };
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) fechar(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { fechar(); btn.focus(); } });
}
document.querySelectorAll(".sair").forEach((b) => {
  b.onclick = () => { sessionStorage.removeItem("petnet_logado"); location.href = "index.html"; };
});

// ---------- Blocos que abrem e fecham (<details>) com animação suave ----------
// Vale para todos os blocos com seta do site. Quem prefere menos movimento no sistema não vê a animação.
const semMovimento = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const animandoDetails = new WeakSet();
document.addEventListener("click", (e) => {
  const resumo = e.target.closest("details > summary");
  if (!resumo || semMovimento || !resumo.parentElement.animate) return;
  e.preventDefault();
  const det = resumo.parentElement;
  if (animandoDetails.has(det)) return; // ignora cliques durante a animação
  const abrir = !det.open;
  // mede a altura do bloco aberto e do fechado para deslizar entre as duas
  const medir = (aberto) => { const era = det.open; det.open = aberto; const h = det.offsetHeight; det.open = era; return h; };
  const de = det.offsetHeight;
  const ate = medir(abrir);
  animandoDetails.add(det);
  det.style.overflow = "hidden";
  if (abrir) det.open = true;
  const fim = () => { det.open = abrir; det.style.overflow = ""; animandoDetails.delete(det); };
  const anim = det.animate({ height: [de + "px", ate + "px"] }, { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
  anim.onfinish = fim;
  anim.oncancel = fim;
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

  const forms = document.getElementById("forms");
  const abas = document.querySelector(".abas");
  const tituloLogin = document.getElementById("login-titulo");
  const subLogin = document.getElementById("login-sub");
  const TEXTOS = { entrar: ["Bem-vindo de volta", "Entre para acompanhar seus pedidos."], criar: ["Crie sua conta", "Leva menos de um minuto."] };
  let animando = false;
  let pendente = null; // se a pessoa clicar de novo no meio da troca, lembramos o último pedido

  // Parte que muda na hora: a faixa amarela desliza e os textos do topo trocam
  function pintarAbas(criar) {
    abaEntrar.classList.toggle("ativa", !criar);
    abaCriar.classList.toggle("ativa", criar);
    abaEntrar.setAttribute("aria-selected", String(!criar));
    abaCriar.setAttribute("aria-selected", String(criar));
    abas.classList.toggle("na-direita", criar);
    const [titulo, sub] = TEXTOS[criar ? "criar" : "entrar"];
    tituloLogin.textContent = titulo;
    subLogin.textContent = sub;
    [tituloLogin, subLogin].forEach((el) => { el.classList.remove("troca"); void el.offsetWidth; el.classList.add("troca"); });
  }

  // Troca de formulário: o atual sai deslizando, a altura do cartão se ajusta e o novo entra
  function mostrar(criar) {
    if (animando) { pendente = criar; return; }
    const entra = criar ? formCriar : formLogin;
    const sai = criar ? formLogin : formCriar;
    msg.textContent = "";
    pintarAbas(criar);
    if (!entra.hidden) return;
    if (semMovimento || !forms.animate) { sai.hidden = true; entra.hidden = false; return; }
    animando = true;
    const dir = criar ? 1 : -1;
    const alturaAntes = forms.offsetHeight;
    forms.style.overflow = "hidden";
    const saida = sai.animate({ opacity: [1, 0], transform: ["none", `translateX(${-12 * dir}px)`] }, { duration: 130, easing: "ease-in", fill: "forwards" });
    saida.onfinish = () => {
      sai.hidden = true;
      saida.cancel();
      entra.hidden = false;
      const alturaDepois = forms.offsetHeight;
      forms.animate({ height: [alturaAntes + "px", alturaDepois + "px"] }, { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
      const chegada = entra.animate({ opacity: [0, 1], transform: [`translateX(${12 * dir}px)`, "none"] }, { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
      chegada.onfinish = () => {
        forms.style.overflow = "";
        animando = false;
        if (pendente !== null) { const outro = pendente; pendente = null; if (outro !== criar) mostrar(outro); }
      };
    };
  }
  abaEntrar.onclick = () => mostrar(false);
  abaCriar.onclick = () => mostrar(true);

  // "Mostrar / Ocultar" senha
  document.querySelectorAll(".ver-senha").forEach((b) => {
    b.onclick = () => {
      const campo = b.previousElementSibling;
      const revelar = campo.type === "password";
      campo.type = revelar ? "text" : "password";
      b.textContent = revelar ? "Ocultar" : "Mostrar";
      b.setAttribute("aria-label", revelar ? "Ocultar senha" : "Mostrar senha");
    };
  });
  // Atalho para preencher a conta de teste
  document.getElementById("usar-teste").onclick = () => {
    document.getElementById("usuario").value = USUARIO;
    document.getElementById("senha").value = SENHA;
    document.getElementById("senha").focus();
  };

  // guarda quem entrou e vai para a Home
  function entrar(u) {
    sessionStorage.setItem("petnet_logado", "sim");
    sessionStorage.setItem("petnet_usuario", JSON.stringify(u));
    location.href = "home.html";
  }
  formLogin.onsubmit = (e) => {
    e.preventDefault();
    const id = document.getElementById("usuario").value.trim();
    const senha = document.getElementById("senha").value;
    const soNumeros = id.replace(/\D/g, "");
    // 1) login de teste: depois de editar o perfil, aceita também o e-mail ou CPF salvos nele.
    let teste;
    try { teste = JSON.parse(localStorage.getItem("petnet_conta_teste")) || null; } catch (e) { teste = null; }
    const testeTemEsseLogin = id.toLowerCase() === USUARIO || (teste && (
      (teste.email && String(teste.email).toLowerCase() === id.toLowerCase()) ||
      (soNumeros && String(teste.cpf || "").replace(/\D/g, "") === soNumeros) ||
      (teste.nome && normalizar(teste.nome) === normalizar(id))
    ));
    if (testeTemEsseLogin) {
      const senhaTeste = teste ? teste.senha : SENHA;
      if (senha === senhaTeste) {
        const dados = teste || { id: USUARIO, nome: USUARIO, cpf: "", telefone: "", email: "", senha: SENHA };
        localStorage.setItem("petnet_conta_teste", JSON.stringify(dados));
        return entrar({ id: USUARIO, nome: dados.nome, cpf: dados.cpf, telefone: dados.telefone, email: dados.email });
      }
    }
    // 2) conta criada no site: entra com e-mail ou CPF
    const contas = ler("petnet_contas");
    let conta = contas.find((c) => (String(c.email || "").toLowerCase() === id.toLowerCase() || (soNumeros && String(c.cpf || "").replace(/\D/g, "") === soNumeros)) && c.senha === senha);
    // 3) ou com o nome completo. Se duas contas tiverem o mesmo nome, a senha escolhe a certa.
    if (!conta && normalizar(id)) {
      const mesmoNome = contas.filter((c) => normalizar(c.nome) === normalizar(id) && c.senha === senha);
      if (mesmoNome.length > 1) {
        msg.className = "msg erro";
        msg.textContent = "Mais de uma conta tem esse nome e essa senha. Entre com o e-mail ou o CPF.";
        return;
      }
      conta = mesmoNome[0];
    }
    if (conta) return entrar({ id: conta.id || conta.email, nome: conta.nome, cpf: conta.cpf, telefone: conta.telefone, email: conta.email });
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
    if (contas.some((c) => String(c.cpf || "").replace(/\D/g, "") === cpf.replace(/\D/g, "") || String(c.email || "").toLowerCase() === email)) { msg.textContent = "Já existe uma conta com esse CPF ou e-mail."; return; }
    // O identificador é único e nunca muda (nem se o e-mail for trocado ou reaproveitado por outra pessoa).
    const id = "c" + novoId();
    contas.push({ id, nome, cpf, telefone, email, senha });
    salvar("petnet_contas", contas);
    entrar({ id, nome, telefone, email });
  };
}

// ---------- Novo pedido (cliente) ----------
if (pagina === "pedido") {
  const pets = doDono("petnet_pets").map(({ x }) => x);
  const form = document.getElementById("form-pedido");
  const blocos = document.getElementById("blocos");
  const msg = document.getElementById("mensagem");
  const resumoContato = document.getElementById("resumo-contato");
  const conta = contaAtual();

  if (resumoContato) {
    const telefoneValido = String(conta.telefone || "").replace(/\D/g, "").length >= 10;
    resumoContato.innerHTML = telefoneValido
      ? `Pedido em nome de <strong>${esc(conta.nome)}</strong>. O contato será feito pelo WhatsApp <strong>${esc(conta.telefone)}</strong>, salvo no seu perfil.`
      : `Antes de enviar um pedido, complete seu nome e telefone/WhatsApp no <a href="perfil.html"><u>Perfil</u></a>. Esses dados serão usados automaticamente.`;
  }

  if (!pets.length) {
    form.hidden = true;
    document.getElementById("sem-pets").hidden = false;
  } else {
    // um bloco por pet: marcou o pet, aparecem os serviços dele
    blocos.innerHTML = pets.map((p) => `<div class="card pet-bloco">
      <label class="pill pill-pet"><input type="checkbox" class="usar" data-id="${p.id}"><span><strong>${esc(p.nome)}</strong><small>${esc(p.especie)} · ${esc(p.raca)}</small></span></label>
      <div class="opcoes" hidden><p class="dica-pet">Serviços para ${esc(p.nome)}</p><div class="pills">${Object.entries(TIPOS).map(([k, v]) => `<label class="pill"><input type="checkbox" value="${k}"><span>${v}</span></label>`).join("")}</div></div></div>`).join("");
    blocos.addEventListener("change", (e) => {
      const u = e.target.closest(".usar");
      if (u) u.closest(".pet-bloco").querySelector(".opcoes").hidden = !u.checked;
    });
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
        itens.push({ petId: pet.id, nome: pet.nome, especie: pet.especie, raca: pet.raca, peso: pet.peso, medico: pet.medico, servicos });
      }
      if (!itens.length) { msg.textContent = "Marque pelo menos um pet."; return; }
      const contaAtualizada = contaAtual();
      const nome = String(contaAtualizada.nome || "").trim();
      const whatsapp = String(contaAtualizada.telefone || "").trim();
      if (nome.split(/\s+/).filter(Boolean).length < 2 || whatsapp.replace(/\D/g, "").length < 10) {
        msg.textContent = "Complete seu nome completo e telefone com DDD no Perfil antes de enviar o pedido.";
        return;
      }
      const protocolo = "#PN-" + Math.floor(1000 + Math.random() * 9000);
      const pedidos = ler("petnet_pedidos");
      pedidos.push({ id: novoId(), protocolo, nome, whatsapp, data: document.getElementById("data").value, hora: document.getElementById("hora").value, obs: document.getElementById("obs").value.trim(), itens, aceites: [], dono: DONO });
      salvar("petnet_pedidos", pedidos);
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

  function painelAvaliacao(p, solicitacao) {
    const avaliacoes = ler("petnet_avaliacoes");
    const doPetShop = avaliacoes.filter((a) => a.petshop === solicitacao.petshop);
    const media = doPetShop.length
      ? (doPetShop.reduce((soma, a) => soma + Number(a.nota || 0), 0) / doPetShop.length).toFixed(1)
      : null;
    const minha = doPetShop.find((a) => a.pedido === p.id && a.dono === DONO);
    const registros = aceitesDaSolicitacao(p, solicitacao.id);
    const concluido = registros.length > 0 && registros.every((a) => a.concluido);
    const resumo = media
      ? `<p class="media-avaliacao">★ ${media}/5 · ${doPetShop.length} avaliação(ões)</p>`
      : '<p class="dica">Este pet shop ainda não recebeu avaliações.</p>';
    const listaAvaliacoes = doPetShop.length
      ? `<details class="avaliacoes-lista"><summary>Ver avaliações deste pet shop (${doPetShop.length})</summary>
          ${[...doPetShop].sort((a, b) => new Date(b.data) - new Date(a.data)).slice(0, 5).map((a) => `
            <div class="avaliacao-item"><strong>${esc(a.nomeCliente || "Cliente PetNet")} · ${"★".repeat(Number(a.nota || 0))}${"☆".repeat(5 - Number(a.nota || 0))}</strong>
              ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ""}
              <small>${a.data ? new Date(a.data).toLocaleDateString("pt-BR") : ""}</small>
            </div>`).join("")}
        </details>`
      : "";

    let acaoAvaliacao = "";
    if (minha) {
      acaoAvaliacao = `<div class="minha-avaliacao"><strong>Sua avaliação: ${"★".repeat(Number(minha.nota))}${"☆".repeat(5 - Number(minha.nota))}</strong>${minha.comentario ? `<p>${esc(minha.comentario)}</p>` : ""}</div>`;
    } else if (concluido) {
      acaoAvaliacao = `<form class="form-avaliacao" data-pedido="${esc(p.id)}" data-shop="${esc(solicitacao.petshop)}">
        <strong>Avalie o atendimento</strong>
        <label>Sua nota</label>
        <div class="estrelas" role="radiogroup" aria-label="Nota de 1 a 5 estrelas">${[5, 4, 3, 2, 1].map((n) => {
          const idNota = `nota-${n}-${esc(solicitacao.id)}`;
          const nome = n === 1 ? "1 estrela" : `${n} estrelas`;
          return `<input type="radio" name="nota" id="${idNota}" value="${n}"${n === 5 ? " required" : ""}><label for="${idNota}" title="${nome}" aria-label="${nome}">★</label>`;
        }).join("")}</div>
        <label>Comentário (opcional)</label>
        <textarea name="comentario" rows="3" maxlength="500" placeholder="Conte como foi sua experiência"></textarea>
        <button class="btn btn-ouro" type="submit">Enviar avaliação</button>
      </form>`;
    } else {
      acaoAvaliacao = '<p class="dica">A avaliação ficará disponível quando o pet shop concluir todos os serviços.</p>';
    }
    return `<section class="painel-avaliacao"><h4>Avaliações de ${esc(solicitacao.nome || "Pet shop")}</h4>${resumo}${listaAvaliacoes}${acaoAvaliacao}</section>`;
  }

  function cartaoSolicitacao(p, s) {
    const registros = aceitesDaSolicitacao(p, s.id);
    const total = todosServicosPedido(p).length;
    const finalizados = registros.filter((a) => a.concluido).length;
    let estado = "Aguardando sua confirmação";
    let detalhe = "O pet shop enviou uma proposta pelo WhatsApp. Confira os serviços e confirme se deseja seguir com este atendimento.";
    let acoes = `<div class="acoes"><button class="btn btn-ouro acao" type="button" data-a="confirmar-solicitacao" data-pedido="${esc(p.id)}" data-solicitacao="${esc(s.id)}">Confirmar atendimento</button><button class="btn btn-borda acao" type="button" data-a="recusar-solicitacao" data-pedido="${esc(p.id)}" data-solicitacao="${esc(s.id)}">Recusar proposta</button></div>`;
    if (pedidoCancelado(p) || s.status === "cancelada_cliente") {
      estado = "Pedido cancelado";
      detalhe = "O cliente cancelou este pedido antes de confirmar o atendimento. O histórico foi preservado.";
      acoes = "";
    } else if (propostaDoProprioDono(p, s)) {
      estado = "Proposta inválida";
      detalhe = "Este pet shop pertence à mesma conta que criou o pedido. Por segurança, você não pode confirmar nem contratar seu próprio estabelecimento para atender este pedido.";
      acoes = "";
    } else if (s.status === "confirmada") {
      estado = "Confirmado por você";
      detalhe = `O pet shop concluiu ${finalizados} de ${registros.length || total} serviço(s). A conclusão é marcada pelo próprio pet shop.`;
      acoes = "";
    } else if (s.status === "recusada_cliente") {
      estado = "Proposta recusada";
      detalhe = "Você recusou esta proposta.";
      acoes = "";
    } else if (s.status === "nao_selecionada") {
      estado = "Outra proposta escolhida";
      detalhe = "Você confirmou a proposta de outro pet shop para este pedido.";
      acoes = "";
    }

    const servicos = (s.servicos || todosServicosPedido(p)).map((item) => {
      const pet = (p.itens || []).find((it) => it.petId === item.petId);
      return `<span class="chip">${esc((pet && pet.nome) || item.petNome || "Pet")}: ${esc(TIPOS[item.servico] || item.servico)}</span>`;
    }).join("");
    return `<div class="solicitacao-cliente">
      <div class="topo-item"><strong>${esc(s.nome || "Pet shop")}</strong><span class="selo ${s.status === "confirmada" ? "verde" : "laranja"}">${estado}</span></div>
      <p>${detalhe}</p><div class="servicos-pedido">${servicos}</div>${acoes}
      ${s.status === "confirmada" && !propostaDoProprioDono(p, s) ? painelAvaliacao(p, s) : ""}
    </div>`;
  }

  function desenhar() {
    const detalhesAbertos = new Set([...lista.querySelectorAll("details.pedido-detalhes[open]")].map((d) => d.dataset.pedido));
    const todos = ler("petnet_pedidos").map((p, i) => ({ p, i })).filter(({ p }) => p.dono === DONO).reverse();
    lista.innerHTML = todos.map(({ p, i }) => {
      const estado = statusPedido(p);
      const solicitacoes = Array.isArray(p.solicitacoes) ? p.solicitacoes : [];
      const antigos = (p.aceites || []).filter((a) => a.confirmado !== false && !a.solicitacaoId);
      const nomesAntigos = [...new Set(antigos.map((a) => a.nome || "um pet shop"))].map(esc).join(", ");
      const propostas = solicitacoes.length
        ? solicitacoes.map((s) => cartaoSolicitacao(p, s)).join("")
        : antigos.length
          ? `<p class="sub">Este pedido foi aceito por ${nomesAntigos} em uma versão anterior do PetNet, antes do envio de propostas.</p>`
          : '<p class="sub">Nenhum pet shop enviou uma solicitação ainda.</p>';
      const avisoCancelamento = pedidoCancelado(p)
        ? `<p class="dica">Pedido cancelado em ${p.canceladoEm ? new Date(p.canceladoEm).toLocaleString("pt-BR") : "uma data anterior"}. Os detalhes foram mantidos no histórico.</p>`
        : "";
      const acaoCancelamento = pedidoCancelado(p)
        ? ""
        : pedidoJaConfirmado(p)
          ? '<p class="dica">Este pedido já foi confirmado. Depois da confirmação, o cancelamento pelo cliente não fica disponível.</p>'
          : `<div class="acoes"><button class="btn btn-borda rem cancelar-pedido" type="button" data-id="${esc(p.id)}">Cancelar pedido</button></div>`;
      return `<article class="card ped pedido-card">
        <details class="pedido-detalhes" data-pedido="${esc(p.id)}"${detalhesAbertos.has(p.id) ? " open" : ""}>
          <summary><span><strong>Pedido ${esc(p.protocolo)}</strong><small>${p.data ? dataBR(p.data) : "Data não informada"}${p.hora ? " · " + esc(p.hora) : ""}</small></span><span class="selo ${estado.classe}">${estado.texto}</span><span class="seta-detalhes" aria-hidden="true"></span></summary>
          <div class="pedido-conteudo">
            ${corpoPedidoCliente(p)}
            <h4 class="titulo-solicitacoes">Solicitações dos pet shops</h4>
            ${avisoCancelamento}
            ${propostas}
            ${acaoCancelamento}
          </div>
        </details>
      </article>`;
    }).join("") || '<p class="sub">Você ainda não fez nenhum pedido. <a href="pedido.html"><u>Fazer um pedido</u></a></p>';
    contarNovos();
  }

  lista.addEventListener("click", (e) => {
    const botaoCancelar = e.target.closest(".cancelar-pedido");
    if (botaoCancelar) {
      const pedidos = ler("petnet_pedidos");
      const pedido = pedidos.find((x) => x.id === botaoCancelar.dataset.id && x.dono === DONO);
      if (!pedido || pedidoCancelado(pedido)) return;
      if (pedidoJaConfirmado(pedido)) {
        alert("Este pedido já foi confirmado. Não é possível cancelá-lo por aqui.");
        return;
      }
      if (!confirm("Deseja cancelar este pedido? Ele deixará de aparecer para os pet shops, mas os detalhes e o histórico serão preservados.")) return;

      pedido.cancelado = true;
      pedido.canceladoEm = new Date().toISOString();
      pedido.canceladoPor = DONO;
      (pedido.solicitacoes || []).forEach((s) => {
        if (s.status === "aguardando_cliente") {
          s.status = "cancelada_cliente";
          s.canceladaEm = pedido.canceladoEm;
        }
      });
      salvar("petnet_pedidos", pedidos);
      alert("Pedido cancelado. Ele não aparecerá mais para os pet shops e continuará disponível no seu histórico.");
      desenhar();
      return;
    }

    const b = e.target.closest(".acao");
    if (!b) return;
    const pedidos = ler("petnet_pedidos");
    const p = pedidos.find((x) => x.id === b.dataset.pedido && x.dono === DONO);
    const solicitacao = p && (p.solicitacoes || []).find((s) => s.id === b.dataset.solicitacao);
    if (!p || !solicitacao || pedidoCancelado(p)) return;

    if (propostaDoProprioDono(p, solicitacao)) {
      alert("Você não pode confirmar uma proposta do seu próprio pet shop para um pedido criado pela mesma conta.");
      return;
    }

    if (b.dataset.a === "confirmar-solicitacao") {
      if (solicitacao.status !== "aguardando_cliente") return;
      const outraConfirmada = (p.solicitacoes || []).some((s) => s.id !== solicitacao.id && s.status === "confirmada");
      if (outraConfirmada) {
        alert("Este pedido já foi confirmado com outro pet shop.");
        return;
      }
      solicitacao.status = "confirmada";
      solicitacao.confirmadaEm = new Date().toISOString();
      p.aceites = Array.isArray(p.aceites) ? p.aceites : [];
      p.aceites.filter((a) => a.solicitacaoId === solicitacao.id).forEach((a) => {
        a.confirmado = true;
        a.confirmadoEm = solicitacao.confirmadaEm;
      });
      (p.solicitacoes || []).filter((s) => s.id !== solicitacao.id && s.status === "aguardando_cliente").forEach((s) => {
        s.status = "nao_selecionada";
      });
      salvar("petnet_pedidos", pedidos);
      alert("Atendimento confirmado! Agora o pet shop poderá acompanhar e concluir os serviços.");
      desenhar();
    } else if (b.dataset.a === "recusar-solicitacao") {
      if (solicitacao.status !== "aguardando_cliente") return;
      if (!confirm("Deseja recusar esta proposta do pet shop?")) return;
      solicitacao.status = "recusada_cliente";
      solicitacao.recusadaEm = new Date().toISOString();
      salvar("petnet_pedidos", pedidos);
      desenhar();
    }
  });

  lista.addEventListener("submit", (e) => {
    const form = e.target.closest(".form-avaliacao");
    if (!form) return;
    e.preventDefault();
    const pedidoId = form.dataset.pedido;
    const petshopId = form.dataset.shop;
    const pedidos = ler("petnet_pedidos");
    const pedido = pedidos.find((p) => p.id === pedidoId && p.dono === DONO);
    const solicitacao = pedido && (pedido.solicitacoes || []).find((s) => s.petshop === petshopId && s.status === "confirmada");
    if (!pedido || !solicitacao) return;
    if (propostaDoProprioDono(pedido, solicitacao)) {
      alert("Não é possível avaliar um atendimento do seu próprio pet shop no pedido da mesma conta.");
      return;
    }
    const registros = aceitesDaSolicitacao(pedido, solicitacao.id);
    if (!registros.length || !registros.every((a) => a.concluido)) {
      alert("A avaliação ficará disponível depois que todos os serviços forem concluídos.");
      return;
    }
    const avaliacoes = ler("petnet_avaliacoes");
    if (avaliacoes.some((a) => a.pedido === pedidoId && a.petshop === petshopId && a.dono === DONO)) {
      alert("Você já avaliou este atendimento.");
      return;
    }
    const nota = Number(form.elements.nota.value);
    if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
      alert("Escolha uma nota de 1 a 5 estrelas.");
      return;
    }
    const comentario = form.elements.comentario.value.trim();
    avaliacoes.push({
      id: novoId(), pedido: pedidoId, protocolo: pedido.protocolo,
      petshop: petshopId, nomePetshop: solicitacao.nome || "Pet shop",
      dono: DONO, nomeCliente: contaAtual().nome || usuario.nome || "Cliente PetNet",
      nota, comentario, data: new Date().toISOString()
    });
    salvar("petnet_avaliacoes", avaliacoes);
    alert("Obrigado pela avaliação!");
    desenhar();
  });
  desenhar();
}

// ---------- Pedidos recebidos (pet shop) ----------
if (pagina === "recebidos") {
  const casas = doDono("petnet_petshops").map(({ x }) => x);
  const sel = document.getElementById("qual");
  const lista = document.getElementById("lista");
  const filtrosArea = document.getElementById("filtros-recebidos");
  if (!casas.length) {
    document.getElementById("area").hidden = true;
    document.getElementById("sem-petshop").hidden = false;
  } else {
    sel.innerHTML = casas.map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("");
    const atual = () => casas.find((c) => c.id === sel.value);

    filtrosArea.innerHTML = `<div class="filtro-principal"><label class="pill pill-switch"><input id="somente-compativeis" type="checkbox" checked><span>Só pedidos que meu pet shop atende por completo</span></label></div>
      <div class="filtro-linha"><strong>Filtrar pelos serviços que seu pet shop oferece</strong><div class="pills" id="filtro-tipos"></div><small class="dica">Ao selecionar mais de um, aparecem pedidos que contenham pelo menos um desses serviços.</small></div>
      <div class="filtro-linha"><label for="filtro-status"><strong>Status</strong></label><select id="filtro-status"><option value="todos">Todos os status</option><option value="novos">Novos e compatíveis</option><option value="aguardando">Aguardando cliente</option><option value="confirmados">Confirmados pelo cliente</option><option value="incompativeis">Não oferecem todos os serviços</option><option value="encerrados">Propostas recusadas/não escolhidas</option></select></div>
      <button class="btn btn-borda limpar" id="limpar-filtros-recebidos" type="button" hidden>Limpar filtros</button>`;

    const somenteCompativeis = document.getElementById("somente-compativeis");
    const filtroStatus = document.getElementById("filtro-status");
    const limparFiltros = document.getElementById("limpar-filtros-recebidos");
    const filtroTiposArea = document.getElementById("filtro-tipos");
    const filtrosPorPetshop = new Map();
    let petshopFiltroAtual = null;
    const tiposSelecionados = () => [...filtroTiposArea.querySelectorAll("input:checked")].map((x) => x.value);
    const statusDoPedidoParaShop = (p, c) => {
      const s = solicitacaoDoPetShop(p, c.id);
      if (s && s.status === "aguardando_cliente") return "aguardando";
      if (s && s.status === "confirmada") return "confirmados";
      if (s && ["recusada_cliente", "nao_selecionada"].includes(s.status)) return "encerrados";
      if (aceitesDoPetShop(p, c.id).length) return "confirmados"; // histórico das versões anteriores
      return petshopOfereceTodos(p, c) ? "novos" : "incompativeis";
    };

    function atualizarVisibilidadeLimpar() {
      const ativo = !somenteCompativeis.checked || filtroStatus.value !== "todos" || tiposSelecionados().length > 0;
      limparFiltros.hidden = !ativo;
    }

    function desenhar() {
      const c = atual();
      if (!c) return;
      if (petshopFiltroAtual !== c.id) {
        const selecionadosSalvos = new Set(filtrosPorPetshop.get(c.id) || []);
        filtroTiposArea.innerHTML = (Array.isArray(c.tipos) ? c.tipos : []).filter((tipo) => TIPOS[tipo]).map((tipo) =>
          `<label class="pill"><input type="checkbox" value="${esc(tipo)}"${selecionadosSalvos.has(tipo) ? " checked" : ""}><span>${esc(TIPOS[tipo])}</span></label>`
        ).join("") || '<span class="dica">Nenhum tipo de serviço cadastrado para este pet shop.</span>';
        petshopFiltroAtual = c.id;
      }
      const recusas = ler("petnet_recusas");
      const pedidos = ler("petnet_pedidos").filter((p) =>
        !pedidoDoMesmoDonoDoPetShop(p, c) && !pedidoCancelado(p) && !recusas.some((r) => r.pedido === p.id && r.petshop === c.id)).reverse();
      const tipos = tiposSelecionados();

      const filtrados = pedidos.filter((p) => {
        const compativel = petshopOfereceTodos(p, c);
        if (somenteCompativeis.checked && !compativel) return false;
        if (filtroStatus.value !== "todos" && statusDoPedidoParaShop(p, c) !== filtroStatus.value) return false;
        if (tipos.length && !todosServicosPedido(p).some((item) => tipos.includes(item.servico))) return false;
        return true;
      });

      lista.innerHTML = filtrados.map((p) => {
        const compativel = petshopOfereceTodos(p, c);
        const solicitacao = solicitacaoDoPetShop(p, c.id);
        const aceitesAntigos = aceitesDoPetShop(p, c.id);
        let estado = "Novo · compatível";
        let classe = "laranja";
        let dica = "Seu pet shop oferece todos os serviços deste pedido. Envie uma solicitação ao cliente para que ele confirme o atendimento em Meus pedidos.";
        let botoes = "";

        if (!compativel) {
          estado = "Serviços incompatíveis";
          classe = "";
          dica = "Seu pet shop não oferece todos os serviços solicitados. Para evitar um atendimento incompleto, não é possível enviar proposta para este pedido.";
          botoes = '<button class="btn btn-borda acao" type="button" data-a="recusar" data-id="' + esc(p.id) + '">Ocultar pedido</button>';
        } else if (solicitacao && solicitacao.status === "aguardando_cliente") {
          estado = "Aguardando cliente";
          dica = "A solicitação foi enviada. O cliente precisa confirmar o atendimento na página Meus pedidos.";
          botoes = '<button class="btn btn-borda acao" type="button" data-a="zap-pedido" data-id="' + esc(p.id) + '">Reenviar mensagem no WhatsApp</button>';
        } else if (solicitacao && solicitacao.status === "confirmada") {
          estado = "Confirmado pelo cliente";
          classe = "verde";
          dica = "O cliente confirmou! Acesse Meus serviços para acompanhar e concluir cada serviço individualmente.";
          botoes = '<button class="btn btn-borda acao" type="button" data-a="zap" data-id="' + esc(p.id) + '">Abrir WhatsApp</button><a class="btn btn-ouro" href="meus-servicos.html">Ir para Meus serviços</a>';
        } else if (solicitacao && solicitacao.status === "recusada_cliente") {
          estado = "Proposta recusada";
          dica = "O cliente recusou esta proposta.";
        } else if (solicitacao && solicitacao.status === "nao_selecionada") {
          estado = "Outra proposta escolhida";
          dica = "O cliente confirmou a proposta de outro pet shop.";
        } else if (aceitesAntigos.length) {
          estado = "Confirmado (pedido antigo)";
          classe = "verde";
          dica = "Este pedido foi aceito em uma versão anterior do PetNet. Continue o atendimento em Meus serviços.";
          botoes = '<a class="btn btn-ouro" href="meus-servicos.html">Ir para Meus serviços</a>';
        } else {
          botoes = '<button class="btn btn-ouro acao" type="button" data-a="solicitar" data-id="' + esc(p.id) + '">Enviar solicitação ao cliente pelo WhatsApp</button><button class="btn btn-borda acao" type="button" data-a="recusar" data-id="' + esc(p.id) + '">Ocultar pedido</button>';
        }

        return `<article class="card ped" data-pedido="${esc(p.id)}">
          <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p></div>
            <span class="selo ${classe}">${estado}</span></div>
          ${corpoPedidoRecebido(p, c)}
          <p class="dica">${dica}</p>
          <div class="acoes">${botoes}</div>
        </article>`;
      }).join("") || '<p class="sub">Nenhum pedido corresponde aos filtros selecionados.</p>';
      atualizarVisibilidadeLimpar();
      contarNovos();
    }

    sel.onchange = desenhar;
    filtrosArea.addEventListener("change", (e) => {
      const c = atual();
      if (e.target.closest("#filtro-tipos") && c) filtrosPorPetshop.set(c.id, tiposSelecionados());
      if (e.target === filtroStatus && filtroStatus.value === "incompativeis") {
        somenteCompativeis.checked = false;
      } else if (e.target === somenteCompativeis && somenteCompativeis.checked && filtroStatus.value === "incompativeis") {
        filtroStatus.value = "todos";
      }
      if (e.target.matches("input, select")) desenhar();
    });
    limparFiltros.onclick = () => {
      somenteCompativeis.checked = true;
      filtroStatus.value = "todos";
      const c = atual();
      if (c) filtrosPorPetshop.set(c.id, []);
      filtroTiposArea.querySelectorAll("input").forEach((i) => (i.checked = false));
      desenhar();
    };

    lista.addEventListener("click", (e) => {
      const b = e.target.closest(".acao");
      if (!b) return;
      const c = atual();
      const pedidos = ler("petnet_pedidos");
      const p = pedidos.find((x) => x.id === b.dataset.id);
      if (!p || !c || pedidoCancelado(p)) return;
      if (pedidoDoMesmoDonoDoPetShop(p, c)) {
        alert("Este pedido foi criado pela mesma conta deste pet shop. Você não pode enviar proposta nem atender o próprio pedido.");
        desenhar();
        return;
      }

      if (b.dataset.a === "recusar") {
        const texto = petshopOfereceTodos(p, c) ? "Ocultar este pedido da lista deste pet shop?" : "Ocultar este pedido incompatível?";
        if (!confirm(texto)) return;
        const recusas = ler("petnet_recusas");
        if (!recusas.some((r) => r.pedido === p.id && r.petshop === c.id)) recusas.push({ pedido: p.id, petshop: c.id });
        salvar("petnet_recusas", recusas);
      } else if (b.dataset.a === "zap-pedido") {
        const sol = solicitacaoDoPetShop(p, c.id);
        if (sol && sol.status === "aguardando_cliente") window.open(linkZapSolicitacao(p, c), "_blank", "noopener");
        return;
      } else if (b.dataset.a === "zap") {
        window.open(linkZap(p, c, aceitesDoPetShop(p, c.id)), "_blank", "noopener");
        return;
      } else if (b.dataset.a === "solicitar") {
        if (!petshopOfereceTodos(p, c)) {
          alert("Seu pet shop precisa oferecer todos os serviços do pedido para enviar uma solicitação.");
          return;
        }
        if (temPropostaDoPetShop(p, c.id)) {
          alert("Este pet shop já enviou uma proposta para este pedido.");
          return;
        }
        p.solicitacoes = Array.isArray(p.solicitacoes) ? p.solicitacoes : [];
        p.aceites = Array.isArray(p.aceites) ? p.aceites : [];
        const solicitacao = {
          id: novoId(), petshop: c.id, donoPetshop: c.dono || DONO, nome: c.nome,
          status: "aguardando_cliente", criadaEm: new Date().toISOString(),
          servicos: todosServicosPedido(p)
        };
        p.solicitacoes.push(solicitacao);
        solicitacao.servicos.forEach((item) => {
          p.aceites.push({
            solicitacaoId: solicitacao.id,
            petshop: c.id, donoPetshop: c.dono || DONO, nome: c.nome,
            petId: item.petId, petNome: item.petNome,
            servico: item.servico,
            confirmado: false, confirmadoEm: null,
            concluido: false, concluidoEm: null
          });
        });
        salvar("petnet_pedidos", pedidos);
        window.open(linkZapSolicitacao(p, c), "_blank", "noopener");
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

    const cartao = (p, c, registros) => `<article class="card ped">
      <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p></div></div>
      ${linhaDataPedido(p)}
      ${registros.map((a) => {
        const pet = (p.itens || []).find((it) => it.petId === a.petId);
        const nomePet = (pet && pet.nome) || a.petNome || "Pet";
        return `<div class="servico-aceito-row">
          <div class="servico-aceito-info">
            <strong>${esc(nomePet)}</strong>
            <span>${esc(TIPOS[a.servico] || a.servico)}</span>
            ${pet && pet.medico ? `<small>🩺 ${esc(pet.medico)}</small>` : ""}
            ${a.concluido ? `<small class="status-texto feito">Concluído${a.concluidoEm ? " em " + new Date(a.concluidoEm).toLocaleDateString("pt-BR") : ""}</small>` : '<small class="status-texto andamento">Aguardando conclusão</small>'}
          </div>
          <div class="servico-aceito-acoes">
            ${a.concluido ? "" : `<button class="btn btn-ouro acao" type="button" data-a="concluir" data-id="${esc(p.id)}" data-shop="${esc(c.id)}" data-pet="${esc(a.petId)}" data-servico="${esc(a.servico)}">Marcar como concluído</button>`}
            <button class="btn btn-borda acao" type="button" data-a="zap" data-id="${esc(p.id)}" data-shop="${esc(c.id)}" data-pet="${esc(a.petId)}" data-servico="${esc(a.servico)}">Abrir WhatsApp</button>
          </div>
        </div>`;
      }).join("")}
      ${p.obs ? `<p class="linha-pet">💬 ${esc(p.obs)}</p>` : ""}
    </article>`;

    // Agrupa vários serviços do mesmo pedido em um único cartão.
    function agruparPorPedido(registros) {
      const mapa = new Map();
      registros.forEach(({ p, a }) => {
        if (!mapa.has(p.id)) mapa.set(p.id, { p, aceites: [] });
        mapa.get(p.id).aceites.push(a);
      });
      return [...mapa.values()].reverse();
    }

    // Grupo com seta: clicar no título esconde ou mostra os pedidos.
    const grupo = (chave, titulo, itens, vazio, c) => `<details class="grupo-det" data-chave="${esc(chave)}"${fechados.has(chave) ? "" : " open"}>
      <summary>${titulo} (${itens.length})</summary>
      ${itens.map((x) => cartao(x.p, c, x.aceites)).join("") || `<p class="sub">${filtros.size ? "Nenhum serviço com esse filtro." : vazio}</p>`}</details>`;

    function cartoesAguardandoCliente(c, pedidos) {
      const pendentes = pedidos.flatMap((p) => (p.solicitacoes || [])
        .filter((s) => s.petshop === c.id && s.status === "aguardando_cliente")
        .map((s) => ({ p, s })));
      return `<details class="grupo-det" data-chave="${esc(c.id)}-aguardando"${fechados.has(c.id + "-aguardando") ? "" : " open"}>
        <summary>Solicitações enviadas · aguardando cliente (${pendentes.length})</summary>
        ${pendentes.map(({ p, s }) => `<article class="card ped">
          <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p></div><span class="selo laranja">Aguardando confirmação</span></div>
          ${linhaDataPedido(p)}
          <div class="servicos-pedido">${s.servicos.map((item) => {
            const pet = (p.itens || []).find((it) => it.petId === item.petId);
            return `<span class="chip">${esc((pet && pet.nome) || item.petNome || "Pet")}: ${esc(TIPOS[item.servico] || item.servico)}</span>`;
          }).join("")}</div>
          <p class="dica">A proposta foi enviada. O cliente precisa confirmar em Meus pedidos antes de os serviços aparecerem como aceitos.</p>
          <div class="acoes"><button class="btn btn-borda acao" type="button" data-a="zap-pedido" data-id="${esc(p.id)}" data-shop="${esc(c.id)}">Reenviar mensagem no WhatsApp</button></div>
        </article>`).join("") || '<p class="sub">Nenhuma solicitação aguardando resposta.</p>'}
      </details>`;
    }

    function desenhar() {
      const pedidos = ler("petnet_pedidos");
      area.innerHTML = casas.map((c) => {
        // Nunca exibe na área do estabelecimento um pedido criado pela própria conta.
        const pedidosDestePetShop = pedidos.filter((p) => !pedidoDoMesmoDonoDoPetShop(p, c));
        const registros = pedidosDestePetShop.flatMap((p) => aceitesDoPetShop(p, c.id)
          .filter((a) => !filtros.size || filtros.has(a.servico))
          .map((a) => ({ p, a })));
        const aceitos = agruparPorPedido(registros.filter(({ a }) => !a.concluido));
        const concluidos = agruparPorPedido(registros.filter(({ a }) => a.concluido));
        return `<h2>${esc(c.nome)}</h2>` + cartoesAguardandoCliente(c, pedidosDestePetShop) +
          grupo(c.id + "-aceitos", "Aceitos", aceitos, "Nenhum serviço confirmado pelo cliente.", c) +
          grupo(c.id + "-concluidos", "Concluídos", concluidos, "Nenhum serviço concluído ainda.", c);
      }).join("");
    }

    // Barra de filtros: cada filtro afeta somente os serviços aceitos daquele tipo.
    barra.innerHTML = `<strong>Filtrar por serviço</strong>
      <div class="pills">${Object.entries(TIPOS).map(([k, v]) => `<label class="pill"><input type="checkbox" value="${k}"><span>${v}</span></label>`).join("")}</div>
      <button class="btn btn-borda limpar" type="button" hidden>Limpar filtros</button>`;
    const limpar = barra.querySelector(".limpar");
    barra.addEventListener("change", (e) => {
      const campo = e.target.closest("input");
      if (!campo) return;
      if (campo.checked) filtros.add(campo.value); else filtros.delete(campo.value);
      limpar.hidden = !filtros.size;
      desenhar();
    });
    limpar.onclick = () => {
      filtros.clear();
      barra.querySelectorAll("input").forEach((i) => (i.checked = false));
      limpar.hidden = true;
      desenhar();
    };

    // Lembra quais grupos estão recolhidos, mesmo depois de redesenhar.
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
      if (!p || !c) return;
      if (pedidoDoMesmoDonoDoPetShop(p, c)) {
        alert("Este pedido foi criado pela mesma conta deste pet shop. O estabelecimento não pode atender o próprio pedido.");
        desenhar();
        return;
      }
      if (b.dataset.a === "zap-pedido") {
        window.open(linkZapSolicitacao(p, c), "_blank", "noopener");
        return;
      }
      const aceite = (p.aceites || []).find((a) => a.petshop === c.id && a.petId === b.dataset.pet && a.servico === b.dataset.servico && a.confirmado !== false);
      if (!aceite) return;

      if (b.dataset.a === "zap") {
        window.open(linkZap(p, c, [aceite]), "_blank", "noopener");
        return;
      }
      if (!confirm(`Marcar ${aceite.petNome || "este pet"} · ${TIPOS[aceite.servico] || aceite.servico} como concluído?`)) return;
      aceite.concluido = true;
      aceite.concluidoEm = new Date().toISOString();
      salvar("petnet_pedidos", pedidos);
      desenhar();
    });
    desenhar();
  }
}

// ---------- Perfil da conta ----------
if (pagina === "perfil") {
  const form = document.getElementById("form-perfil");
  const msg = document.getElementById("mensagem");
  const resumo = document.getElementById("resumo-perfil");
  const confirmacao = document.getElementById("confirmacao-perfil");
  const botaoSalvar = document.getElementById("btn-salvar-perfil");
  const conta = contaAtual();
  const nomeCampo = document.getElementById("perfil-nome");
  const cpfCampo = document.getElementById("perfil-cpf");
  const telefoneCampo = document.getElementById("perfil-tel");
  const emailCampo = document.getElementById("perfil-email");
  const senhaCampo = document.getElementById("perfil-senha");

  nomeCampo.value = conta.nome || "";
  cpfCampo.value = conta.cpf || "";
  telefoneCampo.value = conta.telefone || "";
  emailCampo.value = conta.email || "";
  mascaraCpf(cpfCampo);
  mascaraTel(telefoneCampo);

  // Compara os dados de forma normalizada: espaços extras, maiúsculas no e-mail
  // e diferenças de máscara do CPF/telefone não contam como uma alteração real.
  const normalizarDados = (dados) => ({
    nome: String(dados.nome || "").trim().replace(/\s+/g, " "),
    cpf: String(dados.cpf || "").replace(/\D/g, ""),
    telefone: String(dados.telefone || "").replace(/\D/g, ""),
    email: String(dados.email || "").trim().toLowerCase()
  });
  const dadosDoFormulario = () => ({
    nome: nomeCampo.value,
    cpf: cpfCampo.value,
    telefone: telefoneCampo.value,
    email: emailCampo.value
  });
  let dadosOriginais = normalizarDados({
    nome: conta.nome,
    cpf: conta.cpf,
    telefone: conta.telefone,
    email: conta.email
  });

  function existemAlteracoes() {
    const atuais = normalizarDados(dadosDoFormulario());
    return Object.keys(dadosOriginais).some((campo) => atuais[campo] !== dadosOriginais[campo]);
  }

  // A confirmação por senha só aparece quando pelo menos um dado mudou de verdade.
  function atualizarEstadoDoFormulario() {
    const alterado = existemAlteracoes();
    confirmacao.hidden = !alterado;
    botaoSalvar.hidden = !alterado;
    senhaCampo.required = alterado;

    if (!alterado) {
      senhaCampo.value = "";
      msg.className = "msg";
      msg.textContent = "";
      resumo.textContent = "Seus dados estão atualizados. Altere alguma informação para habilitar o salvamento.";
    } else {
      msg.className = "msg";
      msg.textContent = "";
      resumo.textContent = "Há alterações ainda não salvas. Informe sua senha atual para confirmar.";
    }
    return alterado;
  }

  [nomeCampo, cpfCampo, telefoneCampo, emailCampo].forEach((campo) => {
    campo.addEventListener("input", atualizarEstadoDoFormulario);
    campo.addEventListener("change", atualizarEstadoDoFormulario);
  });

  // Estado inicial: nenhum campo foi alterado, então senha e botão ficam ocultos.
  atualizarEstadoDoFormulario();

  form.onsubmit = (e) => {
    e.preventDefault();
    msg.className = "msg erro";

    // Também bloqueia o envio por Enter ou por acionamento programático sem mudanças.
    if (!atualizarEstadoDoFormulario()) {
      msg.className = "msg";
      resumo.textContent = "Nenhuma alteração foi detectada. Modifique algum dado para habilitar o salvamento.";
      return;
    }

    const nome = nomeCampo.value.trim().replace(/\s+/g, " ");
    const cpf = cpfCampo.value.trim();
    const telefone = telefoneCampo.value.trim();
    const email = emailCampo.value.trim().toLowerCase();
    const senha = senhaCampo.value;

    if (nome.split(" ").length < 2) { msg.textContent = "Digite seu nome completo (nome e sobrenome)."; return; }
    if (!cpfValido(cpf)) { msg.textContent = "CPF inválido. Confira os números."; return; }
    if (telefone.replace(/\D/g, "").length < 10) { msg.textContent = "Digite um telefone com DDD."; return; }
    if (!email) { msg.textContent = "Digite seu e-mail."; return; }
    if (!senha || senha !== conta.senha) { msg.textContent = "Senha atual incorreta. As alterações não foram salvas."; senhaCampo.value = ""; senhaCampo.focus(); return; }

    const contas = ler("petnet_contas");
    const cpfNumeros = cpf.replace(/\D/g, "");
    const duplicada = contas.some((c) => {
      const mesmoCadastro = (c.id || c.email) === DONO || c.email === conta.email;
      return !mesmoCadastro && (String(c.cpf || "").replace(/\D/g, "") === cpfNumeros || String(c.email || "").toLowerCase() === email);
    });
    if (duplicada) { msg.textContent = "Já existe outra conta usando esse CPF ou e-mail."; return; }

    const contaSalva = salvarContaAtual({
      ...conta,
      id: conta.id || DONO,
      nome,
      cpf,
      telefone,
      email
    });
    conta.nome = contaSalva.nome;
    conta.cpf = contaSalva.cpf;
    conta.telefone = contaSalva.telefone;
    conta.email = contaSalva.email;
    senhaCampo.value = "";

    // Os dados recém-salvos passam a ser a nova referência. A confirmação desaparece
    // até que o usuário faça outra alteração real.
    dadosOriginais = normalizarDados({ nome, cpf, telefone, email });
    confirmacao.hidden = true;
    botaoSalvar.hidden = true;
    senhaCampo.required = false;

    const nomeMenu = document.querySelector(".menu-nome");
    if (nomeMenu) nomeMenu.textContent = nome;
    resumo.textContent = "Seus dados foram atualizados com sucesso. Altere algum campo para fazer uma nova atualização.";
    msg.className = "msg ok";
    msg.textContent = "Perfil atualizado! Seus próximos pedidos usarão automaticamente o nome e o WhatsApp salvos aqui.";
  };
}

// ---------- Cadastro de pet (somente formulário) ----------
if (pagina === "pet") {
  const form = document.getElementById("form-pet");
  const msg = document.getElementById("mensagem");

  form.onsubmit = (e) => {
    e.preventDefault();
    const pets = ler("petnet_pets");
    pets.push({
      id: novoId(), dono: DONO,
      nome: document.getElementById("pet-nome").value.trim(),
      peso: document.getElementById("pet-peso").value,
      especie: (document.querySelector('input[name="especie"]:checked') || {}).value || "Outro",
      raca: document.getElementById("pet-raca").value.trim(),
      medico: document.getElementById("pet-medico").value.trim(),
    });
    salvar("petnet_pets", pets);
    form.reset();
    msg.className = "msg ok";
    msg.innerHTML = 'Pet salvo! Você já pode conferir em <a href="meus-pets.html"><u>Meus pets</u></a>.';
  };
}

// ---------- Meus pets (somente listagem e gerenciamento) ----------
if (pagina === "meuspets") {
  const lista = document.getElementById("lista-pets");

  function desenhar() {
    lista.innerHTML = doDono("petnet_pets").map(({ x: p, i }) => {
      const icone = p.especie === "Cachorro" ? "🐶" : p.especie === "Gato" ? "🐱" : p.especie === "Ave" ? "🦜" : "🐾";
      return `<div class="card item">
        <div class="foto" aria-hidden="true">${icone}</div>
        <div class="info"><h3>${esc(p.nome)}</h3><p>${esc(p.especie)} · ${esc(p.raca)} · ${esc(p.peso)} kg</p><p>🩺 ${esc(p.medico || "Sem informações médicas")}</p></div>
        <button class="btn btn-borda rem" type="button" data-i="${i}" aria-label="Remover ${esc(p.nome)}">Remover</button>
      </div>`;
    }).join("") || `<div class="card pets-vazio">
      <div class="pets-vazio-icone" aria-hidden="true">🐾</div>
      <h2>Seus pets aparecerão aqui</h2>
      <p class="sub">Você ainda não cadastrou nenhum pet. Adicione o primeiro para começar a montar pedidos.</p>
      <a class="btn btn-ouro" href="cadastrar-pet.html">Cadastrar meu primeiro pet</a>
    </div>`;
  }

  ligarRemover(lista, "petnet_pets", desenhar, "Remover este pet? Os pedidos já enviados continuam com os dados dele.");
  desenhar();
}

// ---------- Cadastrar pet shop (somente cadastro de novos estabelecimentos) ----------
if (pagina === "petshop") {
  const msg = document.getElementById("mensagem");
  const cnpj = document.getElementById("ps-cnpj");
  const tel = document.getElementById("ps-tel");
  const tiposArea = document.getElementById("tipos");
  const form = document.getElementById("form-petshop");

  tiposArea.innerHTML = Object.entries(TIPOS).map(([k, v]) => `<label class="pill"><input type="checkbox" value="${k}"><span>${v}</span></label>`).join("");
  cnpj.oninput = () => {
    cnpj.value = cnpj.value.replace(/\D/g, "").slice(0, 14).replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
  };
  mascaraTel(tel);

  form.onsubmit = (e) => {
    e.preventDefault();
    msg.className = "msg erro";
    const nome = document.getElementById("ps-nome").value.trim();
    const cnpjNumero = cnpj.value.replace(/\D/g, "");
    const telefone = tel.value.trim();
    const tipos = [...tiposArea.querySelectorAll("input:checked")].map((c) => c.value);

    if (!nome) { msg.textContent = "Digite o nome do pet shop."; return; }
    if (cnpjNumero.length !== 14) { msg.textContent = "O CNPJ precisa ter 14 números."; return; }
    if (telefone.replace(/\D/g, "").length < 10) { msg.textContent = "Digite um telefone com DDD."; return; }
    if (!tipos.length) { msg.textContent = "Marque pelo menos um tipo de serviço."; return; }

    const casas = ler("petnet_petshops");
    const duplicado = casas.some((c) => c.dono === DONO && String(c.cnpj || "").replace(/\D/g, "") === cnpjNumero);
    if (duplicado) { msg.textContent = "Você já cadastrou um pet shop com este CNPJ."; return; }

    casas.push({ id: "u" + novoId(), dono: DONO, nome, cnpj: cnpj.value, telefone, tipos });
    salvar("petnet_petshops", casas);
    form.reset();
    msg.className = "msg ok";
    msg.innerHTML = 'Pet shop cadastrado! Agora você pode gerenciá-lo em <a href="meus-petshops.html"><u>Meus petshops</u></a>.';
  };
}

// ---------- Meus petshops (abrir, editar e excluir com senha) ----------
if (pagina === "meuspetshops") {
  const lista = document.getElementById("lista-petshops");
  const aviso = document.getElementById("mensagem-petshops");

  function temAtendimentoEmAberto(petshopId) {
    return ler("petnet_pedidos").some((p) => {
      // Uma proposta inválida da própria conta não deve bloquear a exclusão do pet shop.
      if (donoCanonico(p.dono) === donoCanonico(DONO)) return false;
      const solicitacoes = Array.isArray(p.solicitacoes) ? p.solicitacoes : [];
      const pendente = solicitacoes.some((s) => s.petshop === petshopId && s.status === "aguardando_cliente");
      if (pendente) return true;

      const confirmada = solicitacoes.filter((s) => s.petshop === petshopId && s.status === "confirmada");
      const servicosPendentes = confirmada.some((s) => {
        const registros = aceitesDaSolicitacao(p, s.id);
        return registros.some((a) => !a.concluido);
      });
      if (servicosPendentes) return true;

      // Protege atendimentos antigos, anteriores ao sistema de propostas,
      // inclusive se o mesmo pedido também tiver propostas mais recentes.
      return (Array.isArray(p.aceites) ? p.aceites : []).some((a) =>
        a.petshop === petshopId && !a.solicitacaoId && a.confirmado !== false && !a.concluido
      );
    });
  }

  function tiposMarcados(tipos) {
    const selecionados = new Set(Array.isArray(tipos) ? tipos : []);
    return Object.entries(TIPOS).map(([chave, nome]) =>
      `<label class="pill"><input type="checkbox" name="tipos" value="${chave}"${selecionados.has(chave) ? " checked" : ""}><span>${nome}</span></label>`
    ).join("");
  }

  function desenhar() {
    const casas = doDono("petnet_petshops");
    lista.innerHTML = casas.map(({ x: c }) => `
      <article class="card petshop-gerenciar" data-petshop="${esc(c.id)}">
        <div class="petshop-resumo">
          <div class="foto">🐾</div>
          <div class="info">
            <h2>${esc(c.nome)}</h2>
            <p>${(c.tipos || []).map((t) => esc(TIPOS[t] || t)).join(" · ")}</p>
            <p>CNPJ ${esc(c.cnpj)} · 📞 ${esc(c.telefone)}</p>
          </div>
        </div>

        <details class="petshop-detalhes">
          <summary>Abrir informações e editar</summary>
          <form class="form-editar-petshop" data-id="${esc(c.id)}">
            <div class="petshop-grade">
              <div><label>Nome do pet shop</label><input type="text" name="nome" value="${esc(c.nome)}" required></div>
              <div><label>CNPJ</label><input type="text" name="cnpj" value="${esc(c.cnpj)}" inputmode="numeric" maxlength="18" required></div>
              <div><label>Telefone / WhatsApp</label><input type="text" name="telefone" value="${esc(c.telefone)}" inputmode="tel" required></div>
            </div>
            <label>Tipos de serviço oferecidos</label>
            <div class="opcoes">${tiposMarcados(c.tipos)}</div>
            <div class="senha-petshop">
              <label>Senha da sua conta para confirmar a edição</label>
              <input type="password" name="senha" autocomplete="current-password" required>
            </div>
            <button class="btn btn-ouro" type="submit">Salvar alterações</button>
            <p class="msg" data-feedback role="status"></p>
          </form>
        </details>

        <details class="petshop-excluir">
          <summary>Excluir este pet shop</summary>
          <p class="dica">A exclusão remove o estabelecimento da sua conta. O histórico de pedidos e avaliações antigos não será apagado.</p>
          <form class="form-excluir-petshop" data-id="${esc(c.id)}">
            <label>Senha da sua conta para confirmar a exclusão</label>
            <input type="password" name="senha" autocomplete="current-password" required>
            <button class="btn btn-perigo" type="submit">Excluir pet shop definitivamente</button>
            <p class="msg" data-feedback role="status"></p>
          </form>
        </details>
      </article>
    `).join("") || '<div class="card"><p class="sub">Você ainda não cadastrou pet shops. <a href="cadastrar-petshop.html"><u>Cadastrar um pet shop</u></a>.</p></div>';
  }

  lista.addEventListener("input", (e) => {
    const campo = e.target.closest('input[name="cnpj"]');
    if (!campo) return;
    campo.value = campo.value.replace(/\D/g, "").slice(0, 14)
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  });
  lista.addEventListener("input", (e) => {
    const campo = e.target.closest('input[name="telefone"]');
    if (campo) campo.value = campo.value.replace(/\D/g, "").slice(0, 11)
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4,5})(\d{4})$/, "$1-$2");
  });

  lista.addEventListener("submit", (e) => {
    const formEditar = e.target.closest(".form-editar-petshop");
    const formExcluir = e.target.closest(".form-excluir-petshop");
    if (!formEditar && !formExcluir) return;
    e.preventDefault();

    const id = (formEditar || formExcluir).dataset.id;
    const senha = (formEditar || formExcluir).elements.senha.value;
    const conta = contaAtual();
    const feedback = (formEditar || formExcluir).querySelector("[data-feedback]");
    feedback.className = "msg erro";

    if (!conta.senha || senha !== conta.senha) {
      feedback.textContent = "Senha incorreta. Nenhuma alteração foi feita.";
      (formEditar || formExcluir).elements.senha.value = "";
      return;
    }

    const casas = ler("petnet_petshops");
    const indice = casas.findIndex((c) => c.id === id && c.dono === DONO);
    if (indice < 0) {
      feedback.textContent = "Este pet shop não foi encontrado na sua conta. Atualize a página.";
      return;
    }

    if (formEditar) {
      const nome = formEditar.elements.nome.value.trim();
      const cnpj = formEditar.elements.cnpj.value.trim();
      const cnpjNumero = cnpj.replace(/\D/g, "");
      const telefone = formEditar.elements.telefone.value.trim();
      const tipos = [...formEditar.querySelectorAll('input[name="tipos"]:checked')].map((x) => x.value);
      if (!nome) { feedback.textContent = "Digite o nome do pet shop."; return; }
      if (cnpjNumero.length !== 14) { feedback.textContent = "O CNPJ precisa ter 14 números."; return; }
      if (telefone.replace(/\D/g, "").length < 10) { feedback.textContent = "Digite um telefone com DDD."; return; }
      if (!tipos.length) { feedback.textContent = "Marque pelo menos um tipo de serviço."; return; }
      const duplicado = casas.some((c, i) => i !== indice && c.dono === DONO && String(c.cnpj || "").replace(/\D/g, "") === cnpjNumero);
      if (duplicado) { feedback.textContent = "Outro pet shop da sua conta já usa este CNPJ."; return; }

      casas[indice] = { ...casas[indice], nome, cnpj, telefone, tipos };
      salvar("petnet_petshops", casas);
      aviso.className = "msg ok";
      aviso.textContent = `As informações de ${nome} foram atualizadas.`;
      desenhar();
      return;
    }

    if (temAtendimentoEmAberto(id)) {
      feedback.textContent = "Não é possível excluir ainda: existe proposta aguardando o cliente ou serviço confirmado que não foi concluído. Resolva os atendimentos primeiro.";
      (formExcluir || formEditar).elements.senha.value = "";
      return;
    }
    if (!confirm("Tem certeza de que deseja excluir este pet shop? O histórico de pedidos e avaliações será preservado, mas o estabelecimento deixará de aparecer na sua conta.")) return;

    casas.splice(indice, 1);
    salvar("petnet_petshops", casas);
    aviso.className = "msg ok";
    aviso.textContent = "Pet shop excluído da sua conta. O histórico foi preservado.";
    desenhar();
  });

  desenhar();
}

// ---------- Home: saudação e números da conta ----------
if (pagina === "home") {
  const primeiroNome = String(contaAtual().nome || usuario.nome || "").trim().split(" ")[0];
  const saudacao = document.getElementById("saudacao");
  if (saudacao) saudacao.textContent = primeiroNome ? "Olá, " + primeiroNome : "Olá";
  const meusPedidos = ler("petnet_pedidos").filter((p) => p.dono === DONO && !pedidoCancelado(p));
  const paraConfirmar = meusPedidos.filter((p) => (p.solicitacoes || []).some((s) => s.status === "aguardando_cliente" && !propostaDoProprioDono(p, s))).length;
  const mostrar = (id, n, texto) => {
    const el = document.getElementById(id);
    if (el && n > 0) { el.textContent = texto; el.hidden = false; }
  };
  mostrar("home-pets", doDono("petnet_pets").length, String(doDono("petnet_pets").length));
  mostrar("home-pedidos", paraConfirmar, paraConfirmar === 1 ? "1 proposta para confirmar" : paraConfirmar + " propostas para confirmar");
  const novos = calcularNovos();
  mostrar("home-recebidos", novos, novos === 1 ? "1 novo" : novos + " novos");
}

// ---------- Contato (página simples; nenhuma mensagem é enviada de verdade) ----------
if (pagina === "contato") {
  const form = document.getElementById("form-contato");
  const msg = document.getElementById("mensagem");
  const area = document.getElementById("contato-sucesso");
  const nome = document.getElementById("ct-nome");
  const email = document.getElementById("ct-email");
  const conta = contaAtual();
  const preencher = () => { nome.value = conta.nome || usuario.nome || ""; email.value = conta.email || usuario.email || ""; };
  preencher();
  form.onsubmit = (e) => {
    e.preventDefault();
    msg.className = "msg erro";
    const texto = document.getElementById("ct-mensagem").value.trim();
    if (texto.length < 10) { msg.textContent = "Escreva uma mensagem com pelo menos 10 caracteres."; return; }
    const assunto = (form.querySelector('input[name="assunto"]:checked') || {}).value || "Outro";
    const mensagens = ler("petnet_mensagens");
    mensagens.push({ id: novoId(), dono: DONO, nome: nome.value.trim(), email: email.value.trim(), assunto, mensagem: texto, enviada: new Date().toISOString() });
    salvar("petnet_mensagens", mensagens);
    form.hidden = true;
    area.innerHTML = `<div class="card"><h2 style="margin-top:0">Mensagem enviada!</h2>
      <p class="sub">Obrigado, ${esc(nome.value.trim().split(" ")[0])}! Respondemos em até 1 dia útil pelo e-mail ${esc(email.value.trim())}.</p>
      <button class="btn btn-borda" type="button" id="ct-outra">Enviar outra mensagem</button></div>`;
    document.getElementById("ct-outra").onclick = () => { area.innerHTML = ""; form.reset(); preencher(); msg.textContent = ""; form.hidden = false; };
  };
}
