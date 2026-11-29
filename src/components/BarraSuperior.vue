<script setup>
// Barra superior, no mesmo padrão do listas e do fatura: título, chip "Offline",
// indicador de sincronização e o botão da conta (entrar ou sair).
// Diferente deles, o login aqui é opcional: sem conta, o botão abre a tela de login.
import Icone from "./Icone.vue";

defineProps({
  logado: { type: Boolean, default: false },
  // estado da sincronização (ver useQuestionario.js)
  sincronizacao: { type: Object, required: true },
  // a tela de login está aberta (o botão "Entrar" some)
  entrando: { type: Boolean, default: false },
});
defineEmits(["entrar", "sair"]);
</script>

<template>
  <header class="barra nao-imprimir">
    <h1 class="titulo-barra reticencias">Questões</h1>
    <span
      v-if="logado && sincronizacao.estado === 'pendente'"
      class="chip-offline"
      title="Sem conexão: as respostas ficam neste aparelho e são enviadas depois"
    >
      Offline
    </span>

    <span class="carregando" :class="{ visivel: sincronizacao.estado === 'sincronizando' }" role="status">
      <span v-if="sincronizacao.estado === 'sincronizando'" class="oculto">Sincronizando…</span>
    </span>

    <nav class="acoes-barra" aria-label="Conta">
      <button v-if="logado" class="botao-icone" title="Sair" aria-label="Sair" @click="$emit('sair')">
        <Icone nome="sair" />
      </button>
      <button
        v-else-if="!entrando"
        class="botao-icone"
        title="Entrar para sincronizar o progresso"
        aria-label="Entrar"
        @click="$emit('entrar')"
      >
        <Icone nome="entrar" />
      </button>
    </nav>
  </header>
</template>
