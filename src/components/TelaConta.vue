<script setup>
// Conta única: entrar, criar conta ou sair. A mesma conta vale para o Listas e o Fatura,
// e no navegador a sessão é dividida entre eles (entrar aqui entra lá também).
// A senha vai para a contas-api por HTTPS e só ela confere o hash; o navegador recebe o token.
import { computed, ref } from "vue";
import { cadastrar, entrar } from "../services/api.js";
import { encerrarSessao, iniciarSessao, usuario } from "../composables/useConta.js";

const props = defineProps({
  // { estado, pendentes, mensagem } (ver useQuestionario.js)
  sincronizacao: { type: Object, required: true },
});
const emit = defineEmits(["voltar", "sincronizar"]);

const cadastro = ref(false);
const nome = ref("");
const senha = ref("");
const confirmacao = ref("");
const mostrarSenha = ref(false);
const enviando = ref(false);
const erro = ref("");

const podeEnviar = computed(
  () => nome.value.trim() && senha.value && (!cadastro.value || confirmacao.value) && !enviando.value
);

const situacao = computed(() => {
  const { estado, pendentes, mensagem } = props.sincronizacao;
  if (estado === "sincronizando") return "Sincronizando…";
  if (estado === "em-dia") return "Progresso sincronizado.";
  if (estado === "pendente") return `Sem conexão: ${pendentes} ${pendentes === 1 ? "questão aguarda" : "questões aguardam"} envio.`;
  if (estado === "erro") return `Não foi possível sincronizar: ${mensagem}`;
  return "";
});

function alternarModo() {
  cadastro.value = !cadastro.value;
  confirmacao.value = "";
  erro.value = "";
}

async function enviar() {
  if (!podeEnviar.value) return;
  erro.value = "";
  if (cadastro.value && senha.value !== confirmacao.value) {
    erro.value = "As senhas não conferem.";
    return;
  }
  enviando.value = true;
  try {
    const resposta = cadastro.value
      ? await cadastrar(nome.value, senha.value)
      : await entrar(nome.value, senha.value);
    iniciarSessao(resposta);
    senha.value = "";
    confirmacao.value = "";
    emit("voltar");
  } catch (e) {
    erro.value = e.message;
  } finally {
    enviando.value = false;
  }
}

function sair() {
  // A sessão é comum aos apps web: sair aqui sai dos outros que já usam a conta única.
  if (window.confirm("Sair da conta neste navegador? O que você respondeu continua guardado na conta.")) encerrarSessao();
}
</script>

<template>
  <section class="aviso conta">
    <template v-if="usuario">
      <h2>Conta</h2>
      <p>Conectado como <strong>{{ usuario.nome }}</strong>.</p>
      <p class="detalhe">
        As questões respondidas ficam na conta e aparecem no celular e em qualquer navegador
        em que você entrar.
      </p>
      <p v-if="situacao" class="detalhe" :class="{ 'texto-erro': sincronizacao.estado === 'erro' }">{{ situacao }}</p>
      <div class="acoes">
        <button type="button" class="botao-principal" @click="emit('voltar')">Voltar</button>
        <button
          type="button"
          class="botao-secundario"
          :disabled="sincronizacao.estado === 'sincronizando' || sincronizacao.estado === 'desligada'"
          @click="emit('sincronizar')"
        >
          Sincronizar agora
        </button>
        <button type="button" class="botao-link" @click="sair">Sair</button>
      </div>
    </template>

    <template v-else>
      <h2>{{ cadastro ? "Criar conta" : "Entrar" }}</h2>
      <p class="detalhe">
        Entre para guardar seu progresso e continuar no celular ou em outro computador.
        É a mesma conta do Listas e do Fatura.
      </p>

      <form class="formulario" @submit.prevent="enviar">
        <label class="campo">
          <span>Usuário</span>
          <input v-model="nome" type="text" autocomplete="username" autocapitalize="characters" maxlength="40" required />
        </label>

        <label class="campo">
          <span>Senha</span>
          <input
            v-model="senha"
            :type="mostrarSenha ? 'text' : 'password'"
            :autocomplete="cadastro ? 'new-password' : 'current-password'"
            maxlength="64"
            required
          />
        </label>

        <label v-if="cadastro" class="campo">
          <span>Confirmar senha</span>
          <input
            v-model="confirmacao"
            :type="mostrarSenha ? 'text' : 'password'"
            autocomplete="new-password"
            maxlength="64"
            required
          />
        </label>

        <label class="marcar">
          <input v-model="mostrarSenha" type="checkbox" />
          Mostrar senha
        </label>
        <p v-if="cadastro" class="detalhe">Nome com pelo menos 3 letras e senha com pelo menos 6 caracteres.</p>
        <p v-if="erro" class="texto-erro" role="alert">{{ erro }}</p>

        <div class="acoes">
          <button type="submit" class="botao-principal" :disabled="!podeEnviar">
            {{ enviando ? "Aguarde…" : cadastro ? "Criar conta" : "Entrar" }}
          </button>
          <button type="button" class="botao-secundario" @click="alternarModo">
            {{ cadastro ? "Já tenho conta" : "Criar uma conta" }}
          </button>
          <button type="button" class="botao-link" @click="emit('voltar')">Agora não</button>
        </div>
      </form>
    </template>
  </section>
</template>
