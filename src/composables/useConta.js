// Sessão da conta única (contas-api), dividida por todos os apps web.
//
// Os apps ficam todos em https://jooemanoel.github.io/<app>/, e o localStorage é um só
// para a origem inteira. Por isso a sessão fica numa chave comum, SEM o prefixo do app:
// entrar (ou sair) em um app web vale para todos. O evento "storage" avisa as outras
// abas abertas, e elas acompanham sem recarregar.
//
// Nada sensível fica no navegador: só o token (assinado pela contas-api) e o nome.
import { computed, ref } from "vue";

export const CHAVE_SESSAO = "contas:sessao";

/** Lê a validade gravada no próprio token (sem conferir a assinatura: isso é papel das APIs). */
function expirado(token) {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const carga = JSON.parse(atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4)));
    return typeof carga.exp === "number" && carga.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function ler() {
  try {
    const sessao = JSON.parse(localStorage.getItem(CHAVE_SESSAO));
    return sessao?.token && sessao?.usuario?.id && !expirado(sessao.token) ? sessao : null;
  } catch {
    return null;
  }
}

const sessao = ref(ler());

export const token = computed(() => sessao.value?.token ?? null);
/** Conta logada ({ id, nome }) ou null. */
export const usuario = computed(() => sessao.value?.usuario ?? null);

export function iniciarSessao({ token, usuario }) {
  sessao.value = { token, usuario };
  try {
    localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao.value));
  } catch {}
}

export function encerrarSessao() {
  sessao.value = null;
  try {
    localStorage.removeItem(CHAVE_SESSAO);
  } catch {}
}

// Login ou logout feito em outra aba (deste ou de outro app web).
if (typeof window !== "undefined") {
  window.addEventListener("storage", (evento) => {
    if (evento.key === CHAVE_SESSAO || evento.key === null) {
      const nova = ler();
      if (nova?.token !== sessao.value?.token) sessao.value = nova;
    }
  });
}
