// Histórico das questões já respondidas, um por concurso.
// JS puro: este arquivo é igual no questoes-web e no questoes-mobile (só muda o import).
//
// Formato do histórico: { "<idQuestao>": { vezes, acertos, ultima } }
//   vezes   -> quantas vezes a questão foi respondida
//   acertos -> quantas dessas foram certas
//   ultima  -> data/hora (ms) da última resposta
//
// Onde fica no aparelho:
//   historico:<concurso>               sem login (só neste aparelho)
//   conta:<USUARIO>:historico:<conc.>  com login: a cópia do servidor + o que ainda não foi enviado
//   conta:<USUARIO>:fila:<conc.>       { pendentes, enviando, zerar } (o que falta enviar)
//
// Com login, cada resposta vai para `pendentes` (somada por questão). Ao sincronizar,
// os pendentes viram um LOTE com id, que o servidor soma ao que já tem (ver
// questoes-api/src/historico/aplicar.js). Se a rede falhar, o mesmo lote é reenviado
// com o mesmo id, e o servidor não o conta duas vezes.
// Cada conta tem suas chaves: sair não apaga nada, e o que não foi enviado sai no próximo login.

import { lerLocal, gravarLocal, removerLocal } from "./armazenamento.js";

const chaveAnonima = (idConcurso) => `historico:${idConcurso}`;
const chaveConta = (usuarioId, idConcurso) => `conta:${usuarioId}:historico:${idConcurso}`;
const chaveFila = (usuarioId, idConcurso) => `conta:${usuarioId}:fila:${idConcurso}`;
const chaveDe = (idConcurso, usuarioId) => (usuarioId ? chaveConta(usuarioId, idConcurso) : chaveAnonima(idConcurso));

// Antes de existirem vários concursos, havia um histórico só, todo da CGU.
const CHAVE_ANTIGA = "historico";
const CONCURSO_ANTIGO = "cgu-2026";

const objeto = (valor) => (valor && typeof valor === "object" && !Array.isArray(valor) ? valor : {});

/** Soma dois históricos (ou um histórico e um lote): contagens somadas, última data maior. */
export function somarHistoricos(a, b) {
  const total = { ...a };
  for (const [id, r] of Object.entries(b)) {
    const antes = total[id] ?? { vezes: 0, acertos: 0, ultima: 0 };
    total[id] = { vezes: antes.vezes + r.vezes, acertos: antes.acertos + r.acertos, ultima: Math.max(antes.ultima ?? 0, r.ultima ?? 0) };
  }
  return total;
}

/**
 * Leva o histórico da época de um concurso só para a chave da CGU.
 * Roda a cada abertura, mas só faz algo quando a chave antiga existe. Os ids das
 * questões não mudaram, então nenhum acerto ou erro se perde. Se as duas chaves
 * existirem (ex.: uma aba com a versão antiga do app ainda aberta), junta as duas,
 * ficando, para cada questão, com o registro respondido por último.
 * Também apaga as cópias antigas das questões e do conteúdo.
 */
export function migrarDadosAntigos() {
  const antigo = lerLocal(CHAVE_ANTIGA);
  if (antigo && typeof antigo === "object") {
    const mesclado = { ...antigo };
    for (const [id, registro] of Object.entries(lerHistorico(CONCURSO_ANTIGO))) {
      if ((registro.ultima ?? 0) >= (mesclado[id]?.ultima ?? 0)) mesclado[id] = registro;
    }
    // Só apaga a chave antiga se a nova foi gravada (ex.: cota cheia).
    if (gravarLocal(chaveAnonima(CONCURSO_ANTIGO), mesclado)) removerLocal(CHAVE_ANTIGA);
  }
  removerLocal("questoes-v1");
  removerLocal("conteudo");
}

function lerFila(usuarioId, idConcurso) {
  const fila = objeto(lerLocal(chaveFila(usuarioId, idConcurso)));
  return { pendentes: objeto(fila.pendentes), enviando: fila.enviando ?? null, zerar: fila.zerar ?? null };
}

const gravarFila = (usuarioId, idConcurso, fila) => gravarLocal(chaveFila(usuarioId, idConcurso), fila);

/**
 * O que foi respondido sem login, ao entrar numa conta, passa a ser dela: vai para a
 * fila (para o servidor somar) e para a cópia local. Só apaga o anônimo se gravou os dois.
 */
