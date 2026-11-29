// Mensagem curta no rodapé da tela, como no listas e no fatura.
import { ref } from "vue";

export const aviso = ref(null); // { texto, tipo: "info" | "erro" }
let temporizador;

export function avisar(texto, tipo = "info", duracao = 4000) {
  clearTimeout(temporizador);
  aviso.value = { texto, tipo };
  temporizador = setTimeout(() => (aviso.value = null), duracao);
}

/** Mostra o erro de uma chamada à API. */
export function avisarErro(erro) {
  avisar(erro?.message || "Algo deu errado.", "erro");
}