function trazerHistoricoAnonimo(idConcurso, usuarioId) {
  const anonimo = objeto(lerLocal(chaveAnonima(idConcurso)));
  if (Object.keys(anonimo).length === 0) return;
  const fila = lerFila(usuarioId, idConcurso);
  fila.pendentes = somarHistoricos(fila.pendentes, anonimo);
  const local = somarHistoricos(objeto(lerLocal(chaveConta(usuarioId, idConcurso))), anonimo);
  if (gravarFila(usuarioId, idConcurso, fila) && gravarLocal(chaveConta(usuarioId, idConcurso), local)) {
    removerLocal(chaveAnonima(idConcurso));
  }
}

/** Histórico do concurso: o da conta (usuarioId) ou o deste aparelho (sem login). */
export function lerHistorico(idConcurso, usuarioId = null) {
  if (usuarioId) trazerHistoricoAnonimo(idConcurso, usuarioId);
  return objeto(lerLocal(chaveDe(idConcurso, usuarioId)));
}

/** Registra uma resposta e devolve o histórico atualizado. */
export function registrarResposta(idConcurso, historico, idQuestao, acertou, usuarioId = null) {
  const resposta = { vezes: 1, acertos: acertou ? 1 : 0, ultima: Date.now() };
  const novo = somarHistoricos(historico, { [idQuestao]: resposta });
  gravarLocal(chaveDe(idConcurso, usuarioId), novo);
  if (usuarioId) {
    const fila = lerFila(usuarioId, idConcurso);
    fila.pendentes = somarHistoricos(fila.pendentes, { [idQuestao]: resposta });
    gravarFila(usuarioId, idConcurso, fila);
  }
  return novo;
}

/** Apaga o histórico. Com login, o pedido vai para o servidor na próxima sincronização. */
export function limparHistorico(idConcurso, usuarioId = null) {
  removerLocal(chaveDe(idConcurso, usuarioId));
  if (usuarioId) {
    const fila = lerFila(usuarioId, idConcurso);
    gravarFila(usuarioId, idConcurso, { pendentes: {}, enviando: fila.enviando, zerar: Date.now() });
  }
  return {};
}

/** Quantas questões têm respostas ainda não enviadas ao servidor. */
export function contarPendentes(idConcurso, usuarioId) {
  if (!usuarioId) return 0;
  const fila = lerFila(usuarioId, idConcurso);
  return Object.keys(fila.pendentes).length + Object.keys(objeto(fila.enviando?.itens)).length + (fila.zerar ? 1 : 0);
}

function novoId() {
  // O Hermes (React Native) nem sempre tem crypto.randomUUID.
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
}

// Uma sincronização por concurso de cada vez: chamadas juntas recebem a mesma promessa.
const emAndamento = new Map();

/**
 * Envia o que falta e devolve o histórico consolidado (que já foi gravado no aparelho).
 * `enviar(corpo)` faz o POST /historico/:concurso e devolve { questoes, zeradoEm };
 * se ele lançar um erro, a fila fica como está para a próxima tentativa.
 */
export function sincronizarHistorico(idConcurso, usuarioId, enviar) {
  const chave = `${usuarioId}/${idConcurso}`;
  if (!emAndamento.has(chave)) {
    const promessa = sincronizar(idConcurso, usuarioId, enviar).finally(() => emAndamento.delete(chave));
    emAndamento.set(chave, promessa);
  }
  return emAndamento.get(chave);
}

async function sincronizar(idConcurso, usuarioId, enviar) {
  trazerHistoricoAnonimo(idConcurso, usuarioId);

  // Congela os pendentes num lote. Um lote anterior que não teve resposta é reenviado igual.
  const fila = lerFila(usuarioId, idConcurso);
  if (!fila.enviando && (Object.keys(fila.pendentes).length > 0 || fila.zerar)) {
    fila.enviando = { id: novoId(), itens: fila.pendentes, zerar: fila.zerar };
    fila.pendentes = {};
    fila.zerar = null;
    gravarFila(usuarioId, idConcurso, fila);
  }

  let resposta;
  try {
    resposta = await enviar({ lote: fila.enviando });
  } catch (erro) {
    // Lote recusado pelo servidor (400): reenviar não adianta, e travaria a fila para sempre.
    if (erro?.status === 400) {
      gravarFila(usuarioId, idConcurso, { ...lerFila(usuarioId, idConcurso), enviando: null });
    }
    throw erro;
  }

  // Durante o envio pode ter havido novas respostas (ou um "apagar histórico").
  const depois = lerFila(usuarioId, idConcurso);
  depois.enviando = null;
  gravarFila(usuarioId, idConcurso, depois);

  const base = depois.zerar ? {} : objeto(resposta?.questoes);
  const local = somarHistoricos(base, depois.pendentes);
  gravarLocal(chaveConta(usuarioId, idConcurso), local);
  return local;
}
